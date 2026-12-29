/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Pixel formats for boards (RGB565, 1-bit, palettes...) and image files, read
 * and written with no library. JPG, PNG and WebP go through the browser
 * (image/open.js); everything here also runs in Node. */

import { toSRGB } from './icc.js';
import { image, luma, hex, background, hasAlpha, turn, flipH, flipV } from './ops.js';

const clamp8 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

/* ------------------------------------------------------- pixel formats
 * bits: per pixel; zl: zerolag-ui's name (it can draw it); mono: 1 bit */
export const PIXELS = [
	{ id: 'rgb565', name: 'RGB565', bits: 16, zl: 'ZL_UI_IMG_RGB565', note: '65,536 colours. The usual one for ILI9341, ST7789, ST7735.' },
	{ id: 'argb8888', name: 'ARGB8888', bits: 32, zl: 'ZL_UI_IMG_ARGB8888', alpha: true, note: 'Every colour, with see-through edges. Big.' },
	{ id: 'rgb888', name: 'RGB888', bits: 24, zl: 'ZL_UI_IMG_RGB888', note: '16.7 million colours. Big.' },
	{ id: 'rgb332', name: 'RGB332', bits: 8, zl: 'ZL_UI_IMG_RGB332', note: '256 fixed colours. Half of RGB565.' },
	{ id: 'i8', name: 'Palette 256', bits: 8, pal: 256, zl: 'ZL_UI_IMG_I8', alpha: true, note: 'The best 256 colours of this picture.' },
	{ id: 'i4', name: 'Palette 16', bits: 4, pal: 16, zl: 'ZL_UI_IMG_I4', alpha: true, note: '16 colours. Good for icons and drawings.' },
	{ id: 'i2', name: 'Palette 4', bits: 2, pal: 4, zl: 'ZL_UI_IMG_I2', alpha: true, note: '4 colours.' },
	{ id: 'i1', name: 'Palette 2', bits: 1, pal: 2, zl: 'ZL_UI_IMG_I1', alpha: true, note: 'Any 2 colours.' },
	{ id: 'l8', name: 'Gray 256', bits: 8, gray: 256, zl: 'ZL_UI_IMG_L8', note: 'Grayscale, 8 bits.' },
	{ id: 'l4', name: 'Gray 16', bits: 4, gray: 16, note: 'For SSD1327 OLEDs and gray e-paper.' },
	{ id: 'l2', name: 'Gray 4', bits: 2, gray: 4, note: 'For 4-gray e-paper.' },
	{ id: 'a8', name: 'One colour, smooth', bits: 8, zl: 'ZL_UI_IMG_A8', mask: true, alpha: true, note: 'A shape in the colour you give it.' },
	{ id: 'a1', name: 'One colour, 1 bit', bits: 1, zl: 'ZL_UI_IMG_A1', mask: true, mono: true, alpha: true, note: 'The same with hard edges.' },
	{ id: 'rle565', name: 'RGB565, packed', bits: 16, rle: 'rgb565', zl: 'ZL_UI_IMG_RLE565', note: 'The same pixels, smaller where neighbours are alike: drawings, screenshots. A photo can get bigger.' },
	{ id: 'rle_i8', name: 'Palette 256, packed', bits: 8, pal: 256, rle: 'i8', zl: 'ZL_UI_IMG_RLE_I8', alpha: true, note: 'The smallest for drawings with see-through edges.' },
	{ id: 'rle8888', name: 'ARGB8888, packed', bits: 32, rle: 'argb8888', zl: 'ZL_UI_IMG_RLE8888', alpha: true, note: 'Every colour, see-through, packed.' },
	{ id: 'mono', name: '1 bit, rows', bits: 1, mono: true, note: 'Left pixel in the highest bit: Adafruit GFX drawBitmap(), e-paper.' },
	{ id: 'mono_lsb', name: '1 bit, rows, low bit first (XBM)', bits: 1, mono: true, note: 'U8g2 drawXBMP(), Adafruit drawXBitmap().' },
	{ id: 'mono_page', name: '1 bit, columns (SSD1306 pages)', bits: 1, mono: true, zll: true, note: 'The OLED\'s own memory order; zerolag-ui lite.' },
];
/* in the order of zerolag-ui's ZL_UI_IMG_... numbers */
export const ZL_FORMATS = ['argb8888', 'rgb565', 'a8', 'rgb888', 'rgb332', 'l8', 'i1', 'i2', 'i4', 'i8', 'a1', 'rle565', 'rle_i8', 'rle8888'];
export const pixelFormat = (id) => PIXELS.find((p) => p.id === id);
export const PALETTES = {
	auto: null,
	'black, white, red': ['#000000', '#ffffff', '#ff0000'], 'black, white, yellow': ['#000000', '#ffffff', '#ffff00'],
	'e-paper 7 colours': ['#000000', '#ffffff', '#00ff00', '#0000ff', '#ff0000', '#ffff00', '#ff8000'],
	'4 greens': ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'], 'CGA 16': ['#000000', '#0000aa', '#00aa00', '#00aaaa', '#aa0000', '#aa00aa', '#aa5500', '#aaaaaa', '#555555', '#5555ff', '#55ff55', '#55ffff', '#ff5555', '#ff55ff', '#ffff55', '#ffffff'],
};
export const DITHER = { none: 'None', floyd: 'Smooth (Floyd-Steinberg)', atkinson: 'Light (Atkinson)', bayer: 'Pattern (Bayer)' };
/* bytes of a picture in a format: a packed one has to be made to know it */
export const realSize = (m, id, opts) => { const f = pixelFormat(id); return f.rle ? toPixels(m, id, opts).data.length : byteSize(f, m.w, m.h); };
export const byteSize = (f, w, h) => (f.id === 'mono_page' ? w * Math.ceil(h / 8) : (f.pal ? f.pal * 4 : 0) + Math.ceil((w * f.bits) / 8) * h);

