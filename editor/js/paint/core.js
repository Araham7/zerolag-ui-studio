/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Paint without a screen: brushes, shapes, layers, and a list of steps that the Paint window,
 * the Command API and the MCP server share. Every pixel is made here, so a drawing is the same
 * in every browser and in Node.js. No DOM. */

import { image, copyOf, crop, flipH, flipV, turn, rotate, resize, paste, floodFill, mapPixels } from '../image/ops.js';
import { fillPolys } from '../core/raster.js';
import { parseColor } from '../core/color.js';

export const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
export const rgbaOf = (c) => { if (!c || c === 'none' || c === 'transparent') return null; const q = Array.isArray(c) ? { r: c[0], g: c[1], b: c[2], a: (c[3] ?? 255) / 255 } : parseColor(c); if (!q) throw new Error(`"${c}" is not a colour`); return [q.r, q.g, q.b, Math.round(q.a * 255)]; };
/* the same "random" number for the same place, so a drawing can be made again */
const noise = (x, y, k = 0) => { let h = (x * 374761393 + y * 668265263 + k * 974634777) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/* id: [name, { soft: edge, opa: how strong, grain, nib: angle of a flat nib, spray, wet: strokes over each other get darker }] */
export const BRUSHES = {
	pencil: ['Pencil', { hard: true }],
	brush: ['Brush', { soft: 1 }],
	calligraphy: ['Calligraphy brush', { nib: -45 }],
	calligraphy2: ['Calligraphy pen', { nib: 45 }],
	airbrush: ['Airbrush', { spray: true }],
	oil: ['Oil brush', { soft: 1, bristle: true }],
	crayon: ['Crayon', { soft: 1, grain: 0.62 }],
	marker: ['Marker', { nib: 90, opa: 0.55 }],
	natural: ['Natural pencil', { soft: 1, grain: 0.42, opa: 0.75 }],
	watercolour: ['Watercolour', { soft: 0.45, opa: 0.4, wash: true }],
	highlighter: ['Highlighter', { nib: 90, opa: 0.38 }],
};

/* One stroke on a layer. add([x, y]) as the pointer moves; out is the layer with it; box: what changed since the last take(). */
export class PaintStroke {
	constructor(m, kind, size, rgba, { erase = false, opacity = 1, clip = null } = {}) {
		this.m = m; this.out = copyOf(m); this.b = BRUSHES[kind]?.[1] || BRUSHES.brush[1]; this.size = Math.max(1, size); this.c = rgba || [0, 0, 0, 255]; this.erase = erase; this.clip = clip;
		this.k = opacity * (this.b.opa ?? 1) * (this.c[3] / 255); this.mask = new Float32Array(m.w * m.h); this.last = null; this.n = 0; this.rest = 0; this.box = null;
	}
	take() { const b = this.box; this.box = null; return b; }
	add(p) {
		const a = this.last || p, L = Math.hypot(p[0] - a[0], p[1] - a[1]), b = this.b;
		if (L > 0.01) { const k = this.nx === undefined ? 1 : 0.35, u = -(p[1] - a[1]) / L, v = (p[0] - a[0]) / L; this.nx = (this.nx ?? u) * (1 - k) + u * k; this.ny = (this.ny ?? v) * (1 - k) + v * k; }
		if (b.hard) this.hard(a, p);
		else {
			const step = b.spray ? 2 : Math.max(0.5, this.size * (b.nib !== undefined ? 0.06 : 0.12));
			if (!this.last) this.dab(p);
			for (let d = step - this.rest; d <= L; d += step) this.dab([a[0] + ((p[0] - a[0]) * d) / L, a[1] + ((p[1] - a[1]) * d) / L]);
			this.rest = L ? (this.rest + L) % step : this.rest;
		}
		this.last = p;
		return this;
	}
	hard(a, b) {
		const n = Math.round(this.size), cell = (v) => Math.floor(n % 2 ? v : v + 0.5) - (n >> 1), x0 = cell(a[0]), y0 = cell(a[1]), x1 = cell(b[0]), y1 = cell(b[1]), k = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
		for (let i = 0; i <= k; i++) { const X = Math.round(x0 + ((x1 - x0) * i) / k), Y = Math.round(y0 + ((y1 - y0) * i) / k); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) this.put(X + x, Y + y, 1); }
	}
	dab([cx, cy]) {
		const b = this.b, r = this.size / 2, R = r + 1;
		this.n++;
		if (b.spray) {
			const dots = Math.max(3, Math.round(this.size * 0.9));
			for (let i = 0; i < dots; i++) { const a = noise(this.n, i, 1) * 6.28318, d = r * Math.sqrt(noise(this.n, i, 2)); this.put(Math.floor(cx + Math.cos(a) * d), Math.floor(cy + Math.sin(a) * d), 1); }
			return;
		}
		if (b.nib !== undefined) {                              /* a flat nib: a thin turned box */
			const t = (b.nib * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), h = Math.max(0.5, this.size * (b.nib === 90 ? 0.14 : 0.09));
			for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
				const dx = x + 0.5 - cx, dy = y + 0.5 - cy, u = Math.abs(dx * c + dy * s) - r, v = Math.abs(dy * c - dx * s) - h;
				this.put(x, y, clampN(0.5 - Math.max(u, v), 0, 1));
			}
			return;
		}
		for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
			const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
			let v = b.soft < 1 ? clampN((r + 0.5 - d) / Math.max(1, r * (1 - b.soft)), 0, 1) : clampN(r + 0.5 - d, 0, 1);
			if (v > 0 && b.wash) v *= 0.72 + 0.28 * clampN(d / r, 0, 1);       /* water takes the colour to the edge */
			if (v > 0 && b.bristle) v *= noise(Math.floor(((x - cx) * (this.nx ?? 0) + (y - cy) * (this.ny ?? 1)) * 0.9 + 500), 1, 5) > 0.34 ? 1 : 0.3;      /* hairs along the way */
			if (v > 0 && b.grain) v *= noise(x, y, 7) < b.grain ? 1 : noise(x, y, 8) * 0.35;
			this.put(x, y, v);
		}
	}
	put(x, y, v) {
		const { w, h } = this.m, s = this.clip;
		if (v <= 0 || x < 0 || y < 0 || x >= w || y >= h || (s && !inSel(s, x, y))) return;
		const i = y * w + x;
		if (v <= this.mask[i]) return;
		this.mask[i] = v;
		const q = this.box ||= [x, y, x, y]; if (x < q[0]) q[0] = x; if (y < q[1]) q[1] = y; if (x > q[2]) q[2] = x; if (y > q[3]) q[3] = y;
		mix(this.m.d, this.out.d, i * 4, this.c, v * this.k, this.erase);
	}
}
/* s -> d at q: colour c over it, a 0..1; erase takes it away */
function mix(s, d, q, c, a, erase) {
	const A = s[q + 3] / 255;
	if (erase) { d[q] = s[q]; d[q + 1] = s[q + 1]; d[q + 2] = s[q + 2]; d[q + 3] = Math.round(A * (1 - a) * 255); return; }
	const b = A * (1 - a), o = a + b;
	if (!o) { d[q + 3] = 0; return; }
	d[q] = (c[0] * a + s[q] * b) / o; d[q + 1] = (c[1] * a + s[q + 1] * b) / o; d[q + 2] = (c[2] * a + s[q + 2] * b) / o; d[q + 3] = o * 255;
}

