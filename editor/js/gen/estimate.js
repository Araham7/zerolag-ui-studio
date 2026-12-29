/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Flash and RAM estimate. The numbers in sizes.json are MEASURED, not
 * guessed: tools/measure-sizes.mjs builds Studio's exports with the real
 * compilers (arm-none-eabi-gcc for Cortex-M4, avr-gcc for ATmega328P) and
 * zerolag-ui's object pool use with zerolag-ui itself, widget by widget.
 * The estimate adds them up for a design: base + the code widgets share
 * + each widget TYPE once (its own code) + each widget (its calls and
 * objects). Checked against real builds in tests/export.test.mjs. */

import { varsIn, textKey } from '../core/data.js';
import { findMedia, mediaBytes } from '../core/media.js';
import { findImage, imageBytes } from '../image/store.js';
import SIZES from './sizes.js';
import { ownSets, findTtf, ttfRam } from '../core/text.js';

/* what a look of its own and the label extras take in the pool (measured on 64 bit, which needs more than a board) */
function extraPool(w) {
	let n = w.look ? 100 + 96 * Object.keys(w.look).filter((k) => k !== 'ms').length : 0;
	if (w.type === 'label' && ['letter', 'line', 'underline', 'strike', 'markup'].some((k) => Number(w.p[k]))) n += 72 + (Number(w.p.markup) ? 48 + new TextEncoder().encode(w.p.text || '').length + 16 * (String(w.p.text).split('[#').length - 1) : 0);
	if (w.type === 'table') { const c = String(w.p.cells || '').split(/[|\n]/).filter(Boolean); n += c.reduce((a, x) => a + 24 + new TextEncoder().encode(x).length, 0); if (w.p.merge || w.p.cell_colors) n += 16 + 12 * w.p.rows * w.p.cols; if (w.p.widths) n += 40; }
	if (w.type === 'calendar' && w.p.marks) n += 16 + 8 * (8 + String(w.p.marks).split('\n').length);
	if (w.space) n += 80;
	if (w.type === 'menu') n += 150 * (w.holds?.length || 0);
	if (w.bind) n += 120 * Object.keys(w.bind).length;
	if (varsIn({ variables: w.vars || [] }, w.raw?.[textKey(w.type)]).length) n += 160;
	return n;
}

export function estimate(ir) {
	const S = SIZES[ir.edition];
	if (!S) return { flash: 0, ram: 0, pool: 32768, exact: false, arch: '' };
	const all = ir.screens.flatMap((s) => s.widgets).filter((w) => w.known);
	const types = new Set(all.map((w) => w.type));
	let flash = S.base.flash, ram = S.base.ram;
	/* shared code: each type alone pulls (alone - its own code) of it; a design
	 * pulls at least the biggest of those and at most all of it */
	if (all.length && S.shared) {
		const pulls = [...types].map((t) => Math.max(0, (S.type[t]?.alone ?? 0) - (S.type[t]?.flash ?? 0)));
		const most = Math.max(0, ...pulls), sum = pulls.reduce((a, v) => a + v, 0);
		flash += Math.min(S.shared.flash, Math.round(most + 0.1 * (sum - most)));
		ram += S.shared.ram;
	}
	for (const t of types) flash += S.type[t]?.flash ?? S.unknownType.flash;
	for (const w of all) { flash += S.each[w.type]?.flash ?? S.unknownEach.flash; ram += S.each[w.type]?.ram ?? S.unknownEach.ram; }
	for (const t of types) ram += S.type[t]?.ram ?? 0;
	if (ir.display.rows) flash += ir.display.rows.length * 2;   /* the display shape's visible rows table (const) */
	/* fonts the design adds: icons, languages, own fonts (each file measured) */
	const F = SIZES.fonts;
	if (ir.edition === 'full' && F && ir.fonts) {
		for (const n of ir.fonts.add) flash += F[n] || 0;
		for (const k of new Set(ir.fonts.add.filter((n) => !n.startsWith('icons_')).map((n) => n.split('_')[0]))) flash += F[k] || 0;
		if (ir.fonts.scripts.length) { flash += F.shaper; ram += F.shaper_ram || 0; }
		if (ir.fonts.thai) flash += F.thai_words;
		const sizes = new Set(Object.values(ir.metrics.font));
		for (const s of ownSets(ir.design, ir.fonts)) if (!s.name || sizes.has(s.px)) flash += Math.floor(s.set.data.length * 3 / 4);
		const T = findTtf(ir.design); if (T) { flash += 9000 + (T.from === 'file' ? 0 : Math.floor(T.data.length * 3 / 4)); ram += ttfRam(T, sizes); }
		for (const id of ir.fonts.images) { const r = findImage(ir.design, id); flash += imageBytes(r) + 12 * r.frames.length; }
		for (const id of ir.fonts.media || []) if (all.some((w) => w.p.src === id && (w.type === 'model3d' ? w.p.shape === 'file' : !w.p.file))) flash += mediaBytes(findMedia(ir.design, id));
		/* memory beside the pool (UI_MALLOC): 4 bytes for each pixel; the screen that needs most */
		ram += Math.max(0, ...ir.screens.map((s) => s.widgets.reduce((a, w) => a + (['svg', 'lottie', 'model3d'].includes(w.type) ? 4 * w.w * w.h : w.type === 'video' ? 4 * (findMedia(ir.design, w.p.src)?.w || w.w) * (findMedia(ir.design, w.p.src)?.h || w.h) : 0) + (w.fx ? 4 * w.w * w.h : 0), 0)));
		if (all.some((w) => w.fx)) flash += 5500;
	}
	if (ir.edition !== 'full') for (const p of new Set(all.filter((w) => w.type === 'image' && w.p.src).map((w) => w.p.src))) flash += (p.length - 5) / 2;
	if (ir.edition === 'full' && all.some((w) => w.look)) flash += 7000;   /* w_look.c and the gradients */
	/* full: the object pool holds the widgets of the screen that is shown */
	let pool = 0;
	if (ir.edition === 'full') {
		const acts = ir.screens.flatMap((s) => [...s.actions, ...s.widgets.flatMap((w) => w.actions)]);
		const two = acts.some((a) => (a.do === 'screen' || a.do === 'back') && (a.anim || 'none') !== 'none');   /* both screens are there while they move */
		let most = 0, second = 0;
		for (const s of ir.screens) {
			let p = S.poolBase;
			for (const w of s.widgets) if (w.known) p += (S.pool[w.type] ?? S.poolUnknown) + extraPool(w);
			if (p > most) { second = most; most = p; } else second = Math.max(second, p);
		}
		if (two) most += second;
		/* alarms that events raise: one row each */
		for (const id of new Set(acts.filter((a) => a.do === 'alarm').map((a) => a.to + a.id))) if (id) most += 220;
		if (ir.design.monitor || acts.some((a) => a.do === 'monitor')) most += 400;
		pool = Math.ceil(most * 1.25 / 1024) * 1024;   /* 25% room for text you set later */
		pool = Math.max(pool, 8192);
		/* the measuring program's own pool and line buffer out, this design's in */
		const px = ir.display.color === 'xrgb8888' ? 4 : 2;
		ram += pool - (S.harnessRam || 0) + ir.display.w * 16 * px;
	}
	return { flash, ram, pool, arch: S.arch, measured: S.measured, exact: false };
}
