/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Fonts, languages and icons in the editor:
 * - the icon picker (zerolag-ui's icons and the design's own),
 * - own fonts: a Google Font by its name, or a font file,
 * - own icons: an SVG you paste or open, or one found by name on Iconify.
 * Studio (image/draw.js) draws the letters and icons once at the sizes zerolag-ui uses;
 * the design keeps those pictures (core/text.js), so the preview, the exported
 * code and the board have the same pixels, and the board needs no font code.
 * Only the font name or search word you type goes to Google Fonts / Iconify. */

import { ICONS, LITE8, LITE16 } from '../core/icon-names.js';
import { SCRIPTS, FONTS_DEFAULT, fontPlan, iconChar } from '../core/text.js';
import { updateDesign } from '../core/commands.js';
import { buildScene } from '../render/scene.js';
import { engineDraw } from '../render/wasm.js';
import { assetsOf } from '../core/online.js';
import { DRAW } from '../image/draw.js';
import * as online from '../core/online.js';
import { icon } from './icons.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const GROUPS = { nav: 'Navigation', action: 'Actions', status: 'Status', files: 'Files, people, time', media: 'Media', device: 'Devices and connections', house: 'House', weather: 'Weather and nature', industry: 'Machines and measuring', life: 'Transport and daily life' };

/* ------------------------------------------------------- pictures of icons */

let cache = { key: '', map: null };
/* name -> canvas with the icon as alpha, drawn by zerolag-ui itself */
function iconPictures(app, set) {
	const d = app.model.design, x = app.wasmRenderer?.x, out = new Map();
	if (!x) return out;
	if (cache.key === set && cache.a === d.assets) return cache.map;
	const cut = (img, i, cx, cy, s, bg) => {
		const c = document.createElement('canvas');
		c.width = c.height = s;
		const g = c.getContext('2d'), o = g.createImageData(s, s);
		for (let y = 0; y < s; y++) for (let q = 0; q < s; q++) {
			const v = img.rgba[((cy + y) * img.w + cx + q) * 4], a = bg ? Math.max(0, Math.min(255, Math.round(((bg - v) * 255) / (bg - 0x22)))) : v ? 255 : 0;
			o.data[(y * s + q) * 4 + 3] = a;
		}
		g.putImageData(o, 0, 0);
		return c;
	};
	if (set) {
		const lite = app.reg.toolkits.get('zerolag-ui-lite'), names = [...(set === 'lite8' ? LITE8 : LITE16), ...assetsOf(d).icons.map((i) => i.id)], s = set === 'lite8' ? 8 : 16, per = (128 / s) * (64 / s);
		for (let k = 0; k < names.length; k += per) {
			const part = names.slice(k, k + per), at = (i) => [(i % (128 / s)) * s, Math.floor(i / (128 / s)) * s];
			const fd = { display: { w: 128, h: 64, color: 'mono' }, screens: [], assets: d.assets };
			const scr = { widgets: part.map((n, i) => ({ type: 'icon', x: at(i)[0], y: at(i)[1], w: s, h: s, props: { symbol: n, px: String(s) } })) };
			const img = engineDraw(x, buildScene(fd, scr, lite, lite.themes[0]));
			if (img) part.forEach((n, i) => out.set(n, cut(img, i, ...at(i), s, 0)));
		}
	} else {
		const full = app.reg.toolkits.get('zerolag-ui'), mono = full.themes.find((t) => t.key === 'mono');
		const names = [...ICONS.map(([n]) => n), ...assetsOf(d).icons.map((i) => i.id)];
		for (let k = 0; k < names.length; k += 200) {
			const part = names.slice(k, k + 200), at = (i) => [(i % 20) * 24, Math.floor(i / 20) * 28];
			const fd = { display: { w: 480, h: 280, color: 'xrgb8888' }, screens: [], assets: d.assets };
			const scr = { widgets: part.map((n, i) => ({ type: 'icon', x: at(i)[0], y: at(i)[1], w: 24, h: 24, props: { symbol: n } })) };
			const img = engineDraw(x, buildScene(fd, scr, full, mono), fd, fontPlan(fd, full, scr));
			if (img) part.forEach((n, i) => out.set(n, cut(img, i, ...at(i), 24, 0xf4)));
		}
	}
	cache = { key: set, a: d.assets, map: out };
	return out;
}

