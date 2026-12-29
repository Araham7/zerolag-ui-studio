/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Picture files, SVG, PDF and text, drawn by the same code in every browser
 * and in Node.js (WebAssembly builds in editor/vendor/, see its README.md).
 * Each part is loaded when a file needs it, once. Nothing leaves the device. */

import { image, resize, MAX_SIDE } from './ops.js';
import { toSRGB, p3 } from './icc.js';

const VENDOR = new URL('../../vendor/', import.meta.url).href, NODE = VENDOR.startsWith('file:');
export async function vendorBytes(path) {
	if (NODE) { const { readFile } = await import('node:fs/promises'); return new Uint8Array(await readFile(new URL(VENDOR + path))); }
	const r = await fetch(VENDOR + path);
	if (!r.ok) throw new Error('a part of Studio did not load. Check the internet connection and try again');
	return new Uint8Array(await r.arrayBuffer());
}
const loaded = new Map();
/* one start for each part; a failed one can be tried again */
const once = (k, make) => { if (!loaded.has(k)) loaded.set(k, make().catch((e) => { loaded.delete(k); throw e; })); return loaded.get(k); };
const mod = (path) => import(VENDOR + path);
/* a script made for <script> or require(), as a value */
async function script(path, result) {
	const src = new TextDecoder().decode(await vendorBytes(path)), m = { exports: {} };
	const req = NODE ? (await import('node:module')).createRequire(import.meta.url) : undefined, dir = NODE ? '/' : undefined;
	return new Function('module', 'exports', 'require', '__dirname', '__filename', 'define', src + '\n;return ' + result)(m, m.exports, req, dir, dir && '/x', undefined);
}
const emscripten = (js, wasm) => once(js, async () => {
	globalThis.ImageData ??= class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };
	const [f, w] = await Promise.all([mod(js), vendorBytes(wasm)]);
	return f.default({ noInitialRun: true, wasmBinary: w, instantiateWasm: (imports, ok) => { WebAssembly.instantiate(w, imports).then((r) => ok(r.instance, r.module)); return {}; } });
});
const pixels = (r) => image(r.width, r.height, new Uint8ClampedArray(r.data.buffer, r.data.byteOffset, r.width * r.height * 4));
const str = (u, o, n) => String.fromCharCode(...u.subarray(o, o + n)), b32 = (u, o) => (u[o] << 24 | u[o + 1] << 16 | u[o + 2] << 8 | u[o + 3]) >>> 0, l32 = (u, o) => (u[o] | u[o + 1] << 8 | u[o + 2] << 16 | u[o + 3] << 24) >>> 0, l24 = (u, o) => u[o] | u[o + 1] << 8 | u[o + 2] << 16;
const join = (...p) => { const o = new Uint8Array(p.reduce((a, x) => a + x.length, 0)); let n = 0; for (const x of p) { o.set(x, n); n += x.length; } return o; };

export const zlib = () => once('fflate', () => mod('fflate-0.8.4/browser.js'));
/* zlib format, the same bytes in every browser */
export const deflate = async (b) => (await zlib()).zlibSync(b, { level: 9 });

/* ------------------------------------------------------------- write */

const JPG = { quality: 80, baseline: false, arithmetic: false, progressive: true, optimize_coding: true, smoothing: 0, color_space: 3, quant_table: 3, trellis_multipass: false, trellis_opt_zero: false, trellis_opt_table: false, trellis_loops: 1, auto_subsample: true, chroma_subsample: 2, separate_chroma_quality: false, chroma_quality: 75 };
const WEBP = { quality: 80, target_size: 0, target_PSNR: 0, method: 4, sns_strength: 50, filter_strength: 60, filter_sharpness: 0, filter_type: 1, partitions: 0, segments: 4, pass: 1, show_compressed: 0, preprocessing: 0, autofilter: 0, partition_limit: 0, alpha_compression: 1, alpha_filtering: 1, alpha_quality: 100, lossless: 0, exact: 0, image_hint: 0, emulate_jpeg_size: 0, thread_level: 0, low_memory: 0, near_lossless: 100, use_delta_palette: 0, use_sharp_yuv: 0 };
/* quality 1..100 -> file bytes */
export async function encodeJPG(m, quality = 80) { const c = await emscripten('jpeg-1.6.0/mozjpeg_enc.js', 'jpeg-1.6.0/mozjpeg_enc.wasm'); return new Uint8Array(c.encode(m.d, m.w, m.h, { ...JPG, quality })); }
export async function encodeWebP(m, quality = 80) { const c = await emscripten('webp-1.5.0/webp_enc.js', 'webp-1.5.0/webp_enc.wasm'), r = c.encode(m.d, m.w, m.h, { ...WEBP, quality }); if (!r) throw new Error('WebP could not be written'); return new Uint8Array(r); }