/* ------------------------------------------------------------ shapes
 * name -> points in a box of 1 x 1; round ones are made of many points */
const ring = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2, i));
const poly = (n, turn0 = -Math.PI / 2) => { const p = ring(n, (a) => [Math.cos(a + turn0), Math.sin(a + turn0)]), X = p.map((q) => q[0]), Y = p.map((q) => q[1]), x0 = Math.min(...X), y0 = Math.min(...Y), W = Math.max(...X) - x0, H = Math.max(...Y) - y0; return p.map(([x, y]) => [(x - x0) / W, (y - y0) / H]); };
const star = (n, k) => { const p = ring(n * 2, (a, i) => { const r = i % 2 ? k : 1; return [Math.cos(a - Math.PI / 2) * r, Math.sin(a - Math.PI / 2) * r]; }), X = p.map((q) => q[0]), Y = p.map((q) => q[1]), x0 = Math.min(...X), y0 = Math.min(...Y), W = Math.max(...X) - x0, H = Math.max(...Y) - y0; return p.map(([x, y]) => [(x - x0) / W, (y - y0) / H]); };
const arc = (cx, cy, rx, ry, a0, a1, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
const turned = (p, q) => p.map(([x, y]) => (q === 1 ? [1 - y, x] : q === 2 ? [1 - x, y] : [y, x]));
const ARROW = [[0, 0.28], [0.55, 0.28], [0.55, 0], [1, 0.5], [0.55, 1], [0.55, 0.72], [0, 0.72]];
const rounded = (w, h, r = Math.min(w, h) * 0.2) => { const x = r / w, y = r / h; return [...arc(1 - x, y, x, y, -90, 0, 8), ...arc(1 - x, 1 - y, x, y, 0, 90, 8), ...arc(x, 1 - y, x, y, 90, 180, 8), ...arc(x, y, x, y, 180, 270, 8)]; };
export const SHAPES = {
	rect: ['Rectangle', () => [[0, 0], [1, 0], [1, 1], [0, 1]]],
	round: ['Rounded rectangle', (w, h) => rounded(w, h)],
	oval: ['Oval', () => ring(96, (a) => [0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)])],
	triangle: ['Triangle', () => [[0.5, 0], [1, 1], [0, 1]]],
	right_triangle: ['Right triangle', () => [[0, 0], [1, 1], [0, 1]]],
	diamond: ['Diamond', () => [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]]],
	parallelogram: ['Parallelogram', () => [[0.25, 0], [1, 0], [0.75, 1], [0, 1]]],
	trapezoid: ['Trapezoid', () => [[0.22, 0], [0.78, 0], [1, 1], [0, 1]]],
	pentagon: ['Pentagon', () => poly(5)], hexagon: ['Hexagon', () => poly(6, 0)], octagon: ['Octagon', () => poly(8, Math.PI / 8)],
	arrow_right: ['Arrow right', () => ARROW], arrow_left: ['Arrow left', () => turned(ARROW, 2)], arrow_down: ['Arrow down', () => turned(ARROW, 1)], arrow_up: ['Arrow up', () => turned(ARROW, 3).map(([x, y]) => [x, 1 - y])],
	arrow_both: ['Arrow both ways', () => [[0, 0.5], [0.25, 0], [0.25, 0.28], [0.75, 0.28], [0.75, 0], [1, 0.5], [0.75, 1], [0.75, 0.72], [0.25, 0.72], [0.25, 1]]],
	star4: ['Star, 4 points', () => star(4, 0.38)], star5: ['Star, 5 points', () => star(5, 0.4)], star6: ['Star, 6 points', () => star(6, 0.58)],
	heart: ['Heart', () => { const p = ring(80, (t) => [16 * Math.sin(t) ** 3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]); return p.map(([x, y]) => [(x + 16) / 32, (y + 11.95) / 28.95]); }],
	lightning: ['Lightning', () => [[0.5, 0], [0, 0.56], [0.4, 0.56], [0.2, 1], [1, 0.4], [0.56, 0.4], [0.92, 0]]],
	speech_rect: ['Speech bubble', (w, h) => { const r = rounded(w, h / 0.8).map(([x, y]) => [x, y * 0.8]); r.splice(18, 0, [0.42, 0.8], [0.18, 1], [0.24, 0.8]); return r; }],
	speech_oval: ['Round speech bubble', () => [...arc(0.5, 0.42, 0.5, 0.42, 128, 460, 60), [0.16, 1]]],
	cloud: ['Cloud', () => [...arc(0.25, 0.65, 0.25, 0.3, 80, 250, 14), ...arc(0.42, 0.36, 0.24, 0.36, 190, 320, 16), ...arc(0.72, 0.42, 0.2, 0.27, 250, 380, 14), ...arc(0.8, 0.7, 0.2, 0.26, 300, 450, 16)]],
	cross: ['Cross', () => [[0.33, 0], [0.67, 0], [0.67, 0.33], [1, 0.33], [1, 0.67], [0.67, 0.67], [0.67, 1], [0.33, 1], [0.33, 0.67], [0, 0.67], [0, 0.33], [0.33, 0.33]]],
	moon: ['Moon', () => [...arc(0.62, 0.5, 0.62, 0.5, 60, 300, 40), ...arc(1.02, 0.5, 0.56, 0.44, 262, 98, 30)].map(([x, y]) => [clampN(x / 0.93, 0, 1), y])],
	gear: ['Gear', () => ring(64, (a, i) => { const r = i % 8 < 4 ? 0.5 : 0.38; return [0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)]; })],
};
export const shapePoints = (kind, x, y, w, h) => SHAPES[kind][1](Math.max(1, Math.abs(w)), Math.max(1, Math.abs(h))).map(([a, b]) => [x + a * w, y + b * h]);

