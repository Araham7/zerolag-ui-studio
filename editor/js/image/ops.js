/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Image operations. An image is { w, h, d }: d has 4 bytes per pixel (R, G, B,
 * A), rows from the top left. Every function returns a NEW image. No DOM and
 * no library, so the editor, the Command API and the tests all use it. */

export const MAX_SIDE = 4096;
export const image = (w, h, d) => ({ w, h, d: d || new Uint8ClampedArray(w * h * 4) });
export const copyOf = (m) => image(m.w, m.h, m.d.slice());
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
export const hex = (c) => { const n = parseInt(String(c).slice(1), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
export const hasAlpha = (m) => { for (let i = 3; i < m.d.length; i += 4) if (m.d[i] < 255) return true; return false; };

/* fn(r, g, b, a, x, y) -> [r, g, b, a] or [r, g, b] */
export function mapPixels(m, fn) {
	const o = image(m.w, m.h), s = m.d, d = o.d;
	for (let y = 0, i = 0; y < m.h; y++) for (let x = 0; x < m.w; x++, i += 4) {
		const p = fn(s[i], s[i + 1], s[i + 2], s[i + 3], x, y);
		d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; d[i + 3] = p.length > 3 ? p[3] : s[i + 3];
	}
	return o;
}

/* ------------------------------------------------------------- geometry */

export function crop(m, x, y, w, h) {
	x = Math.round(x); y = Math.round(y); w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
	const o = image(w, h), x0 = Math.max(0, x), x1 = Math.min(m.w, x + w);
	if (x1 > x0) for (let j = Math.max(0, -y); j < h && j + y < m.h; j++) {
		const a = ((j + y) * m.w + x0) * 4;
		o.d.set(m.d.subarray(a, a + (x1 - x0) * 4), (j * w + x0 - x) * 4);
	}
	return o;
}
export function flipH(m) { const o = image(m.w, m.h), a = new Uint32Array(m.d.buffer, m.d.byteOffset, m.w * m.h), b = new Uint32Array(o.d.buffer); for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) b[y * m.w + x] = a[y * m.w + m.w - 1 - x]; return o; }
export function flipV(m) { const o = image(m.w, m.h), n = m.w * 4; for (let y = 0; y < m.h; y++) o.d.set(m.d.subarray(y * n, y * n + n), (m.h - 1 - y) * n); return o; }
/* quarter turns to the right: 1, 2 or 3 */
export function turn(m, q) {
	q = ((q % 4) + 4) % 4;
	if (!q) return copyOf(m);
	if (q === 2) return flipH(flipV(m));
	const o = image(m.h, m.w), a = new Uint32Array(m.d.buffer, m.d.byteOffset, m.w * m.h), b = new Uint32Array(o.d.buffer);
	for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) b[q === 1 ? x * m.h + m.h - 1 - y : (m.w - 1 - x) * m.h + y] = a[y * m.w + x];
	return o;
}

/* Any angle (degrees, clockwise) and slant (degrees). grow: the picture gets
 * bigger so nothing is cut; bg: colour of the new corners (null = see-through).
 * smooth false: hard pixels, for small icons. */
export function rotate(m, deg, { grow = true, bg = null, smooth = true, skewX = 0, skewY = 0 } = {}) {
	const f = (v) => (v * Math.PI) / 180;
	if (!skewX && !skewY && deg % 90 === 0 && (grow || deg % 180 === 0)) return turn(m, Math.round(deg / 90));
	const c = Math.cos(f(deg)), s = Math.sin(f(deg)), kx = Math.tan(f(clamp(skewX, -80, 80))), ky = Math.tan(f(clamp(skewY, -80, 80)));
	const A = c - s * ky, B = c * kx - s, C = s + c * ky, D = s * kx + c, det = A * D - B * C || 1e-9;
	const W = grow ? Math.min(MAX_SIDE, Math.max(1, Math.ceil(Math.abs(A) * m.w + Math.abs(B) * m.h - 1e-6))) : m.w, H = grow ? Math.min(MAX_SIDE, Math.max(1, Math.ceil(Math.abs(C) * m.w + Math.abs(D) * m.h - 1e-6))) : m.h;
	const o = image(W, H), S = m.d, d = o.d, back = bg ? [...hex(bg), 255] : [0, 0, 0, 0], ia = D / det, ib = -B / det, ic = -C / det, id = A / det;
	for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
		const dx = x + 0.5 - W / 2, dy = y + 0.5 - H / 2, u = ia * dx + ib * dy + m.w / 2 - 0.5, v = ic * dx + id * dy + m.h / 2 - 0.5;
		let r = 0, g = 0, b = 0, a = 0;
		if (smooth) {
			const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0;
			for (let q = 0; q < 4; q++) {
				const X = x0 + (q & 1), Y = y0 + (q >> 1), k = (q & 1 ? fx : 1 - fx) * (q >> 1 ? fy : 1 - fy);
				if (X < 0 || Y < 0 || X >= m.w || Y >= m.h || !k) continue;
				const j = (Y * m.w + X) * 4, al = S[j + 3] * k;
				r += S[j] * al; g += S[j + 1] * al; b += S[j + 2] * al; a += al;
			}
			if (a) { r /= a; g /= a; b /= a; }
		} else {
			const X = Math.round(u), Y = Math.round(v);
			if (X >= 0 && Y >= 0 && X < m.w && Y < m.h) { const j = (Y * m.w + X) * 4; r = S[j]; g = S[j + 1]; b = S[j + 2]; a = S[j + 3]; }
		}
		const t = a / 255, q = back[3] / 255 * (1 - t), n = t + q;
		if (n) { d[i] = (r * t + back[0] * q) / n; d[i + 1] = (g * t + back[1] * q) / n; d[i + 2] = (b * t + back[2] * q) / n; d[i + 3] = n * 255; }
	}
	return o;
}

