/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Fonts, languages and icons in the editor:
 * - the icon picker (zerolag-ui's icons and the design's own),
 * - own fonts: a Google Font by its name, or a font file,
 * - own icons: an SVG you paste or open, or one found by name on Iconify.
 * The browser draws the letters and icons once at the sizes zerolag-ui uses;
 * the design keeps those pictures (core/text.js), so the preview, the exported
 * code and the board have the same pixels, and the board needs no font code.
 * Only the font name or search word you type goes to Google Fonts / Iconify. */

import { ICONS, LITE8, LITE16 } from '../core/icon-names.js';
import { FONT_SIZES, OWN_SIZES, SCRIPTS, FONTS_DEFAULT, fontPlan, iconChar, pack4, packGlyphs, b64 } from '../core/text.js';
import { updateDesign } from '../core/commands.js';
import { buildScene } from '../render/scene.js';
import { engineDraw } from '../render/wasm.js';
import { icon } from './icons.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const GROUPS = { nav: 'Navigation', action: 'Actions', status: 'Status', files: 'Files, people, time', media: 'Media', device: 'Devices and connections', house: 'House', weather: 'Weather and nature', industry: 'Machines and measuring', life: 'Transport and daily life' };
const assetsOf = (d) => ({ fonts: d.assets?.fonts || [], icons: d.assets?.icons || [] });
const cId = (s, taken) => {
	let n = String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[_0-9]+|_+$/g, '').slice(0, 24) || 'item';
	for (let i = 2, b = n; taken.has(n); i++) n = b + '_' + i;
	return n;
};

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

/* what a design's own font holds: ASCII, Latin-1 and common signs */
const CHARS = [...Array.from({ length: 95 }, (_, i) => 32 + i), ...Array.from({ length: 96 }, (_, i) => 0xA0 + i).filter((c) => c !== 0xAD),
	0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026, 0x20AC, 0x20B9, 0x2212];
const TEXT = CHARS.map((c) => String.fromCodePoint(c)).join('');

/* buffer: a .ttf / .otf / .woff2 file -> { px: glyph set } */
export async function rasterizeFont(buffer) {
	const fam = 'zls_' + Math.random().toString(36).slice(2), face = new FontFace(fam, buffer);
	await face.load();
	document.fonts.add(face);
	try {
		const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), sizes = {};
		/* a letter the font does not have comes from the font after it: then the two pictures differ */
		const has = (ch) => {
			const pic = (after) => {
				c.width = c.height = 64;
				g.font = `40px ${fam}, ${after}`; g.textBaseline = 'alphabetic';
				g.fillText(ch, 8, 48);
				const px = g.getImageData(0, 0, 64, 64).data;
				let h = Math.round(g.measureText(ch).width * 64);
				for (let i = 3; i < px.length; i += 4) h = (h * 31 + px[i]) | 0;
				return h;
			};
			return pic('serif') === pic('monospace');
		};
		const cps = CHARS.filter((cp) => cp === 32 || cp === 0xA0 || has(String.fromCodePoint(cp)));
		if (cps.length < 10) throw new Error('this font has no Latin letters. For Hindi, Urdu, Bangla and other languages Studio uses zerolag-ui\'s own fonts.');
		for (const px of FONT_SIZES) {
			g.font = `${px}px ${fam}`;
			const m0 = g.measureText('Hg'), base = Math.ceil(m0.fontBoundingBoxAscent), line_h = base + Math.ceil(m0.fontBoundingBoxDescent);
			if (line_h > 255) throw new Error('its lines are too high');
			const glyphs = cps.map((cp) => {
				const ch = String.fromCodePoint(cp);
				g.font = `${px}px ${fam}`;
				const m = g.measureText(ch), adv = Math.max(0, Math.min(255, Math.round(m.width)));
				const x0 = Math.floor(-m.actualBoundingBoxLeft), x1 = Math.ceil(m.actualBoundingBoxRight), y0 = Math.floor(-m.actualBoundingBoxAscent), y1 = Math.ceil(m.actualBoundingBoxDescent);
				const w = Math.max(0, x1 - x0), h = Math.max(0, y1 - y0);
				if (!w || !h || cp === 32 || cp === 0xA0) return { cp, adv, w: 0, h: 0, x: 0, y: 0, bits: new Uint8Array(0) };
				c.width = w; c.height = h;
				g.font = `${px}px ${fam}`; g.textBaseline = 'alphabetic'; g.fillStyle = '#000';
				g.fillText(ch, -x0, -y0);
				const p = g.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h);
				for (let i = 0; i < a.length; i++) a[i] = p[i * 4 + 3];
				return { cp, adv, w, h, x: Math.max(-128, Math.min(127, x0)), y: Math.max(-128, Math.min(127, base + y0)), bits: pack4(a, w, h) };
			});
			sizes[px] = packGlyphs(glyphs, px, line_h, base);
		}
		return sizes;
	} finally { document.fonts.delete(face); }
}

