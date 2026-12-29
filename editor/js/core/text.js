/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Icons, languages and fonts of a design. No DOM here: the preview
 * (render/scene.js), the code generator (gen/) and Node use the same code, so
 * the board gets exactly the fonts that Studio shows.
 *
 * - An icon has a name ("pump"). Icon settings hold the name; any other text
 *   can hold it between colons: ":save: Save". Your own icons (from SVG) work
 *   the same way with their own names.
 * - Languages need no setting: Studio looks which letters the texts use and
 *   adds zerolag-ui's fonts for them (fontPlan).
 * - Your own fonts and icons are pictures at fixed sizes, kept in
 *   design.assets (docs/fonts-and-icons.md). */

import { KB_LANGS } from './kb-langs.js';
import { lookImages, lookOf } from './look.js';
import { findImage, imageData, liteImage, imageProblems } from '../image/store.js';
import { findMedia, mediaProblems, MEDIA } from './media.js';
import { fxImages } from './fx.js';
import { ZL_FORMATS } from '../image/formats.js';
import { ICONS } from './icon-names.js';

export const ICON_CP = new Map(ICONS.map(([n, , cp]) => [n, cp]));
ICON_CP.set('settings', ICON_CP.get('gear'));          /* the name of older designs */
export const CP_ICON = new Map(ICONS.map(([n, , cp]) => [cp, n]));
export const OWN_ICON0 = 0xF000;                       /* code point of the first own icon */
export const OWN_SIZES = [16, 24, 32, 48];
export const FONT_SIZES = [12, 14, 16, 20, 28, 40];    /* every size zerolag-ui's themes use */

export const FONTS_DEFAULT = { app: '', urdu: 'naskh', oneSize: false };
export const ASSETS_DEFAULT = () => ({ fonts: [], icons: [], images: [] });

/* A .ttf file that the board itself turns into letters (zl_ui_ttf_make / zl_ui_ttf_load):
 *   design.assets.ttf = [{ id, name, license, data (base64) }]
 *   design.fonts.ttf  = { id, from: 'flash' | 'file', path: '/sdcard/font.ttf', letters: 'basic' | 'latin' | 'own', own: '0123456789:' }
 * It is the font of the whole app; what it does not have comes from zerolag-ui's fonts. */
export const TTF_MAX = 1536 * 1024;
const BASIC = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
export const ttfLetters = (t) => (t.letters === 'latin' ? '' : t.letters === 'own' && t.own ? t.own : BASIC);      /* '' = English and Western Europe */
export const findTtf = (design) => { const t = design.fonts?.ttf, a = t && (design.assets?.ttf || []).find((x) => x.id === t.id); return a ? { from: 'flash', path: '/sdcard/font.ttf', letters: 'basic', ...t, data: a.data, name: a.name, license: a.license } : null; };
/* '' or why zerolag-ui can not read the file */
export function ttfProblem(u) {
	if (u.length < 100 || u.length > TTF_MAX) return u.length < 100 ? 'this is not a font file' : `the file is bigger than ${TTF_MAX / 1024} KB`;
	const v = new DataView(u.buffer, u.byteOffset, u.length), k = v.getUint32(0);
	const otf = k === 0x4f54544f;
	if (k !== 0x00010000 && k !== 0x74727565 && !otf) return 'this is not a .ttf or .otf file (.woff and .woff2 do not work here)';
	const n = v.getUint16(4), have = new Set();
	for (let i = 0; i < n && 28 + i * 16 <= u.length; i++) have.add(String.fromCharCode(...u.subarray(12 + i * 16, 16 + i * 16)));
	const miss = ['head', 'hhea', 'maxp', 'cmap', ...(otf ? ['CFF '] : ['glyf', 'loca']), 'hmtx'].filter((x) => !have.has(x));
	return miss.length ? `the font has no "${miss[0]}" table` : '';
}
/* RAM the letters take on the board, about: 16 bytes and a fifth of the size's square for each letter */
export const ttfRam = (t, sizes) => { const n = [...(ttfLetters(t) || BASIC + BASIC)].length; return [...new Set(sizes)].reduce((a, px) => a + n * Math.round(16 + px * px * 0.22), 0); };

/* name -> the character that draws the icon ('' when there is no such icon) */
export function iconChar(name, design) {
	if (!name) return '';
	const i = (design?.assets?.icons || []).findIndex((x) => x.id === name);
	if (i >= 0) return String.fromCodePoint(OWN_ICON0 + i);
	const cp = ICON_CP.get(name);
	return cp ? String.fromCodePoint(cp) : '';
}

