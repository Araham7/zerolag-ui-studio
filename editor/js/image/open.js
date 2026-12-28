/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Opens any picture file in the browser: our own readers first (formats.js),
 * then the browser (JPG, PNG, WebP, AVIF, ICO, SVG), and PDF pages with
 * Mozilla's pdf.js (Apache License 2.0, editor/vendor/), which is loaded only
 * when a PDF is opened. Nothing leaves the device. */

import { decode } from './formats.js';
import { image, resize, MAX_SIDE } from './ops.js';

export const ACCEPT = 'image/*,.pdf,.svg,.bmp,.gif,.qoi,.pbm,.pgm,.ppm,.pnm,.xbm,.tga,.tif,.tiff,.psd,.ico,.avif,.heic,.heif,.h,.c,.hpp,.ino';
const PDFJS = new URL('../../vendor/pdfjs-6.5.438/', import.meta.url).href;

export function fromCanvas(c) { const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height); return image(c.width, c.height, d.data); }
export function toCanvas(m, c = document.createElement('canvas')) { c.width = m.w; c.height = m.h; c.getContext('2d').putImageData(new ImageData(m.d, m.w, m.h), 0, 0); return c; }
const base = (n) => String(n || 'picture').replace(/\.[^.]+$/, '');

async function viaImage(blob) {
	const url = URL.createObjectURL(blob);
	try { const i = new Image(); i.src = url; await i.decode(); return i; } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
}

/* the size an SVG says it has */
export function svgSize(text) {
	const doc = new DOMParser().parseFromString(text, 'image/svg+xml'), s = doc.documentElement;
	if (s.nodeName !== 'svg' && s.localName !== 'svg' || doc.querySelector('parsererror')) throw new Error('this is not SVG code');
	const vb = (s.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number), px = (k) => { const v = s.getAttribute(k) || ''; return /%/.test(v) ? 0 : parseFloat(v) * ({ mm: 3.7795, cm: 37.795, in: 96, pt: 1.3333, pc: 16, em: 16 }[/[a-z]+$/.exec(v.trim())?.[0]] || 1) || 0; };
	let w = px('width'), h = px('height');
	if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) { if (!w && !h) [w, h] = [vb[2], vb[3]]; else if (!w) w = (h * vb[2]) / vb[3]; else if (!h) h = (w * vb[3]) / vb[2]; }
	return { svg: s, w: w || 300, h: h || 150, vb: vb.length === 4 };
}
/* SVG code -> a picture of the size asked for (its shapes stay sharp at any size). The
 * browser draws it as an image: scripts in it do not run and links are not loaded. */
export async function drawSvg(text, w, h) {
	const s = svgSize(text), k = Math.min(1, MAX_SIDE / Math.max(w || s.w, h || s.h));
	w = Math.max(1, Math.round((w || s.w) * k)); h = Math.max(1, Math.round((h || s.h) * k));
	if (!s.vb) s.svg.setAttribute('viewBox', `0 0 ${s.w} ${s.h}`);
	s.svg.setAttribute('width', w); s.svg.setAttribute('height', h);
	if (!s.svg.getAttribute('xmlns')) s.svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
	const i = await viaImage(new Blob([new XMLSerializer().serializeToString(s.svg)], { type: 'image/svg+xml' })).catch(() => { throw new Error('the browser can not draw this SVG'); });
	const c = document.createElement('canvas'); c.width = w; c.height = h;
	c.getContext('2d').drawImage(i, 0, 0, w, h);
	return fromCanvas(c);
}

