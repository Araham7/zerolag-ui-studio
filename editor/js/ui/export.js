/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Export dialog: pick a target, see every file and the flash / RAM estimate,
 * then download the project as a .zip, download only ui_gen.c / ui_gen.h
 * (an update that keeps your ui_user.c), or write into a folder on this
 * computer (Chrome / Edge), where ui_user.c is never written over.
 * Also the AI live link dialog. */
import { codeFiles } from '../core/code.js';
import { generate } from '../gen/generate.js';
import { makeZip } from '../gen/zip.js';
import { LiveLink } from '../api/live.js';
import { DRAW } from '../image/draw.js';
import { deflate } from '../image/codecs.js';
import { buildScene } from '../render/scene.js';
import { engineDraw, loadEngine, ENGINES } from '../render/wasm.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const kb = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : b >= 10240 ? Math.round(b / 1024) + ' KB' : (b / 1024).toFixed(1) + ' KB');
const isUser = (p) => /(^|\/)ui\d*_user\.c$/.test(p);
/* is it a file that was written in Studio's code window? */
const isOwn = (p, d) => Object.hasOwn(codeFiles(d), p.split('/').pop());
const isGen = (p) => /(^|\/)ui_gen\.[ch]$/.test(p);

let css = false;
function addCss() {
	if (css) return;
	css = true;
	const l = document.createElement('link');
	l.rel = 'stylesheet'; l.href = new URL('../../css/export.css', import.meta.url).href;
	document.head.append(l);
}

function download(name, bytes, type = 'application/zip') {
	const a = document.createElement('a');
	a.href = URL.createObjectURL(new Blob([bytes], { type }));
	a.download = name;
	document.body.append(a);
	a.click();
	setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}

/* a file with your code: Studio's empty one never goes over it; one that you wrote in Studio does, and the old one stays as .old */
async function writeFolder(dir, files, design) {
	const written = [], kept = [], old = [];
	for (const [path, text] of Object.entries(files)) {
		const parts = path.split('/');
		let d = dir;
		for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: true });
		const name = parts.at(-1);
		if (isUser(path) || isOwn(path, design)) {
			let was;
			try { was = await (await (await d.getFileHandle(name)).getFile()).text(); } catch { /* not there yet */ }
			if (was === text) continue;
			if (was !== undefined && !isOwn(path, design)) { kept.push(path); continue; }
			if (was !== undefined) { const o = await (await d.getFileHandle(name + '.old', { create: true })).createWritable(); await o.write(was); await o.close(); old.push(path + '.old'); }
		}
		const w = await (await d.getFileHandle(name, { create: true })).createWritable();
		await w.write(text);
		await w.close();
		written.push(path);
	}
	return { written, kept, old };
}

function meter(est, board) {
	if (!est?.flash) return '';
	const row = (l, v, cap) => {
		const pct = cap ? Math.min(100, (v / cap) * 100) : 0;
		return `<div class="row"><span>${l}</span><div class="bar"><i class="${cap && v > cap ? 'over' : ''}" style="width:${cap ? pct.toFixed(1) : 0}%"></i></div><span>${kb(v)}${cap ? ' of ' + kb(cap) : ''}</span></div>`;
	};
	const fl = board?.flash ? board.flash * 1024 : 0, ram = board?.ram ? board.ram * 1024 : 0;
	return `<div class="ex-meter">${row('Flash', est.flash, fl)}${row('RAM', est.ram, ram)}
		<p class="hint">Estimate for this design on ${esc(est.arch)}, from sizes measured widget by widget with the real compiler${est.pool ? `; RAM includes the ${kb(est.pool)} object pool` : ''}. Your own code and the board's drivers add to it.</p></div>`;
}

