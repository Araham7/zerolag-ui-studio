/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Colour profiles: photos of phones and cameras can hold colours in another
 * space (Display P3, Adobe RGB). This turns them into sRGB, the way a browser
 * shows them, but with the same numbers in every browser. Only matrix
 * profiles (all common RGB ones); others are left as they are. */

const str = (u, o, n) => String.fromCharCode(...u.subarray(o, o + n));
const b32 = (u, o) => (u[o] << 24 | u[o + 1] << 16 | u[o + 2] << 8 | u[o + 3]) >>> 0, b16 = (u, o) => u[o] << 8 | u[o + 1], s15 = (u, o) => (b32(u, o) | 0) / 65536;
/* sRGB from XYZ (D50, the space of profiles) */
const OUT = [3.1338561, -1.6168667, -0.4906146, -0.9787684, 1.9161415, 0.033454, 0.0719453, -0.2289914, 1.4052427];

function curve(u, o) {   /* -> value 0..1 for each byte */
	const t = str(u, o, 4), n = b32(u, o + 8);
	if (t === 'curv') {
		if (!n) return (x) => x;
		if (n === 1) { const g = b16(u, o + 12) / 256; return (x) => x ** g; }
		return (x) => { const p = x * (n - 1), i = Math.min(n - 2, Math.floor(p)), a = b16(u, o + 12 + i * 2), b = b16(u, o + 14 + i * 2); return (a + (b - a) * (p - i)) / 65535; };
	}
	if (t === 'para') {
		const k = b16(u, o + 8), v = (i) => s15(u, o + 12 + i * 4), g = v(0);
		if (k === 0) return (x) => x ** g;
		const a = v(1), b = v(2), c = k > 1 ? v(3) : 0, d = k > 2 ? v(4) : -b / a;
		if (k < 3) return (x) => (x >= -b / a ? (a * x + b) ** g + (k === 2 ? c : 0) : k === 2 ? c : 0);
		const e = k === 4 ? v(5) : 0, f = k === 4 ? v(6) : 0;
		return (x) => (x >= d ? (a * x + b) ** g + e : c * x + f);
	}
	return null;
}
/* m: { w, h, d } is changed in place. -> true when colours were changed */
export function toSRGB(m, icc) {
	try {
		if (!icc || icc.length < 132 || str(icc, 16, 4) !== 'RGB ' || str(icc, 36, 4) !== 'acsp') return false;
		const T = {};
		for (let i = 0; i < Math.min(100, b32(icc, 128)); i++) T[str(icc, 132 + i * 12, 4)] = b32(icc, 136 + i * 12);
		if (!T.rXYZ || !T.gXYZ || !T.bXYZ || !T.rTRC || T.A2B0) return false;
		const c = ['rTRC', 'gTRC', 'bTRC'].map((k) => curve(icc, T[k])); if (c.includes(null)) return false;
		const lut = c.map((f) => Float32Array.from({ length: 256 }, (_, i) => f(i / 255))), xyz = ['rXYZ', 'gXYZ', 'bXYZ'].map((k) => [0, 1, 2].map((i) => s15(icc, T[k] + 8 + i * 4)));
		const M = []; for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) M.push(OUT[r * 3] * xyz[q][0] + OUT[r * 3 + 1] * xyz[q][1] + OUT[r * 3 + 2] * xyz[q][2]);
		return apply(m, lut, M);
	} catch { return false; }
}
/* Display P3 without a profile (its number in HEIC and AVIF files) */
export function p3(m) { const l = Float32Array.from({ length: 256 }, (_, i) => { const x = i / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return apply(m, [l, l, l], [1.2249401, -0.2249401, 0, -0.0420569, 1.0420569, 0, -0.0196376, -0.0786361, 1.0982735]); }

const N = 4096; let enc = null;
function apply(m, lut, M) {
	enc ||= Uint8Array.from({ length: N + 1 }, (_, i) => { const x = i / N; return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)); });
	/* the same colours as sRGB (a plain sRGB profile): keep the exact bytes */
	const test = (r, g, b) => [0, 3, 6].map((k) => enc[Math.max(0, Math.min(N, Math.round(N * (M[k] * lut[0][r] + M[k + 1] * lut[1][g] + M[k + 2] * lut[2][b]))))]);
	if ([[255, 0, 0], [0, 255, 0], [0, 0, 255], [128, 128, 128], [200, 90, 40]].every((c) => test(...c).every((v, i) => Math.abs(v - c[i]) <= 2))) return false;
	const d = m.d;
	for (let i = 0; i < d.length; i += 4) {
		const r = lut[0][d[i]], g = lut[1][d[i + 1]], b = lut[2][d[i + 2]];
		for (let k = 0; k < 3; k++) { const v = M[k * 3] * r + M[k * 3 + 1] * g + M[k * 3 + 2] * b; d[i + k] = enc[v <= 0 ? 0 : v >= 1 ? N : Math.round(v * N)]; }
	}
	return true;
}
