/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Turns one screen of a design into the small "scene" text that the
 * WebAssembly engine reads (format in engine/zs.h). No DOM here, so the
 * tests can use it in Node too. */

import { resolveProp, fontPlan } from '../core/text.js';
import { lookScene } from '../core/look.js';
import { THEME_COLOURS } from '../core/theme.js';

const RS = '\x1e', FS = '\x1f';
const clean = (v) => String(v).replace(/[\x1c-\x1f]/g, ' ');
const val = (v) => (v === true ? '1' : v === false ? '0' : typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : clean(v ?? ''));

/* tk: toolkit plugin, theme: theme object of that toolkit */
export function buildScene(design, screen, tk, theme, allFonts = false) {
	const { w: W, h: H, color } = design.display;
	const head = tk.mono
		? ['L', W, H, theme.ink || '#ffffff', theme.top || '']
		: ['F', W, H, color === 'xrgb8888' ? 2 : 0, theme.id ?? 1];
	if (!tk.mono) {
		/* the fonts to add, in the order the exported code adds them, and the app's own font */
		const plan = fontPlan(design, tk, allFonts ? undefined : screen);
		head.push(plan.add.concat(plan.thai ? 'thai_words' : []).join(','), plan.app, THEME_COLOURS.map((k) => design.colors?.[k] || '').join(','));
	}
	const recs = [head.join(FS)];
	for (const w of screen.widgets) {
		const def = tk.widgets.find((d) => d.type === w.type);
		const props = {};
		for (const p of def?.props || []) props[p.key] = p.default;
		Object.assign(props, w.props);
		const f = [clean(w.type), Math.round(w.x), Math.round(w.y), Math.round(w.w), Math.round(w.h), (w.hidden ? 1 : 0) | (w.disabled ? 2 : 0) | (w.actions?.length ? 4 : 0)];
		for (const [k, v] of Object.entries(props)) if (v !== '' || !/^(c_|text_color)/.test(k)) f.push(clean(k), val(resolveProp(def?.props?.find((p) => p.key === k), v, design, tk.mono, props)));
		if (!tk.mono && w.look) f.push('look', lookScene(w.look, design));
		recs.push(f.join(FS));
	}
	return recs.join(RS);
}