/* ":save: Save" -> icon character + " Save"; words that are not icon names stay */
export const expandIcons = (s, design) => (s.includes(':') ? s.replace(/:([a-z][a-z0-9_]*):/g, (m, n) => iconChar(n, design) || m) : s);

/* zerolag-ui lite: an own icon as "#" + hex of the 1-bit picture that zll_icon()
 * takes (rows of 8 pixels, lowest bit on top); other names stay as they are */
export function liteIcon(name, design, size) {
	const ic = (design?.assets?.icons || []).find((x) => x.id === name), from = ic?.px?.[48] ? 48 : 16;
	if (!ic?.px?.[from]) return name;
	const u = unb64(ic.px[from]), row = (from + 1) >> 1, k = from / size, out = new Uint8Array(size * size / 8);
	for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
		let a = 0;
		for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const X = x * k + i, b = u[(y * k + j) * row + (X >> 1)]; a += X & 1 ? b & 15 : b >> 4; }
		if (a >= 6 * k * k) out[(y >> 3) * size + x] |= 1 << (y & 7);
	}
	return '#' + Array.from(out, (b) => b.toString(16).padStart(2, '0')).join('');
}

/* a setting's value the way zerolag-ui gets it */
export function resolveProp(def, v, design, mono, props) {
	if (!def) return v;
	if (mono) {
		if (def.kind === 'image') return liteImage(v, design);
		if (def.kind === 'icon') return liteIcon(String(v ?? ''), design, props?.px === '8' ? 8 : def.set === 'lite8' ? 8 : 16);
		if (def.icons) return String(v ?? '').split('\n').map((n) => liteIcon(n, design, 8)).join('\n');
		return v;
	}
	if (def.kind === 'icon') return iconChar(String(v ?? ''), design);
	if (def.kind === 'text' || def.kind === 'lines') return expandIcons(String(v ?? ''), design);
	return v;
}

/* ---------------------------------------------------------------- languages */

/* script -> [ranges, sizes zerolag-ui has, name] */
export const SCRIPTS = {
	deva: { name: 'Hindi, Marathi, Nepali', px: [14, 16, 20, 28], r: [[0x900, 0x97F], [0xA8E0, 0xA8FF], [0x20B9, 0x20B9]] },
	beng: { name: 'Bangla, Assamese', px: [14, 16, 20, 28], r: [[0x980, 0x9FF]] },
	arab: { name: 'Urdu, Arabic, Persian', px: [14, 16, 20, 28], r: [[0x600, 0x6FF], [0x750, 0x77F], [0x8A0, 0x8FF], [0xFB50, 0xFDFF], [0xFE70, 0xFEFC]] },
	guru: { name: 'Punjabi', px: [16], r: [[0xA00, 0xA7F]] },
	gujr: { name: 'Gujarati', px: [16], r: [[0xA80, 0xAFF]] },
	orya: { name: 'Odia', px: [16], r: [[0xB00, 0xB7F]] },
	taml: { name: 'Tamil', px: [16], r: [[0xB80, 0xBFF]] },
	telu: { name: 'Telugu', px: [16], r: [[0xC00, 0xC7F]] },
	knda: { name: 'Kannada', px: [16], r: [[0xC80, 0xCFF]] },
	mlym: { name: 'Malayalam', px: [16], r: [[0xD00, 0xD7F]] },
	hebr: { name: 'Hebrew', px: [16], r: [[0x590, 0x5FF]] },
	thai: { name: 'Thai', px: [16, 20, 28], r: [[0xE00, 0xE7F]] },
	ethi: { name: 'Amharic', px: [16], r: [[0x1200, 0x139F]] },
	lao: { name: 'Lao', px: [16], r: [[0xE80, 0xEFF]] },
	khmr: { name: 'Khmer', px: [16], r: [[0x1780, 0x17FF], [0x19E0, 0x19FF]] },
	mymr: { name: 'Burmese', px: [16], r: [[0x1000, 0x109F], [0xA9E0, 0xA9FE], [0xAA60, 0xAA7F]] },
	sinh: { name: 'Sinhala', px: [16], r: [[0xD80, 0xDFF]] },
	tibt: { name: 'Tibetan, Dzongkha', px: [16], r: [[0xF00, 0xFFF]] },
	latn: { name: 'Russian, Greek, Vietnamese, more Latin', px: [14, 16, 20], r: [[0x100, 0x58F], [0x10A0, 0x10FF], [0x1E00, 0x1FFF]] },
	jpan: { name: 'Japanese', px: [16], r: [[0x3040, 0x30FF]], big: true },
	kore: { name: 'Korean', px: [16], r: [[0xAC00, 0xD7AF], [0x1100, 0x11FF]], big: true },
	hans: { name: 'Chinese', px: [16], r: [[0x4E00, 0x9FFF], [0x3000, 0x303F]], big: true },
};