async function putFont(app, name, license, buffer, extra = {}) {
	const d = app.model.design, A = assetsOf(d), sizes = await rasterizeFont(buffer);
	const id = cId(name, new Set(A.fonts.map((f) => f.id)));
	const font = { id, name, license, ...extra, sizes };
	app.run(updateDesign({ assets: A, fonts: d.fonts || FONTS_DEFAULT }, { assets: { ...A, fonts: [...A.fonts, font] }, fonts: { ...FONTS_DEFAULT, ...d.fonts } }, 'Add font ' + name));
	return id;
}

/* -> the font's id in the design, or null */
export async function addGoogleFont(app, name, w) {
	w = String(w);
	const title = w === '400' ? name : `${name} ${w}`, have = assetsOf(app.model.design).fonts.find((x) => x.source === 'google' && x.family === name && String(x.weight) === w);
	if (have) return have.id;
	app.toast('Downloading ' + title + '…');
	try {
		const css = await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(name).replace(/%20/g, '+')}:wght@${w}&text=${encodeURIComponent(TEXT)}`)
			.catch(() => { throw new Error('no internet, or Google Fonts is blocked here. You can add a font file instead.'); });
		if (!css.ok) throw new Error(`Google Fonts did not send "${name}" in weight ${w}. Try another weight.`);
		const url = /url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/.exec(await css.text())?.[1];
		if (!url) throw new Error('Google Fonts gave no file.');
		const file = await fetch(url);
		if (!file.ok) throw new Error('the font file did not load');
		return await putFont(app, title,
			`Google Fonts, see the license at https://fonts.google.com/specimen/${encodeURIComponent(name).replace(/%20/g, '+')} (most are SIL Open Font License 1.1)`,
			await file.arrayBuffer(), { source: 'google', family: name, weight: Number(w) });
	} catch (e) { app.toast('Font not added: ' + e.message, true); return null; }
}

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

/* SVG text -> { size: base64 of 4-bit pixels }. The browser draws it as a picture:
 * scripts in it never run and nothing it links to is loaded. */
export async function rasterizeSvg(text) {
	if (text.length > 1e6) throw new Error('the SVG is bigger than 1 MB');
	const doc = new DOMParser().parseFromString(text, 'image/svg+xml'), svg = doc.documentElement;
	if (svg.nodeName !== 'svg' || doc.querySelector('parsererror')) throw new Error('this is not SVG code');
	if (!svg.getAttribute('viewBox')) svg.setAttribute('viewBox', `0 0 ${parseFloat(svg.getAttribute('width')) || 24} ${parseFloat(svg.getAttribute('height')) || 24}`);
	svg.setAttribute('width', '192'); svg.setAttribute('height', '192');
	svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
	const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
	try {
		const img = new Image();
		img.src = url;
		await img.decode().catch(() => { throw new Error('the browser can not draw this SVG'); });
		const out = {};
		let ink = 0;
		for (const px of OWN_SIZES) {
			const c = document.createElement('canvas');
			c.width = c.height = px;
			const g = c.getContext('2d', { willReadFrequently: true });
			g.imageSmoothingQuality = 'high';
			g.drawImage(img, 0, 0, px, px);
			const p = g.getImageData(0, 0, px, px).data, a = new Uint8Array(px * px);
			for (let i = 0; i < a.length; i++) { a[i] = p[i * 4 + 3]; ink += a[i]; }
			out[px] = b64(pack4(a, px, px));
		}
		if (!ink) throw new Error('the picture is empty');
		return out;
	} finally { URL.revokeObjectURL(url); }
}

