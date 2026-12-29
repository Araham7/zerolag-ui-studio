/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Files that the board draws or plays itself: SVG, Lottie, video (Motion JPEG .avi) and 3D meshes.
 *   design.assets.media = [{ id, name, kind: 'svg' | 'lottie' | 'video' | 'mesh', data (base64), w, h, info }]
 * A widget of that kind has src = the id, and file = a path on the SD card when the board reads it from there. No DOM. */
import { b64, unb64 } from './text.js';
import { cId } from './online.js';

export const MEDIA = {
	svg: { name: 'SVG drawing', widget: 'svg', ext: ['svg'], num: 0 },
	lottie: { name: 'Lottie animation', widget: 'lottie', ext: ['json'], num: 1 },
	video: { name: 'Video', widget: 'video', ext: ['avi', 'mjpeg', 'mjpg'], num: 2 },
	mesh: { name: '3D shape', widget: 'model3d', ext: ['obj', 'stl'], num: 3 },
};
export const MEDIA_MAX = 8e6;                 /* bytes of one file in a design */
export const findMedia = (design, id) => (design.assets?.media || []).find((x) => x.id === id);
export const mediaBytes = (rec) => Math.floor(rec.data.length * 3 / 4);
export const mediaExt = (rec) => ({ svg: 'svg', lottie: 'json', video: 'avi', mesh: 'mesh' })[rec.kind];
const txt = (u) => new TextDecoder().decode(u);

