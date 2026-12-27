// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// Tests every Command API command (editor/js/api/commands.js), its undo, its
// error messages, and the MCP server (tools/mcp/server.mjs) over stdio, with
// the live link to a Studio tab (a stand-in tab over WebSocket).
// Run: node tests/api.test.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { randomBytes } from 'node:crypto';
import { createHeadlessStudio } from '../editor/js/api/headless.js';
import { StudioAPI, COMMANDS } from '../editor/js/api/commands.js';
import { ZEROLAG_UI_REF } from '../editor/plugins/exporters/plugin.js';

const root = new URL('..', import.meta.url).pathname;
const core = await createHeadlessStudio();
const api = new StudioAPI(core);
const call = (n, a) => api.call(n, a);
const tried = new Set();
const T = async (n, a) => { tried.add(n); return call(n, a); };
const bad = async (n, a, re) => { tried.add(n); await assert.rejects(() => call(n, a), re); };
const design = () => core.model.design;

/* exporters are pinned to the zerolag-ui the tests use */
const sub = readFileSync(join(root, '.git/modules/third_party/zerolag-ui/HEAD'), 'utf8').trim();
assert.equal(ZEROLAG_UI_REF, sub, 'ZEROLAG_UI_REF in editor/plugins/exporters/plugin.js = the submodule commit');

await bad('getDesign', {}, /No design is open/);
const boards = await T('listBoards', {});
assert.ok(boards.find((b) => b.id === 'uno-ssd1306-128x64').lite);
await bad('newDesign', { board: 'nope' }, /No board "nope"\. Boards: /);
await T('newDesign', { name: 'Fan', board: 'esp32-ili9341-240x320' });
assert.equal(design().display.w, 240);
const types = await T('listWidgetTypes', {});
assert.equal(types.widgets.length, 76);
assert.equal((await T('listWidgetTypes', { toolkit: 'zerolag-ui-lite' })).widgets.length, 51);

/* schema errors say what to fix */
await bad('addWidget', { type: 'slider', x: 1 }, /arguments\.y is missing/);
await bad('addWidget', { type: 'slider', x: 1, y: 2, colour: 1 }, /arguments\.colour is not a known field/);
await bad('addWidget', { type: 'slider', x: '1', y: 2 }, /arguments\.x must be number/);
await bad('addWidget', { type: 'slidr', x: 1, y: 2 }, /not in zerolag-ui.*listWidgetTypes/);
await bad('addWidget', { type: 'slider', x: 1, y: 2, props: { value: 'x' } }, /slider\.value must be a number/);
await bad('addWidget', { type: 'slider', x: 1, y: 2, props: { colour: 1 } }, /has no setting "colour"\. Its settings: min, max, value/);
await bad('addWidget', { type: 'button', x: 1, y: 2, props: { kind: 'big' } }, /must be one of: filled, outline/);
await bad('nope', {}, /No command "nope"/);