/* outline of a line through points: one polygon for each piece and a disc at each corner */
export function linePolys(pts, size, closed) {
	const r = size / 2, out = [], n = pts.length;
	for (let i = 0; i < n - (closed ? 0 : 1); i++) {
		const a = pts[i], b = pts[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!L) continue;
		const u = ((b[1] - a[1]) / L) * r, v = (-(b[0] - a[0]) / L) * r;
		out.push([a[0] + u, a[1] + v, b[0] + u, b[1] + v, b[0] - u, b[1] - v, a[0] - u, a[1] - v]);
	}
	for (const p of pts) out.push(ring(Math.max(8, Math.min(40, Math.round(size * 2))), (t) => [p[0] + r * Math.cos(-t), p[1] + r * Math.sin(-t)]).flat());
	return out;
}
/* every piece the same way round, so that pieces over each other do not cancel */
const oneWay = (p) => { let s = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; s += p[i] * p[j + 1] - p[j] * p[i + 1]; } if (s >= 0) return p; const o = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };
export function drawPolys(m, polys, rgba, { smooth = true, clip = null, opacity = 1, evenodd = false } = {}) {
	if (!rgba || !polys.length) return m;
	let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
	for (const p of polys) for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
	x0 = clampN(Math.floor(x0), 0, m.w); y0 = clampN(Math.floor(y0), 0, m.h); x1 = clampN(Math.ceil(x1), 0, m.w); y1 = clampN(Math.ceil(y1), 0, m.h);
	const w = x1 - x0, h = y1 - y0; if (w <= 0 || h <= 0) return m;
	const a = fillPolys(polys.map((p) => (evenodd ? p : oneWay(p)).map((v, i) => v - (i & 1 ? y0 : x0))), w, h, evenodd), o = copyOf(m);
	for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = a[y * w + x]; if (!smooth) v = v >= 0.5 ? 1 : 0; if (v && (!clip || inSel(clip, x + x0, y + y0))) mix(m.d, o.d, ((y + y0) * m.w + x + x0) * 4, rgba, (v * opacity * rgba[3]) / 255); }
	return o;
}
/* line, curve (2 to 4 points: start, bends, end), polygon, one of SHAPES */
export function drawShape(m, o) {
	const line = rgbaOf(o.line), fill = rgbaOf(o.fill), size = o.size ?? 2, how = { smooth: o.smooth !== false, clip: o.clip, opacity: o.opacity ?? 1 };
	let pts = o.points, closed = false;
	if (o.kind === 'curve') { const p = o.points, a = p[0], d = p[p.length - 1], b = p.length > 2 ? p[1] : a, c = p.length > 3 ? p[2] : b; pts = Array.from({ length: 65 }, (_, i) => { const t = i / 64, u = 1 - t; return p.length < 3 ? [a[0] + (d[0] - a[0]) * t, a[1] + (d[1] - a[1]) * t] : [0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]); }); }
	else if (o.kind === 'polygon') closed = o.closed !== false;
	else if (o.kind !== 'line') { closed = true; const s = line && o.inside !== false ? size / 2 : 0; pts = shapePoints(o.kind, o.x + Math.sign(o.w || 1) * s, o.y + Math.sign(o.h || 1) * s, o.w - Math.sign(o.w || 1) * 2 * s, o.h - Math.sign(o.h || 1) * 2 * s); }
	if (o.angle) { const cx = o.x !== undefined ? o.x + o.w / 2 : pts.reduce((q, p) => q + p[0], 0) / pts.length, cy = o.y !== undefined ? o.y + o.h / 2 : pts.reduce((q, p) => q + p[1], 0) / pts.length, t = (o.angle * Math.PI) / 180; pts = pts.map(([x, y]) => [cx + (x - cx) * Math.cos(t) - (y - cy) * Math.sin(t), cy + (x - cx) * Math.sin(t) + (y - cy) * Math.cos(t)]); }
	if (closed && fill) m = drawPolys(m, [pts.flat()], fill, how);
	if (line && size > 0) m = drawPolys(m, linePolys(pts, size, closed), line, how);
	return m;
}
/* linear gradient in a box, from a colour to another */
export function gradient(m, { x = 0, y = 0, w = m.w, h = m.h, from, to, angle = 0, clip = null }) {
	const a = rgbaOf(from) || [0, 0, 0, 0], b = rgbaOf(to) || [0, 0, 0, 0], t = (angle * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), L = Math.abs(w * c) + Math.abs(h * s) || 1, o = copyOf(m);
	for (let j = Math.max(0, y); j < Math.min(m.h, y + h); j++) for (let i = Math.max(0, x); i < Math.min(m.w, x + w); i++) {
		if (clip && !inSel(clip, i, j)) continue;
		const k = clampN(((i + 0.5 - x - w / 2) * c + (j + 0.5 - y - h / 2) * s) / L + 0.5, 0, 1), q = a.map((v, n) => v + (b[n] - v) * k);
		mix(m.d, o.d, (j * m.w + i) * 4, q, q[3] / 255);
	}
	return o;
}
export const replaceColour = (m, from, to, tol = 24) => { const a = rgbaOf(from), b = rgbaOf(to) || [0, 0, 0, 0]; return mapPixels(m, (r, g, bl, al) => (al > 8 && Math.abs(r - a[0]) + Math.abs(g - a[1]) + Math.abs(bl - a[2]) <= tol * 3 ? b : [r, g, bl, al])); };