/* the n best colours of a picture (median cut, then a few rounds of k-means) */
export function bestPalette(m, n) {
	const h = new Map(), d = m.d, all = new Set();
	/* few colours: exactly those */
	for (let i = 0; i < d.length && all.size <= n; i += 4) all.add(d[i + 3] ? (d[i] << 24 | d[i + 1] << 16 | d[i + 2] << 8 | d[i + 3]) >>> 0 : 0);
	if (all.size <= n) return [...all].map((v) => [v >>> 24, v >> 16 & 255, v >> 8 & 255, v & 255]);
	for (let i = 0; i < d.length; i += 4) {
		const k = d[i + 3] < 8 ? 0 : ((d[i + 3] >> 4 << 24) | (d[i] >> 2 << 18) | (d[i + 1] >> 2 << 10) | (d[i + 2] >> 2 << 2) | 1) >>> 0;
		const e = h.get(k); if (e) { e[4]++; e[5] += d[i]; e[6] += d[i + 1]; e[7] += d[i + 2]; e[8] += d[i + 3]; } else h.set(k, [0, 0, 0, 0, 1, d[i], d[i + 1], d[i + 2], d[i + 3]]);
	}
	const c = [...h].map(([k, e]) => (k ? [e[5] / e[4], e[6] / e[4], e[7] / e[4], e[8] / e[4], e[4]] : [0, 0, 0, 0, e[4]]));
	if (c.length <= n) return c.map((x) => x.slice(0, 4).map(Math.round));
	const span = (b) => { let best = [0, -1]; for (let k = 0; k < 4; k++) { let lo = 255, hi = 0; for (const x of b) { if (x[k] < lo) lo = x[k]; if (x[k] > hi) hi = x[k]; } if (hi - lo > best[1]) best = [k, hi - lo]; } return best; };
	const boxes = [c];
	while (boxes.length < n) {
		let pick = -1, score = 0;
		boxes.forEach((b, i) => { if (b.length > 1) { b.s ||= span(b); const v = b.s[1] * Math.sqrt(b.reduce((a, x) => a + x[4], 0)); if (v > score) { score = v; pick = i; } } });
		if (pick < 0) break;
		const b = boxes[pick], k = b.s[0], all = b.reduce((a, x) => a + x[4], 0);
		b.sort((x, y) => x[k] - y[k]);
		let s = 0, cut = 1; for (let i = 0; i < b.length - 1; i++) { s += b[i][4]; cut = i + 1; if (s >= all / 2) break; }
		boxes.splice(pick, 1, b.slice(0, cut), b.slice(cut));
	}
	const mean = (b) => { const o = [0, 0, 0, 0]; let s = 0; for (const x of b) { s += x[4]; for (let k = 0; k < 4; k++) o[k] += x[k] * x[4]; } return o.map((v) => v / (s || 1)); };
	let pal = boxes.map(mean);
	for (let r = 0; r < (c.length > 6000 ? 1 : 3); r++) { const g = pal.map(() => []); for (const x of c) g[nearest(pal, x[0], x[1], x[2], x[3])].push(x); pal = pal.map((p, i) => (g[i].length ? mean(g[i]) : p)); }
	return pal.map((p) => p.map(Math.round)).map((p) => (p[3] < 8 ? [0, 0, 0, 0] : p[3] > 247 ? [p[0], p[1], p[2], 255] : p));
}
function nearest(pal, r, g, b, a) {
	let best = 0, bd = Infinity;
	for (let i = 0; i < pal.length; i++) { const p = pal[i], da = p[3] - a, q = Math.min(p[3], a) / 255, d = (3 * (p[0] - r) ** 2 + 6 * (p[1] - g) ** 2 + (p[2] - b) ** 2) * q + 10 * da * da; if (d < bd) { bd = d; best = i; } }
	return best;
}
const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21].map((v) => (v + 0.5) / 64 - 0.5);
const SPREAD = { floyd: [[1, 0, 7 / 16], [-1, 1, 3 / 16], [0, 1, 5 / 16], [1, 1, 1 / 16]], atkinson: [[1, 0, 1 / 8], [2, 0, 1 / 8], [-1, 1, 1 / 8], [0, 1, 1 / 8], [1, 1, 1 / 8], [0, 2, 1 / 8]] };
/* fit(r, g, b, a) -> [r, g, b, a, code]; step: distance between two levels */
function quantize(m, fit, dither, step) {
	const { w, h } = m, o = image(w, h), code = new Uint32Array(w * h), k = SPREAD[dither], s = k ? Float32Array.from(m.d) : m.d;
	for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
		const t = dither === 'bayer' ? BAYER[(y & 7) * 8 + (x & 7)] * step : 0, a = m.d[i + 3], r = clamp8(s[i] + t), g = clamp8(s[i + 1] + t), b = clamp8(s[i + 2] + t), q = fit(r, g, b, a);
		o.d[i] = q[0]; o.d[i + 1] = q[1]; o.d[i + 2] = q[2]; o.d[i + 3] = q[3]; code[i >> 2] = q[4];
		if (k && a > 7) for (const [dx, dy, f] of k) { const X = x + dx, Y = y + dy; if (X < 0 || X >= w || Y >= h) continue; const j = (Y * w + X) * 4; s[j] += (r - q[0]) * f; s[j + 1] += (g - q[1]) * f; s[j + 2] += (b - q[2]) * f; }
	}
	return { view: o, code };
}
function pack(code, w, h, bits, lsb) {
	const row = Math.ceil((w * bits) / 8), o = new Uint8Array(row * h);
	for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const b = x * bits, k = y * row + (b >> 3); o[k] |= lsb ? code[y * w + x] << (b & 7) : code[y * w + x] << (8 - bits - (b & 7)); }
	return o;
}

/* Turns a picture into a board format.
 * opts: { dither, level (0..255, for 1 bit), invert, palette (name), bg (colour under see-through parts), swap (RGB565 high byte first) }
 * -> { data: Uint8Array (little endian), view: the picture as the board shows it, pal, words } */