export async function exportDialog(app) {
	addCss();
	const d = app.model.root, reg = app.reg, tk = reg.toolkits.get(d.toolkit);
	const targets = [...reg.exporters.values()].filter((e) => !e.editions || e.editions.includes(tk.edition));
	const pick = localStorage.getItem('zls.exportTarget');
	let target = targets.find((t) => t.id === pick)?.id || targets.find((t) => t.id === (tk.mono ? 'arduino-lite' : d.board.startsWith('esp32') ? 'esp-idf' : d.board.startsWith('stm32') ? 'stm32' : /rpi|linux/.test(d.board) ? 'linux-fb' : 'arduino'))?.id || targets[0].id;
	let res = null, open = '';
	const dlg = document.getElementById('dlg');
	dlg.classList.add('wide');
	const p = app.dialog('Export code', `
		<div class="f"><span>Target</span><select name="target" id="ex-target">${targets.map((t) => `<option value="${t.id}"${t.id === target ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>
		<p class="hint" id="ex-desc"></p>
		<div id="ex-meter"></div>
		<div class="ex-grid"><div class="ex-files" id="ex-files"></div><pre class="ex-code" id="ex-code"></pre></div>
		<p class="hint">Code that Studio makes from your design is yours, with no license condition. <b>ui_user.c</b> is your file: <b>Update</b> and <b>Export to folder</b> never write over it.</p>`,
	[['cancel', 'Close'], ['folder', 'Export to folder…'], ['update', 'Update (ui_gen only)'], ['zip', 'Download project .zip', 'primary']]);
	const $ = (id) => document.getElementById(id);
	const show = () => {
		try { res = generate(app.model.root, reg, target); }
		catch (e) { $('ex-desc').textContent = e.message; $('ex-files').innerHTML = ''; $('ex-code').textContent = ''; res = null; return; }
		const t = reg.exporters.get(target);
		$('ex-desc').textContent = t.description;
		$('ex-meter').innerHTML = meter(res.ir.estimate, reg.boards.get(d.board));
		const paths = Object.keys(res.files);
		if (!paths.includes(open)) open = res.main && paths.includes(res.main) ? paths.find(isGen) || res.main : paths[0];
		$('ex-files').innerHTML = paths.map((f) => `<button type="button" data-f="${esc(f)}" class="${f === open ? 'on' : ''}"><span>${esc(f)}${isUser(f) || isOwn(f, d) ? '<span class="ex-tag">yours</span>' : ''}</span><small>${kb(typeof res.files[f] === 'string' ? new TextEncoder().encode(res.files[f]).length : res.files[f].length)}</small></button>`).join('');
		$('ex-code').textContent = typeof res.files[open] === 'string' ? res.files[open] : 'Copy this file to the SD card of the board.';
	};
	$('ex-target').onchange = (e) => { target = e.target.value; localStorage.setItem('zls.exportTarget', target); show(); };
	$('ex-files').onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b) return; open = b.dataset.f; show(); };
	show();
	const r = await p;
	dlg.classList.remove('wide');
	if (!res || r.button === 'cancel') return;
	const base = (d.meta.name || 'my_ui').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'my_ui';
	try {
		if (r.button === 'zip') { download(`${base}-${target}.zip`, makeZip(res.files)); app.toast(`Downloaded ${base}-${target}.zip (${Object.keys(res.files).length} files)`); }
		if (r.button === 'update') {
			const up = Object.fromEntries(Object.entries(res.files).filter(([f]) => isGen(f) || isOwn(f, d)));
			download(`${base}-${target}-update.zip`, makeZip(up));
			app.toast(Object.keys(codeFiles(d)).length ? 'Downloaded ui_gen.c, ui_gen.h and the files of your code window: put them over the old ones' : 'Downloaded ui_gen.c and ui_gen.h: put them over the old ones, keep your ui_user.c');
		}
		if (r.button === 'folder' && !window.showDirectoryPicker) {   /* only Chrome and Edge on a computer let a web page write into a folder */
			download(`${base}-${target}.zip`, makeZip(res.files));
			await app.dialog('Put it into your folder', '<p>This browser does not let a web page write into a folder, so the project came as a <b>.zip</b>. Unpack it over your project.</p><p>Already changed <b>ui_user.c</b>? Then use <b>Update (ui_gen only)</b> next time: it has only the files Studio writes.</p>', [['cancel', 'OK', 'primary']]);
		} else if (r.button === 'folder') {
			const dir = await window.showDirectoryPicker({ id: 'zls-export', mode: 'readwrite' });
			const w = await writeFolder(dir, res.files, d);
			app.toast(`Wrote ${w.written.length} files${w.kept.length ? '; kept your ' + w.kept.join(', ') : ''}${w.old.length ? '; the one before: ' + w.old.join(', ') : ''}`);
		}
	} catch (e) { if (e.name !== 'AbortError') app.toast('Export failed: ' + e.message, true); }
}

/* --------------------------------------------- AI live link */
let link = null;
export function studioCore(app) {
	const x = app.wasmRenderer?.x;
	return {
		get model() { return app.model; }, get cmds() { return app.cmds; }, get reg() { return app.reg; }, get bus() { return app.bus; },
		get state() { return app.state; },
		load: (d) => app.load(d),
		/* the canvas keeps its own copy of the picture, so drawing here does not disturb it */
		render: x ? async (scene, design, plan) => {
			if (plan.level > app.wasmRenderer.level) await app.wasmRenderer.grow(plan.level);
			return engineDraw(app.wasmRenderer.x, scene, design, plan);
		} : null,
		engine: x ? (level) => loadEngine(new URL(`../../wasm/${ENGINES[level]}.wasm`, import.meta.url)) : null,
		deflate,
		scene: buildScene,
		draw: DRAW,
	};
}

export async function liveDialog(app) {
	addCss();
	if (link?.linked) {
		const r = await app.dialog('AI live link', `<p>This tab is linked to the zerolag-ui Studio MCP server. ${link.count} commands ran here. Every change is one undo step.</p>`, [['cancel', 'Close'], ['stop', 'Unlink', 'danger']]);
		if (r.button === 'stop') { link.close(); app.toast('AI live link stopped'); }
		return;
	}
	const r = await app.dialog('AI live link', `
		<p>Let an AI tool (Claude or any MCP client) change this design while you watch. Run the MCP server on this computer (<code>node tools/mcp/server.mjs --live</code>, or ask the AI to start the link), then type the port and the 6-digit code it shows.</p>
		<div class="f"><span>Port</span><input type="number" name="port" value="${esc(localStorage.getItem('zls.livePort') || '8787')}" min="1024" max="65535" required></div>
		<div class="f"><span>Code</span><input type="text" name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required placeholder="123456"></div>
		<p class="hint">The link goes only to 127.0.0.1 (this computer). Nothing is sent anywhere else and no API key is asked for. Undo takes back any change the AI makes.</p>`,
	[['cancel', 'Cancel'], ['ok', 'Link', 'primary']]);
	if (r.button !== 'ok') return;
	localStorage.setItem('zls.livePort', r.data.port);
	link = link || new LiveLink(studioCore(app), (on) => app.toast(on ? 'AI live link on: the AI can change this design' : 'AI live link closed', !on));
	try { await link.connect(Number(r.data.port), r.data.code); }
	catch (e) { app.toast(e.message, true); }
}