/* -------------------------------------------------------------- read */

/* -> frames [{ img, ms }] */
export async function readWebP(u) {
	const c = await emscripten('webp-1.5.0/webp_dec.js', 'webp-1.5.0/webp_dec.wasm'), one = (x) => { const r = c.decode(x); if (!r) throw new Error('this WebP file is damaged'); return pixels(r); };
	let icc = null, W = 0, H = 0, back = null; const anim = [];
	for (let p = 12; p + 8 <= u.length;) {
		const t = str(u, p, 4), n = l32(u, p + 4), d = u.subarray(p + 8, p + 8 + n);
		if (t === 'VP8X') { W = l24(d, 4) + 1; H = l24(d, 7) + 1; } else if (t === 'ICCP') icc = d; else if (t === 'ANMF') anim.push(d);
		p += 8 + n + (n & 1);
	}
	if (!anim.length) { const m = one(u); toSRGB(m, icc); return [{ img: m, ms: 100 }]; }
	const le = (v, n) => Uint8Array.from({ length: n }, (_, i) => v >> (8 * i) & 255), asc = (s) => Uint8Array.from(s, (x) => x.charCodeAt(0)), out = [];
	let cv = image(W, H);
	for (const d of anim.slice(0, 300)) {
		const x = l24(d, 0) * 2, y = l24(d, 3) * 2, w = l24(d, 6) + 1, h = l24(d, 9) + 1, body = d.subarray(16), alpha = str(body, 0, 4) === 'ALPH';
		const vp8x = alpha ? join(asc('VP8X'), le(10, 4), le(0x10, 4), le(w - 1, 3), le(h - 1, 3)) : new Uint8Array(0);
		const f = one(join(asc('RIFF'), le(4 + vp8x.length + body.length, 4), asc('WEBP'), vp8x, body));
		if (back) { for (let j = 0; j < back.h; j++) cv.d.fill(0, ((back.y + j) * W + back.x) * 4, ((back.y + j) * W + back.x + back.w) * 4); back = null; }
		for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
			const s = (j * w + i) * 4, q = ((y + j) * W + x + i) * 4, a = f.d[s + 3];
			if (a === 255 || d[15] & 2) cv.d.set(f.d.subarray(s, s + 4), q);
			else if (a) { const b = cv.d[q + 3], o = a + (b * (255 - a)) / 255; for (let k = 0; k < 3; k++) cv.d[q + k] = (f.d[s + k] * a + (cv.d[q + k] * b * (255 - a)) / 255) / o; cv.d[q + 3] = o; }
		}
		const img = image(W, H, cv.d.slice()); toSRGB(img, icc);
		out.push({ img, ms: Math.max(10, l24(d, 12)) || 100 });
		if (d[15] & 1) back = { x, y, w, h };
	}
	return out;
}
/* the colour note of an HEIC or AVIF file: a profile, or the number of the colour space */
function colr(m, u) {
	for (let i = 4, n = Math.min(u.length - 12, 262144); i < n; i++) if (u[i] === 0x63 && u[i + 1] === 0x6f && u[i + 2] === 0x6c && u[i + 3] === 0x72) {
		const t = str(u, i + 4, 4), size = b32(u, i - 4);
		if ((t === 'prof' || t === 'rICC') && size < 4e6) return toSRGB(m, u.slice(i + 8, i - 4 + size));
		if (t === 'nclx') return (u[i + 8] << 8 | u[i + 9]) === 12 ? p3(m) : false;
	}
	return false;
}
export async function readAVIF(u) { const c = await emscripten('avif-2.1.1/avif_dec.js', 'avif-2.1.1/avif_dec.wasm'), r = c.decode(u, 8); if (!r) throw new Error('this AVIF file is damaged'); const m = pixels(r); colr(m, u); return m; }
export async function readHEIC(u) {
	const lib = await once('heif', async () => { const [f, wasmBinary] = await Promise.all([script('libheif-1.23.7/libheif.js', 'libheif'), vendorBytes('libheif-1.23.7/libheif.wasm')]); const m = f({ wasmBinary }); return m.ready ? await m.ready : m; });
	const list = new lib.HeifDecoder().decode(u), h = list?.[0]; if (!h) throw new Error('this HEIC photo is damaged or of an unknown kind');
	const m = image(h.get_width(), h.get_height());
	await new Promise((ok, no) => h.display({ data: m.d, width: m.w, height: m.h }, (r) => (r ? ok() : no(new Error('this HEIC photo could not be read')))));
	for (const x of list) x.free?.();
	colr(m, u); return m;
}