/* rows of runs, as zl_ui_draw.c reads them: palette (i8), where each row starts, then n < 128: n + 1 pixels, else one pixel n - 126 times */
function packRle(u, w, h, n, head) {
	const o = new Out(); o.raw(u.subarray(0, head)); const rows = [], body = new Out(); let at = head + h * 4;
	for (let y = 0; y < h; y++) {
		rows.push(at); const r = u.subarray(head + y * w * n, head + (y + 1) * w * n), same = (a, b) => { for (let k = 0; k < n; k++) if (r[a * n + k] !== r[b * n + k]) return false; return true; };
		for (let x = 0; x < w;) {
			let run = 1; while (x + run < w && run < 129 && same(x, x + run)) run++;
			if (run > 1) { body.b(run + 126).raw(r.subarray(x * n, (x + 1) * n)); at += 1 + n; x += run; continue; }
			let lit = 1; while (x + lit < w && lit < 128 && (x + lit + 1 >= w || !same(x + lit, x + lit + 1))) lit++;
			body.b(lit - 1).raw(r.subarray(x * n, (x + lit) * n)); at += 1 + lit * n; x += lit;
		}
	}
	for (const v of rows) o.le(v, 4);
	return o.raw(body.out).out;
}
function unpackRle(u, w, h, n, head) {
	const o = new Uint8Array(head + w * h * n); o.set(u.subarray(0, head)); const v = new DataView(u.buffer, u.byteOffset, u.length);
	for (let y = 0; y < h; y++) { let p = v.getUint32(head + y * 4, true), k = head + y * w * n; const e = k + w * n; while (k < e) { const c = u[p++]; if (c < 128) { o.set(u.subarray(p, p + (c + 1) * n), k); p += (c + 1) * n; k += (c + 1) * n; } else { for (let i = 0; i < c - 126; i++, k += n) o.set(u.subarray(p, p + n), k); p += n; } } }
	return o;
}
export function toPixels(m, id, opts = {}) {
	const f = pixelFormat(id);
	if (!f) throw new Error('No pixel format "' + id + '".');
	if (f.rle) { const r = toPixels(m, f.rle, opts); return { ...r, data: packRle(r.data, m.w, m.h, f.bits / 8, f.pal ? 1024 : 0) }; }
	const dither = opts.dither || 'none', level = opts.level ?? 128, { w, h } = m;
	if (!f.alpha) m = background(m, opts.bg || '#000000');
	if (f.mono) {
		/* a mask uses the shape: what is see-through is off; an opaque picture uses its dark parts */
		const shape = f.mask && hasAlpha(m), src = image(w, h);
		for (let i = 0; i < src.d.length; i += 4) { let v = shape ? m.d[i + 3] : luma(m.d[i], m.d[i + 1], m.d[i + 2]); if (f.mask && !shape) v = 255 - v; if (opts.invert) v = 255 - v; src.d[i] = src.d[i + 1] = src.d[i + 2] = clamp8(v + 128 - level); src.d[i + 3] = 255; }
		const { view, code } = quantize(src, (r) => (r >= 128 ? [255, 255, 255, 255, 1] : [0, 0, 0, 255, 0]), dither, 255);
		if (f.mask) for (let i = 0; i < code.length; i++) { view.d[i * 4 + 3] = code[i] * 255; }
		let data;
		if (id === 'mono_page') { data = new Uint8Array(w * Math.ceil(h / 8)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (code[y * w + x]) data[(y >> 3) * w + x] |= 1 << (y & 7); }
		else data = pack(code, w, h, 1, id === 'mono_lsb');
		return { data, view };
	}
	if (f.mask) {
		const shape = hasAlpha(m), data = new Uint8Array(w * h), view = image(w, h);
		for (let i = 0, p = 0; i < data.length; i++, p += 4) { let v = shape ? m.d[p + 3] : 255 - luma(m.d[p], m.d[p + 1], m.d[p + 2]); if (opts.invert) v = 255 - v; data[i] = Math.round(v); view.d.set([255, 255, 255, data[i]], p); }
		return { data, view };
	}
	if (f.gray) {
		const n = f.gray - 1, { view, code } = quantize(m, (r, g, b) => { let l = luma(r, g, b); if (opts.invert) l = 255 - l; const c = Math.round((l / 255) * n), v = (c * 255) / n; return [v, v, v, 255, c]; }, dither, 255 / n);
		return { data: f.bits === 8 ? Uint8Array.from(code) : pack(code, w, h, f.bits), view };
	}
	if (f.pal) {
		const fixed = PALETTES[opts.palette], own = fixed && fixed.length <= f.pal ? fixed.map((c) => [...hex(c), 255]) : null;
		if (own && hasAlpha(m)) { if (own.length < f.pal) own.push([0, 0, 0, 0]); else m = background(m, opts.bg || '#000000'); }
		const pal = own || bestPalette(m, f.pal), memo = new Map();
		const fit = (r, g, b, a) => { const k = ((a >> 2) << 24 | (r & 252) << 16 | (g & 252) << 8 | (b & 252)) >>> 0; let i = memo.get(k); if (i === undefined || pal.length > 200) memo.set(k, (i = nearest(pal, r, g, b, a))); return [...pal[i], i]; };
		const { view, code } = quantize(m, fit, dither, 255 / Math.cbrt(f.pal)), ix = pack(code, w, h, f.bits), data = new Uint8Array(f.pal * 4 + ix.length);
		pal.forEach((p, i) => data.set([p[2], p[1], p[0], p[3]], i * 4));
		data.set(ix, f.pal * 4);
		return { data, view, pal };
	}
	if (id === 'argb8888') { const data = new Uint8Array(w * h * 4); for (let i = 0; i < data.length; i += 4) { data[i] = m.d[i + 2]; data[i + 1] = m.d[i + 1]; data[i + 2] = m.d[i]; data[i + 3] = m.d[i + 3]; } return { data, view: m }; }
	if (id === 'rgb888') { const data = new Uint8Array(w * h * 3); for (let i = 0, j = 0; j < data.length; i += 4) { data[j++] = m.d[i]; data[j++] = m.d[i + 1]; data[j++] = m.d[i + 2]; } return { data, view: m }; }
	if (id === 'rgb332') {
		const e = (v, n) => Math.round((v / 255) * n), { view, code } = quantize(m, (r, g, b) => { const R = e(r, 7), G = e(g, 7), B = e(b, 3); return [R << 5 | R << 2 | R >> 1, G << 5 | G << 2 | G >> 1, B * 85, 255, R << 5 | G << 2 | B]; }, dither, 48);
		return { data: Uint8Array.from(code), view };
	}
	const { view, code } = quantize(m, (r, g, b) => { const R = Math.round((r * 31) / 255), G = Math.round((g * 63) / 255), B = Math.round((b * 31) / 255); return [R << 3 | R >> 2, G << 2 | G >> 4, B << 3 | B >> 2, 255, R << 11 | G << 5 | B]; }, dither, 8);
	const data = new Uint8Array(w * h * 2);
	for (let i = 0; i < code.length; i++) { data[i * 2 + (opts.swap ? 1 : 0)] = code[i]; data[i * 2 + (opts.swap ? 0 : 1)] = code[i] >> 8; }
	return { data, view };
}
/* raw board pixels -> a picture (to open a .bin or a C array again) */
export function fromPixels(u, id, w, h) {
	const f = pixelFormat(id); if (f.rle) return fromPixels(unpackRle(u, w, h, f.bits / 8, f.pal ? 1024 : 0), f.rle, w, h);
	const o = image(w, h), row = Math.ceil((w * f.bits) / 8), base = f.pal ? f.pal * 4 : 0;
	for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
		const i = (y * w + x) * 4, k = y * w + x, bit = x * f.bits, sub = () => (u[base + y * row + (bit >> 3)] >> (8 - f.bits - (bit & 7))) & ((1 << f.bits) - 1);
		let p;
		if (id === 'rgb565') { const v = u[k * 2] | u[k * 2 + 1] << 8, r = v >> 11, g = v >> 5 & 63, b = v & 31; p = [r << 3 | r >> 2, g << 2 | g >> 4, b << 3 | b >> 2, 255]; }
		else if (id === 'argb8888') p = [u[k * 4 + 2], u[k * 4 + 1], u[k * 4], u[k * 4 + 3]];
		else if (id === 'rgb888') p = [u[k * 3], u[k * 3 + 1], u[k * 3 + 2], 255];
		else if (id === 'rgb332') { const v = u[k], r = v >> 5, g = v >> 2 & 7; p = [r << 5 | r << 2 | r >> 1, g << 5 | g << 2 | g >> 1, (v & 3) * 85, 255]; }
		else if (f.pal) { const c = sub() * 4; p = [u[c + 2], u[c + 1], u[c], u[c + 3]]; }
		else if (f.gray) { const v = (sub() * 255) / (f.gray - 1); p = [v, v, v, 255]; }
		else if (id === 'a8') p = [255, 255, 255, u[k]];
		else { const v = (id === 'mono_page' ? u[(y >> 3) * w + x] >> (y & 7) : id === 'mono_lsb' ? u[y * row + (x >> 3)] >> (x & 7) : sub()) & 1; p = f.mask ? [255, 255, 255, v * 255] : [v * 255, v * 255, v * 255, 255]; }
		o.d.set(p, i);
	}
	return o;
}

/* ------------------------------------------------------------- C code */

