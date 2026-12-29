#!/usr/bin/env node
// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// zerolag-ui Studio MCP server. Lets an AI tool (Claude Desktop, Claude Code,
// or any MCP client) design a UI with Studio's Command API: add widgets,
// change settings, check the picture, export code. Model Context Protocol
// over stdio (JSON-RPC 2.0, one message per line). No packages needed.
//
//   node tools/mcp/server.mjs [--design file.json] [--allow-read folder] [--allow-write folder] [--live [port]]
//
//   --design       open this design at start (else a new one on an ESP32 screen)
//   --allow-read   let the tool addImageFile open pictures, only from inside this
//                  folder (off by default; the --allow-write folder can be read too)
//   --allow-write  let the tools saveDesign and exportToFolder write files, only
//                  inside this folder (off by default: the server writes nothing)
//   --live         also listen on 127.0.0.1:port (default 8787) for an open
//                  Studio tab (⋯ menu > AI live link). Off by default. While a
//                  tab is linked, every command runs in that tab, so you see the
//                  changes and can undo them there.
// No API key is read, stored or sent: the AI client talks to this server, and
// this server talks to the Studio tab you link yourself. Only the icon and font
// tools use the internet: findIcons / addIcon ask Iconify, addFont asks Google
// Fonts. They send the icon or font name, never the design.

import { createInterface } from 'node:readline';
import { readFile, writeFile, mkdir, access, realpath, stat, readdir } from 'node:fs/promises';
import { resolve, dirname, join, sep, basename } from 'node:path';
import { randomInt } from 'node:crypto';
import { createHeadlessStudio } from '../../editor/js/api/headless.js';
import { StudioAPI, ApiError, COMMANDS } from '../../editor/js/api/commands.js';
import { extensionFiles } from '../../editor/js/core/ext.js';
import { createDesign, STUDIO_VERSION } from '../../editor/js/core/model.js';
import { wsServer } from './ws.mjs';

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(k); return i < 0 ? undefined : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true); };
const writeRoot = typeof opt('--allow-write') === 'string' ? resolve(opt('--allow-write')) : null;
const readRoot = typeof opt('--allow-read') === 'string' ? resolve(opt('--allow-read')) : null;
const log = (...a) => process.stderr.write('[zerolag-ui-studio mcp] ' + a.join(' ') + '\n');

const core = await createHeadlessStudio();
const api = new StudioAPI(core);
const df = opt('--design');
if (typeof df === 'string') await api.call('loadDesign', { design: JSON.parse(await readFile(df, 'utf8')) });
else {
	const b = core.reg.boards.get('esp32-ili9341-240x320');
	core.load(createDesign({ name: 'My UI', board: b.id, toolkit: b.toolkit, screen: { w: b.w, h: b.h, color: b.color }, theme: 'dark' }));
}