/* ------------------------------------------------------------ selection: { x, y, w, h, mask? } */
export const inSel = (s, x, y) => { x -= s.x; y -= s.y; return x >= 0 && y >= 0 && x < s.w && y < s.h && (!s.mask || s.mask[y * s.w + x] > 0); };
export function freeSel(pts, W, H) {
	const X = pts.map((p) => p[0]), Y = pts.map((p) => p[1]), x = clampN(Math.floor(Math.min(...X)), 0, W), y = clampN(Math.floor(Math.min(...Y)), 0, H), w = clampN(Math.ceil(Math.max(...X)), 0, W) - x, h = clampN(Math.ceil(Math.max(...Y)), 0, H) - y;
	if (w < 1 || h < 1) return null;
	const a = fillPolys([pts.flatMap((p) => [p[0] - x, p[1] - y])], w, h); return { x, y, w, h, mask: Uint8Array.from(a, (v) => (v >= 0.5 ? 1 : 0)) };
}
export function cutOut(m, s) { const o = crop(m, s.x, s.y, s.w, s.h); if (s.mask) for (let i = 0; i < s.mask.length; i++) if (!s.mask[i]) o.d.fill(0, i * 4, i * 4 + 4); return o; }
export function wipe(m, s, rgba = null) { const o = copyOf(m), c = rgba || [0, 0, 0, 0]; for (let y = Math.max(0, s.y); y < Math.min(m.h, s.y + s.h); y++) for (let x = Math.max(0, s.x); x < Math.min(m.w, s.x + s.w); x++) if (inSel(s, x, y)) o.d.set(c, (y * m.w + x) * 4); return o; }
export function fillAt(m, x, y, rgba, tol = 8, clip = null) {
	if (!clip) return floodFill(m, x, y, rgba, tol);
	if (!inSel(clip, x, y)) return m;
	return paste(m, cutOutMask(floodFill(cutOut(m, clip), x - clip.x, y - clip.y, rgba, tol), clip), clip.x, clip.y);
}
const cutOutMask = (o, s) => { if (s.mask) for (let i = 0; i < s.mask.length; i++) if (!s.mask[i]) o.d.fill(0, i * 4, i * 4 + 4); return o; };