/* --------------------------------------------------------------- SVG */

const SCRIPTS = [['devanagari', 'Noto Sans Devanagari', /[\u0900-\u097F\uA8E0-\uA8FF]/], ['arabic', 'Noto Naskh Arabic', /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/], ['bengali', 'Noto Sans Bengali', /[\u0980-\u09FF]/], ['gurmukhi', 'Noto Sans Gurmukhi', /[\u0A00-\u0A7F]/], ['gujarati', 'Noto Sans Gujarati', /[\u0A80-\u0AFF]/], ['oriya', 'Noto Sans Oriya', /[\u0B00-\u0B7F]/], ['tamil', 'Noto Sans Tamil', /[\u0B80-\u0BFF]/], ['telugu', 'Noto Sans Telugu', /[\u0C00-\u0C7F]/], ['kannada', 'Noto Sans Kannada', /[\u0C80-\u0CFF]/], ['malayalam', 'Noto Sans Malayalam', /[\u0D00-\u0D7F]/], ['lao', 'Noto Sans Lao', /[\u0E80-\u0EFF]/], ['khmer', 'Noto Sans Khmer', /[\u1780-\u17FF]/], ['myanmar', 'Noto Sans Myanmar', /[\u1000-\u109F]/], ['sinhala', 'Noto Sans Sinhala', /[\u0D80-\u0DFF]/], ['tibetan', 'Noto Serif Tibetan', /[\u0F00-\u0FFF]/], ['thai', 'Noto Sans Thai', /[\u0E00-\u0E7F]/], ['hebrew', 'Noto Sans Hebrew', /[\u0590-\u05FF]/],
	['inter-cyrillic', 'Inter', /[\u0400-\u04FF]/], ['inter-greek', 'Inter', /[\u0370-\u03FF]/], ['inter-latin-ext', 'Inter', /[\u0100-\u02FF\u1E00-\u1EFF\u20A0-\u20C0]/]];
const font = (n) => once('font ' + n, () => vendorBytes(`fonts/${n}.woff2`));
async function fontsFor(text) {
	const n = ['inter-latin', ...SCRIPTS.filter((s) => s[2].test(text)).map((s) => s[0])];
	if (/serif/i.test(text)) n.push('serif-latin'); if (/mono|courier|code/i.test(text)) n.push('mono-latin');
	return { fontBuffers: await Promise.all(n.map(font)), defaultFontFamily: 'Inter', sansSerifFamily: 'Inter', serifFamily: 'Noto Serif', monospaceFamily: 'JetBrains Mono', loadSystemFonts: false };
}
const resvg = () => once('resvg', async () => { const [m, w] = await Promise.all([mod('resvg-2.6.2/index.mjs'), vendorBytes('resvg-2.6.2/index_bg.wasm')]); await m.initWasm(w).catch((e) => { if (!/once|already/i.test(e.message)) throw e; }); return m.Resvg; });
/* SVG code -> a picture. w, h: the size asked for (its shapes stay sharp); without
 * them the size the SVG says. Scripts do not run and links are not loaded. */