/* ------------------------------------------------ live link to a Studio tab */
const ORIGINS = [/^https:\/\/araham7\.github\.io$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
let live = null, liveServer = null, liveCode = null, livePort = null, seq = 0;
const pending = new Map();
async function startLive(port) {
	if (liveServer) return;
	livePort = port;
	liveCode = String(randomInt(100000, 1000000));
	liveServer = await wsServer({ port, allowOrigin: (o) => ORIGINS.some((r) => r.test(o)), onConnect(peer) {
		let ok = false;
		peer.onMessage = (t) => {
			let m; try { m = JSON.parse(t); } catch { return peer.close(); }
			if (!ok) {
				if (m.hello === 'zerolag-ui-studio' && m.code === liveCode) { ok = true; if (live) live.close(); live = peer; peer.send(JSON.stringify({ ok: true, server: STUDIO_VERSION })); log('Studio tab linked from', peer.origin); }
				else { peer.send(JSON.stringify({ ok: false, error: 'wrong code' })); peer.close(); }
				return;
			}
			const p = pending.get(m.id);
			if (p) { pending.delete(m.id); m.error ? p.reject(new ApiError(m.error)) : p.resolve(m.result); }
		};
		peer.onClose = () => { if (live === peer) { live = null; log('Studio tab left'); for (const p of pending.values()) p.reject(new ApiError('The Studio tab closed the live link.')); pending.clear(); } };
	} });
	log(`live link on ws://127.0.0.1:${port}, code ${liveCode}`);
}
function viaTab(name, args) {
	return new Promise((res, rej) => {
		const id = ++seq;
		pending.set(id, { resolve: res, reject: rej });
		live.send(JSON.stringify({ id, name, args }));
		setTimeout(() => { if (pending.delete(id)) rej(new ApiError('The Studio tab did not answer in 30 s.')); }, 30000);
	});
}
const run = (name, args) => (live ? viaTab(name, args) : api.call(name, args));
if (opt('--live')) await startLive(Number(opt('--live')) || 8787);

/* ------------------------------------------------ tools that only the server has */
function inside(p) {
	if (!writeRoot) throw new ApiError('Writing files is off. Start the server with --allow-write <folder> to let it save there (see docs/mcp.md).');
	const f = resolve(writeRoot, p);
	if (f !== writeRoot && !f.startsWith(writeRoot + sep)) throw new ApiError(`"${p}" is outside the allowed folder ${writeRoot}.`);
	return f;
}
/* a file to read: inside the allowed folders, also after following links */
async function readable(p) {
	const roots = [readRoot, writeRoot].filter(Boolean);
	if (!roots.length) throw new ApiError('Reading files is off. Start the server with --allow-read <folder> (see docs/mcp.md), or give the picture to addImage as base64.');
	for (const r of roots) {
		const f = await realpath(resolve(r, p)).catch(() => null), R = await realpath(r).catch(() => null);
		if (f && R && f.startsWith(R + sep)) return f;
	}
	throw new ApiError(`"${p}" is not in the allowed folder${roots.length > 1 ? 's' : ''} ${roots.join(' or ')}.`);
}
const exists = (f) => access(f).then(() => true, () => false);
const EXTRA = {
	liveLink: {
		description: 'Link an open Studio tab, so the AI\'s changes show there at once (and can be undone there). Returns the port and a 6-digit code: tell the user to open Studio, ⋯ menu > AI live link, and type them. action "status" tells whether a tab is linked; "stop" unlinks.',
		inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['start', 'status', 'stop'] }, port: { type: 'integer', minimum: 1024, maximum: 65535 } }, additionalProperties: false },
		async run(a) {
			if (a.action === 'stop') { if (live) live.close(); live = null; return { linked: false }; }
			if (a.action !== 'status') await startLive(a.port || 8787);
			return { linked: !!live, listening: !!liveServer, port: livePort, code: liveServer ? liveCode : null,
				tell: liveServer && !live ? `Open https://araham7.github.io/zerolag-ui-studio/ (or your local Studio), ⋯ menu > AI live link, port ${livePort}, code ${liveCode}.` : undefined };
		},
	},
	addImageFile: {
		description: 'addImage for a picture file on this computer (needs --allow-read; only files inside that folder): path instead of data, everything else the same.',
		inputSchema: (({ data, code, ...p }) => ({ type: 'object', properties: { path: { type: 'string', description: 'for example photos/logo.png' }, ...p }, required: ['path'], additionalProperties: false }))(COMMANDS.addImage.input.properties),
		async run({ path, ...a }) {
			if (typeof path !== 'string') throw new ApiError('addImageFile: arguments.path is missing.');
			const f = await readable(path);
			if ((await stat(f)).size > 40e6) throw new ApiError('The file is bigger than 40 MB.');
			return run('addImage', { name: basename(f), ...a, data: (await readFile(f)).toString('base64') });
		},
	},
	addMediaFile: {
		description: 'addMedia for a file on this computer (needs --allow-read; only files inside that folder): path instead of data, everything else the same.',
		inputSchema: (({ data, code, ...p }) => ({ type: 'object', properties: { path: { type: 'string', description: 'for example art/fan.json' }, ...p }, required: ['path'], additionalProperties: false }))(COMMANDS.addMedia.input.properties),
		async run({ path, ...a }) {
			if (typeof path !== 'string') throw new ApiError('addMediaFile: arguments.path is missing.');
			const f = await readable(path);
			if ((await stat(f)).size > 12e6) throw new ApiError('The file is bigger than 12 MB.');
			return run('addMedia', { name: basename(f), ...a, data: (await readFile(f)).toString('base64') });
		},
	},
	addExtensionFile: {
		description: 'addExtension for a folder, .zip or .vsix on this computer (needs --allow-read; only inside that folder).',
		inputSchema: { type: 'object', properties: { path: { type: 'string', description: 'for example my-extension or theme.vsix' } }, required: ['path'], additionalProperties: false },
		async run({ path }) {
			if (typeof path !== 'string') throw new ApiError('addExtensionFile: arguments.path is missing.');
			const f = await readable(path), all = {}; let size = 0;
			if ((await stat(f)).isDirectory()) {
				const walk = async (d, at) => { for (const e of await readdir(d, { withFileTypes: true })) { if (e.name === 'node_modules' || e.name.startsWith('.')) continue; const p = join(d, e.name); if (e.isDirectory()) await walk(p, at + e.name + '/'); else if (e.isFile() && (size += (await stat(p)).size) < 20e6) all[at + e.name] = new Uint8Array(await readFile(p)); } };
				await walk(f, '');
			} else { if ((await stat(f)).size > 20e6) throw new ApiError('The file is bigger than 20 MB.'); const { unzipSync } = await import('../../editor/vendor/fflate-0.8.4/browser.js'); try { Object.assign(all, unzipSync(new Uint8Array(await readFile(f)))); } catch { throw new ApiError('This is not a .zip or .vsix file.'); } }
			let files; try { files = extensionFiles(all); } catch (e) { throw new ApiError(`${path}: ${e.message}.`); }
			return run('addExtension', { files });
		},
	},
	setBoardFontFile: {
		description: 'setBoardFont for a .ttf file on this computer (needs --allow-read; only files inside that folder): file instead of data, everything else the same.',
		inputSchema: (({ data, remove, ...p }) => ({ type: 'object', properties: { file: { type: 'string', description: 'for example fonts/Roboto.ttf' }, ...p }, required: ['file'], additionalProperties: false }))(COMMANDS.setBoardFont.input.properties),
		async run({ file, ...a }) {
			if (typeof file !== 'string') throw new ApiError('setBoardFontFile: arguments.file is missing.');
			const f = await readable(file);
			if ((await stat(f)).size > 2e6) throw new ApiError('The file is bigger than 1.5 MB.');
			return run('setBoardFont', { name: basename(f).replace(/\.\w+$/, ''), ...a, data: (await readFile(f)).toString('base64') });
		},
	},
	saveDesign: {
		description: 'Save the design as JSON in the allowed folder (needs --allow-write).',
		inputSchema: { type: 'object', properties: { path: { type: 'string', description: 'file name, for example motor.design.json' } }, required: ['path'], additionalProperties: false },
		async run(a) {
			const f = inside(a.path);
			const d = await run('getDesign', {});
			await mkdir(dirname(f), { recursive: true });
			await writeFile(f, JSON.stringify(d, null, 2) + '\n');
			return { saved: f };
		},
	},
	exportToFolder: {
		description: 'Export a project into a folder under the allowed folder (needs --allow-write). ui_user.c (the user\'s own code) is never written over with the empty one: when it is there, it is kept and reported. Code that is in the design (writeCode) is written; a different file that was there stays as ui_user.c.old. Other files are written new.',
		inputSchema: { type: 'object', properties: { target: { type: 'string' }, folder: { type: 'string' } }, required: ['target', 'folder'], additionalProperties: false },
		async run(a) {
			const root = inside(a.folder);
			const r = await run('exportCode', { target: a.target });
			const written = [], kept = [], old = [], own = Object.keys((await run('getDesign', {})).code?.files || {});
			for (const [p, text] of Object.entries(r.files)) {
				const f = inside(join(a.folder, p));
				if ((/(^|\/)ui\d*_user\.c$/.test(p) || own.includes(basename(p))) && await exists(f)) {
					const was = await readFile(f, 'utf8'); if (was === text) continue;
					if (!own.includes(basename(p))) { kept.push(p); continue; }
					await writeFile(f + '.old', was); old.push(p + '.old');
				}
				await mkdir(dirname(f), { recursive: true });
				await writeFile(f, typeof text === 'string' ? text : Buffer.from(text.base64, 'base64'));
				written.push(p);
			}
			return { folder: root, written, keptYourFile: kept, ...(old.length ? { theOneBefore: old } : {}), estimate: r.estimate };
		},
	},
};