/* a canvas in the text colour */
export function iconPicture(app, name, set = '') {
	const src = iconPictures(app, set).get(name === 'settings' ? 'gear' : name);
	if (!src) return null;
	const c = document.createElement('canvas');
	c.width = src.width; c.height = src.height;
	const g = c.getContext('2d');
	g.drawImage(src, 0, 0);
	g.globalCompositeOperation = 'source-in';
	g.fillStyle = getComputedStyle(document.body).color;
	g.fillRect(0, 0, c.width, c.height);
	return c;
}

/* The icon picker. Resolves to a name, '' for "no icon", or null when closed. */
export async function pickIcon(app, { set = '', none = false, current = '' } = {}) {
	const d = app.model.design, own = assetsOf(d).icons.map((i) => i.id);
	const groups = set ? [...(own.length ? [['Your icons', own]] : []), ['zerolag-ui lite', set === 'lite8' ? LITE8 : LITE16]]
		: [...(own.length ? [['Your icons', own]] : []), ...Object.entries(GROUPS).map(([g, t]) => [t, ICONS.filter((i) => i[1] === g).map((i) => i[0])])];
	const dlg = document.getElementById('dlg');
	dlg.classList.add('wide');
	let got = null;
	const p = app.dialog('Pick an icon', `<input class="search" type="search" id="ip-q" placeholder="Search icons" aria-label="Search icons">
		<div class="ip" id="ip">${groups.map(([t, l]) => `<section><h3>${esc(t)}</h3><div class="ip-grid">${l.map((n) => `<button type="button" data-n="${n}" title="${n}"${n === current ? ' class="on"' : ''}><i></i><small>${n.replace(/_/g, ' ')}</small></button>`).join('')}</div></section>`).join('')}</div>
		${set ? '' : '<p class="hint">You can write an icon in any text too: <code>:save: Save</code></p>'}`,
	[['cancel', 'Cancel'], ...(none ? [['none', 'No icon']] : []), ['svg', 'Add your own (SVG)…']]);
	const box = document.getElementById('ip'), q = document.getElementById('ip-q');
	for (const b of box.querySelectorAll('button')) { const c = iconPicture(app, b.dataset.n, set); if (c) b.firstChild.replaceWith(c); }
	q.oninput = () => {
		const s = q.value.trim().toLowerCase().replace(/ /g, '_');
		for (const sec of box.children) { let n = 0; for (const b of sec.querySelectorAll('button')) { b.hidden = !b.dataset.n.includes(s); n += !b.hidden; } sec.hidden = !n; }
	};
	q.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); box.querySelector('section:not([hidden]) button:not([hidden])')?.click(); } };
	box.onclick = (e) => { const b = e.target.closest('[data-n]'); if (b) { got = b.dataset.n; dlg.close('pick'); } };
	const r = await p;
	dlg.classList.remove('wide');
	if (got !== null) return got;
	if (r.button === 'none') return '';
	if (r.button === 'svg') return addSvgIcon(app);
	return null;
}

/* ------------------------------------------------------------- own fonts */

const target = (app) => ({ get design() { return app.model.design; }, run: (c) => app.run(c), draw: DRAW });
const putFont = (app, ...a) => online.putFont(target(app), ...a), putIcon = (app, ...a) => online.putIcon(target(app), ...a);

/* -> the font's id in the design, or null */
export async function addGoogleFont(app, name, w) {
	try { return await online.addGoogleFont(target(app), name, w, (t) => app.toast('Downloading ' + t + '…')); }
	catch (e) { app.toast('Font not added: ' + e.message, true); return null; }
}
export const addOnlineIcon = (app, it, info) => online.addOnlineIcon(target(app), it, info);

const pickFile = (accept) => new Promise((res) => {
	const f = document.createElement('input');
	f.type = 'file'; f.accept = accept;
	f.onchange = () => res(f.files[0] || null);
	f.oncancel = () => res(null);
	f.click();
});