export async function drawSvg(text, w, h) {
	const R = await resvg(), opt = { font: /<text/i.test(text) ? await fontsFor(text) : { loadSystemFonts: false }, shapeRendering: 2, textRendering: 2, imageRendering: 0 };
	let r, p;
	try {
		if (!/<svg[^>]*\sxmlns\s*=/i.test(text)) text = text.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
		if (/xlink:/.test(text) && !/xmlns:xlink/.test(text)) text = text.replace(/<svg/i, '<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
		r = new R(text, opt);
		const k = Math.min(1, MAX_SIDE / Math.max(w || r.width, h || r.height));
		w = Math.max(1, Math.round((w || r.width) * k)); h = Math.max(1, Math.round((h || r.height) * k));
		const z = Math.max(w / r.width, h / r.height), s = z === 1 ? r : new R(text, { ...opt, fitTo: { mode: 'zoom', value: z } });
		p = s.render(); const m = image(p.width, p.height, new Uint8ClampedArray(p.pixels)), d = m.d;
		for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; if (a && a < 255) { d[i] = (d[i] * 255) / a; d[i + 1] = (d[i + 1] * 255) / a; d[i + 2] = (d[i + 2] * 255) / a; } }
		if (s !== r) s.free();
		return m.w === w && m.h === h ? m : resize(m, w, h);
	} catch (e) { throw new Error('this SVG can not be drawn: ' + String(e?.message || e).replace(/\.$/, '').slice(0, 160)); } finally { p?.free(); r?.free(); }
}
/* text in Studio's own fonts, any mix of languages -> a picture. HarfBuzz joins
 * the letters (Hindi, Urdu...), the outlines are drawn like any SVG. */
