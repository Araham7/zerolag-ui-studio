/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Common IR of the code generator. The design (docs/design-format.md) is
 * turned into one plain object that every emitter reads: the toolkit edition,
 * the screen, the theme and, for every widget, ALL its settings (the
 * toolkit's defaults filled in, exactly as editor/js/render/scene.js sends
 * them to the preview engine). So the exported code and the preview start
 * from the same values. No DOM here: it runs in the browser and in Node. */

import { styleOf } from '../core/look.js';
import { dataProps } from '../core/data.js';
import { liveActions } from '../core/actions.js';
import { visibleRows } from '../core/shape.js';
import { resolveProp, fontPlan } from '../core/text.js';
import { inside, usedPages, holds, buildOrder } from '../core/nest.js';
import { linkIndex } from '../core/links.js';

/* The same value text as the preview scene (scene.js val()). */
export const valText = (v) => (v === true ? '1' : v === false ? '0' : typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : String(v ?? '').replace(/[\x1c-\x1f]/g, ' '));

/* Whole number the way the engine reads it (engine/parse.c num()):
 * optional "-", then digits; "23.5" -> 23; no digits -> def. */
export function cInt(v, def = 0) {
	const s = valText(v);
	const m = /^(-?)(\d+)/.exec(s);
	if (!m) return def;
	return Number(m[2]) * (m[1] ? -1 : 1);
}

/* "23.5" -> { val: 235, dec: 1 } (engine/parse.c zs_fixed, at most 3 decimals) */
export function cFixed(v, def = 0) {
	let s = valText(v);
	if (!s) return { val: def, dec: 0 };
	let neg = false, val = 0, d = -1;
	if (s[0] === '-') { neg = true; s = s.slice(1); }
	for (const ch of s) {
		if (ch === '.' && d < 0) { d = 0; continue; }
		if (ch < '0' || ch > '9' || d >= 3) break;
		val = val * 10 + (ch.charCodeAt(0) - 48);
		if (d >= 0) d++;
	}
	return { val: neg ? -val : val, dec: d > 0 ? d : 0 };
}

/* "#rrggbb" -> 0xrrggbb, else def (engine/parse.c hexc) */
export function cColor(v, def) {
	const s = valText(v);
	return /^#[0-9a-fA-F]{6}/.test(s) ? parseInt(s.slice(1, 7), 16) : def;
}

export const lines = (s) => (s ? valText(s).split('\n') : []);

/* reg: { toolkits: Map, boards: Map, manifests: [] } (the plugin registry) */
export function buildIR(design, reg) {
	const tk = reg.toolkits.get(design.toolkit);
	if (!tk) throw new Error('Toolkit "' + design.toolkit + '" is not loaded.');
	const theme = tk.themes.find((t) => t.key === design.theme) || tk.themes.find((t) => t.key === tk.defaultTheme) || tk.themes[0];
	const board = reg.boards.get(design.board) || null;
	const known = new Set(tk.widgets.map((d) => d.type));
	const screens = design.screens.map((s) => ({
		id: s.id,
		name: s.name || s.id,
		actions: tk.mono ? [] : liveActions(design, s, null),
		/* a container before what is in it, as the engine makes them */
		widgets: (tk.mono ? s.widgets : buildOrder(s)).map((w) => {
			const def = tk.widgets.find((d) => d.type === w.type);
			const p = {};
			for (const q of def?.props || []) p[q.key] = q.default;
			Object.assign(p, w.props || {});
			const S = {}, base = tk.mono ? design : { ...design, languages: undefined }, D = tk.mono ? { props: p, hidden: w.hidden, disabled: w.disabled } : dataProps(base, w, def, p);
			for (const [k, v] of Object.entries(D.props)) S[k] = valText(resolveProp(def?.props?.find((q) => q.key === k), v, design, tk.mono, D.props));
			return {
				inside: tk.mono ? null : inside(s, w), holds: tk.mono || !holds(w.type) ? [] : usedPages(s, w), link: tk.mono ? null : linkIndex(s, w), screen: s,
				id: w.id, type: w.type, known: known.has(w.type), name: def?.name || w.type,
				x: Math.round(w.x), y: Math.round(w.y), w: Math.round(w.w), h: Math.round(w.h),
				hidden: !!D.hidden, disabled: !!D.disabled, p: S, raw: p, vars: design.variables, bind: tk.mono ? null : w.bind, look: tk.mono ? null : w.look, fx: tk.mono ? null : w.fx, style: tk.mono ? null : styleOf(design, w)?.id || null, space: tk.mono ? null : w.space, group: tk.mono ? 0 : w.group || 0, actions: tk.mono ? [] : liveActions(design, s, w),
			};
		}),
	}));
	const credits = (reg.manifests || []).filter((m) => m.id === tk.plugin || m.kind === 'exporter')
		.map((m) => ({ name: m.name, version: m.version, license: m.license, credit: m.credit, homepage: m.homepage }));
	return {
		name: design.meta?.name || 'My UI',
		tk, toolkit: tk.id, edition: tk.edition, mono: !!tk.mono,
		board: board ? { ...board } : { id: design.board, name: design.board },
		display: { w: design.display.w, h: design.display.h, color: design.display.color, shape: design.display.shape?.type || 'rect', rows: visibleRows(design.display, reg.shapes) },
		theme: { key: theme.key, id: theme.id, name: theme.name, ink: theme.ink, top: theme.top },
		screens, credits, fonts: fontPlan(design, tk), metrics: tk.metrics(design.display.w, design.display.h),
		design,
	};
}
