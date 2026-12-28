/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Opens any picture file. All reading is done by Studio's own code and the
 * libraries in editor/vendor/ (codecs.js), never by the browser, so a file
 * gives the same pixels in Chrome, Firefox, Safari and in Node.js. */

import { decode, readPNG, readJPG, readICO } from './formats.js';
import { resize, MAX_SIDE } from './ops.js';
import { readWebP, readAVIF, readHEIC, drawSvg, openPdf, encodeJPG, encodeWebP, deflate, zlib } from './codecs.js';
import { encodePNG } from '../api/png.js';

export { openPdf, drawSvg };
export const ACCEPT = 'image/*,.pdf,.svg,.svgz,.bmp,.gif,.qoi,.pbm,.pgm,.ppm,.pnm,.xbm,.tga,.tif,.tiff,.psd,.ico,.avif,.heic,.heif,.h,.c,.hpp,.ino';

export function toCanvas(m, c = document.createElement('canvas')) { c.width = m.w; c.height = m.h; c.getContext('2d').putImageData(new ImageData(m.d, m.w, m.h), 0, 0); return c; }
const base = (n) => String(n || 'picture').replace(/\.[^.]+$/, '');
const svgText = (u) => new TextDecoder(u[0] === 0xff && u[1] === 0xfe ? 'utf-16le' : u[0] === 0xfe && u[1] === 0xff ? 'utf-16be' : 'utf-8').decode(u);

/* file bytes -> { name, kind, frames: [{ img, ms }], svg?, pdf?, small? } */
export async function openBytes(u, name = 'picture') {
	const head = String.fromCharCode(...u.subarray(0, 400)), one = (kind, img) => ({ kind, frames: [{ img, ms: 100 }] });
	if (!u.length) throw new Error('the file is empty');
	if (head.includes('%PDF-')) return { name: base(name), kind: 'PDF', pdf: u, frames: null };
	if (u[0] === 0x1f && u[1] === 0x8b) { u = (await zlib()).gunzipSync(u); return { name: base(name), svg: svgText(u), ...one('SVG', await drawSvg(svgText(u))) }; }
	if (/\.svg$/i.test(name) || /^\s*(\u00ef\u00bb\u00bf)?\s*(<\?xml|<!--|<!DOCTYPE svg|<svg)/i.test(head)) { const t = svgText(u); return { name: base(name), svg: t, ...one('SVG', await drawSvg(t)) }; }
	const ftyp = head.slice(4, 8) === 'ftyp' ? head.slice(8, 40) : '';
	let r;
	if (u[0] === 0xff && u[1] === 0xd8) r = one('JPG', await readJPG(u));
	else if (u[0] === 0x89 && head.slice(1, 4) === 'PNG') r = one('PNG', await readPNG(u));
	else if (head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP') r = { kind: 'WebP', frames: await readWebP(u) };
	else if (/avi[fs]/.test(ftyp)) r = one('AVIF', await readAVIF(u));
	else if (/hei|hev|mif1|msf1/.test(ftyp)) r = one('HEIC', await readHEIC(u));
	else if (!u[0] && !u[1] && u[2] === 1 && !u[3] && !/\.tga$/i.test(name)) r = one('ICO', await readICO(u));
	else r = await decode(u, name);
	if (!r) throw new Error('this file is not a picture that Studio can read');
	const m = r.frames[0].img, k = MAX_SIDE / Math.max(m.w, m.h);
	return { name: base(name), kind: r.kind, small: k < 1, frames: k < 1 ? r.frames.map((f) => ({ ...f, img: resize(f.img, f.img.w * k, f.img.h * k) })) : r.frames };
}
export const openFile = async (file) => openBytes(new Uint8Array(await file.arrayBuffer()), file.name || 'picture');

/* a picture -> a Blob: type png, jpg or webp; quality 1..100 */
export async function pictureFile(m, type, quality) {
	const b = type === 'jpg' ? await encodeJPG(m, quality) : type === 'webp' ? await encodeWebP(m, quality) : await encodePNG(m.d, m.w, m.h, deflate);
	return new Blob([b], { type: { jpg: 'image/jpeg', webp: 'image/webp' }[type] || 'image/png' });
}