const hb = () => once('hb', () => mod('harfbuzz-1.6.4/index.mjs'));
const shaper = (file) => once('hb ' + file, async () => { const [h, u] = await Promise.all([hb(), font(file).then(plainFont)]), face = new h.Face(new h.Blob(u.slice().buffer)); return { h, f: new h.Font(face), upem: face.upem || 1000 }; });
export async function drawText(text, { size = 16, colour = '#ffffff', opacity = 1, family = 'sans', bold = false } = {}) {
	const latin = { sans: 'inter-latin', serif: 'serif-latin', mono: 'mono-latin' }[family] || 'inter-latin', lines = text.replace(/\s+$/, '').split('\n'), RTL = /^(arabic|hebrew)$/;
	const odd = /[^\t\u0020-\u024F\u0259\u02B0-\u036F\u0370-\u05FF\u0600-\u06FF\u0750-\u077F\u0900-\u0DFF\u0E00-\u0E7F\u1E00-\u1EFF\u2000-\u2060\u20A0-\u20C0\u2100-\u22FF\uA8E0-\uA8FF\uFB1D-\uFDFF\uFE00-\uFE0F\uFE70-\uFEFF]/u.exec(lines.join(''));
	if (odd) throw new Error(`Studio has no letters for "${odd[0]}" (Latin, Greek, Russian, Hebrew, Arabic, Urdu, Thai and the Indian languages work)`);
	let path = '', y = size;
	for (const l of lines) {
		/* parts with one font and one direction */
		let runs = [];
		for (const c of l.replace(/\t/g, '    ')) {
			const last = runs[runs.length - 1], own = SCRIPTS.find((s) => s[2].test(c))?.[0], f = own || (/[\p{M}\u200c\u200d\ufe0f]/u.test(c) && last ? last.f : /\s/.test(c) && last ? last.f : latin);
			if (last && last.f === f) last.t += c; else runs.push({ f, t: c, rtl: RTL.test(f) });
		}
		/* the reading order: a line that starts in Urdu runs from the right */
		const flip = (a) => a.reverse(), first = runs.find((r) => /\p{L}/u.test(r.t));
		if (first?.rtl) runs = flip(runs); else for (let i = 0; i < runs.length; i++) if (runs[i].rtl) { let j = i; while (j + 1 < runs.length && (runs[j + 1].rtl || (/^[\d\s.,:/-]+$/.test(runs[j + 1].t) && runs[j + 2]?.rtl))) j++; runs.splice(i, j - i + 1, ...flip(runs.slice(i, j + 1))); i = j; }
		let x = size;
		for (const r of runs) {
			const { h, f, upem } = await shaper(r.f), b = new h.Buffer(), k = size / upem;
			b.addText(r.t); b.guessSegmentProperties(); h.shape(f, b);
			const G = b.getGlyphInfos(), P = b.getGlyphPositions();
			G.forEach((g, i) => {
				const p = P[i], ox = x + p.xOffset * k, oy = y - p.yOffset * k; let n = 0;
				path += f.glyphToPath(g.codepoint).replace(/[A-Za-z]|-?[\d.]+(?:e-?\d+)?/g, (q) => (/[A-Za-z]/.test(q) ? ((n = 0), q) : (n++ & 1 ? (oy - q * k).toFixed(2) : (ox + q * k).toFixed(2)) + ' '));
				x += p.xAdvance * k;
			});
		}
		if (first?.rtl) path += `<!--${Math.round(x)}-->`;
		path += '\u0001' + x + '\u0002'; y += size * 1.45;
	}
	const L = path.split('\u0002').slice(0, -1).map((q) => { const [d, w] = q.split('\u0001'), c = /<!--\d+-->/; return { d: d.replace(c, ''), w: Number(w), rtl: c.test(d) }; }), W = Math.max(...L.map((q) => q.w)) + size, H = y;
	return drawSvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><g fill="${colour}" fill-opacity="${opacity}"${bold ? ` stroke="${colour}" stroke-width="${size * 0.045}" stroke-linejoin="round" stroke-opacity="${opacity}"` : ''}>${L.map((q) => `<path d="${q.d}"${q.rtl ? ` transform="translate(${W - size - q.w} 0)"` : ''}/>`).join('')}</g></svg>`);
}

/* --------------------------------------------------------------- PDF */

/* -> { pages, page(n, longSide) -> picture, close() } */
export async function openPdf(bytes, password) {
	const lib = await once('pdfium', async () => { const [m, w] = await Promise.all([mod('pdfium-3.0.1/index.esm.browser.js'), vendorBytes('pdfium-3.0.1/pdfium.wasm')]); return m.PDFiumLibrary.init({ wasmBinary: w }); });
	let doc;
	try { doc = await lib.loadDocument(bytes.slice(), password || ''); } catch (e) { if (/password/i.test(e.message)) { const x = new Error('this PDF has a password'); x.password = true; throw x; } throw new Error('this PDF can not be read'); }
	return { pages: doc.getPageCount(), close: () => doc.destroy(), async page(n, side = 1600) {
		const p = doc.getPage(n - 1), s = p.getOriginalSize(), k = Math.min(side, MAX_SIDE) / Math.max(s.originalWidth, s.originalHeight);
		const r = await p.render({ width: Math.max(1, Math.round(s.originalWidth * k)), height: Math.max(1, Math.round(s.originalHeight * k)), render: 'bitmap', renderFormFields: true });
		return image(r.width, r.height, new Uint8ClampedArray(r.data));
	} };
}

/* ------------------------------------------------------------- fonts */

/* .ttf, .otf, .woff or .woff2 -> the plain font inside */
export async function plainFont(buffer) {
	const u = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer), t = str(u, 0, 4);
	if (t === 'wOF2') {
		const m = await once('woff2', async () => { const x = await script('woff2-2.0.1/decompress_binding.js', 'Module'); if (!x.calledRun) await new Promise((ok) => { x.onRuntimeInitialized = ok; }); return x; }), r = m.decompress(u);
		if (!r) throw new Error('this .woff2 file is damaged'); return new Uint8Array(r);
	}
	if (t !== 'wOFF') return u;
	const { unzlibSync } = await zlib(), n = u[12] << 8 | u[13], P = [new Uint8Array(12 + n * 16)]; let at = P[0].length;
	P[0].set(u.subarray(4, 8)); P[0].set(u.subarray(12, 14), 4);
	for (let i = 0; i < n; i++) {
		const e = 44 + i * 20, o = b32(u, e + 4), c = b32(u, e + 8), len = b32(u, e + 12), raw = u.subarray(o, o + c), d = c < len ? unzlibSync(raw) : raw.slice(), q = 12 + i * 16;
		P[0].set(u.subarray(e, e + 4), q); P[0].set(u.subarray(e + 16, e + 20), q + 4); new DataView(P[0].buffer).setUint32(q + 8, at); new DataView(P[0].buffer).setUint32(q + 12, len);
		P.push(d, new Uint8Array((4 - (len & 3)) & 3)); at += len + ((4 - (len & 3)) & 3);
	}
	return join(...P);
}
/* outlines of a font with PostScript letters (.otf), for core/raster.js: glyph id -> SVG path, y up */
export async function otfOutlines(u) { const h = await hb(), f = new h.Font(new h.Face(new h.Blob(u.slice().buffer))); return (gid) => f.glyphToPath(gid); }