/* the languages of a keyboard, 'en, hi, ur' -> [[id, name, script, letters]...] */
export const kbLangs = (v) => [...new Set(String(v || '').split(/[\s,]+/))].map((id) => KB_LANGS.find((l) => l[0] === id)).filter(Boolean).slice(0, 16);
export function scriptsOf(text) {
	const got = new Set();
	for (const ch of text) {
		const c = ch.codePointAt(0);
		if (c < 0x100) continue;
		for (const [k, s] of Object.entries(SCRIPTS)) if (s.r.some(([a, b]) => c >= a && c <= b)) { got.add(k); break; }
	}
	/* Chinese characters in a Japanese design come from the Japanese font */
	if (got.has('hans') && got.has('jpan')) got.delete('hans');
	return Object.keys(SCRIPTS).filter((k) => got.has(k));
}

/* ------------------------------------------------------------- what to add
 * -> { add: ['icons_16', 'deva_14', ...], scripts, thai, level, fonts, icons }
 * add: zerolag-ui fonts in the order both the preview and the code add them
 * level: 0 = the normal preview engine, 1 = with script fonts, 2 = with CJK too
 * fonts: own fonts in use (ids), icons: sizes of the own icon font in use */
export function fontPlan(design, tk, screen) {
	const none = { add: [], scripts: [], thai: false, level: 0, app: '', fonts: [], icons: [], images: [], media: [] };
	if (tk.mono) return none;
	const defs = new Map(tk.widgets.map((d) => [d.type, d]));
	const screens = [...(design.screens || [])];
	if (screen && !screens.includes(screen)) screens.push(screen);
	let text = '', big = 0;
	const own = new Set(), pics = new Set(), files = new Set(), keys = new Set();                 /* keys: scripts of the keyboards */
	for (const s of screens) for (const w of s.widgets) {
		const def = defs.get(w.type);
		for (const v of [...lookImages(lookOf(design, w)), ...fxImages(w.fx)]) if (findImage(design, v)) pics.add(v);
		for (const p of def?.props || []) {
			const v = w.props?.[p.key] ?? p.default;
			if (p.kind === 'font') { if (v) own.add(v); continue; }
			if (p.kind === 'image') { if (findImage(design, v)) pics.add(v); continue; }
			if (p.kind === 'media') { if (findMedia(design, v)?.kind === p.of) files.add(v); continue; }
			if (p.kind === 'langs') { for (const l of kbLangs(v)) { text += l[1]; if (l[2]) keys.add(l[2]); } continue; }
			if (p.kind !== 'text' && p.kind !== 'lines' && p.kind !== 'icon') continue;
			const t = resolveProp(p, v, design);
			text += t;
			if (w.type === 'icon' && t && t.codePointAt(0) >= OWN_ICON0) big = Math.max(big, w.h);
		}
	}
	/* the letters of every language and of text variables */
	for (const t of Object.values(design.languages?.list?.length > 1 ? design.languages.texts || {} : {})) for (const x of t || []) if (x) text += expandIcons(x, design);
	for (const v of design.variables || []) if (v.type === 'text') text += v.value;
	for (const s of screens) for (const o of [s, ...s.widgets]) for (const a of o.actions || []) if (typeof a.value === 'string') text += expandIcons(a.value, design);
	const f = { ...FONTS_DEFAULT, ...(design.fonts || {}) };
	const have = new Set((design.assets?.fonts || []).map((x) => x.id));
	const app = have.has(f.app) && !findTtf(design) ? f.app : '';
	if (app) own.add(app);
	const got = new Set([...scriptsOf(text), ...keys]), scripts = Object.keys(SCRIPTS).filter((k) => got.has(k)), add = [];
	const m = tk.metrics(design.display.w, design.display.h).font;
	const want = f.oneSize ? [m.normal] : [m.small, m.normal, m.large, m.title, m.huge];
	if (/[\uE000-\uE0FF]/.test(text)) add.push('icons_16', 'icons_24');
	for (const k of scripts) {
		if (k === 'arab' && f.urdu === 'nastaliq') { add.push('nast_20'); continue; }
		const px = SCRIPTS[k].px, use = new Set(want.map((v) => px.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a))));
		for (const p of px) if (use.has(p)) add.push(k + '_' + p);
	}
	const icons = /[\uF000-\uF8FF]/.test(text) ? OWN_SIZES.filter((p) => p <= 24 || p <= big) : [];
	const ttf = findTtf(design);
	return { ttf: ttf ? { id: ttf.id, letters: ttfLetters(ttf) } : null, add, scripts, thai: scripts.includes('thai'), level: scripts.some((k) => SCRIPTS[k].big) ? 2 : scripts.length ? 1 : 0,
		app, fonts: [...own].filter((id) => have.has(id)), icons, images: [...pics], media: [...files] };
}