/* ------------------------------------------------ MCP over stdio */
const tools = () => [...api.list(), ...Object.entries(EXTRA).map(([name, t]) => ({ name, description: t.description, inputSchema: t.inputSchema }))];
const INSTRUCTIONS = 'zerolag-ui Studio designs UIs for small screens (ESP32, STM32, Raspberry Pi, Arduino Uno OLED) and writes their C code. ' +
	'Start with getDesign or newDesign (listBoards for boards), listWidgetTypes for the widgets of that board, then addWidget / setProps / move / resize. ' +
	'Positions are pixels on the board screen. Check the result with renderPreview (a PNG, the real pixels) and fix overlaps. exportCode gives the C files. ' +
	'Icons: listIcons has the built-in ones; for another one use addIcon with a React Icons name (LuHouse) or findIcons, or draw one with drawIcon. Pictures: addImage / addImageFile (photos, logos, GIF animations), editImage, convertImage (C arrays for TFT_eSPI, Adafruit GFX, U8g2, LVGL), listImageTools for the effects. Fonts: findFonts and addFont for Google Fonts. After setBoard use bringInside when widgets are outside the screen. ' +
	'Making it move and react: setActions (events without code), setAnimations, setVariables, setLanguages; playSteps tries it. setSpacing: padding, margins. Two displays on one board: addDisplay, openDisplay. ' +
	'Every change is one undo step.';

