/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Pen, eraser, line, box and circle, drawn by Studio itself pixel by pixel,
 * so a drawing has the same pixels in every browser. One stroke is first a
 * mask (how much of each pixel it covers), then it is put on the picture. */

import { image } from './ops.js';

export class Stroke {
	/* pen: { size, smooth, solid }, colour: { r, g, b, a }, or null for the eraser */
	constructor(m, pen, colour) { this.m = m; this.pen = pen; this.c = colour; this.mask = new Uint8Array(m.w * m.h); this.out = image(m.w, m.h, m.d.slice()); }
	put(x, y, v) { const { w, h } = this.m; if (x < 0 || y < 0 || x >= w || y >= h) return; const i = y * w + x; if (v > this.mask[i]) { this.mask[i] = v; this.mix(i, v); } }
	mix(i, v) {
		const s = this.m.d, d = this.out.d, q = i * 4, A = s[q + 3];
		if (!this.c) { d[q + 3] = Math.round((A * (255 - v)) / 255); return; }
		const a = (v / 255) * this.c.a, b = (A / 255) * (1 - a), o = a + b; if (!o) return;
		d[q] = (this.c.r * a + s[q] * b) / o; d[q + 1] = (this.c.g * a + s[q + 1] * b) / o; d[q + 2] = (this.c.b * a + s[q + 2] * b) / o; d[q + 3] = o * 255;
	}
	block(x, y, w, h) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, 255); }
	/* cover(x, y): distance to the edge at a pixel's middle, inside is minus */
	area(x0, y0, x1, y1, cover) { const { w, h } = this.m; for (let y = Math.max(0, Math.floor(y0)); y < Math.min(h, y1); y++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(w, x1); x++) { const v = Math.round(255 * Math.max(0, Math.min(1, 0.5 - cover(x + 0.5, y + 0.5)))); if (v) this.put(x, y, v); } }
	line(a, b) {
		const n = this.pen.size;
		if (this.pen.smooth) {
			const r = n / 2, dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
			return this.area(Math.min(a[0], b[0]) - r - 1, Math.min(a[1], b[1]) - r - 1, Math.max(a[0], b[0]) + r + 1, Math.max(a[1], b[1]) + r + 1, (x, y) => { const t = L ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0; return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) - r; });
		}
		/* hard pixels: squares on the pixel grid */
		const cell = (v) => Math.floor(n % 2 ? v : v + 0.5) - (n >> 1), x0 = cell(a[0]), y0 = cell(a[1]), x1 = cell(b[0]), y1 = cell(b[1]), k = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
		for (let i = 0; i <= k; i++) this.block(Math.round(x0 + ((x1 - x0) * i) / k), Math.round(y0 + ((y1 - y0) * i) / k), n, n);
	}
	shape(kind, a, b) {
		if (kind === 'line') return this.line(a, b);
		const { size: n, solid, smooth } = this.pen; let x0 = Math.min(a[0], b[0]), y0 = Math.min(a[1], b[1]), x1 = Math.max(a[0], b[0]), y1 = Math.max(a[1], b[1]);
		if (!smooth) {
			x0 = Math.floor(x0); y0 = Math.floor(y0); x1 = Math.floor(x1 - 1e-6) + 1; y1 = Math.floor(y1 - 1e-6) + 1; const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
			if (kind === 'rect') { if (solid) return this.block(x0, y0, w, h); this.block(x0, y0, w, Math.min(n, h)); this.block(x0, y0 + h - Math.min(n, h), w, Math.min(n, h)); this.block(x0, y0, Math.min(n, w), h); return this.block(x0 + w - Math.min(n, w), y0, Math.min(n, w), h); }
			const inO = (i, j, q) => { const rx = w / 2 - q, ry = h / 2 - q; return rx > 0 && ry > 0 && ((i + 0.5 - w / 2) / rx) ** 2 + ((j + 0.5 - h / 2) / ry) ** 2 <= 1.02; };
			for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (inO(i, j, 0) && (solid || !(inO(i - n, j, 0) && inO(i + n, j, 0) && inO(i, j - n, 0) && inO(i, j + n, 0)))) this.put(x0 + i, y0 + j, 255);
			return;
		}
		const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.max(0.5, (x1 - x0) / 2), ry = Math.max(0.5, (y1 - y0) / 2), g = n / 2 + 1;
		const edge = kind === 'rect' ? (x, y) => { const p = Math.abs(x - cx) - rx, q = Math.abs(y - cy) - ry; return Math.hypot(Math.max(p, 0), Math.max(q, 0)) + Math.min(Math.max(p, q), 0); }
			: (x, y) => { const p = (x - cx) / rx, q = (y - cy) / ry, k = Math.hypot(p, q), s = Math.hypot(p / rx, q / ry); return s ? (k * (k - 1)) / s : -Math.min(rx, ry); };
		this.area(x0 - g, y0 - g, x1 + g, y1 + g, solid ? edge : (x, y) => Math.abs(edge(x, y)) - n / 2);
	}
}
