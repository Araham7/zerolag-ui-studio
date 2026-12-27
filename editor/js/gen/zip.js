/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* A .zip file from { path: text } (stored, no compression: the files are
 * small text, and every unzip tool reads it). No library. */
import { crc32 } from '../api/png.js';

export function makeZip(files, date = new Date()) {
	const enc = new TextEncoder(), parts = [], dir = [];
	const t = ((date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1)) & 0xffff;
	const d = (((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()) & 0xffff;
	let off = 0;
	for (const [path, text] of Object.entries(files)) {
		const name = enc.encode(path), data = typeof text === 'string' ? enc.encode(text) : text;
		const crc = (crc32(data) ^ 0xffffffff) >>> 0;
		const h = new DataView(new ArrayBuffer(30));
		h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
		h.setUint16(10, t, true); h.setUint16(12, d, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true);
		h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
		parts.push(new Uint8Array(h.buffer), name, data);
		const c = new DataView(new ArrayBuffer(46));
		c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
		c.setUint16(12, t, true); c.setUint16(14, d, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
		c.setUint16(28, name.length, true); c.setUint32(42, off, true);
		dir.push(new Uint8Array(c.buffer), name);
		off += 30 + name.length + data.length;
	}
	const size = dir.reduce((a, p) => a + p.length, 0), n = Object.keys(files).length;
	const e = new DataView(new ArrayBuffer(22));
	e.setUint32(0, 0x06054b50, true); e.setUint16(8, n, true); e.setUint16(10, n, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
	const all = [...parts, ...dir, new Uint8Array(e.buffer)];
	const out = new Uint8Array(all.reduce((a, p) => a + p.length, 0));
	let o = 0;
	for (const p of all) { out.set(p, o); o += p.length; }
	return out;
}
