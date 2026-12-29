/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Turns one screen of a design into the small "scene" text that the
 * WebAssembly engine reads (format in engine/zs.h). No DOM here, so the
 * tests can use it in Node too. */

import { dataProps } from '../core/data.js';
import { resolveProp, fontPlan } from '../core/text.js';
import { lookScene, lookOf } from '../core/look.js';
import { fxScene } from '../core/fx.js';
import { spaceScene } from '../core/space.js';
import { THEME_COLOURS } from '../core/theme.js';
import { inside, usedPages, holds, pagesOf } from '../core/nest.js';
import { linkIndex } from '../core/links.js';

const RS = '\x1e', FS = '\x1f';
const clean = (v) => String(v).replace(/[\x1c-\x1f]/g, ' ');
const val = (v) => (v === true ? '1' : v === false ? '0' : typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : clean(v ?? ''));

/* tk: toolkit plugin, theme: theme object of that toolkit, pages: { id: page } that the
 * editor shows of tab views, menus... instead of the first one */
export function buildScene(design, screen, tk, theme, allFonts = false, pages = null) {
	const { w: W, h: H, color } = design.display;
	const head = tk.mono
		? ['L', W, H, theme.ink || '#ffffff', theme.top || '']
		: ['F', W, H, color === 'xrgb8888' ? 2 : 0, theme.id ?? 1];
	if (!tk.mono) {
		/* the fonts to add, in the order the exported code adds them, and the app's own font */
		const plan = fontPlan(design, tk, allFonts ? undefined : screen);
		head.push(plan.add.concat(plan.thai ? 'thai_words' : []).join(','), plan.ttf?.id || plan.app, THEME_COLOURS.map((k) => design.colors?.[k] || '').join(','));
	}
	const recs = [head.join(FS)];
	for (const w of screen.widgets) {
		const def = tk.widgets.find((d) => d.type === w.type);
		const props = {};
		for (const p of def?.props || []) props[p.key] = p.default;
		Object.assign(props, w.props);
		const D = tk.mono ? { props, hidden: w.hidden, disabled: w.disabled } : dataProps(design, w, def, props);
		const f = [clean(w.type), Math.round(w.x), Math.round(w.y), Math.round(w.w), Math.round(w.h), (D.hidden ? 1 : 0) | (D.disabled ? 2 : 0) | (w.actions?.length ? 4 : 0)];
		for (const [k, v] of Object.entries(D.props)) if (v !== '' || !/^(c_|text_color)/.test(k)) f.push(clean(k), val(resolveProp(def?.props?.find((p) => p.key === k), v, design, tk.mono, D.props)));
		const lk = tk.mono ? null : lookOf(design, w); if (lk) f.push('look', lookScene(lk, design));
		if (!tk.mono && w.fx) f.push('fx', fxScene(w.fx, design));
		if (!tk.mono && w.space) f.push('space', spaceScene(w.space));
		if (!tk.mono && w.group) f.push('group', w.group);
		if (!tk.mono) {
			const q = inside(screen, w), to = linkIndex(screen, w);
			if (q) f.push('in', [screen.widgets.indexOf(q.p), q.page, ...(q.flow ? [0, 0, 1] : [q.dx, q.dy, 0])].join());
			if (holds(w.type)) {
				const u = usedPages(screen, w), e = pages?.[w.id];
				if (u.length) f.push('holds', u.map(([k, s]) => k + ',' + (s ? 1 : 0)).join());
				if (e !== undefined && e < Math.max(1, pagesOf(w).length)) f.push('edit', e);
			}
			if (to) { f.push('to', to.i); if (to.any) f.push('any', 1); }
		}
		recs.push(f.join(FS));
	}
	return recs.join(RS);
}
