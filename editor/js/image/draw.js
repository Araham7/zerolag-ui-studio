/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Draws own icons (SVG) and own fonts for a design: the drawing tool of
 * core/online.js, the same in every browser and in Node.js. */

import { svgPictures, fontPictures } from '../core/raster.js';
import { OWN_SIZES, pack4, b64 } from '../core/text.js';
import { CHARS } from '../core/online.js';
import { drawSvg, plainFont, otfOutlines } from './codecs.js';
import { resize } from './ops.js';

export const DRAW = {
	/* SVG code -> { px: base64 of 4-bit pixels }; masks, text and filters need the bigger SVG engine */
	async icon(svg) {
		try { return svgPictures(svg); } catch (e) { if (!e.complex) throw e; }
		const m = await drawSvg(svg), k = 384 / Math.max(m.w, m.h), big = await drawSvg(svg, m.w * k, m.h * k), out = {}; let ink = 0;
		for (const n of OWN_SIZES) {
			const s = resize(big, Math.max(1, big.w * n / 384), Math.max(1, big.h * n / 384)), a = new Uint8Array(n * n), x0 = (n - s.w) >> 1, y0 = (n - s.h) >> 1;
			for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const v = s.d[(y * s.w + x) * 4 + 3]; a[(y + y0) * n + x + x0] = v; ink += v; }
			out[n] = b64(pack4(a, n, n));
		}
		if (!ink) throw new Error('the picture is empty');
		return out;
	},
	/* a .ttf, .otf, .woff or .woff2 file -> { px: glyph set } */
	async font(buffer) { const u = await plainFont(buffer); return fontPictures(u, CHARS, String.fromCharCode(...u.subarray(0, 4)) === 'OTTO' ? await otfOutlines(u) : null); },
};