export async function fontFile(app) {
	const f = await pickFile('.ttf,.otf,.woff,.woff2');
	if (!f) return null;
	try { return await putFont(app, f.name.replace(/\.\w+$/, '').replace(/[-_]+/g, ' '), 'your font file ' + f.name + ': its own license applies', await f.arrayBuffer(), { source: 'file' }); }
	catch (e) { app.toast('Font not added: ' + e.message, true); return null; }
}

/* ------------------------------------------------------------- own icons */

/* returns the new icon's name, or null */
export async function addSvgIcon(app) {
	const r = await app.dialog('Your own icon', `
		<div class="f"><span>Name</span><input type="text" name="name" placeholder="my_logo" spellcheck="false"></div>
		<div class="f stack"><span>SVG code</span><textarea name="svg" rows="6" spellcheck="false" placeholder="&lt;svg ...&gt;...&lt;/svg&gt;"></textarea></div>
		<p class="hint">The icon takes the colour of its text, so a picture with several colours becomes one shape. A square drawing on an empty background works best.</p>`,
	[['cancel', 'Cancel'], ['file', 'Choose file'], ['ok', 'Add', 'primary']]);
	try {
		if (r.button === 'ok') return r.data.svg.trim() ? await putIcon(app, r.data.name || 'icon', 'your SVG', r.data.svg) : null;
		if (r.button === 'file') { const f = await pickFile('.svg,image/svg+xml'); return f ? await putIcon(app, r.data.name || f.name.replace(/\.svg$/i, ''), 'your file ' + f.name, await f.text()) : null; }
	} catch (e) { app.toast('Icon not added: ' + e.message, true); }
	return null;
}

/* ------------------------------------------------- the part in Properties */

export function fontsForm(app) {
	const d = app.model.design, tk = app.toolkit();
	const go = `<div class="row-btns"><button class="btn" type="button" data-go="icons">${icon('star')} Icons</button><button class="btn" type="button" data-go="fonts">${icon('font')} Fonts</button></div>`;
	if (tk.mono) return '<h3>Icons and fonts</h3>' + go;
	const A = assetsOf(d), f = { ...FONTS_DEFAULT, ...d.fonts }, plan = fontPlan(d, tk);
	const opt = (v, l, c) => `<option value="${esc(v)}"${v === c ? ' selected' : ''}>${esc(l)}</option>`;
	return `<h3>Icons, fonts, languages</h3>${go}
		<div class="f" style="margin-top:10px"><span>App font</span><select data-fo="app">${opt('', 'zerolag-ui (DejaVu Sans)', f.app)}${A.fonts.map((x) => opt(x.id, x.name, f.app)).join('')}</select></div>
		<p class="hint">${plan.scripts.length ? 'Languages in your texts: <b>' + plan.scripts.map((k) => esc(SCRIPTS[k].name)).join('; ') + '</b>. The export adds their fonts.' : 'Write Hindi, Urdu, Bangla or another language in any text: the fonts are added by themselves.'}</p>
		${plan.scripts.includes('arab') ? `<div class="f"><span>Urdu style</span><select data-fo="urdu">${opt('naskh', 'Naskh', f.urdu)}${opt('nastaliq', 'Nastaliq', f.urdu)}</select></div>` : ''}
		${plan.scripts.length ? `<div class="f"><span>One size only</span><input type="checkbox" data-fo="oneSize"${f.oneSize ? ' checked' : ''} title="Less flash: every text in these languages has the same size"></div>` : ''}`;
}

export function bindFonts(app, el) {
	const f = { ...FONTS_DEFAULT, ...app.model.design.fonts };
	for (const x of el.querySelectorAll('[data-fo]')) x.onchange = () => app.run(updateDesign({ fonts: f }, { fonts: { ...f, [x.dataset.fo]: x.type === 'checkbox' ? x.checked : x.value } }, 'Fonts'));
	for (const b of el.querySelectorAll('[data-go]')) b.onclick = () => app.openPanel(b.dataset.go);
}

export const iconOk = (name, design, set) => (set ? (set === 'lite8' ? LITE8 : LITE16).includes(name === 'settings' ? 'gear' : name) || (design?.assets?.icons || []).some((i) => i.id === name) : !!iconChar(name, design));