const cname = (s) => String(s || 'image').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^(\d)/, '_$1') || 'image';
export function cBytes(u, per = 16) { const o = []; for (let i = 0; i < u.length; i += per) o.push('\t' + Array.from(u.subarray(i, i + per), (b) => '0x' + b.toString(16).padStart(2, '0')).join(', ')); return o.join(',\n'); }
export function cWords(u, bytes, per = 12) {
	const n = u.length / bytes, o = [];
	for (let i = 0; i < n; i += per) { const l = []; for (let j = i; j < Math.min(n, i + per); j++) { let v = 0; for (let b = bytes - 1; b >= 0; b--) v = v * 256 + u[j * bytes + b]; l.push('0x' + v.toString(16).padStart(bytes * 2, '0')); } o.push('\t' + l.join(', ')); }
	return o.join(',\n');
}
/* the libraries a .h file can be made for, and the pixel formats each one takes */
export const LIBS = {
	zerolag: { name: 'zerolag-ui', takes: PIXELS.filter((p) => p.zl).map((p) => p.id) },
	zll: { name: 'zerolag-ui lite', takes: ['mono_page'] },
	tft: { name: 'TFT_eSPI', takes: ['rgb565', 'rgb332', 'mono_lsb', 'mono'] },
	gfx: { name: 'Adafruit GFX', takes: ['rgb565', 'mono', 'mono_lsb', 'l8'] },
	u8g2: { name: 'U8g2', takes: ['mono_lsb'] },
	lvgl: { name: 'LVGL 9', takes: ['rgb565', 'argb8888', 'i1', 'i2', 'i4', 'i8', 'l8', 'a8', 'a1'] },
	plain: { name: 'Plain C array', takes: PIXELS.map((p) => p.id) },
};
/* frames: [{ data, ms }] of one format and size -> the text of a .h file */
export function cHeader({ name, id, w, h, frames, lib = 'plain', swap = false }) {
	const f = pixelFormat(id), n = cname(name), many = frames.length > 1, N = n.toUpperCase(), size = frames.reduce((a, x) => a + x.data.length, 0);
	const word = id === 'rgb565' ? 2 : id === 'argb8888' && lib !== 'lvgl' ? 4 : 1, T = word === 2 ? 'uint16_t' : word === 4 ? 'uint32_t' : 'uint8_t', px = (k) => (many ? `${n}_${k}` : n) + (lib === 'zerolag' || lib === 'lvgl' ? '_px' : '');
	const args = { tft: { rgb565: `tft.setSwapBytes(${swap ? 'false' : 'true'});\n *   tft.pushImage(0, 0, ${w}, ${h}, ${px(0)});`, rgb332: `tft.pushImage(0, 0, ${w}, ${h}, ${px(0)}, true);`, mono_lsb: `tft.drawXBitmap(0, 0, ${px(0)}, ${w}, ${h}, TFT_WHITE);`, mono: `tft.drawBitmap(0, 0, ${px(0)}, ${w}, ${h}, TFT_WHITE);` },
		gfx: { rgb565: `display.drawRGBBitmap(0, 0, ${px(0)}, ${w}, ${h});`, mono: `display.drawBitmap(0, 0, ${px(0)}, ${w}, ${h}, 1);`, mono_lsb: `display.drawXBitmap(0, 0, ${px(0)}, ${w}, ${h}, 1);`, l8: `display.drawGrayscaleBitmap(0, 0, ${px(0)}, ${w}, ${h});` },
		u8g2: { mono_lsb: `u8g2.drawXBMP(0, 0, ${w}, ${h}, ${px(0)});` }, zll: { mono_page: `zll_icon(&obj, 0, 0, ${px(0)}, ${w}, ${h});` } };
	const how = lib === 'zerolag' ? (many ? `zl_ui_obj *im = zl_ui_image_create(parent, &${n}[0]);\n *   zl_ui_image_set_frames(im, ${n}, ${n}_ms, ${frames.length}, true);` : `zl_ui_image_create(parent, &${n});`) : lib === 'lvgl' ? `lv_image_set_src(img, &${n}${many ? '_0' : ''});` : args[lib]?.[id];
	const o = [`/* ${n}: ${w} x ${h} pixels, ${f.name}${swap && id === 'rgb565' ? ' (high byte first)' : ''}${many ? `, ${frames.length} frames` : ''}, ${size.toLocaleString('en-US')} bytes. Made with zerolag-ui Studio.`, ...(how ? [' * Use it:', ' *   ' + how] : []), ' */', '#pragma once', ''];
	if (lib === 'zerolag') o.push('#include "zl_ui.h"', ''); else if (lib === 'lvgl') o.push('#include "lvgl.h"', '');
	else o.push('#include <stdint.h>', '#ifdef __AVR__', '#include <avr/pgmspace.h>', '#elif !defined(PROGMEM)', '#define PROGMEM', '#endif', '', `#define ${N}_W ${w}`, `#define ${N}_H ${h}`, '');
	frames.forEach((x, k) => {
		const c = word > 1 ? x.data.length / word : x.data.length, prog = lib === 'zerolag' || lib === 'lvgl' ? '' : ' PROGMEM';
		o.push(`static const ${T} ${px(k)}[${c}]${prog} = {`, word > 1 ? cWords(x.data, word) : cBytes(x.data), '};');
		if (lib === 'lvgl') { const cf = { rgb565: 'RGB565', argb8888: 'ARGB8888', i1: 'I1', i2: 'I2', i4: 'I4', i8: 'I8', l8: 'L8', a8: 'A8', a1: 'A1' }[id]; o.push(`static const lv_image_dsc_t ${many ? `${n}_${k}` : n} = {`, `\t.header = { .magic = LV_IMAGE_HEADER_MAGIC, .cf = LV_COLOR_FORMAT_${cf}, .w = ${w}, .h = ${h}, .stride = ${Math.ceil((w * f.bits) / 8)} },`, `\t.data_size = sizeof ${px(k)}, .data = (const uint8_t *)${px(k)},`, '};'); }
	});
	if (lib === 'zerolag') o.push(many ? `static const zl_ui_image_dsc ${n}[${frames.length}] = {\n${frames.map((x, k) => `\t{ ${w}, ${h}, ${f.zl}, ${px(k)} },`).join('\n')}\n};\nstatic const uint16_t ${n}_ms[${frames.length}] = { ${frames.map((x) => x.ms || 100).join(', ')} };` : `static const zl_ui_image_dsc ${n} = { ${w}, ${h}, ${f.zl}, ${px(0)} };`);
	else if (many && lib !== 'lvgl') o.push(`#define ${N}_FRAMES ${frames.length}`, `static const ${T} *const ${n}_frames[${frames.length}] = { ${frames.map((x, k) => px(k)).join(', ')} };`, `static const uint16_t ${n}_ms[${frames.length}] = { ${frames.map((x) => x.ms || 100).join(', ')} };`);
	return o.join('\n') + '\n';
}

/* ---------------------------------------------------------- file writers */

class Out { constructor(n = 1024) { this.u = new Uint8Array(n); this.n = 0; } need(k) { if (this.n + k > this.u.length) { const v = new Uint8Array(Math.max(this.u.length * 2, this.n + k)); v.set(this.u); this.u = v; } } b(...v) { this.need(v.length); for (const x of v) this.u[this.n++] = x; return this; } raw(a) { this.need(a.length); this.u.set(a, this.n); this.n += a.length; return this; } le(v, k) { for (let i = 0; i < k; i++) { this.b(v & 255); v = Math.floor(v / 256); } return this; } be(v, k) { for (let i = k - 1; i >= 0; i--) this.b(Math.floor(v / 256 ** i) & 255); return this; } s(t) { for (const c of t) this.b(c.charCodeAt(0)); return this; } get out() { return this.u.slice(0, this.n); } }