/* ---- what a file is: { kind, data, w, h, info }; throws with a plain message */
export function readMedia(u, name = '') {
	const s = txt(u.subarray(0, 4000)), ext = (/\.(\w+)$/.exec(name)?.[1] || '').toLowerCase();
	if (/<svg[\s>]/i.test(txt(u.subarray(0, 200000)))) return readSvg(u);
	if (s.startsWith('RIFF') && s.slice(8, 12) === 'AVI ') return readAvi(u);
	if (u[0] === 0xff && u[1] === 0xd8 && (ext === 'mjpeg' || ext === 'mjpg')) return { kind: 'video', data: u, w: 0, h: 0, info: 'Motion JPEG' };
	if (/^\s*\{/.test(s)) {
		let j; try { j = JSON.parse(txt(u)); } catch { throw new Error('this .json is damaged'); }
		if (!Array.isArray(j.layers) || !(j.w > 0) || !(j.h > 0) || !(j.op > (j.ip || 0))) throw new Error('this .json is not a Lottie animation');
		return { kind: 'lottie', data: new TextEncoder().encode(JSON.stringify(j)), w: Math.round(j.w), h: Math.round(j.h), info: `${((j.op - (j.ip || 0)) / (j.fr || 30)).toFixed(1)} s, ${j.layers.length} layer${j.layers.length === 1 ? "" : "s"}`, note: lottieNote(j) };
	}
	if (ext === 'obj' || ext === 'stl' || /^solid\b/.test(s) || /^\s*(v|#|mtllib|o|g)\s/m.test(s)) return readMesh(u, ext);
	if (/ftyp|matroska|webm/.test(s.slice(0, 64))) throw new Error('a board can not play this kind of video. Convert it first to Motion JPEG (.avi)');
	throw new Error('it is not an SVG, a Lottie .json, an .avi with Motion JPEG, an .obj or an .stl');
}
function readSvg(u) {
	const t = txt(u), tag = /<svg[^>]*>/i.exec(t)[0], at = (k) => parseFloat(new RegExp(`\\s${k}\\s*=\\s*["']\\s*([\\d.]+)(?!\\s*%)`, 'i').exec(tag)?.[1]), vb = /viewBox\s*=\s*["']([^"']+)/i.exec(tag)?.[1].trim().split(/[\s,]+/).map(Number);
	const no = [['<text', 'text'], ['<filter', 'filters'], ['clip-path', 'clip paths'], ['<mask', 'masks'], ['<pattern', 'patterns'], ['<image', 'pictures in it']].filter(([k]) => t.includes(k)).map((x) => x[1]);
	return { kind: 'svg', data: u, w: Math.round(at('width') || vb?.[2] || 100), h: Math.round(at('height') || vb?.[3] || 100), info: '', note: no.length ? `The board leaves out: ${no.join(', ')}.` : '' };
}
function lottieNote(j) {
	const no = new Set(), look = (L) => { for (const l of L || []) { if (l.ty === 5) no.add('text'); if (l.ef?.length) no.add('effects'); if (l.ty === 2 && !String((j.assets || []).find((a) => a.id === l.refId)?.p || '').startsWith('data:')) no.add('pictures beside the file'); } };
	look(j.layers); for (const a of j.assets || []) look(a.layers);
	return no.size ? `The board leaves out: ${[...no].join(', ')}.` : '';
}
function readAvi(u) {
	const v = new DataView(u.buffer, u.byteOffset, u.length), id = (o) => String.fromCharCode(u[o], u[o + 1], u[o + 2], u[o + 3]);
	let o = 12, us = 40000, n = 0, w = 0, h = 0, codec = '', sound = false;
	while (o + 8 <= u.length) {
		const k = id(o), size = v.getUint32(o + 4, true);
		if (k === 'LIST') { o += 12; continue; }
		if (k === 'avih') { us = v.getUint32(o + 8, true); n = v.getUint32(o + 24, true); w = v.getUint32(o + 40, true); h = v.getUint32(o + 44, true); }
		if (k === 'strf' && size === 40) codec = id(o + 24);
		if (k === 'strf' && size < 40) sound = true;
		if (/^\d\ddc$/.test(k) && size) { if (u[o + 8] !== 0xff || u[o + 9] !== 0xd8) throw new Error(`this .avi has ${codec || 'other'} video. It must be Motion JPEG`); break; }
		o += 8 + size + (size & 1);
	}
	if (!w || !h) throw new Error('this .avi is damaged');
	return { kind: 'video', data: u, w, h, info: `${(n * us / 1e6).toFixed(1)} s, ${(1e6 / us).toFixed(0)} pictures a second${sound ? ', sound' : ''}` };
}

/* ---- 3D: .obj and .stl -> what zl_ui_mesh has, equal points once:
 * u16 points, triangles, colours?, solid?; i16 x y z; u16 a b c; u16 RGB565 */
const MAT = { red: 'e53935', green: '43a047', blue: '1e88e5', yellow: 'fdd835', orange: 'fb8c00', white: 'f5f5f5', black: '303030', gray: '9e9e9e', grey: '9e9e9e', brown: '795548' };
function readMesh(u, ext) {
	const V = [], F = [], C = [], key = new Map(), bin = u.length > 84 && 84 + 50 * new DataView(u.buffer, u.byteOffset).getUint32(80, true) === u.length;
	const put = (p) => { const k = p.map((x) => Math.fround(x)).join(); let i = key.get(k); if (i === undefined) { i = V.length; key.set(k, i); V.push(p); } return i; };
	if (bin) { const v = new DataView(u.buffer, u.byteOffset); for (let o = 84; o + 50 <= u.length; o += 50) F.push([0, 1, 2].map((q) => { const [x, y, z] = [0, 4, 8].map((e) => v.getFloat32(o + 12 + q * 12 + e, true)); return put([x, z, -y]); })); }
	else {
		const t = txt(u);
		if (ext === 'stl' || /^\s*solid\b/.test(t)) { const P = [...t.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => put([+m[1], +m[3], -m[2]])); for (let i = 0; i + 2 < P.length; i += 3) F.push([P[i], P[i + 1], P[i + 2]]); }
		else {
			const at = []; let col = null;
			for (const l of t.split('\n')) {
				const p = l.trim().split(/\s+/);
				if (p[0] === 'v') at.push(put([+p[1], +p[2], +p[3]]));
				else if (p[0] === 'usemtl') col = MAT[Object.keys(MAT).find((k) => (p[1] || '').toLowerCase().includes(k))] || null;
				else if (p[0] === 'f') { const q = p.slice(1).map((x) => { const i = parseInt(x, 10); return at[i < 0 ? at.length + i : i - 1]; }); for (let i = 2; i < q.length; i++) { F.push([q[0], q[i - 1], q[i]]); C.push(col); } }
			}
		}
	}
	const f = F.map((x, i) => [x, C[i]]).filter(([x]) => x.every((i) => i !== undefined) && x[0] !== x[1] && x[1] !== x[2] && x[0] !== x[2]);
	if (!f.length || V.some((p) => p.some((x) => !Number.isFinite(x)))) throw new Error('there is no shape in this file');
	if (V.length > 65535 || f.length > 65535) throw new Error(`it has ${f.length} triangles; 65,535 is the most, and a board likes less than 5,000. Make it simpler first (Blender: Decimate)`);
	/* into a ball of size 1 */
	const lo = [0, 1, 2].map((k) => V.reduce((a, p) => Math.min(a, p[k]), Infinity)), hi = [0, 1, 2].map((k) => V.reduce((a, p) => Math.max(a, p[k]), -Infinity)), mid = lo.map((x, k) => (x + hi[k]) / 2);
	const r = Math.max(1e-9, V.reduce((a, p) => Math.max(a, Math.hypot(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2])), 0));
	/* closed and all turned the same way: each edge is there once in each direction */
	const e = new Map(); for (const [x] of f) for (let i = 0; i < 3; i++) { const k = x[i] + ',' + x[(i + 1) % 3]; e.set(k, (e.get(k) || 0) + 1); }
	const solid = [...e].every(([k, n]) => n === 1 && e.get(k.split(',').reverse().join()) === 1), col = f.some(([, c]) => c);
	return { kind: 'mesh', data: meshBytes(V.map((p) => p.map((x, k) => Math.max(-32767, Math.min(32767, Math.round((x - mid[k]) / r * 32767))))), f.map(([x]) => x), col ? f.map(([, c]) => to565(c || '9e9e9e')) : null, solid), w: 160, h: 160, info: `${f.length} triangles, ${V.length} points`, note: f.length > 5000 ? 'That is much for a small board: it will turn slowly.' : '' };
}
const to565 = (h) => { const v = parseInt(h, 16); return (v >> 19 & 31) << 11 | (v >> 10 & 63) << 5 | (v >> 3 & 31); };
export function meshBytes(V, F, C, solid) {
	const n = 8 + V.length * 6 + F.length * 6 + (C ? F.length * 2 : 0), u = new Uint8Array((n + 3) & ~3), d = new DataView(u.buffer);
	d.setUint16(0, V.length, true); d.setUint16(2, F.length, true); d.setUint16(4, C ? 1 : 0, true); d.setUint16(6, solid ? 1 : 0, true);
	let o = 8; for (const p of V) for (const x of p) { d.setInt16(o, x, true); o += 2; } for (const p of F) for (const x of p) { d.setUint16(o, x, true); o += 2; } if (C) for (const c of C) { d.setUint16(o, c, true); o += 2; }
	return u;
}
export function meshParts(u) {
	const d = new DataView(u.buffer, u.byteOffset, u.length), nv = d.getUint16(0, true), nf = d.getUint16(2, true), c = d.getUint16(4, true), solid = !!d.getUint16(6, true), L = (o, n, f) => Array.from({ length: n }, (_, i) => d[f](o + i * 2, true));
	return { nv, nf, solid, v: L(8, nv * 3, 'getInt16'), f: L(8 + nv * 6, nf * 3, 'getUint16'), c: c ? L(8 + nv * 6 + nf * 6, nf, 'getUint16') : null };
}

/* ---- the record of a design */
export function packMedia(design, name, m) {
	if (m.data.length > MEDIA_MAX) throw new Error(`it is ${(m.data.length / 1e6).toFixed(1)} MB; ${MEDIA_MAX / 1e6} MB is the most in a design. Make it shorter or smaller`);
	const have = new Set((design.assets?.media || []).map((x) => x.id)), base = String(name).replace(/\.\w+$/, '');
	return { id: cId(base, have), name: base.slice(0, 60) || m.kind, kind: m.kind, w: m.w, h: m.h, ...(m.info ? { info: m.info } : {}), data: b64(m.data) };
}
export function mediaProblems(d) {
	const err = [], ids = new Set(), L = d.assets?.media;
	if (L === undefined) return err;
	if (!Array.isArray(L)) return ['assets.media must be a list.'];
	for (const m of L) {
		if (!m || typeof m.id !== 'string' || !/^[a-z][a-z0-9_]{0,30}$/.test(m.id) || ids.has(m.id)) { err.push(`File id "${m?.id}" is not usable.`); continue; }
		ids.add(m.id);
		if (!MEDIA[m.kind] || typeof m.data !== 'string') { err.push(`File "${m.id}" is damaged.`); continue; }
		try { const u = unb64(m.data); if (m.kind === 'mesh') { const p = meshParts(u); if (p.f.some((i) => i >= p.nv)) throw 0; } else if (readMedia(u, 'x.' + (MEDIA[m.kind].ext[m.kind === 'video' && u[0] === 0xff ? 1 : 0])).kind !== m.kind) throw 0; } catch { err.push(`File "${m.id}" is damaged.`); }
	}
	return err;
}
/* the .avi a board can play: JPEG pictures, and sound as 16 bit mono */
export function makeAvi({ w, h, fps, frames, pcm, rate = 16000 }) {
	const parts = [], enc = (s) => new TextEncoder().encode(s), u32 = (...v) => { const b = new Uint8Array(v.length * 4), d = new DataView(b.buffer); v.forEach((x, i) => d.setUint32(i * 4, x, true)); return b; }, cat = (...L) => { const o = new Uint8Array(L.reduce((a, x) => a + x.length, 0)); let p = 0; for (const x of L) { o.set(x, p); p += x.length; } return o; };
	const chunk = (id, d) => cat(enc(id), u32(d.length), d, new Uint8Array(d.length & 1)), list = (id, ...L) => chunk('LIST', cat(enc(id), ...L)), us = Math.round(1e6 / fps), sound = pcm?.length ? new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength) : null, biggest = frames.reduce((a, f) => Math.max(a, f.length), 0);
	const strh = (type, codec, scale, rt, len, buf, sample) => chunk('strh', cat(enc(type), enc(codec), u32(0, 0, 0, scale, rt, 0, len, buf, 0xffffffff, sample, 0, 0))), bih = cat(u32(40, w, h, 1 | 24 << 16), enc('MJPG'), u32(w * h * 3, 0, 0, 0, 0));
	const hdr = list('hdrl', chunk('avih', u32(us, 0, 0, 0x10, frames.length, 0, sound ? 2 : 1, biggest, w, h, 0, 0, 0, 0)), list('strl', strh('vids', 'MJPG', us, 1000000, frames.length, biggest, 0), chunk('strf', bih)),
		...(sound ? [list('strl', strh('auds', '\0\0\0\0', 1, rate, sound.length / 2, rate, 2), chunk('strf', cat(new Uint8Array([1, 0, 1, 0]), u32(rate, rate * 2), new Uint8Array([2, 0, 16, 0]))))] : []));
	const idx = []; let off = 4;
	const put = (id, d) => { const c = chunk(id, d); idx.push(cat(enc(id), u32(0x10, off, d.length))); off += c.length; parts.push(c); };
	frames.forEach((f, i) => { if (sound) { const a = Math.round(i * rate / fps) * 2, b = Math.round((i + 1) * rate / fps) * 2; if (a < sound.length) put('01wb', sound.subarray(a, Math.min(b, sound.length))); } put('00dc', f); });
	const body = cat(enc('AVI '), hdr, list('movi', ...parts), chunk('idx1', cat(...idx)));
	return cat(enc('RIFF'), u32(body.length), body);
}