const KERNELS = {
	smooth: [2, (x) => (x < 1 ? 1.5 * x * x * x - 2.5 * x * x + 1 : x < 2 ? -0.5 * x * x * x + 2.5 * x * x - 4 * x + 2 : 0)],
	sharp: [3, (x) => (x < 1e-6 ? 1 : x < 3 ? (3 * Math.sin(Math.PI * x) * Math.sin((Math.PI * x) / 3)) / (Math.PI * Math.PI * x * x) : 0)],
	soft: [1, (x) => (x < 1 ? 1 - x : 0)],
};
function weights(from, to, [R, k]) {
	const s = from / to, w = Math.max(1, s), out = [];
	for (let i = 0; i < to; i++) {
		const c = (i + 0.5) * s - 0.5, a = Math.ceil(c - R * w), b = Math.floor(c + R * w), l = [];
		let sum = 0;
		for (let j = a; j <= b; j++) { const v = k(Math.abs(j - c) / w); if (v) { l.push(clamp(j, 0, from - 1), v); sum += v; } }
		for (let j = 1; j < l.length; j += 2) l[j] /= sum;
		out.push(l);
	}
	return out;
}
/* how: 'smooth' (photos), 'sharp' (more detail), 'soft', 'pixel' (hard pixels, icons and pixel art) */
export function resize(m, w, h, how = 'smooth') {
	w = clamp(Math.round(w), 1, MAX_SIDE); h = clamp(Math.round(h), 1, MAX_SIDE);
	if (w === m.w && h === m.h) return copyOf(m);
	const o = image(w, h);
	if (how === 'pixel') {
		const a = new Uint32Array(m.d.buffer, m.d.byteOffset, m.w * m.h), b = new Uint32Array(o.d.buffer);
		for (let y = 0; y < h; y++) { const Y = Math.floor(((y + 0.5) * m.h) / h) * m.w; for (let x = 0; x < w; x++) b[y * w + x] = a[Y + Math.floor(((x + 0.5) * m.w) / w)]; }
		return o;
	}
	const K = KERNELS[how] || KERNELS.smooth, wx = weights(m.w, w, K), wy = weights(m.h, h, K), t = new Float32Array(w * m.h * 4), S = m.d;
	for (let y = 0; y < m.h; y++) for (let x = 0; x < w; x++) {
		const l = wx[x], i = (y * w + x) * 4;
		let r = 0, g = 0, b = 0, a = 0;
		for (let j = 0; j < l.length; j += 2) { const p = (y * m.w + l[j]) * 4, al = S[p + 3] * l[j + 1]; r += S[p] * al; g += S[p + 1] * al; b += S[p + 2] * al; a += al; }
		t[i] = r; t[i + 1] = g; t[i + 2] = b; t[i + 3] = a;
	}
	for (let y = 0; y < h; y++) { const l = wy[y]; for (let x = 0; x < w; x++) {
		let r = 0, g = 0, b = 0, a = 0;
		for (let j = 0; j < l.length; j += 2) { const p = (l[j] * w + x) * 4, k = l[j + 1]; r += t[p] * k; g += t[p + 1] * k; b += t[p + 2] * k; a += t[p + 3] * k; }
		const i = (y * w + x) * 4;
		if (a > 0.5) { o.d[i] = r / a; o.d[i + 1] = g / a; o.d[i + 2] = b / a; o.d[i + 3] = a; }
	} }
	return o;
}
/* a box of w x h: 'stretch', 'fit' (whole picture, edges filled with bg) or 'fill' (edges cut) */
export function resizeTo(m, w, h, mode = 'stretch', how, bg = null) {
	if (mode === 'stretch') return resize(m, w, h, how);
	const k = (mode === 'fit' ? Math.min : Math.max)(w / m.w, h / m.h), r = resize(m, Math.max(1, m.w * k), Math.max(1, m.h * k), how);
	return background(crop(r, Math.floor((r.w - w) / 2), Math.floor((r.h - h) / 2), w, h), bg);
}
/* cut empty edges: see-through ones, or edges in the colour of the top left corner */
export function trim(m, tol = 12) {
	const s = m.d, c = [s[0], s[1], s[2], s[3]], same = (i) => (s[i + 3] < 8 && c[3] < 8) || (Math.abs(s[i] - c[0]) <= tol && Math.abs(s[i + 1] - c[1]) <= tol && Math.abs(s[i + 2] - c[2]) <= tol && Math.abs(s[i + 3] - c[3]) <= tol);
	let x0 = m.w, y0 = m.h, x1 = -1, y1 = -1;
	for (let y = 0, i = 0; y < m.h; y++) for (let x = 0; x < m.w; x++, i += 4) if (!same(i)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
	return x1 < 0 ? copyOf(m) : crop(m, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
}
/* a border of n pixels (negative: cut) */
export const border = (m, n, bg = null) => background(crop(m, -n, -n, Math.max(1, m.w + 2 * n), Math.max(1, m.h + 2 * n)), bg);
/* over: { w, h, d } drawn on m at x, y */
export function paste(m, over, x = 0, y = 0) {
	const o = copyOf(m), d = o.d, s = over.d;
	for (let j = Math.max(0, -y); j < over.h && j + y < m.h; j++) for (let i = Math.max(0, -x); i < over.w && i + x < m.w; i++) {
		const p = (j * over.w + i) * 4, q = ((j + y) * m.w + i + x) * 4, a = s[p + 3] / 255;
		if (!a) continue;
		const b = (d[q + 3] / 255) * (1 - a), n = a + b;
		for (let c = 0; c < 3; c++) d[q + c] = (s[p + c] * a + d[q + c] * b) / n;
		d[q + 3] = n * 255;
	}
	return o;
}
export function background(m, bg) {
	if (!bg) return m;
	const [r, g, b] = hex(bg);
	return mapPixels(m, (R, G, B, A) => { const a = A / 255; return [R * a + r * (1 - a), G * a + g * (1 - a), B * a + b * (1 - a), 255]; });
}
/* round corners (r px), or a circle / ellipse with r = Infinity */
export function round(m, r) {
	const all = r === Infinity || r >= Math.min(m.w, m.h) / 2 && m.w === m.h;
	r = Math.min(r, m.w / 2, m.h / 2);
	return mapPixels(m, (R, G, B, A, x, y) => {
		let k;
		if (all) { const u = (x + 0.5 - m.w / 2) / (m.w / 2), v = (y + 0.5 - m.h / 2) / (m.h / 2), e = Math.hypot(u, v); k = clamp((1 - e) * Math.min(m.w, m.h) / 2 + 0.5, 0, 1); }
		else { const u = Math.max(r - x - 0.5, x + 0.5 - (m.w - r), 0), v = Math.max(r - y - 0.5, y + 0.5 - (m.h - r), 0); k = u && v ? clamp(r - Math.hypot(u, v) + 0.5, 0, 1) : 1; }
		return [R, G, B, A * k];
	});
}

/* ---------------------------------------------------------- background */

/* See-through where the picture has the colour at (x, y): only the connected
 * area, or everywhere with all = true. tol 0..100. */
export function removeColour(m, x, y, tol = 12, all = false) {
	const o = copyOf(m), s = m.d, n = m.w * m.h, k = (clamp(Math.floor(y), 0, m.h - 1) * m.w + clamp(Math.floor(x), 0, m.w - 1)) * 4, c = [s[k], s[k + 1], s[k + 2]], T = tol * 4.42, soft = Math.max(8, T * 0.35);
	const dist = (i) => (s[i * 4 + 3] < 8 ? 0 : Math.hypot(s[i * 4] - c[0], s[i * 4 + 1] - c[1], s[i * 4 + 2] - c[2]));
	const cut = (i, e) => { o.d[i * 4 + 3] = e <= T ? 0 : Math.min(o.d[i * 4 + 3], ((e - T) / soft) * 255); };
	if (all) { for (let i = 0; i < n; i++) { const e = dist(i); if (e < T + soft) cut(i, e); } return o; }
	const seen = new Uint8Array(n), st = [k / 4];
	seen[k / 4] = 1;
	while (st.length) {
		const i = st.pop(), e = dist(i);
		if (e >= T + soft) continue;
		cut(i, e);
		if (e > T) continue;
		const X = i % m.w;
		for (const j of [X ? i - 1 : -1, X < m.w - 1 ? i + 1 : -1, i - m.w, i + m.w]) if (j >= 0 && j < n && !seen[j]) { seen[j] = 1; st.push(j); }
	}
	return o;
}
/* the background from all four corners */
export function removeBackground(m, tol = 12) {
	let o = m;
	for (const [x, y] of [[0, 0], [m.w - 1, 0], [0, m.h - 1], [m.w - 1, m.h - 1]]) if (o.d[(y * m.w + x) * 4 + 3] > 8) o = removeColour(o, x, y, tol);
	return o === m ? copyOf(m) : o;
}
export function floodFill(m, x, y, rgba, tol = 8) {
	const o = copyOf(m), n = m.w * m.h, d = o.d, s = m.d, k = (y * m.w + x) * 4, c = s.slice(k, k + 4), T = tol * 4.42, seen = new Uint8Array(n), st = [k / 4];
	seen[k / 4] = 1;
	while (st.length) {
		const i = st.pop(), p = i * 4;
		if (Math.hypot(s[p] - c[0], s[p + 1] - c[1], s[p + 2] - c[2], s[p + 3] - c[3]) > T) continue;
		d.set(rgba, p);
		const X = i % m.w;
		for (const j of [X ? i - 1 : -1, X < m.w - 1 ? i + 1 : -1, i - m.w, i + m.w]) if (j >= 0 && j < n && !seen[j]) { seen[j] = 1; st.push(j); }
	}
	return o;
}

/* -------------------------------------------------------------- colours */

export const ADJUST = [
	{ key: 'brightness', label: 'Brightness', min: -100, max: 100 }, { key: 'contrast', label: 'Contrast', min: -100, max: 100 },
	{ key: 'exposure', label: 'Exposure', min: -100, max: 100 }, { key: 'gamma', label: 'Gamma', min: -100, max: 100 },
	{ key: 'shadows', label: 'Shadows', min: -100, max: 100 }, { key: 'highlights', label: 'Highlights', min: -100, max: 100 },
	{ key: 'saturation', label: 'Saturation', min: -100, max: 100 }, { key: 'hue', label: 'Hue', min: -180, max: 180 },
	{ key: 'warmth', label: 'Warmth', min: -100, max: 100 },
	{ key: 'red', label: 'Red', min: -100, max: 100 }, { key: 'green', label: 'Green', min: -100, max: 100 }, { key: 'blue', label: 'Blue', min: -100, max: 100 },
	{ key: 'opacity', label: 'Opacity', min: -100, max: 0 },
];
export function adjust(m, o = {}) {
	const v = (k) => Number(o[k] || 0) / 100, ct = v('contrast'), kc = ct < 0 ? 1 + ct : 1 + ct * 3, ex = 2 ** (v('exposure') * 2), gm = 2 ** -v('gamma'), sh = v('shadows'), hi = v('highlights');
	const lut = [v('red') + v('warmth') * 0.3, v('green'), v('blue') - v('warmth') * 0.3].map((add) => Uint8ClampedArray.from({ length: 256 }, (_, i) => {
		let x = (i / 255) * ex;
		x = Math.max(0, x) ** gm;
		x += sh * 0.6 * x * (1 - Math.min(1, x)) ** 2 * 2 + sh * 0.12 * (1 - Math.min(1, x)) ** 4 + hi * 0.6 * Math.min(1, x) ** 2 * (1 - Math.min(1, x)) * 2;
		x = (x - 0.5) * kc + 0.5 + v('brightness') * 0.6 + add * 0.5;
		return x * 255;
	}));
	const sat = 1 + (v('saturation') > 0 ? v('saturation') * 2 : v('saturation')), h = (Number(o.hue || 0) * Math.PI) / 180, C = Math.cos(h), S = Math.sin(h), L = [0.299, 0.587, 0.114];
	/* saturation and hue as one 3 x 3 matrix */
	const H = [L[0] + C * (1 - L[0]) - S * L[0], L[1] - C * L[1] - S * L[1], L[2] - C * L[2] + S * (1 - L[2]), L[0] - C * L[0] + S * 0.143, L[1] + C * (1 - L[1]) + S * 0.14, L[2] - C * L[2] - S * 0.283, L[0] - C * L[0] - S * (1 - L[0]), L[1] - C * L[1] + S * L[1], L[2] + C * (1 - L[2]) + S * L[2]];
	const M = H.map((q, i) => q * sat + L[i % 3] * (1 - sat)), plain = sat === 1 && !h, op = 1 + v('opacity'), out = image(m.w, m.h), s = m.d, d = out.d;
	for (let i = 0; i < s.length; i += 4) {
		const r = lut[0][s[i]], g = lut[1][s[i + 1]], b = lut[2][s[i + 2]];
		if (plain) { d[i] = r; d[i + 1] = g; d[i + 2] = b; } else { d[i] = M[0] * r + M[1] * g + M[2] * b; d[i + 1] = M[3] * r + M[4] * g + M[5] * b; d[i + 2] = M[6] * r + M[7] * g + M[8] * b; }
		d[i + 3] = s[i + 3] * op;
	}
	return out;
}

const grayOf = (m) => { const g = new Float32Array(m.w * m.h); for (let i = 0, p = 0; i < g.length; i++, p += 4) { const a = m.d[p + 3] / 255; g[i] = luma(m.d[p], m.d[p + 1], m.d[p + 2]) * a + 255 * (1 - a); } return g; };
export function histogram(m) { const h = new Uint32Array(256); for (let i = 0; i < m.d.length; i += 4) if (m.d[i + 3] > 8) h[Math.round(luma(m.d[i], m.d[i + 1], m.d[i + 2]))]++; return h; }
/* the brightness that best splits light from dark (Otsu) */
export function otsu(m) {
	const h = new Uint32Array(256); for (const v of grayOf(m)) h[Math.round(v)]++;
	const n = m.w * m.h; let sum = 0, sb = 0, wb = 0, best = 0, t = 127;
	for (let i = 0; i < 256; i++) sum += i * h[i];
	for (let i = 0; i < 256; i++) { wb += h[i]; if (!wb || wb === n) continue; sb += i * h[i]; const d = sb / wb - (sum - sb) / (n - wb), v = wb * (n - wb) * d * d; if (v > best) { best = v; t = i; } }
	return t;
}
export function autoLevels(m, cut = 0.004) {
	const n = m.w * m.h * cut, lo = [0, 0, 0], hi = [255, 255, 255];
	for (let c = 0; c < 3; c++) {
		const h = new Uint32Array(256); for (let i = c; i < m.d.length; i += 4) if (m.d[(i | 3)] > 8) h[m.d[i]]++;
		for (let s = 0; lo[c] < 254 && (s += h[lo[c]]) <= n; ) lo[c]++;
		for (let s = 0; hi[c] > lo[c] + 1 && (s += h[hi[c]]) <= n; ) hi[c]--;
	}
	/* half per channel (colour cast), half together (keeps the colours) */
	const L = Math.min(...lo), H = Math.max(...hi), f = (v, c) => ((v - (lo[c] + L) / 2) * 255) / ((hi[c] + H) / 2 - (lo[c] + L) / 2);
	return mapPixels(m, (r, g, b) => [f(r, 0), f(g, 1), f(b, 2)]);
}
export function equalize(m) {
	const h = histogram(m), map = new Float32Array(256); let s = 0, n = 0;
	for (const v of h) n += v;
	for (let i = 0; i < 256; i++) { s += h[i]; map[i] = n ? (s / n) * 255 : i; }
	return mapPixels(m, (r, g, b) => { const l = luma(r, g, b), k = l ? map[Math.round(l)] / l : 1; return [r * k, g * k, b * k]; });
}

/* ------------------------------------------------------- neighbourhoods */

function box(p, w, h, r, ch) {
	const o = new Float32Array(p.length), n = 2 * r + 1;
	for (let y = 0; y < h; y++) for (let c = 0; c < ch; c++) { let s = 0; const at = (x) => p[(y * w + clamp(x, 0, w - 1)) * ch + c]; for (let i = -r; i <= r; i++) s += at(i); for (let x = 0; x < w; x++) { o[(y * w + x) * ch + c] = s / n; s += at(x + r + 1) - at(x - r); } }
	const q = new Float32Array(p.length);
	for (let x = 0; x < w; x++) for (let c = 0; c < ch; c++) { let s = 0; const at = (y) => o[(clamp(y, 0, h - 1) * w + x) * ch + c]; for (let i = -r; i <= r; i++) s += at(i); for (let y = 0; y < h; y++) { q[(y * w + x) * ch + c] = s / n; s += at(y + r + 1) - at(y - r); } }
	return q;
}
/* a small radius: true gaussian; a big one: three boxes */
function gauss(p, w, h, r, ch) {
	if (r <= 0) return p;
	if (r >= 4) { const k = Math.max(1, Math.round(r * 0.6)); return box(box(box(p, w, h, k, ch), w, h, k, ch), w, h, k, ch); }
	const R = Math.ceil(r * 2.5), g = Array.from({ length: R + 1 }, (_, i) => Math.exp(-(i * i) / (2 * r * r))), s = g[0] + 2 * g.slice(1).reduce((a, b) => a + b, 0), run = (a, dx, dy) => {
		const o = new Float32Array(a.length);
		for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < ch; c++) { let v = 0; for (let i = -R; i <= R; i++) v += a[(clamp(y + i * dy, 0, h - 1) * w + clamp(x + i * dx, 0, w - 1)) * ch + c] * g[Math.abs(i)]; o[(y * w + x) * ch + c] = v / s; }
		return o;
	};
	return run(run(p, 1, 0), 0, 1);
}
const pre = (m) => { const p = new Float32Array(m.d.length); for (let i = 0; i < p.length; i += 4) { const a = m.d[i + 3] / 255; p[i] = m.d[i] * a; p[i + 1] = m.d[i + 1] * a; p[i + 2] = m.d[i + 2] * a; p[i + 3] = m.d[i + 3]; } return p; };
const post = (p, w, h) => { const o = image(w, h); for (let i = 0; i < p.length; i += 4) { const a = p[i + 3] / 255; if (a > 0.002) { o.d[i] = p[i] / a; o.d[i + 1] = p[i + 1] / a; o.d[i + 2] = p[i + 2] / a; o.d[i + 3] = p[i + 3]; } } return o; };
export const blur = (m, r) => post(gauss(pre(m), m.w, m.h, r, 4), m.w, m.h);
export function sharpen(m, amount = 1, r = 1) { const b = blur(m, r); let i = 0; return mapPixels(m, (R, G, B) => { const q = i; i += 4; return [R + (R - b.d[q]) * amount, G + (G - b.d[q + 1]) * amount, B + (B - b.d[q + 2]) * amount]; }); }
export function median(m, r = 1) {
	const o = copyOf(m), n = (2 * r + 1) ** 2, v = new Uint8Array(n);
	for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) for (let c = 0; c < 4; c++) { let k = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) v[k++] = m.d[(clamp(y + j, 0, m.h - 1) * m.w + clamp(x + i, 0, m.w - 1)) * 4 + c]; v.sort(); o.d[(y * m.w + x) * 4 + c] = v[n >> 1]; }
	return o;
}
/* gradient of the brightness: { mag, dir } */
function sobel(g, w, h) {
	const mag = new Float32Array(w * h), dir = new Uint8Array(w * h), at = (x, y) => g[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)];
	for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
		const a = at(x - 1, y - 1), b = at(x, y - 1), c = at(x + 1, y - 1), d = at(x - 1, y), e = at(x + 1, y), f = at(x - 1, y + 1), i = at(x, y + 1), j = at(x + 1, y + 1), X = c + 2 * e + j - a - 2 * d - f, Y = f + 2 * i + j - a - 2 * b - c;
		mag[y * w + x] = Math.hypot(X, Y); dir[y * w + x] = Math.round((Math.atan2(Y, X) / Math.PI) * 4 + 8) % 4;
	}
	return { mag, dir };
}
/* thin clean lines (Canny). strength 0..100: more = more lines. -> 1 for a line pixel */
export function edgesOf(m, strength = 50, smooth = 1.2) {
	const { w, h } = m, { mag, dir } = sobel(gauss(grayOf(m), w, h, smooth, 1), w, h), thin = new Float32Array(w * h), D = [[1, 0], [1, 1], [0, 1], [-1, 1]];
	for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, [dx, dy] = D[dir[i]], q = dy * w + dx; if (mag[i] >= mag[i - q] && mag[i] > mag[i + q]) thin[i] = mag[i]; }
	const hi = 12 + (100 - strength) * 3, lo = hi * 0.4, out = new Uint8Array(w * h), st = [];
	for (let i = 0; i < thin.length; i++) if (thin[i] >= hi) { out[i] = 1; st.push(i); }
	while (st.length) { const i = st.pop(); for (const j of [i - 1, i + 1, i - w, i + w, i - w - 1, i - w + 1, i + w - 1, i + w + 1]) if (thin[j] >= lo && !out[j]) { out[j] = 1; st.push(j); } }
	return out;
}
function grow(m, r, min) { const o = copyOf(m); for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) for (let c = 0; c < 4; c++) { let v = min ? 255 : 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const q = m.d[(clamp(y + j, 0, m.h - 1) * m.w + clamp(x + i, 0, m.w - 1)) * 4 + c]; v = min ? Math.min(v, q) : Math.max(v, q); } o.d[(y * m.w + x) * 4 + c] = v; } return o; }