export function encodeBMP(m, bits = 24, opts = {}) {
	const { w, h } = m, row = Math.ceil((w * bits) / 32) * 4, o = new Out();
	let pal = [], code = null;
	if (bits <= 8) { const id = { 1: 'i1', 4: 'i4', 8: 'i8' }[bits], b = background(m, opts.bg || '#ffffff'), q = bits === 1 ? toPixels(b, 'mono', opts) : toPixels(b, id, opts); pal = bits === 1 ? [[0, 0, 0], [255, 255, 255]] : q.pal; code = bits === 1 ? q.data : q.data.subarray((1 << bits) * 4); }
	else m = bits === 32 ? m : background(m, opts.bg || '#ffffff');
	const n = bits <= 8 ? 1 << bits : 0, masks = bits === 16 ? 12 : 0, off = 54 + masks + n * 4;
	o.s('BM').le(off + row * h, 4).le(0, 4).le(off, 4).le(40, 4).le(w, 4).le(h, 4).le(1, 2).le(bits, 2).le(bits === 16 ? 3 : 0, 4).le(row * h, 4).le(2835, 4).le(2835, 4).le(n, 4).le(0, 4);
	if (masks) o.le(0xF800, 4).le(0x07E0, 4).le(0x001F, 4);
	for (let i = 0; i < n; i++) { const p = pal[i] || [0, 0, 0]; o.b(p[2], p[1], p[0], 0); }
	const src = bits === 16 ? toPixels(m, 'rgb565', opts).data : code, sr = bits === 16 ? w * 2 : Math.ceil((w * bits) / 8);
	for (let y = h - 1; y >= 0; y--) {
		const l = new Uint8Array(row);
		if (src) l.set(src.subarray(y * sr, y * sr + sr)); else for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, k = x * (bits / 8); l[k] = m.d[i + 2]; l[k + 1] = m.d[i + 1]; l[k + 2] = m.d[i]; if (bits === 32) l[k + 3] = m.d[i + 3]; }
		o.raw(l);
	}
	return o.out;
}
export function encodePNM(m, kind = 'ppm', opts = {}) {
	const { w, h } = m, o = new Out(), b = background(m, opts.bg || '#ffffff');
	if (kind === 'pbm') return o.s(`P4\n${w} ${h}\n`).raw(toPixels(b, 'mono', { ...opts, invert: !opts.invert, level: 255 - (opts.level ?? 128) + 1 }).data).out;
	if (kind === 'pgm') return o.s(`P5\n${w} ${h}\n255\n`).raw(toPixels(b, 'l8', opts).data).out;
	return o.s(`P6\n${w} ${h}\n255\n`).raw(toPixels(b, 'rgb888', opts).data).out;
}
export function encodeXBM(m, name, opts = {}) {
	const n = cname(name), q = toPixels(background(m, opts.bg || '#ffffff'), 'mono_lsb', opts);
	return new TextEncoder().encode(`#define ${n}_width ${m.w}\n#define ${n}_height ${m.h}\nstatic unsigned char ${n}_bits[] = {\n${cBytes(q.data, 12)}\n};\n`);
}
export function encodeTGA(m) { const o = new Out(); o.b(0, 0, 2, 0, 0, 0, 0, 0).le(0, 4).le(m.w, 2).le(m.h, 2).b(32, 0x28); return o.raw(toPixels(m, 'argb8888').data).out; }
export function encodeQOI(m) {
	const o = new Out(m.w * m.h + 64), s = m.d, ix = new Uint32Array(64), n = s.length;
	o.s('qoif').be(m.w, 4).be(m.h, 4).b(4, 0);
	let r = 0, g = 0, b = 0, a = 255, run = 0;
	for (let i = 0; i < n; i += 4) {
		const R = s[i], G = s[i + 1], B = s[i + 2], A = s[i + 3];
		if (R === r && G === g && B === b && A === a) { if (++run === 62 || i === n - 4) { o.b(0xC0 | (run - 1)); run = 0; } continue; }
		if (run) { o.b(0xC0 | (run - 1)); run = 0; }
		const k = (R * 3 + G * 5 + B * 7 + A * 11) % 64, v = (R << 24 | G << 16 | B << 8 | A) >>> 0;
		if (ix[k] === v) o.b(k);
		else {
			ix[k] = v;
			if (A !== a) o.b(0xFF, R, G, B, A);
			else {
				const dr = (R - r) << 24 >> 24, dg = (G - g) << 24 >> 24, db = (B - b) << 24 >> 24, rg = dr - dg, bg = db - dg;
				if (dr > -3 && dr < 2 && dg > -3 && dg < 2 && db > -3 && db < 2) o.b(0x40 | (dr + 2) << 4 | (dg + 2) << 2 | (db + 2));
				else if (dg > -33 && dg < 32 && rg > -9 && rg < 8 && bg > -9 && bg < 8) o.b(0x80 | (dg + 32), (rg + 8) << 4 | (bg + 8));
				else o.b(0xFE, R, G, B);
			}
		}
		r = R; g = G; b = B; a = A;
	}
	return o.b(0, 0, 0, 0, 0, 0, 0, 1).out;
}
/* frames: [{ img, ms }]. Each frame gets its own 255 colours. */
export function encodeGIF(frames, opts = {}) {
	const { w, h } = frames[0].img, o = new Out(w * h);
	o.s('GIF89a').le(w, 2).le(h, 2).b(0x70, 0, 0);
	if (frames.length > 1) o.b(0x21, 0xFF, 11).s('NETSCAPE2.0').b(3, 1, 0, 0, 0);
	for (const { img, ms } of frames) {
		const see = hasAlpha(img), src = see ? (() => { const c = image(w, h, img.d.slice()); for (let i = 3; i < c.d.length; i += 4) c.d[i] = c.d[i] < 128 ? 0 : 255; return c; })() : img;
		const pal = bestPalette(src, 256), memo = new Map(), clear = pal.findIndex((p) => p[3] === 0);
		const { code } = quantize(src, (r, g, b, a) => { const k = (a << 24 | r << 16 | g << 8 | b) >>> 0; let i = memo.get(k); if (i === undefined) memo.set(k, (i = nearest(pal, r, g, b, a))); return [...pal[i], i]; }, opts.dither || 'none', 40);
		o.b(0x21, 0xF9, 4, (see ? 2 : 1) << 2 | (clear >= 0 ? 1 : 0)).le(Math.max(2, Math.round((ms || 100) / 10)), 2).b(Math.max(0, clear), 0);
		o.b(0x2C).le(0, 4).le(w, 2).le(h, 2).b(0x87);
		for (let i = 0; i < 256; i++) { const p = pal[i] || [0, 0, 0]; o.b(p[0], p[1], p[2]); }
		o.b(8);
		const bytes = []; let acc = 0, nb = 0, size = 9, next = 258, dict = new Map();
		const put = (v) => { acc |= v << nb; nb += size; while (nb >= 8) { bytes.push(acc & 255); acc >>>= 8; nb -= 8; } };
		put(256);
		let cur = code[0];
		for (let i = 1; i < code.length; i++) { const k = cur * 256 + code[i], e = dict.get(k); if (e !== undefined) { cur = e; continue; } put(cur); if (next < 4096) { dict.set(k, next); if (next++ === 1 << size && size < 12) size++; } else { put(256); dict = new Map(); size = 9; next = 258; } cur = code[i]; }
		put(cur); put(257); if (nb) bytes.push(acc & 255);
		for (let i = 0; i < bytes.length; i += 255) { const p = bytes.slice(i, i + 255); o.b(p.length).raw(p); }
		o.b(0);
	}
	return o.b(0x3B).out;
}
/* pngs: [{ w, h, png }] -> .ico */
export function encodeICO(list) { const o = new Out(); let at = 6 + 16 * list.length; o.le(0, 2).le(1, 2).le(list.length, 2); for (const p of list) { o.b(p.w & 255, p.h & 255, 0, 0).le(1, 2).le(32, 2).le(p.png.length, 4).le(at, 4); at += p.png.length; } for (const p of list) o.raw(p.png); return o.out; }

/* ---------------------------------------------------------- file readers
 * decode(bytes, name) -> { frames: [{ img, ms }], kind } or null for
 * the kinds that open.js reads (JPG, PNG, WebP, AVIF, HEIC, ICO, SVG) */

const u16 = (u, o) => u[o] | u[o + 1] << 8, u32 = (u, o) => (u[o] | u[o + 1] << 8 | u[o + 2] << 16 | u[o + 3] << 24) >>> 0, b16 = (u, o) => u[o] << 8 | u[o + 1], b32 = (u, o) => (u[o] << 24 | u[o + 1] << 16 | u[o + 2] << 8 | u[o + 3]) >>> 0;
const str = (u, o, n) => String.fromCharCode(...u.subarray(o, o + n));
const okSize = (w, h) => { if (!(w > 0 && h > 0) || w > 20000 || h > 20000 || w * h > 1e8) throw new Error('the picture size in the file is not usable'); };
async function inflate(u, raw) { const s = new Blob([u]).stream().pipeThrough(new DecompressionStream(raw ? 'deflate-raw' : 'deflate')); return new Uint8Array(await new Response(s).arrayBuffer()); }

