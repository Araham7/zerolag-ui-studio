/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Pictures inside a design: design.assets.images[]. Each one keeps what the
 * board shows (already in its few colours), packed as QOI, so a design stays
 * small and the preview, the code and the board have the same pixels.
 *   { id, name, fmt, w, h, frames: [base64 QOI, ...], ms: [100, ...] } */

import { toPixels, encodeQOI, readQOI, pixelFormat, byteSize } from './formats.js';
import { b64, unb64 } from '../core/text.js';

/* frames: [{ img, ms }], opts: see toPixels() */
export function packImage(id, name, fmt, frames, opts = {}) {
	const { w, h } = frames[0].img;
	return { id, name, fmt, w, h, frames: frames.map((f) => b64(encodeQOI(toPixels(f.img, fmt, opts).view))), ms: frames.map((f) => Math.round(f.ms) || 100) };
}
const views = new WeakMap(), data = new WeakMap(), lite = new WeakMap();
const once = (map, k, make) => { let v = map.get(k); if (!v) map.set(k, (v = make())); return v; };
/* the frames as pictures: [{ w, h, d }] */
export const imageFrames = (rec) => once(views, rec, () => rec.frames.map((f) => readQOI(unb64(f))));
/* the frames as the board's bytes */
export const imageData = (rec) => once(data, rec, () => imageFrames(rec).map((m) => toPixels(m, rec.fmt).data));
export const imageBytes = (rec) => (pixelFormat(rec.fmt).rle ? imageData(rec).reduce((a, u) => a + u.length, 0) : 0) || byteSize(pixelFormat(rec.fmt), rec.w, rec.h) * rec.frames.length;
export const findImage = (design, id) => (id && (design?.assets?.images || []).find((x) => x.id === id)) || null;

/* zerolag-ui lite: "#" + width, height and the 1-bit pages of the first frame, as hex */
export function liteImage(id, design) {
	const rec = findImage(design, id);
	if (!rec || rec.w > 128 || rec.h > 64) return '';
	return once(lite, rec, () => '#' + Array.from([rec.w, rec.h, ...toPixels(imageFrames(rec)[0], 'mono_page', { bg: '#000000' }).data], (b) => b.toString(16).padStart(2, '0')).join(''));
}
export function imageProblems(d) {
	const err = [], ids = new Set();
	for (const x of d.assets?.images || []) {
		if (!/^[a-z][a-z0-9_]{0,30}$/.test(x.id) || ids.has(x.id)) { err.push(`Image id "${x.id}" is not usable.`); continue; }
		ids.add(x.id);
		if (!pixelFormat(x.fmt) || !(x.w > 0 && x.h > 0 && x.w <= 4096 && x.h <= 4096) || !Array.isArray(x.frames) || !x.frames.length) { err.push(`Image "${x.id}" is damaged.`); continue; }
		try { for (const f of x.frames) { const u = unb64(f.slice(0, 24)), dv = new DataView(u.buffer); if (dv.getUint32(0) !== 0x716f6966 || dv.getUint32(4) !== x.w || dv.getUint32(8) !== x.h) throw 0; } } catch { err.push(`Image "${x.id}" is damaged.`); }
	}
	return err;
}
