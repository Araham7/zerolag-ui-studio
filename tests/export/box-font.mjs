// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
/* a small TrueType font: every letter is a box (cmap 4, short loca) */
export function boxFont() {
	const G = 191, u16 = (...a) => a.flatMap((v) => [(v >> 8) & 255, v & 255]), u32 = (v) => [(v >>> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255];
	const g = [...u16(1, 100, 0, 500, 700, 3, 0), 1, 1, 1, 1, ...u16(100, 400, 0, -400), ...u16(0, 0, 700, 0)];
	const T = {
		head: [...u32(0x10000), ...u32(0), ...u32(0), ...u32(0x5F0F3CF5), ...u16(0, 1000), ...Array(28).fill(0), ...u16(0, 0), 0, 0],
		hhea: [...u32(0x10000), ...u16(900, -300, 0), ...Array(24).fill(0), ...u16(1)],
		maxp: [...u32(0x10000), ...u16(G), ...Array(26).fill(0)],
		hmtx: [...u16(600), ...Array(G * 2).fill(0)],
		cmap: [...u16(0, 1, 3, 1), ...u32(12), ...u16(4, 40, 0, 6, 0, 0, 0, 126, 255, 0xFFFF, 0, 32, 160, 0xFFFF, 1 - 32, 96 - 160, 1, 0, 0, 0)],
		loca: Array.from({ length: G + 1 }, (_, i) => u16(i ? ((i - 1) * g.length) / 2 : 0)).flat(),
		glyf: Array(G).fill(g).flat(),
	};
	const n = Object.keys(T), out = [...u32(0x10000), ...u16(n.length, 0, 0, 0)];
	let o = 12 + n.length * 16;
	for (const k of n) { out.push(...[...k].map((c) => c.charCodeAt(0)), ...u32(0), ...u32(o), ...u32(T[k].length)); o += T[k].length; }
	return new Uint8Array(out.concat(...Object.values(T)));
}