export async function decode(u, name = '') {
	const one = (img, kind) => ({ frames: [{ img, ms: 100 }], kind });
	const m = str(u, 0, 4);
	if (m === 'GIF8') return { frames: readGIF(u), kind: 'GIF' };
	if (m === 'qoif') return one(readQOI(u), 'QOI');
	if (m.startsWith('BM')) return one(readBMP(u), 'BMP');
	if (/^P[1-6]\s/.test(str(u, 0, 3)) || /^P[1-6]#/.test(str(u, 0, 3))) return one(readPNM(u), 'PNM');
	if (m === 'II*\0' || m === 'MM\0*') return one(await readTIFF(u), 'TIFF');
	if (m === '8BPS') return one(readPSD(u), 'PSD');
	if (/\.tga$/i.test(name)) return one(readTGA(u), 'TGA');
	if (/\.(xbm|h|c|hpp|ino|txt)$/i.test(name) || /^\s*(#define|\/[/*]|static|const)/.test(str(u, 0, Math.min(200, u.length)))) { const r = readC(new TextDecoder().decode(u)); if (r) return one(r, 'C code'); }
	return null;
}
export function readBMP(u) {
	const off = u32(u, 10), hs = u32(u, 14), old = hs === 12, w = old ? u16(u, 18) : u32(u, 18) | 0, H = old ? u16(u, 20) : u32(u, 22) | 0, h = Math.abs(H), bits = u16(u, old ? 24 : 28), comp = old ? 0 : u32(u, 30);
	okSize(w, h);
	const o = image(w, h), row = Math.ceil((w * bits) / 32) * 4, pn = bits <= 8 ? (old ? 0 : u32(u, 46)) || 1 << bits : 0, ps = old ? 3 : 4, pb = 14 + hs, Y = (y) => (H > 0 ? h - 1 - y : y);
	const col = (i) => (i < pn ? [u[pb + i * ps + 2], u[pb + i * ps + 1], u[pb + i * ps], 255] : [0, 0, 0, 255]);
	if (comp === 1 || comp === 2) {
		let p = off, x = 0, y = 0; const set = (i) => { if (x < w && y < h) o.d.set(col(i), (Y(y) * w + x) * 4); x++; };
		for (let i = 3; i < o.d.length; i += 4) o.d[i] = 255;
		while (p < u.length) { const n = u[p++], v = u[p++]; if (n) { for (let i = 0; i < n; i++) set(comp === 1 ? v : i & 1 ? v & 15 : v >> 4); } else if (v === 0) { x = 0; y++; } else if (v === 1) break; else if (v === 2) { x += u[p++]; y += u[p++]; } else { for (let i = 0; i < v; i++) set(comp === 1 ? u[p + i] : i & 1 ? u[p + (i >> 1)] & 15 : u[p + (i >> 1)] >> 4); const b = comp === 1 ? v : (v + 1) >> 1; p += b + (b & 1); } }
		return o;
	}
	if (comp && comp !== 3 && comp !== 6) throw new Error('this BMP holds a JPG or PNG inside, which is not supported');
	const mk = comp === 3 || comp === 6 ? [u32(u, 54), u32(u, 58), u32(u, 62), hs >= 56 || comp === 6 ? u32(u, 66) : 0] : bits === 16 ? [0x7C00, 0x3E0, 0x1F, 0] : [0xFF0000, 0xFF00, 0xFF, bits === 32 ? 0xFF000000 : 0];
	const ch = mk.map((k) => { if (!k) return null; let s = 0; while (!((k >>> s) & 1)) s++; return [k, s, k >>> s]; });
	let any = false;
	for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
		const i = (Y(y) * w + x) * 4, q = off + y * row;
		if (bits <= 8) { const b = x * bits; o.d.set(col((u[q + (b >> 3)] >> (8 - bits - (b & 7))) & ((1 << bits) - 1)), i); continue; }
		if (bits === 24) { o.d[i] = u[q + x * 3 + 2]; o.d[i + 1] = u[q + x * 3 + 1]; o.d[i + 2] = u[q + x * 3]; o.d[i + 3] = 255; continue; }
		const v = bits === 16 ? u16(u, q + x * 2) : u32(u, q + x * 4);
		for (let c = 0; c < 4; c++) o.d[i + c] = ch[c] ? (((v & ch[c][0]) >>> ch[c][1]) * 255) / ch[c][2] : 255;
		any ||= o.d[i + 3] > 0;
	}
	if (bits === 32 && !any) for (let i = 3; i < o.d.length; i += 4) o.d[i] = 255;   /* the 4th byte was only a filler */
	return o;
}
export function readQOI(u) {
	const w = b32(u, 4), h = b32(u, 8); okSize(w, h);
	const o = image(w, h), d = o.d, ix = new Uint8Array(256); let p = 14, r = 0, g = 0, b = 0, a = 255, run = 0;
	for (let i = 0; i < d.length; i += 4) {
		if (run) run--; else if (p < u.length - 8) {
			const t = u[p++];
			if (t === 0xFE) { r = u[p++]; g = u[p++]; b = u[p++]; } else if (t === 0xFF) { r = u[p++]; g = u[p++]; b = u[p++]; a = u[p++]; }
			else if (t >> 6 === 0) { const k = t * 4; r = ix[k]; g = ix[k + 1]; b = ix[k + 2]; a = ix[k + 3]; }
			else if (t >> 6 === 1) { r = (r + (t >> 4 & 3) - 2) & 255; g = (g + (t >> 2 & 3) - 2) & 255; b = (b + (t & 3) - 2) & 255; }
			else if (t >> 6 === 2) { const v = u[p++], dg = (t & 63) - 32; r = (r + dg - 8 + (v >> 4)) & 255; g = (g + dg) & 255; b = (b + dg - 8 + (v & 15)) & 255; }
			else run = t & 63;
			const k = ((r * 3 + g * 5 + b * 7 + a * 11) % 64) * 4; ix[k] = r; ix[k + 1] = g; ix[k + 2] = b; ix[k + 3] = a;
		}
		d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a;
	}
	return o;
}
export function readPNM(u) {
	let p = 2; const t = u[1] - 48, sp = (c) => c === 32 || (c > 8 && c < 14);
	const num = () => { for (;;) { while (sp(u[p])) p++; if (u[p] === 35) { while (p < u.length && u[p] !== 10) p++; continue; } break; } let v = 0; while (u[p] > 47 && u[p] < 58) v = v * 10 + u[p++] - 48; return v; };
	const w = num(), h = num(), max = t === 1 || t === 4 ? 1 : num(); okSize(w, h);
	const o = image(w, h), n = t % 3 === 0 ? 3 : 1, wide = max > 255;
	if (t > 3) p++;
	for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
		const i = (y * w + x) * 4, v = [0, 0, 0];
		if (t === 4) v[0] = 1 - (u[p + y * Math.ceil(w / 8) + (x >> 3)] >> (7 - (x & 7)) & 1);
		else if (t === 1) { while (u[p] !== 48 && u[p] !== 49 && p < u.length) p++; v[0] = 49 - u[p++]; }
		else for (let c = 0; c < n; c++) v[c] = t < 4 ? num() : wide ? (p += 2, b16(u, p - 2)) : u[p++];
		for (let c = 0; c < 3; c++) o.d[i + c] = ((n === 3 ? v[c] : v[0]) * 255) / max;
		o.d[i + 3] = 255;
	}
	return o;
}
export function readTGA(u) {
	const t = u[2], w = u16(u, 12), h = u16(u, 14), bits = u[16], top = u[17] & 32, ab = u[17] & 15, cm = u[1], cl = u16(u, 5), cb = u[7], B = bits >> 3; okSize(w, h);
	const base = 18 + u[0], o = image(w, h), px = (q, b) => { if (b === 1) return [u[q], u[q], u[q], 255]; if (b === 2) { const v = u16(u, q); return [(v >> 10 & 31) * 8.226, (v >> 5 & 31) * 8.226, (v & 31) * 8.226, 255]; } return [u[q + 2], u[q + 1], u[q], b === 4 && ab ? u[q + 3] : 255]; };
	if (![1, 2, 3, 9, 10, 11].includes(t)) throw new Error('this TGA type is not supported');
	let p = base + (cm ? cl * Math.ceil(cb / 8) : 0), run = 0, rle = 0, c = null;
	const read = () => { const v = t % 8 === 1 ? px(base + u[p] * Math.ceil(cb / 8), Math.ceil(cb / 8)) : px(p, B); p += B; return v; };
	for (let k = 0; k < w * h; k++) { if (t > 8) { if (!run) { const x = u[p++]; run = (x & 127) + 1; rle = x & 128; if (rle) c = read(); } if (!rle) c = read(); run--; } else c = read(); const y = Math.floor(k / w); o.d.set(c, ((top ? y : h - 1 - y) * w + (k % w)) * 4); }
	return o;
}
function lzw(u, p, min, n) {   /* GIF: sub-blocks, low bit first */
	const out = new Uint8Array(n), pre = new Uint16Array(4096), suf = new Uint8Array(4096), st = new Uint8Array(4097), clear = 1 << min; let size = min + 1, next = clear + 2, old = -1, first = 0, acc = 0, nb = 0, o = 0, left = 0, end = false;
	for (let i = 0; i < clear; i++) suf[i] = i;
	for (;;) {
		while (nb < size && !end) { if (!left) { left = u[p++]; if (!left || p > u.length) { end = true; break; } } acc |= u[p++] << nb; nb += 8; left--; }
		if (nb < size) break;
		const c = acc & ((1 << size) - 1); acc >>>= size; nb -= size;
		if (c === clear) { size = min + 1; next = clear + 2; old = -1; continue; }
		if (c === clear + 1 || o >= n) break;
		let k = 0, q = c;
		if (old < 0) { out[o++] = first = suf[c]; old = c; continue; }
		if (c >= next) { st[k++] = first; q = old; }
		while (q >= clear) { st[k++] = suf[q]; q = pre[q]; }
		st[k++] = first = suf[q];
		if (next < 4096) { pre[next] = old; suf[next++] = first; if (next === 1 << size && size < 12) size++; }
		old = c;
		while (k && o < n) out[o++] = st[--k];
	}
	return out;
}
export function readGIF(u, max = 300) {
	const w = u16(u, 6), h = u16(u, 8); okSize(w, h);
	let p = 13, gct = null, ctl = { see: -1, ms: 100, dispose: 0 }; const frames = [], cv = image(w, h);
	if (u[10] & 128) { gct = u.subarray(13, 13 + 3 * (2 << (u[10] & 7))); p += gct.length; }
	const skip = () => { while (u[p]) p += u[p] + 1; p++; };
	while (p < u.length && frames.length < max) {
		const t = u[p++];
		if (t === 0x21) { if (u[p++] === 0xF9) { const f = u[p + 1], ms = u16(u, p + 2) * 10; ctl = { see: f & 1 ? u[p + 4] : -1, ms: ms < 20 ? 100 : ms, dispose: f >> 2 & 7 }; } skip(); }
		else if (t === 0x2C) {
			const X = u16(u, p), Y = u16(u, p + 2), W = u16(u, p + 4), H = u16(u, p + 6), f = u[p + 8]; p += 9; let ct = gct;
			if (f & 128) { ct = u.subarray(p, p + 3 * (2 << (f & 7))); p += ct.length; }
			const ix = lzw(u, p + 1, u[p], W * H), was = ctl.dispose === 3 ? cv.d.slice() : null; p++; skip();
			const rows = []; if (f & 64) for (const [a, s] of [[0, 8], [4, 8], [2, 4], [1, 2]]) for (let y = a; y < H; y += s) rows.push(y);
			for (let j = 0; j < H; j++) { const y = Y + (f & 64 ? rows[j] : j); for (let i = 0; i < W; i++) { const c = ix[j * W + i], x = X + i; if (c === ctl.see || x >= w || y >= h || !ct) continue; const k = (y * w + x) * 4; cv.d[k] = ct[c * 3]; cv.d[k + 1] = ct[c * 3 + 1]; cv.d[k + 2] = ct[c * 3 + 2]; cv.d[k + 3] = 255; } }
			frames.push({ img: image(w, h, cv.d.slice()), ms: ctl.ms });
			if (was) cv.d.set(was); else if (ctl.dispose === 2) for (let y = Y; y < Math.min(h, Y + H); y++) cv.d.fill(0, (y * w + X) * 4, (y * w + Math.min(w, X + W)) * 4);
			ctl = { see: -1, ms: 100, dispose: 0 };
		} else break;
	}
	if (!frames.length) throw new Error('the GIF has no picture in it');
	return frames;
}
async function readTIFF(u) {
	const le = u[0] === 0x49, g16 = le ? u16 : b16, g32 = le ? u32 : b32, T = {}, at = g32(u, 4), n = g16(u, at);
	for (let i = 0; i < n; i++) { const e = at + 2 + i * 12, tag = g16(u, e), ty = g16(u, e + 2), c = g32(u, e + 4), sz = { 1: 1, 2: 1, 3: 2, 4: 4 }[ty]; if (!sz || c > 1e6) continue; const o = c * sz > 4 ? g32(u, e + 8) : e + 8; T[tag] = Array.from({ length: c }, (_, k) => (sz === 1 ? u[o + k] : sz === 2 ? g16(u, o + k * 2) : g32(u, o + k * 4))); }
	const w = T[256]?.[0], h = T[257]?.[0], comp = T[259]?.[0] ?? 1, ph = T[262]?.[0] ?? 1, spp = T[277]?.[0] ?? 1, bps = T[258]?.[0] ?? 1, rps = Math.min(h, T[278]?.[0] ?? h), pred = T[317]?.[0] ?? 1; okSize(w, h);
	if (T[322] || !T[273] || (T[284]?.[0] ?? 1) !== 1 || ph > 3 || ![1, 4, 8, 16].includes(bps) || ![1, 5, 8, 32773, 32946].includes(comp)) throw new Error('this kind of TIFF is not supported. Save it as PNG first');
	const o = image(w, h), row = Math.ceil((w * spp * bps) / 8);
	for (let s = 0; s < T[273].length; s++) {
		const rows = Math.min(rps, h - s * rps); let d = u.subarray(T[273][s], T[273][s] + T[279][s]);
		if (comp === 32773) { const q = new Uint8Array(row * rows); let k = 0; for (let i = 0; i < d.length && k < q.length;) { const c = d[i++] << 24 >> 24; if (c >= 0) { q.set(d.subarray(i, Math.min(i + c + 1, i + q.length - k)), k); k += c + 1; i += c + 1; } else if (c !== -128) { q.fill(d[i++], k, k + 1 - c); k += 1 - c; } } d = q; }
		else if (comp === 8 || comp === 32946) d = await inflate(d);
		else if (comp === 5) { const q = new Uint8Array(row * rows); let k = 0, acc = 0, nb = 0, size = 9, dict = [], old = null; const reset = () => { dict = Array.from({ length: 258 }, (_, i) => [i]); size = 9; old = null; }; reset(); for (let i = 0; i <= d.length;) { while (nb < size && i < d.length) { acc = (acc << 8 | d[i++]) & 0xFFFFFF; nb += 8; } if (nb < size) break; const c = acc >> (nb - size) & ((1 << size) - 1); nb -= size; if (c === 257) break; if (c === 256) { reset(); continue; } const e = c < dict.length ? dict[c] : [...old, old[0]]; for (const v of e) if (k < q.length) q[k++] = v; if (old) dict.push([...old, e[0]]); old = e; if (dict.length + 1 >= 1 << size && size < 12) size++; } d = q; }
		if (pred === 2 && bps === 8) { d = d.slice(); for (let y = 0; y < rows; y++) for (let x = spp; x < row; x++) d[y * row + x] += d[y * row + x - spp]; }
		for (let y = 0; y < rows; y++) for (let x = 0; x < w; x++) {
			const v = []; for (let c = 0; c < spp; c++) { const b = (x * spp + c) * bps, q = y * row + (b >> 3); v.push(bps === 16 ? d[q + (le ? 1 : 0)] : bps === 8 ? d[q] : (d[q] >> (8 - bps - (b & 7))) & ((1 << bps) - 1)); }
			const full = bps < 8 ? 255 / ((1 << bps) - 1) : 1, i = ((s * rps + y) * w + x) * 4; let c;
			if (ph === 2) c = v; else if (ph === 3) { const m = T[320], N = 1 << bps; c = [m[v[0]] >> 8, m[N + v[0]] >> 8, m[2 * N + v[0]] >> 8]; } else { const g = ph ? v[0] * full : 255 - v[0] * full; c = [g, g, g]; }
			o.d.set([c[0], c[1], c[2], ph === 2 && spp > 3 ? v[3] : ph < 2 && spp > 1 ? v[1] : 255], i);
		}
	}
	return o;
}
function readPSD(u) {
	const ch = b16(u, 12), h = b32(u, 14), w = b32(u, 18), depth = b16(u, 22), mode = b16(u, 24); okSize(w, h);
	if (depth !== 8 || ![1, 3].includes(mode)) throw new Error('only 8-bit RGB and gray PSD files are supported');
	let p = 26; for (let i = 0; i < 3; i++) p += 4 + b32(u, p);
	const rle = b16(u, p); p += 2; const N = w * h, pl = [], use = Math.min(ch, 4);
	if (rle > 1) throw new Error('this PSD is packed in a way that is not supported');
	let q = p + ch * h * 2;
	for (let c = 0; c < use; c++) { if (!rle) { pl.push(u.subarray(p + c * N, p + c * N + N)); continue; } const o = new Uint8Array(N); for (let y = 0; y < h; y++) { const e = q + b16(u, p + (c * h + y) * 2); let k = y * w; while (q < e) { const n = u[q++] << 24 >> 24; if (n >= 0) { o.set(u.subarray(q, q + n + 1), k); k += n + 1; q += n + 1; } else if (n !== -128) { o.fill(u[q++], k, k + 1 - n); k += 1 - n; } } } pl.push(o); }
	const o = image(w, h), g = mode === 1; for (let i = 0; i < N; i++) o.d.set([pl[0][i], g ? pl[0][i] : pl[1][i], g ? pl[0][i] : pl[2][i], g ? 255 : pl[3] ? pl[3][i] : 255], i * 4);
	return o;
}
/* PNG: all colour types, 1 to 16 bits */
export async function readPNG(u) {
	let p = 8, w, h, bits, ct, il, pal = null, trns = null, icc = null; const idat = [];
	while (p < u.length) { const n = b32(u, p), t = str(u, p + 4, 4), d = u.subarray(p + 8, p + 8 + n); if (t === 'IHDR') { w = b32(d, 0); h = b32(d, 4); bits = d[8]; ct = d[9]; il = d[12]; } else if (t === 'PLTE') pal = d; else if (t === 'tRNS') trns = d; else if (t === 'iCCP') icc = d.subarray(d.indexOf(0) + 2); else if (t === 'IDAT') idat.push(d); else if (t === 'IEND') break; p += 12 + n; }
	okSize(w, h);
	const all = new Uint8Array(idat.reduce((a, x) => a + x.length, 0)); let k = 0; for (const x of idat) { all.set(x, k); k += x.length; }
	const d = await inflate(all), ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct], bpp = Math.max(1, (ch * bits) >> 3), o = image(w, h); let q = 0;
	const pass = il ? [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]] : [[0, 0, 1, 1]];
	for (const [x0, y0, dx, dy] of pass) {
		const W = Math.ceil((w - x0) / dx), H = Math.ceil((h - y0) / dy), row = Math.ceil((W * ch * bits) / 8); if (W <= 0 || H <= 0) continue;
		let up = new Uint8Array(row);
		for (let y = 0; y < H; y++) {
			const f = d[q++], l = d.slice(q, q + row); q += row;
			for (let i = 0; i < row; i++) { const a = i >= bpp ? l[i - bpp] : 0, b = up[i], c = i >= bpp ? up[i - bpp] : 0; if (f === 1) l[i] += a; else if (f === 2) l[i] += b; else if (f === 3) l[i] += (a + b) >> 1; else if (f === 4) { const e = a + b - c, pa = Math.abs(e - a), pb = Math.abs(e - b), pc = Math.abs(e - c); l[i] += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; } }
			for (let x = 0; x < W; x++) {
				const s = (c) => { const b = (x * ch + c) * bits; return bits === 16 ? l[b >> 3] : bits === 8 ? l[b >> 3] : (l[b >> 3] >> (8 - bits - (b & 7))) & ((1 << bits) - 1); }, i = ((y0 + y * dy) * w + x0 + x * dx) * 4, full = bits < 8 && ct !== 3 ? 255 / ((1 << bits) - 1) : 1, v = s(0);
				if (ct === 3) o.d.set([pal[v * 3], pal[v * 3 + 1], pal[v * 3 + 2], trns && v < trns.length ? trns[v] : 255], i);
				else if (ct === 0) o.d.set([v * full, v * full, v * full, trns && bits <= 8 && v === trns[1] ? 0 : 255], i);
				else if (ct === 4) o.d.set([v, v, v, s(1)], i);
				else o.d.set([v, s(1), s(2), ct === 6 ? s(3) : trns && bits === 8 && v === trns[1] && s(1) === trns[3] && s(2) === trns[5] ? 0 : 255], i);
			}
			up = l;
		}
	}
	if (icc) try { toSRGB(o, await inflate(icc)); } catch { /* a damaged profile */ }
	return o;
}
/* the biggest picture of an icon file */
export async function readICO(u) {
	let best = null;
	for (let i = 0; i < u16(u, 4); i++) { const e = 6 + i * 16, w = u[e] || 256, bits = u16(u, e + 6), s = w * 100 + bits; if (!best || s > best.s) best = { s, at: u32(u, e + 12), n: u32(u, e + 8) }; }
	if (!best) throw new Error('the icon file is empty');
	const d = u.subarray(best.at, best.at + best.n); if (d[0] === 0x89) return readPNG(d);
	/* a BMP without its file header, twice as high: the picture, then a 1-bit mask */
	const hs = u32(d, 0), bits = u16(d, 14), pal = bits <= 8 ? (u32(d, 32) || 1 << bits) * 4 : 0, f = new Uint8Array(14 + d.length), v = new DataView(f.buffer), H = u32(d, 8) >> 1;
	f.set([0x42, 0x4d]); v.setUint32(2, f.length, true); v.setUint32(10, 14 + hs + pal, true); f.set(d, 14); v.setUint32(22, H, true);
	const m = readBMP(f), row = Math.ceil((m.w * bits) / 32) * 4, mr = Math.ceil(m.w / 32) * 4, mo = hs + pal + row * m.h;
	if (bits < 32 || !m.d.some((x, i) => i % 4 === 3 && x)) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) m.d[(y * m.w + x) * 4 + 3] = (d[mo + (m.h - 1 - y) * mr + (x >> 3)] >> (7 - (x & 7))) & 1 ? 0 : 255;
	return m;
}
/* JPG, with the decoder of Mozilla's pdf.js; turned the right way up (EXIF) */
export async function readJPG(u) {
	const { JpegImage } = await import(new URL('../../vendor/jpeg-1.6.0/pdfjs-6.5.438-image-decoders.min.mjs', import.meta.url).href), j = new JpegImage();
	j.parse(u); okSize(j.width, j.height);
	const m = image(j.width, j.height, new Uint8ClampedArray(j.getData({ width: j.width, height: j.height, forceRGBA: true })));
	let way = 1; const icc = [];
	for (let p = 2; p + 4 < u.length && u[p] === 0xff && u[p + 1] !== 0xda; p += 2 + b16(u, p + 2)) {
		if (u[p + 1] === 0xe2 && str(u, p + 4, 11) === 'ICC_PROFILE') icc[u[p + 16]] = u.subarray(p + 18, p + 2 + b16(u, p + 2));
		if (u[p + 1] !== 0xe1 || str(u, p + 4, 4) !== 'Exif') continue;
		const o = p + 10, le = u[o] === 0x49, g16 = le ? u16 : b16, g32 = le ? u32 : b32, q = o + g32(u, o + 4);
		for (let i = 0, n = g16(u, q); i < n; i++) if (g16(u, q + 2 + i * 12) === 0x112) way = g16(u, q + 10 + i * 12);
	}
	const f = { 2: (x) => flipH(x), 3: (x) => turn(x, 2), 4: (x) => flipV(x), 5: (x) => flipH(turn(x, 1)), 6: (x) => turn(x, 1), 7: (x) => flipH(turn(x, 3)), 8: (x) => turn(x, 3) }[way];
	const pr = icc.filter(Boolean); if (pr.length) toSRGB(m, Uint8Array.from(pr.flatMap((x) => [...x])));
	return f ? f(m) : m;
}
/* an array in C code (this file's own .h, XBM, or any other): the size comes
 * from #define ..._W/_width or numbers like 128x64 in the text */