/* ------------------------------------------------------------ layers: [{ name, img, on, opa }], the first is at the bottom */
export const layer = (name, w, h, colour) => { const img = image(w, h), c = rgbaOf(colour); if (c) for (let i = 0; i < img.d.length; i += 4) img.d.set(c, i); return { name, img, on: true, opa: 100 }; };
/* the layers in one box [x0, y0, x1, y1], ends included, into out */
export function flattenBox(layers, out, [x0, y0, x1, y1]) {
	const { w } = out, d = out.d;
	for (let y = y0; y <= y1; y++) {
		d.fill(0, (y * w + x0) * 4, (y * w + x1 + 1) * 4);
		for (const l of layers) {
			if (!l.on || !l.opa) continue;
			const s = l.img.d, k = l.opa / 100;
			for (let i = (y * w + x0) * 4, e = (y * w + x1 + 1) * 4; i < e; i += 4) { const a = s[i + 3]; if (!a) continue; if (a === 255 && k === 1) { d[i] = s[i]; d[i + 1] = s[i + 1]; d[i + 2] = s[i + 2]; d[i + 3] = 255; } else mix(d, d, i, [s[i], s[i + 1], s[i + 2]], (a / 255) * k); }
		}
	}
	return out;
}
export function flatten(layers) {
	const { w, h } = layers[0].img; let out = null;
	for (const l of layers) {
		if (!l.on || !l.opa) continue;
		if (!out && l.opa === 100) { out = copyOf(l.img); continue; }
		out ||= image(w, h);
		const s = l.img.d, d = out.d, k = l.opa / 100;
		for (let i = 0; i < s.length; i += 4) if (s[i + 3]) mix(d, d, i, [s[i], s[i + 1], s[i + 2]], (s[i + 3] / 255) * k);
	}
	return out || image(w, h);
}