/* -------------------------------------------------- own fonts and icons
 * A glyph set: { px, line_h, base, count, data }; data = base64 of
 * cp[count] (u32), then { ofs u32, adv, w, h u8, x, y i8, 3 bytes 0 }[count]
 * (12 bytes each, zerolag-ui's zl_ui_glyph), then the 4-bit pixels. */
export const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/* 8-bit alpha (w x h) -> 4-bit pixels, two in a byte, rows of (w + 1) / 2 bytes */
export function pack4(alpha, w, h) {
	const row = (w + 1) >> 1, o = new Uint8Array(row * h);
	for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[y * row + (x >> 1)] |= Math.floor((alpha[y * w + x] + 8) / 17) << (x & 1 ? 0 : 4);
	return o;
}

/* glyphs: [{ cp, adv, w, h, x, y, bits: Uint8Array }] in any order */
export function packGlyphs(glyphs, px, line_h, base) {
	const g = [...glyphs].sort((a, b) => a.cp - b.cp), n = g.length;
	const bytes = g.reduce((a, x) => a + x.bits.length, 0), u = new Uint8Array(n * 16 + bytes), dv = new DataView(u.buffer);
	let ofs = 0;
	g.forEach((x, i) => {
		dv.setUint32(i * 4, x.cp, true);
		const q = n * 4 + i * 12;
		dv.setUint32(q, ofs, true);
		u[q + 4] = x.adv; u[q + 5] = x.w; u[q + 6] = x.h; dv.setInt8(q + 7, x.x); dv.setInt8(q + 8, x.y);
		u.set(x.bits, n * 16 + ofs);
		ofs += x.bits.length;
	});
	return { px, line_h, base, count: n, data: b64(u) };
}

export function unpackGlyphs(set) {
	const u = unb64(set.data), dv = new DataView(u.buffer), n = set.count, out = [];
	for (let i = 0; i < n; i++) {
		const q = n * 4 + i * 12, w = u[q + 5], h = u[q + 6], o = n * 16 + dv.getUint32(q, true);
		out.push({ cp: dv.getUint32(i * 4, true), adv: u[q + 4], w, h, x: dv.getInt8(q + 7), y: dv.getInt8(q + 8), bits: u.slice(o, o + ((w + 1) >> 1) * h) });
	}
	return out;
}

/* the design's own icons as one glyph set per size (the code point is the icon's place in the list) */
export function ownIconSet(design, px) {
	const glyphs = [];
	(design.assets?.icons || []).forEach((ic, i) => {
		const g = ic.px?.[px];
		if (g) glyphs.push({ cp: OWN_ICON0 + i, adv: px, w: px, h: px, x: 0, y: 0, bits: unb64(g) });
	});
	return packGlyphs(glyphs, px, px, Math.round(px * 0.875));
}

/* every own font and icon set in use: [{ name, own: 'font' | 'icons', set }] */
export function ownSets(design, plan) {
	const out = [];
	for (const id of plan.fonts) {
		const f = design.assets.fonts.find((x) => x.id === id);
		for (const px of FONT_SIZES) if (f.sizes[px]) out.push({ name: id, px, set: f.sizes[px] });
	}
	for (const px of plan.icons) out.push({ name: '', px, set: ownIconSet(design, px) });
	return out;
}