export function readC(t) {
	const W = /_(?:w|width)\s+(\d+)/i.exec(t), H = /_(?:h|height)\s+(\d+)/i.exec(t), d = /(\d{1,4})\s*[x×,]\s*(\d{1,4})/.exec(t), w = Number(W?.[1] || d?.[1]), h = Number(H?.[1] || d?.[2]), a = /\{([^{}]*)\}/.exec(t.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ''));
	if (!w || !h || !a) return null;
	const v = (a[1].match(/0x[0-9a-f]+|0b[01]+|\b\d+\b/gi) || []).map(Number), hi = v.reduce((m, x) => Math.max(m, x), 0), px = w * h;
	okSize(w, h);
	if (v.length === px && hi > 0xFFFF) { const u = new Uint8Array(px * 4); v.forEach((x, i) => u.set([x & 255, x >> 8 & 255, x >> 16 & 255, x >>> 24], i * 4)); return fromPixels(u, 'argb8888', w, h); }
	if (v.length === px && (hi > 255 || /uint16_t|short/.test(t))) { const u = new Uint8Array(px * 2), sw = /high byte first/.test(t); v.forEach((x, i) => u.set(sw ? [x >> 8, x & 255] : [x & 255, x >> 8], i * 2)); return fromPixels(u, 'rgb565', w, h); }
	const u = Uint8Array.from(v), n = u.length, is = (id) => new RegExp('\\b' + id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=[,\\s(])').test(t.slice(0, 300));
	for (const p of PIXELS) if (p.rle && is(p.name) && !t.slice(0, 300).includes(p.name + ' (')) { try { return fromPixels(u, p.id, w, h); } catch { /* another format */ } }
	for (const p of PIXELS) if (!p.rle && n === byteSize(p, w, h) && is(p.name) && !(p.id === 'mono' && t.includes('low bit'))) return fromPixels(u, p.id, w, h);
	if (n === Math.ceil(w / 8) * h) return fromPixels(u, /_bits\b|xbm/i.test(t) ? 'mono_lsb' : 'mono', w, h);
	if (n === w * Math.ceil(h / 8)) return fromPixels(u, 'mono_page', w, h);
	for (const id of ['rgb565', 'rgb888', 'argb8888', 'rgb332', 'i4', 'i8']) if (n === byteSize(pixelFormat(id), w, h)) return fromPixels(u, id, w, h);
	return null;
}