/* ------------------------------------------------------------ steps of a drawing (API, MCP)
 * doc: { w, h, layers, at }. text(t, o) -> picture of a text (image/codecs.js drawText) */
const P = (v, what) => { if (!Array.isArray(v) || !v.length || v.some((p) => !Array.isArray(p) || p.length !== 2 || p.some((n) => !Number.isFinite(n)))) throw new Error(`${what || 'points'} must be [[x, y], [x, y]...]`); return v; };
export const TOOLS = {
	...Object.fromEntries(Object.entries(BRUSHES).map(([k, [name]]) => [k, `${name}: points, colour, size, opacity`])),
	eraser: 'points, size (square: true = hard pixels)',
	line: 'points: two or more, colour, size', curve: 'points: start, 1 or 2 bends, end; colour, size', polygon: 'points, line, fill, size',
	shape: `kind: ${Object.keys(SHAPES).join(', ')}; x, y, w, h, line, fill, size, angle`,
	fill: 'x, y, colour, tolerance: the bucket', gradient: 'from, to, angle, x, y, w, h', text: 'x, y, text, size (letter height), colour, bold, font: sans / serif / mono', replace: 'from, to, tolerance: a colour for another',
	move: 'x, y, w, h, dx, dy, copy: true leaves the first one', clear: 'x, y, w, h, colour (nothing = see-through)',
	crop: 'x, y, w, h', resize: 'w, h, pixels: true = hard', canvas: 'w, h, colour: a bigger or smaller sheet, the drawing stays', rotate: 'angle: degrees to the right', flip: 'way: horizontal or vertical', invert: '',
	layer: 'add: name, or use: number or name; opacity, on, remove: true, merge: true',
};
export async function runSteps(doc, steps, text) {
	const L = () => doc.layers[doc.at];
	for (const [i, s] of steps.entries()) {
		const need = (...k) => { for (const q of k) if (!Number.isFinite(s[q])) throw new Error(`${q} is missing`); };
		try {
			const t = s.tool, col = s.colour ?? s.color ?? '#000000', sm = s.smooth !== false, op = s.opacity === undefined ? 1 : clampN(s.opacity, 0, 100) / 100;
			if (BRUSHES[t] || t === 'eraser') { const k = new PaintStroke(L().img, t === 'eraser' ? (s.square ? 'pencil' : 'brush') : t, s.size ?? { pencil: 1, eraser: 12 }[t] ?? 6, rgbaOf(col), { erase: t === 'eraser', opacity: op }); for (const p of P(s.points)) k.add(p); L().img = k.out; }
			else if (t === 'line' || t === 'curve') L().img = drawShape(L().img, { kind: t === 'line' ? 'line' : 'curve', points: P(s.points), line: col, size: s.size ?? 2, smooth: sm, opacity: op });
			else if (t === 'polygon') L().img = drawShape(L().img, { kind: 'polygon', points: P(s.points), line: s.line, fill: s.fill, size: s.size ?? 2, smooth: sm, opacity: op });
			else if (t === 'shape') { if (!SHAPES[s.kind]) throw new Error(`there is no shape "${s.kind}". Shapes: ${Object.keys(SHAPES).join(', ')}`); need('x', 'y', 'w', 'h'); L().img = drawShape(L().img, { ...s, line: s.line ?? (s.fill ? null : col), size: s.size ?? 2, smooth: sm, opacity: op }); }
			else if (t === 'fill') { need('x', 'y'); L().img = fillAt(L().img, Math.floor(s.x), Math.floor(s.y), rgbaOf(col) || [0, 0, 0, 0], s.tolerance ?? 8); }
			else if (t === 'gradient') L().img = gradient(L().img, s);
			else if (t === 'text') { need('x', 'y'); if (typeof s.text !== 'string' || !s.text) throw new Error('text is missing'); if (!text) throw new Error('texts can not be drawn here'); L().img = paste(L().img, await text(s.text, { size: s.size ?? 16, colour: toHexRgb(rgbaOf(col)), opacity: op, family: s.font || 'sans', bold: !!s.bold }), Math.round(s.x), Math.round(s.y)); }
			else if (t === 'replace') L().img = replaceColour(L().img, s.from, s.to, s.tolerance);
			else if (t === 'move') { need('x', 'y', 'w', 'h'); const q = { x: Math.round(s.x), y: Math.round(s.y), w: Math.round(s.w), h: Math.round(s.h) }, part = cutOut(L().img, q); L().img = paste(s.copy ? L().img : wipe(L().img, q), part, q.x + Math.round(s.dx || 0), q.y + Math.round(s.dy || 0)); }
			else if (t === 'clear') L().img = wipe(L().img, { x: Math.round(s.x ?? 0), y: Math.round(s.y ?? 0), w: Math.round(s.w ?? doc.w), h: Math.round(s.h ?? doc.h) }, rgbaOf(s.colour ?? s.color));
			else if (['crop', 'resize', 'canvas', 'rotate', 'flip', 'invert'].includes(t)) whole(doc, t, s);
			else if (t === 'layer') layerStep(doc, s);
			else throw new Error(`there is no tool "${t}". Tools: ${Object.keys(TOOLS).join(', ')}`);
		} catch (e) { throw new Error(`steps[${i}] (${s?.tool}): ${e.message}`); }
	}
	return doc;
}
const toHexRgb = (c) => '#' + c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('');
/* changes of the whole picture: the same for every layer */
export function whole(doc, t, s = {}) {
	const need = (...k) => { for (const q of k) if (!(s[q] > 0)) throw new Error(`${q} must be more than 0`); };
	const all = (f) => { for (const l of doc.layers) l.img = f(l.img, l); doc.w = doc.layers[0].img.w; doc.h = doc.layers[0].img.h; };
	if (t === 'crop') { need('w', 'h'); all((m) => crop(m, Math.round(s.x || 0), Math.round(s.y || 0), Math.round(s.w), Math.round(s.h))); }
	else if (t === 'resize') { need('w', 'h'); all((m) => resize(m, Math.round(s.w), Math.round(s.h), s.pixels ? 'pixel' : 'smooth')); }
	else if (t === 'canvas') { need('w', 'h'); const c = rgbaOf(s.colour ?? s.color); all((m, l) => { const o = image(Math.round(s.w), Math.round(s.h)); if (c && l === doc.layers[0]) for (let i = 0; i < o.d.length; i += 4) o.d.set(c, i); for (let y = 0; y < Math.min(o.h, m.h); y++) o.d.set(m.d.subarray(y * m.w * 4, (y * m.w + Math.min(o.w, m.w)) * 4), y * o.w * 4); return o; }); }
	else if (t === 'rotate') { const a = (((s.angle ?? 90) % 360) + 360) % 360; all((m) => (a % 90 ? rotate(m, a) : a ? turn(m, a / 90) : m)); }
	else if (t === 'flip') all((m) => (s.way === 'vertical' ? flipV(m) : flipH(m)));
	else if (t === 'invert') all((m) => mapPixels(m, (r, g, b, a) => [255 - r, 255 - g, 255 - b, a]));
}
export function layerStep(doc, s) {
	const L = doc.layers, find = (v) => { const k = Number.isInteger(v) ? v : L.findIndex((l) => l.name === v); if (!L[k]) throw new Error(`there is no layer "${v}"; there are: ${L.map((l) => l.name).join(', ')}`); return k; };
	if (s.add !== undefined) { if (L.length >= 16) throw new Error('16 layers at most'); L.splice(doc.at + 1, 0, layer(typeof s.add === 'string' && s.add ? s.add : 'Layer ' + (L.length + 1), doc.w, doc.h)); doc.at++; }
	if (s.use !== undefined) doc.at = find(s.use);
	if (s.opacity !== undefined) L[doc.at].opa = clampN(Math.round(s.opacity), 0, 100);
	if (s.on !== undefined) L[doc.at].on = !!s.on;
	if (s.merge && doc.at > 0) { const m = flatten([L[doc.at - 1], L[doc.at]].map((l) => ({ ...l, on: true }))); L[doc.at - 1] = { ...L[doc.at - 1], img: m, opa: 100 }; L.splice(doc.at, 1); doc.at--; }
	if (s.remove) { if (L.length < 2) throw new Error('the last layer stays'); L.splice(doc.at, 1); doc.at = Math.min(doc.at, L.length - 1); }
}
export const newDoc = (w, h, colour = '#ffffff') => ({ w, h, layers: [layer('Background', w, h, colour)], at: 0 });