/* the same as one block of bytes for the preview engine (engine/assets.c) */
export function assetBlob(design, plan) {
	const parts = ownSets(design, plan).map((s) => ({ name: s.name, u: unb64(s.set.data), head: [s.set.count, s.px, s.set.line_h, s.set.base, s.name ? 0 : 1] }));
	for (const id of plan.images || []) {
		/* a picture: frame times (16 bit), then every frame, each on a multiple of 4 */
		const rec = findImage(design, id), fr = imageData(rec), al = (n) => (n + 3) & ~3, u = new Uint8Array(al(fr.length * 2) + fr.reduce((a, f) => a + al(f.length), 0));
		let o = al(fr.length * 2);
		rec.ms.forEach((t, i) => { u[i * 2] = t; u[i * 2 + 1] = t >> 8; });
		for (const f of fr) { u.set(f, o); o += al(f.length); }
		parts.push({ name: id, u, head: [ZL_FORMATS.indexOf(rec.fmt), rec.w, rec.h, fr.length, 2] });
	}
	for (const id of plan.media || []) { const m = findMedia(design, id); parts.push({ name: id, u: unb64(m.data), head: [MEDIA[m.kind].num, 0, 0, 0, 4] }); }
	if (plan.ttf) {
		const l = new TextEncoder().encode(plan.ttf.letters), f = unb64(findTtf(design).data), at = (l.length + 4) & ~3, u = new Uint8Array(at + f.length);
		u.set(l); u.set(f, at); parts.push({ name: plan.ttf.id, u, head: [at, 0, 0, 0, 3] });
	}
	if (!parts.length) return null;
	const size = 8 + parts.reduce((a, p) => a + 56 + ((p.u.length + 3) & ~3), 0);
	const out = new Uint8Array(size), dv = new DataView(out.buffer), enc = new TextEncoder();
	dv.setUint32(0, 0x3141535a, true); dv.setUint32(4, parts.length, true);
	let o = 8;
	for (const { name, head, u } of parts) {
		[u.length, ...head].forEach((v, i) => dv.setUint32(o + i * 4, v, true));
		out.set(enc.encode(name).slice(0, 31), o + 24);
		out.set(u, o + 56);
		o += 56 + ((u.length + 3) & ~3);
	}
	return out;
}

/* problems of design.fonts / design.assets (for validate()) */
export function assetProblems(d) {
	const err = [], ids = new Set();
	const ok = (id) => typeof id === 'string' && /^[a-z][a-z0-9_]{0,30}$/.test(id);
	const bytes = (s) => (typeof s === 'string' && /^[A-Za-z0-9+/]*={0,2}$/.test(s) ? Math.floor(s.length * 3 / 4) - (s.match(/=+$/)?.[0].length || 0) : -1);
	for (const f of d.assets?.fonts || []) {
		if (!ok(f.id) || ids.has(f.id)) { err.push(`Font id "${f.id}" is not usable.`); continue; }
		ids.add(f.id);
		for (const [px, s] of Object.entries(f.sizes || {})) {
			const n = bytes(s?.data);
			let bad = !FONT_SIZES.includes(Number(px)) || Number(px) !== s?.px || !(s.count > 0 && s.count < 4096) || !(s.line_h > 0 && s.line_h < 256) || !(s.base >= 0 && s.base < 256) || n < s.count * 16;
			if (!bad) {
				const u = unb64(s.data), dv = new DataView(u.buffer);
				for (let i = 0; i < s.count && !bad; i++) {
					const q = s.count * 4 + i * 12;
					bad = dv.getUint32(q, true) + ((u[q + 5] + 1) >> 1) * u[q + 6] > u.length - s.count * 16;
				}
			}
			if (bad) err.push(`Font "${f.id}" ${px} px is damaged.`);
		}
	}
	for (const i of d.assets?.icons || []) {
		if (!ok(i.id) || ids.has('i:' + i.id)) { err.push(`Icon id "${i.id}" is not usable.`); continue; }
		ids.add('i:' + i.id);
		for (const [px, s] of Object.entries(i.px || {})) if (!OWN_SIZES.includes(Number(px)) || bytes(s) !== ((Number(px) + 1) >> 1) * px) err.push(`Icon "${i.id}" ${px} px is damaged.`);
	}
	for (const t of d.assets?.ttf || []) {
		if (!ok(t.id) || ids.has(t.id)) { err.push(`Font id "${t.id}" is not usable.`); continue; }
		ids.add(t.id);
		const p = bytes(t.data) < 0 ? 'it is damaged' : ttfProblem(unb64(t.data)); if (p) err.push(`Font "${t.id}": ${p}.`);
	}
	const T = d.fonts?.ttf;
	if (T && (!(d.assets?.ttf || []).some((x) => x.id === T.id) || (T.from && !['flash', 'file'].includes(T.from)) || (T.letters && !['basic', 'latin', 'own'].includes(T.letters)) || (T.path !== undefined && (typeof T.path !== 'string' || T.path.length > 80)))) err.push('fonts.ttf must be { id of a font in assets.ttf, from: flash or file, path, letters: basic, latin or own }.');
	err.push(...imageProblems(d), ...mediaProblems(d));
	return err;
}