/* icons by name, languages with no setting */
const icons = await T('listIcons', {});
assert.ok(icons.groups.industry.includes('pump') && icons.own.length === 0);
await bad('addWidget', { type: 'icon', x: 0, y: 0, props: { symbol: 'pmup' } }, /No icon "pmup"\. Use listIcons/);
await bad('setFonts', { app: 'poppins' }, /No own font "poppins"/);
const hi = await call('addWidget', { type: 'button', x: 8, y: 8, w: 160, props: { text: ':save: सहेजें' } });
const fonts = await T('setFonts', { oneSize: true });
assert.deepEqual(fonts.languages, ['Hindi, Marathi, Nepali']);
const gen = (await call('exportCode', { target: 'c' })).files['ui_gen.c'];
assert.match(gen, /zl_ui_font_add\(&zl_ui_font_deva_14\);/);
assert.match(gen, /ZL_UI_ICON_SAVE " /);
assert.ok((await call('renderPreview', {})).image.length > 500, 'the engine with Hindi draws it');
await call('undo', {});
await call('deleteWidget', { ids: [hi.id] });

const a = await T('addWidget', { type: 'arc', x: 56, y: 60, props: { value: 30 } });
assert.equal(a.id, 'arc_1');
const s = await T('addWidget', { type: 'slider', x: 16, y: 250, w: 208, id: 'power' });
assert.equal(s.id, 'power');
await bad('addWidget', { type: 'slider', x: 0, y: 0, id: 'power' }, /already used/);
assert.match((await T('addWidget', { type: 'label', x: 200, y: 300, w: 100 })).warning, /outside/);
assert.equal((await T('listWidgets', {})).length, 3);
await T('setProps', { id: 'power', props: { value: 75, max: 200 } });
assert.equal(design().screens[0].widgets[1].props.value, 75);
await T('move', { id: 'power', x: 20, y: 240 });
await T('resize', { id: 'power', w: 200, h: 30 });
await T('setState', { id: 'power', disabled: true });
await T('renameWidget', { id: 'arc_1', newId: 'speed' });
await bad('renameWidget', { id: 'speed', newId: '9x' }, /must match/);
await T('reorder', { id: 'speed', index: 2 });
assert.equal(design().screens[0].widgets[2].id, 'speed');
const label = design().screens[0].widgets.find((w) => w.type === 'label').id;
await T('deleteWidget', { ids: [label] });
assert.equal((await T('listWidgets', {})).length, 2);

/* undo / redo: one step per command */
await T('undo', {});
assert.equal(design().screens[0].widgets.length, 3);
await T('redo', {});
assert.equal(design().screens[0].widgets.length, 2);
await T('undo', {}); await T('undo', {});                  /* reorder, then the delete undone */
assert.equal(design().screens[0].widgets.at(-1).type, 'label');
await T('redo', {}); await T('redo', {});

/* screens */
const sc = await T('addScreen', { name: 'Settings' });
assert.equal((await T('listScreens', {})).current, sc.id);
await T('addWidget', { type: 'button', x: 16, y: 280, id: 'back', props: { text: 'Back' } });
assert.equal(design().screens[1].widgets[0].id, 'back');
await T('renameScreen', { screen: sc.id, name: 'Setup', id: 'setup' });
await T('openScreen', { screen: 'main' });
await bad('openScreen', { screen: 'zz' }, /No screen "zz"\. Screens: main, setup/);
await T('addScreen', { id: 'extra' });
await T('deleteScreen', { screen: 'extra' });
assert.equal(design().screens.length, 2);

/* design level */
await T('setTheme', { theme: 'ocean' });
await bad('setTheme', { theme: 'pink' }, /No theme "pink".*Themes: light, dark/);
await T('renameDesign', { name: 'Fan panel' });
await bad('setScreenSize', { w: 100, h: 100 }, /fixed screen/);
await T('setBoard', { board: 'custom' });
await T('setScreenSize', { w: 320, h: 240 });
assert.equal(design().display.w, 320);
await T('setBoard', { board: 'esp32-ili9341-240x320' });

/* code */
const targets = await T('listExportTargets', {});
assert.deepEqual(targets.map((t) => t.id), ['plain-c', 'arduino', 'arduino-lite', 'esp-idf', 'stm32', 'linux-fb']);
const ex = await T('exportCode', { target: 'esp-idf' });
assert.ok(ex.files['main/ui_gen.c'].includes('ui_speed = o;') && ex.files['main/ui_user.c'].includes('void ui_on_power('));
assert.ok(ex.files['THIRD_PARTY_NOTICES.md'].includes('puts no license condition'));
assert.equal(Object.keys((await T('exportCode', { files: ['ui_gen.h'] })).files).join(), 'ui_gen.h');
await bad('exportCode', { target: 'arduino-lite' }, /for zerolag-ui lite/);
await bad('exportCode', { target: 'zz' }, /listExportTargets/);
const est = await T('estimate', {});
assert.ok(est.flash > 100000 && est.ram > 8000, 'estimate');
const png = await T('renderPreview', {});
assert.equal(Buffer.from(png.image, 'base64').subarray(1, 4).toString(), 'PNG');
const d0 = await T('getDesign', {});

/* lite board: widgets of the full edition are refused with a way out */
await T('setBoard', { board: 'uno-ssd1306-128x64' });
await bad('addWidget', { type: 'arc', x: 0, y: 0 }, /not in zerolag-ui lite.*setBoard.*32-bit board/);
assert.equal((await T('addWidget', { type: 'toggle', x: 2, y: 2 })).note.includes('size themselves'), true);
assert.equal(Buffer.from((await T('renderPreview', { scale: 3 })).image, 'base64').readUInt32BE(16), 384);
await T('loadDesign', { design: d0 });
assert.equal(design().meta.name, 'Fan panel');
await bad('loadDesign', { design: { format: 'x' } }, /not a zerolag-ui Studio design/);

for (const n of Object.keys(COMMANDS)) assert.ok(tried.has(n), 'no test for command ' + n);
console.log(`ok Command API: all ${Object.keys(COMMANDS).length} commands, undo / redo, error messages`);

/* ------------------------------------------------ MCP server over stdio */
const dir = mkdtempSync(join(tmpdir(), 'zls-mcp-'));
const srv = spawn('node', [join(root, 'tools/mcp/server.mjs'), '--allow-write', dir], { stdio: ['pipe', 'pipe', 'pipe'] });
let buf = '', id = 0;
const waits = new Map();
srv.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); waits.get(m.id)?.(m); } });
const rpc = (method, params) => new Promise((res) => { const k = ++id; waits.set(k, res); srv.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: k, method, params }) + '\n'); });
const tool = async (name, args) => (await rpc('tools/call', { name, arguments: args })).result;
const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
assert.equal(init.result.serverInfo.name, 'zerolag-ui-studio');
srv.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
const list = (await rpc('tools/list', {})).result.tools;
for (const n of ['listWidgetTypes', 'listBoards', 'getDesign', 'renderPreview', 'addWidget', 'exportCode', 'liveLink', 'exportToFolder', 'saveDesign']) assert.ok(list.find((t) => t.name === n), 'tool ' + n);
assert.ok(list.every((t) => t.description && t.inputSchema?.type === 'object'));
assert.equal((await rpc('nope', {})).error.code, -32601);
assert.equal((await tool('addWidget', { type: 'gauge', x: 60, y: 60 })).content[0].text.includes('gauge_1'), true);
const e1 = await tool('addWidget', { type: 'gauge' });
assert.ok(e1.isError && /arguments\.x is missing/.test(e1.content[0].text));
const img = await tool('renderPreview', {});
assert.equal(img.content[0].type, 'image');
assert.equal(img.content[0].mimeType, 'image/png');
/* export to a folder: ui_user.c is never written over */
const r1 = JSON.parse((await tool('exportToFolder', { target: 'plain-c', folder: 'proj' })).content[0].text);
assert.ok(r1.written.includes('ui_user.c'));
writeFileSync(join(dir, 'proj/ui_user.c'), '/* my own code */\n');
const r2 = JSON.parse((await tool('exportToFolder', { target: 'plain-c', folder: 'proj' })).content[0].text);
assert.deepEqual(r2.keptYourFile, ['ui_user.c']);
assert.equal(readFileSync(join(dir, 'proj/ui_user.c'), 'utf8'), '/* my own code */\n');
assert.ok((await tool('exportToFolder', { target: 'plain-c', folder: '../escape' })).isError);
assert.ok(!existsSync(join(dir, '..', 'escape')));
await tool('saveDesign', { path: 'fan.design.json' });
assert.equal(JSON.parse(readFileSync(join(dir, 'fan.design.json'), 'utf8')).format, 'zerolag-ui-studio');
console.log('ok MCP server: initialize, tools/list, tools/call, image result, errors, export to folder keeps ui_user.c');