/* ------------------------------------------------------------- effects */

const P = (key, label, min, max, def) => ({ key, label, min, max, default: def });
const pick = (key, label, options) => ({ key, label, options, default: options[0] });
const colour = (key, label, def) => ({ key, label, colour: true, default: def });
const gray = (m, f) => mapPixels(m, (r, g, b) => { const v = f(luma(r, g, b)); return [v, v, v]; });
const LINES = ['white on black', 'black on white', 'on the picture', 'see-through'];
function drawLines(m, on, style, col) {
	const c = hex(col); let i = 0;
	return mapPixels(m, (r, g, b, a) => {
		const k = clamp(on[i++], 0, 1);
		if (style === LINES[0]) return [k * 255, k * 255, k * 255, 255];
		if (style === LINES[1]) return [255 - k * 255, 255 - k * 255, 255 - k * 255, 255];
		if (style === LINES[2]) return [r + (c[0] - r) * k, g + (c[1] - g) * k, b + (c[2] - b) * k, Math.max(a, k * 255)];
		return [...c, k * 255];
	});
}
/* each: id, name, group, params, run(image, values) */
export const EFFECTS = [
	{ id: 'enhance', name: 'Enhance', group: 'Better', params: [P('amount', 'Amount', 10, 100, 60)], run: (m, o) => { const k = o.amount / 100, a = sharpen(adjust(autoLevels(m, 0.003 + 0.004 * k), { saturation: 14 * k, contrast: 5 * k }), 0.7 * k, 1); let i = 0; return k >= 1 ? a : mapPixels(m, (r, g, b) => { const q = i; i += 4; const t = Math.min(1, 0.35 + k); return [r + (a.d[q] - r) * t, g + (a.d[q + 1] - g) * t, b + (a.d[q + 2] - b) * t]; }); } },
	{ id: 'levels', name: 'Auto levels', group: 'Better', params: [], run: (m) => autoLevels(m) },
	{ id: 'equalize', name: 'Equalize', group: 'Better', params: [], run: (m) => equalize(m) },
	{ id: 'sharpen', name: 'Sharpen', group: 'Better', params: [P('amount', 'Amount', 0, 300, 100), P('radius', 'Radius', 1, 10, 1)], run: (m, o) => sharpen(m, o.amount / 100, o.radius) },
	{ id: 'denoise', name: 'Remove noise', group: 'Better', params: [P('radius', 'Radius', 1, 4, 1)], run: (m, o) => median(m, o.radius) },
	{ id: 'negative', name: 'Negative', group: 'Colour', params: [], run: (m) => mapPixels(m, (r, g, b) => [255 - r, 255 - g, 255 - b]) },
	{ id: 'gray', name: 'Grayscale', group: 'Colour', params: [], run: (m) => gray(m, (v) => v) },
	{ id: 'sepia', name: 'Sepia', group: 'Colour', params: [], run: (m) => mapPixels(m, (r, g, b) => { const v = luma(r, g, b); return [v * 1.08 + 18, v * 0.92 + 8, v * 0.72]; }) },
	{ id: 'bw', name: 'Black and white', group: 'Colour', params: [P('level', 'Level', 0, 255, 128), pick('auto', 'Level from', ['slider', 'the picture'])], run: (m, o) => { const t = o.auto === 'the picture' ? otsu(m) : o.level; return gray(m, (v) => (v > t ? 255 : 0)); } },
	{ id: 'local_bw', name: 'Scan to black and white', group: 'Colour', params: [P('size', 'Area', 3, 60, 15), P('level', 'Level', -30, 30, 8)], run: (m, o) => { const g = grayOf(m), a = box(g, m.w, m.h, Math.max(1, o.size), 1); let i = 0; return mapPixels(m, () => { const v = g[i] > a[i] - o.level ? 255 : 0; i++; return [v, v, v, 255]; }); } },
	{ id: 'posterize', name: 'Fewer colours', group: 'Colour', params: [P('levels', 'Levels', 2, 16, 4)], run: (m, o) => { const n = o.levels - 1, f = (v) => (Math.round((v / 255) * n) * 255) / n; return mapPixels(m, (r, g, b) => [f(r), f(g), f(b)]); } },
	{ id: 'duotone', name: 'Two colours', group: 'Colour', params: [colour('dark', 'Dark', '#1e1b4b'), colour('light', 'Light', '#fde68a')], run: (m, o) => { const a = hex(o.dark), b = hex(o.light); return mapPixels(m, (r, g, u) => { const k = luma(r, g, u) / 255; return [0, 1, 2].map((c) => a[c] + (b[c] - a[c]) * k); }); } },
	{ id: 'tint', name: 'One colour', group: 'Colour', params: [colour('colour', 'Colour', '#38bdf8')], run: (m, o) => { const c = hex(o.colour); return mapPixels(m, () => c); } },
	{ id: 'solarize', name: 'Solarize', group: 'Colour', params: [P('level', 'Level', 0, 255, 128)], run: (m, o) => { const f = (v) => (v > o.level ? 255 - v : v); return mapPixels(m, (r, g, b) => [f(r), f(g), f(b)]); } },
	{ id: 'edges', name: 'Edge lines', group: 'Edges', params: [P('strength', 'Lines', 0, 100, 60), P('smooth', 'Smooth', 0, 5, 1), pick('style', 'Look', LINES), colour('colour', 'Colour', '#ef4444')], run: (m, o) => drawLines(m, edgesOf(m, o.strength, o.smooth), o.style, o.colour) },
	{ id: 'sobel', name: 'Soft edges', group: 'Edges', params: [P('strength', 'Strength', 10, 300, 100), pick('style', 'Look', LINES), colour('colour', 'Colour', '#ef4444')], run: (m, o) => drawLines(m, sobel(grayOf(m), m.w, m.h).mag.map((v) => (v / 500) * (o.strength / 100)), o.style, o.colour) },
	{ id: 'emboss', name: 'Emboss', group: 'Edges', params: [P('strength', 'Strength', 10, 300, 100)], run: (m, o) => { const g = grayOf(m), at = (x, y) => g[clamp(y, 0, m.h - 1) * m.w + clamp(x, 0, m.w - 1)]; return mapPixels(m, (r, q, b, a, x, y) => { const v = 128 + (at(x + 1, y + 1) - at(x - 1, y - 1)) * (o.strength / 100); return [v, v, v]; }); } },
	{ id: 'sketch', name: 'Pencil', group: 'Edges', params: [P('radius', 'Line width', 1, 12, 3)], run: (m, o) => { const g = grayOf(m), b = gauss(Float32Array.from(g, (v) => 255 - v), m.w, m.h, o.radius, 1); let i = 0; return mapPixels(m, () => { const v = Math.min(255, (g[i] * 255) / Math.max(1, 255 - b[i])); i++; return [v, v, v, 255]; }); } },
	{ id: 'cartoon', name: 'Cartoon', group: 'Edges', params: [P('levels', 'Colours', 2, 10, 5), P('strength', 'Lines', 0, 100, 60)], run: (m, o) => { const s = median(m, 2), n = o.levels - 1, on = edgesOf(m, o.strength, 1.4), f = (v) => (Math.round((v / 255) * n) * 255) / n; let i = 0; return mapPixels(s, (r, g, b, a) => (on[i++] ? [20, 20, 24, a] : [f(r), f(g), f(b), a])); } },
	{ id: 'blur', name: 'Blur', group: 'Look', params: [P('radius', 'Radius', 1, 40, 3)], run: (m, o) => blur(m, o.radius) },
	{ id: 'pixelate', name: 'Pixelate', group: 'Look', params: [P('size', 'Size', 2, 64, 8)], run: (m, o) => resize(resize(m, Math.max(1, m.w / o.size), Math.max(1, m.h / o.size), 'soft'), m.w, m.h, 'pixel') },
	{ id: 'vignette', name: 'Dark corners', group: 'Look', params: [P('amount', 'Amount', 0, 100, 50)], run: (m, o) => mapPixels(m, (r, g, b, a, x, y) => { const e = Math.hypot((x + 0.5) / m.w - 0.5, (y + 0.5) / m.h - 0.5) / 0.707, k = 1 - (o.amount / 100) * e ** 2.4; return [r * k, g * k, b * k]; }) },
	{ id: 'noise', name: 'Grain', group: 'Look', params: [P('amount', 'Amount', 1, 100, 20)], run: (m, o) => { let s = 1234567; return mapPixels(m, (r, g, b) => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; const v = ((s >> 8) % 255 - 127) * (o.amount / 120); return [r + v, g + v, b + v]; }); } },
	{ id: 'thicker', name: 'Thicker dark lines', group: 'Look', params: [P('radius', 'By', 1, 5, 1)], run: (m, o) => grow(m, o.radius, true) },
	{ id: 'thinner', name: 'Thinner dark lines', group: 'Look', params: [P('radius', 'By', 1, 5, 1)], run: (m, o) => grow(m, o.radius, false) },
	{ id: 'round', name: 'Round corners', group: 'Shape', params: [P('radius', 'Radius', 1, 200, 16)], run: (m, o) => round(m, o.radius) },
	{ id: 'circle', name: 'Circle', group: 'Shape', params: [], run: (m) => round(m, Infinity) },
	{ id: 'nobg', name: 'Remove background', group: 'Shape', params: [P('tolerance', 'Tolerance', 0, 60, 12)], run: (m, o) => removeBackground(m, o.tolerance) },
	{ id: 'fillbg', name: 'Fill background', group: 'Shape', params: [colour('colour', 'Colour', '#ffffff')], run: (m, o) => background(m, o.colour) },
	{ id: 'border', name: 'Border', group: 'Shape', params: [P('size', 'Size', 1, 60, 4), colour('colour', 'Colour', '#ffffff')], run: (m, o) => paste(background(image(m.w + 2 * o.size, m.h + 2 * o.size), o.colour), m, o.size, o.size) },
];
export function effect(m, id, values = {}) {
	const e = EFFECTS.find((x) => x.id === id);
	if (!e) throw new Error('No effect "' + id + '".');
	const o = {};
	for (const p of e.params) { const v = values[p.key] ?? p.default; o[p.key] = p.min !== undefined ? clamp(Number(v) || 0, p.min, p.max) : p.options && !p.options.includes(v) ? p.default : v; }
	return e.run(m, o);
}