async function putIcon(app, name, license, svg, extra = {}) {
	const px = await rasterizeSvg(svg), d = app.model.design, A = assetsOf(d);
	const taken = new Set([...ICONS.map((i) => i[0]), ...LITE8, ...LITE16, 'settings', ...A.icons.map((i) => i.id)]);
	const id = cId(name, taken);
	app.run(updateDesign({ assets: A }, { assets: { ...A, icons: [...A.icons, { id, name, license, ...extra, px }] } }, 'Add icon ' + id));
	return id;
}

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

/* Icons by name or by a word, from Iconify (it has the packs of React Icons).
 * names: reactIconsIn(q). -> { icons: [{ id: 'lucide:house', img, react }], info, missing } */
const API = 'https://api.iconify.design/';
const getJSON = async (path) => { const r = await fetch(API + path); if (!r.ok) throw new Error('no answer from Iconify'); return r.json(); };
const picture = (id) => `${API}${id.replace(':', '/')}.svg?height=24`;

export async function findOnline(q, names) {
	const icons = [], info = {}, missing = [];
	if (names.length) {
		/* ask each pack once for every spelling of every name */
		const want = new Map();
		for (const n of names.slice(0, 40)) for (const t of n.tries) { const [p, i] = t.split(':'); if (!want.has(p)) want.set(p, new Set()); want.get(p).add(i); }
		const got = new Map(await Promise.all([...want].map(async ([p, set]) => [p, await getJSON(`${p}.json?icons=${[...set].join(',')}`).catch(() => null)])));
		if (![...got.values()].some(Boolean)) throw new Error('no answer');
		for (const n of names) {
			const id = n.tries.find((t) => { const [p, i] = t.split(':'), j = got.get(p); return j?.icons?.[i] || j?.aliases?.[i]; });
			if (id) icons.push({ id, img: picture(id), react: n.name }); else missing.push(n.name);
		}
		if (icons.length) Object.assign(info, await getJSON('collections?prefixes=' + [...new Set(icons.map((x) => x.id.split(':')[0]))].join(',')).catch(() => ({})));
	}
	const word = missing.length ? names.find((n) => n.name === missing[0]).word : names.length ? '' : q;
	if (word) {
		const j = await getJSON(`search?query=${encodeURIComponent(word)}&limit=96`);
		Object.assign(info, j.collections || {});
		for (const id of j.icons || []) if (!icons.some((x) => x.id === id)) icons.push({ id, img: picture(id) });
	}
	return { icons, info, missing };
}

/* puts an icon of findOnline() into the design -> its name */
export async function addOnlineIcon(app, it, info) {
	const have = assetsOf(app.model.design).icons.find((x) => x.src === it.id);
	if (have) return have.id;
	const [pack, name] = it.id.split(':');
	/* the JSON answer, the same way the search works: some networks refuse a script that reads the .svg file */
	const j = await getJSON(`${pack}.json?icons=${name}`).catch(() => null);
	const real = j?.icons?.[name] ? name : j?.aliases?.[name]?.parent, ic = j?.icons?.[real], al = j?.aliases?.[name] || {};
	if (!ic) throw new Error('it did not load. Try again, or add its SVG');
	const x = ic.left ?? j.left ?? 0, y = ic.top ?? j.top ?? 0, w = ic.width ?? j.width ?? 16, h = ic.height ?? j.height ?? 16;
	const turn = (al.rotate || 0) * 90, flip = `${al.hFlip ? -1 : 1} ${al.vFlip ? -1 : 1}`, cx = x + w / 2, cy = y + h / 2;
	const body = turn || al.hFlip || al.vFlip ? `<g transform="translate(${cx} ${cy}) rotate(${turn}) scale(${flip}) translate(${-cx} ${-cy})">${ic.body}</g>` : ic.body;
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}">${body}</svg>`, c = info[pack], lic = c?.license;
	return putIcon(app, name, `${c?.name || pack} "${name}"${c?.author?.name ? ' by ' + c.author.name : ''}, license ${lic?.title || 'see iconify.design'}${lic?.url ? ' ' + lic.url : ''}`, svg, { src: it.id });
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
