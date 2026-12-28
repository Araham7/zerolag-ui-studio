/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* RGBA pixels -> PNG file bytes. deflate is passed in (zlib format):
 * Node: zlib.deflateSync; browser: deflate of image/codecs.js. */

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export function crc32(b, c = 0xffffffff) { for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return c; }

function chunk(type, data) {
	const out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer);
	dv.setUint32(0, data.length);
	for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
	out.set(data, 8);
	dv.setUint32(8 + data.length, (crc32(out.subarray(4, 8 + data.length)) ^ 0xffffffff) >>> 0);
	return out;
}

export async function encodePNG(rgba, w, h, deflate) {
	const raw = new Uint8Array((w * 4 + 1) * h);
	/* for each row the filter with the smallest sum, as the PNG standard advises */
	const n = w * 4, F = [0, 1, 2, 3, 4].map(() => new Uint8Array(n)); let up = new Uint8Array(n);
	for (let y = 0; y < h; y++) {
		const l = rgba.subarray(y * n, (y + 1) * n), sum = [0, 0, 0, 0, 0];
		for (let i = 0; i < n; i++) {
			const a = i > 3 ? l[i - 4] : 0, b = up[i], c = i > 3 ? up[i - 4] : 0, e = a + b - c, pa = Math.abs(e - a), pb = Math.abs(e - b), pc = Math.abs(e - c), x = l[i];
			F[0][i] = x; F[1][i] = x - a; F[2][i] = x - b; F[3][i] = x - ((a + b) >> 1); F[4][i] = x - (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
			for (let k = 0; k < 5; k++) sum[k] += F[k][i] < 128 ? F[k][i] : 256 - F[k][i];
		}
		const k = sum.indexOf(Math.min(...sum)); raw[y * (n + 1)] = k; raw.set(F[k], y * (n + 1) + 1); up = l;
	}
	const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer);
	dv.setUint32(0, w); dv.setUint32(4, h); ihdr[8] = 8; ihdr[9] = 6;
	const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', await deflate(raw)), chunk('IEND', new Uint8Array(0))];
	const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
	let o = 0;
	for (const p of parts) { out.set(p, o); o += p.length; }
	return out;
}

export function toBase64(bytes) {
	let s = '';
	for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(s);
}