/* ------------------------------------------------ live link (a stand-in Studio tab) */
const port = 18787 + Math.floor(Math.random() * 1000);
const st = JSON.parse((await tool('liveLink', { action: 'start', port })).content[0].text);
assert.ok(st.listening && /^\d{6}$/.test(st.code) && !st.linked);
function tab(origin, code) {
	return new Promise((res, rej) => {
		const req = request({ host: '127.0.0.1', port, headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Key': randomBytes(16).toString('base64'), 'Sec-WebSocket-Version': '13', ...(origin ? { Origin: origin } : {}) } });
		req.on('response', (r) => res({ status: r.statusCode }));
		req.on('upgrade', (r, sock) => {
			const sendT = (t) => { const p = Buffer.from(t), m = randomBytes(4), h = p.length < 126 ? Buffer.from([0x81, 0x80 | p.length]) : Buffer.from([0x81, 0x80 | 126, p.length >> 8, p.length & 255]); const x = Buffer.from(p); for (let i = 0; i < x.length; i++) x[i] ^= m[i & 3]; sock.write(Buffer.concat([h, m, x])); };
			let b = Buffer.alloc(0);
			const t = { status: 101, sock, send: sendT, onMsg: null };
			sock.on('data', (d) => { b = Buffer.concat([b, d]); for (;;) { if (b.length < 2) return; let len = b[1] & 127, o = 2; if (len === 126) { len = b.readUInt16BE(2); o = 4; } else if (len === 127) { len = Number(b.readBigUInt64BE(2)); o = 10; } if (b.length < o + len) return; const msg = b.subarray(o, o + len).toString(); b = b.subarray(o + len); t.onMsg?.(JSON.parse(msg)); } });
			sendT(JSON.stringify({ hello: 'zerolag-ui-studio', code }));
			t.onMsg = (m) => { t.hello = m; t.onMsg = null; res(t); };
		});
		req.on('error', rej);
		req.end();
	});
}
assert.equal((await tab('https://evil.example', st.code)).status, 403, 'other web sites are refused');
assert.equal((await tab(null, st.code)).status, 403, 'no origin is refused');
assert.equal((await tab('https://araham7.github.io', '000000')).hello.ok, false, 'wrong code is refused');
const t = await tab('https://araham7.github.io', st.code);
assert.equal(t.hello.ok, true);
assert.equal(JSON.parse((await tool('liveLink', { action: 'status' })).content[0].text).linked, true);
/* commands now run in the tab: the stand-in tab answers with its own Studio API */
const tabApi = new StudioAPI(await createHeadlessStudio({ preview: false }));
await tabApi.call('newDesign', { board: 'rp2040-st7789-240x240', name: 'In the tab' });
t.onMsg = async (m) => { let r; try { r = { id: m.id, result: await tabApi.call(m.name, m.args) }; } catch (e) { r = { id: m.id, error: e.message }; } t.send(JSON.stringify(r)); };
await tool('addWidget', { type: 'knob', x: 80, y: 80 });
assert.equal(tabApi.core.model.design.screens[0].widgets[0].type, 'knob', 'the command ran in the tab');
assert.equal(JSON.parse((await tool('getDesign', {})).content[0].text).meta.name, 'In the tab');
const e2 = await tool('addWidget', { type: 'knob' });
assert.ok(e2.isError && /arguments\.x is missing/.test(e2.content[0].text), 'errors come back from the tab');
t.sock.end();
await new Promise((r) => setTimeout(r, 200));
assert.equal(JSON.parse((await tool('liveLink', { action: 'status' })).content[0].text).linked, false);
srv.stdin.end();
await new Promise((r) => srv.on('close', r));
console.log('ok live link: only Studio\'s own address with the right code; commands and errors go through the tab');

/* the browser's own live link module (editor/js/api/live.js), with Node's WebSocket sending Studio's address */
{
	const { LiveLink } = await import('../editor/js/api/live.js');
	const NativeWS = globalThis.WebSocket;
	globalThis.WebSocket = class extends NativeWS { constructor(u) { super(u, { headers: { Origin: 'https://araham7.github.io' } }); } };
	const port2 = port + 1;
	const s2 = spawn('node', [join(root, 'tools/mcp/server.mjs'), '--live', String(port2)], { stdio: ['pipe', 'pipe', 'pipe'] });
	const code = await new Promise((r) => s2.stderr.on('data', (d) => { const m = /code (\d{6})/.exec(String(d)); if (m) r(m[1]); }));
	const tabCore = await createHeadlessStudio({ preview: false });
	await new StudioAPI(tabCore).call('newDesign', { board: 'custom' });
	const link = new LiveLink(tabCore);
	await assert.rejects(() => link.connect(port2, '111111'), /refused the code/);
	await link.connect(port2, code);
	const out2 = new Promise((r) => s2.stdout.once('data', (d) => r(JSON.parse(String(d)))));
	s2.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'addWidget', arguments: { type: 'led', x: 5, y: 5 } } }) + '\n');
	assert.match((await out2).result.content[0].text, /led_1/);
	assert.equal(tabCore.model.design.screens[0].widgets[0].id, 'led_1');
	assert.equal(tabCore.cmds.state().canUndo, true, 'the AI change is an undo step in the tab');
	link.close(); s2.kill();
	globalThis.WebSocket = NativeWS;
	console.log('ok editor live link module: connects with the code, runs the AI command in the tab, undo works');
}