let lib = null;
async function pdfjs() {
	if (!lib) { lib = await import(PDFJS + 'pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs'; }
	return lib;
}
/* -> { pages, page(n, longSide) -> picture, close() } */
export async function openPdf(bytes, password) {
	const L = await pdfjs(), task = L.getDocument({ data: bytes.slice(), password, cMapUrl: PDFJS + 'cmaps/', cMapPacked: true, standardFontDataUrl: PDFJS + 'standard_fonts/', wasmUrl: PDFJS + 'wasm/', iccUrl: PDFJS + 'iccs/' });
	let doc;
	try { doc = await task.promise; } catch (e) { if (e.name === 'PasswordException') { const x = new Error('this PDF has a password'); x.password = true; throw x; } throw new Error('this PDF can not be read'); }
	return { pages: doc.numPages, close: () => task.destroy(), async page(n, side = 1600) {
		const p = await doc.getPage(n), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: Math.min(side, MAX_SIDE) / Math.max(v0.width, v0.height) }), c = document.createElement('canvas');
		c.width = Math.max(1, Math.round(v.width)); c.height = Math.max(1, Math.round(v.height));
		await p.render({ canvas: c, viewport: v, background: '#ffffff' }).promise;
		return fromCanvas(c);
	} };
}

const limit = (m) => { const k = MAX_SIDE / Math.max(m.w, m.h); return k < 1 ? resize(m, m.w * k, m.h * k) : m; };
/* file: File or Blob with a name -> { name, kind, frames: [{ img, ms }], svg?, pdf?, small? } */
export async function openFile(file) {
	const u = new Uint8Array(await file.arrayBuffer()), name = file.name || 'picture', head = String.fromCharCode(...u.subarray(0, 400));
	if (!u.length) throw new Error('the file is empty');
	if (head.includes('%PDF-')) return { name: base(name), kind: 'PDF', pdf: u, frames: null };
	if (/\.svgz$/i.test(name) || (u[0] === 0x1f && u[1] === 0x8b)) { const t = await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); return { name: base(name), kind: 'SVG', svg: t, frames: [{ img: await drawSvg(t), ms: 100 }] }; }
	if (/\.svg$/i.test(name) || file.type === 'image/svg+xml' || /^\s*(<\?xml|<!--|<!DOCTYPE svg|<svg)/i.test(head)) { const t = new TextDecoder(u[0] === 0xff && u[1] === 0xfe ? 'utf-16le' : u[0] === 0xfe && u[1] === 0xff ? 'utf-16be' : 'utf-8').decode(u); return { name: base(name), kind: 'SVG', svg: t, frames: [{ img: await drawSvg(t), ms: 100 }] }; }
	let r = null, why = null;
	try { r = await decode(u, name); } catch (e) { why = e; }
	if (r) { const big = Math.max(r.frames[0].img.w, r.frames[0].img.h) > MAX_SIDE; return { name: base(name), kind: r.kind, frames: r.frames.map((f) => ({ ...f, img: limit(f.img) })), small: big }; }
	/* the browser's own readers; it also turns photos the right way up (EXIF) */
	let bmp;
	try { bmp = await createImageBitmap(new Blob([u], { type: file.type || '' }), { imageOrientation: 'from-image' }); }
	catch { bmp = await viaImage(new Blob([u], { type: file.type || 'image/png' })).catch(() => null); }
	if (!bmp) throw why || new Error(/heic|heif/i.test(name + file.type) ? 'this browser can not read HEIC photos. Safari can; or share the photo as JPG' : 'this file is not a picture that Studio can read');
	const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight, k = Math.min(1, MAX_SIDE / Math.max(w, h)), c = document.createElement('canvas');
	c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
	const g = c.getContext('2d', { willReadFrequently: true });
	g.imageSmoothingQuality = 'high';
	g.drawImage(bmp, 0, 0, c.width, c.height);
	bmp.close?.();
	return { name: base(name), kind: /jpe?g/i.test(file.type + name) ? 'JPG' : /png/i.test(file.type + name) ? 'PNG' : (file.type || '').replace('image/', '').toUpperCase() || 'Picture', frames: [{ img: fromCanvas(c), ms: 100 }], small: k < 1 };
}

/* a picture -> a Blob the browser packs: image/png, image/jpeg, image/webp */
export function browserFile(m, type, quality) {
	return new Promise((res, rej) => toCanvas(m).toBlob((b) => (b && b.type === type ? res(b) : rej(new Error('this browser can not write ' + type.replace('image/', '').toUpperCase()))), type, quality));
}