/* own fonts and icons are 200 KB of base64 that says nothing to an AI (saveDesign writes them) */
function noPictures(d) {
	if (d.displays) d = { ...d, displays: d.displays.map(noPictures) };
	const a = d.assets;
	if (!a?.fonts?.length && !a?.icons?.length && !a?.images?.length && !a?.ttf?.length) return d;
	const cut = ({ sizes, px, frames, data, ...x }) => (frames ? { ...x, frames: frames.length } : x);
	return { ...d, assets: { fonts: (a.fonts || []).map(cut), icons: (a.icons || []).map(cut), images: (a.images || []).map(cut), ...(a.ttf ? { ttf: a.ttf.map(cut) } : {}), note: 'pictures left out here; saveDesign writes the whole file' } };
}

async function handle(m) {
	switch (m.method) {
	case 'initialize':
		return { protocolVersion: m.params?.protocolVersion || '2025-06-18', capabilities: { tools: { listChanged: false } },
			serverInfo: { name: 'zerolag-ui-studio', version: STUDIO_VERSION }, instructions: INSTRUCTIONS };
	case 'ping': return {};
	case 'tools/list': return { tools: tools() };
	case 'tools/call': {
		const { name, arguments: args = {} } = m.params || {};
		try {
			let r = EXTRA[name] ? await EXTRA[name].run(args) : await run(name, args);
			if (name === 'getDesign') r = noPictures(r);
			if (r && r.mimeType === 'image/png') return { content: [{ type: 'image', data: r.image, mimeType: 'image/png' }, { type: 'text', text: r.events ? JSON.stringify({ screen: r.screen, events: r.events, values: r.values, variables: r.variables }) : r.flashBytes ? JSON.stringify({ ...r, image: undefined, mimeType: undefined }) : `screen "${r.screen}", ${r.w} x ${r.h} pixels` }, ...(r.pictures || []).flatMap((q) => [{ type: 'text', text: `picture "${q.name}", ${q.w} x ${q.h}` }, { type: 'image', data: q.png, mimeType: 'image/png' }])] };
			return { content: [{ type: 'text', text: JSON.stringify(r ?? null, null, 1) }] };
		} catch (e) {
			if (!(e instanceof ApiError)) log('error in', name, e.stack || e);
			return { content: [{ type: 'text', text: e.message }], isError: true };
		}
	}
	default: {
		const err = new Error('Method not found: ' + m.method);
		err.code = -32601;
		throw err;
	}
	}
}

const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
const rl = createInterface({ input: process.stdin });
rl.on('line', async (line) => {
	if (!line.trim()) return;
	let m;
	try { m = JSON.parse(line); } catch { return out({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
	if (m.id === undefined) return;   /* notifications (initialized, cancelled) need no answer */
	try { out({ jsonrpc: '2.0', id: m.id, result: await handle(m) }); }
	catch (e) { out({ jsonrpc: '2.0', id: m.id, error: { code: e.code || -32603, message: e.message } }); }
});
rl.on('close', () => process.exit(0));
log(`ready (Studio ${STUDIO_VERSION}${writeRoot ? ', may write in ' + writeRoot : ', writes no files'})`);
