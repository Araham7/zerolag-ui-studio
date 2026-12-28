/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The code generator: design -> common IR -> the toolkit's emitter ->
 * (optionally) an exporter plugin that wraps the files into a project for one
 * build system. Returns { files: { path: text }, ir, target, notes }. */

import { buildIR } from './ir.js';
import { emitFull } from './emit-full.js';
import { emitLite } from './emit-lite.js';
import { estimate } from './estimate.js';

/* emitters by toolkit id; a toolkit plugin from others brings its own */
export const EMITTERS = { 'zerolag-ui': emitFull, 'zerolag-ui-lite': emitLite };

/* reg: plugin registry (toolkits, boards, exporters, manifests).
 * target: exporter id, or 'c' for the three UI files only. */
/* Names the generated code uses itself (ui_init, ui_show_..., ui_val_...). A
 * widget or screen id that would give the same C name is refused with a
 * message that says what to rename. */
const RESERVED = new Set(['init', 'show', 'go', 'current', 'user_init', 'on_screen', 'place', 'forget', 'cur', 'next', 'go_timer', 'go_cb', 'flags', 'go_anim', 'previous_screen', 'go_how', 'go_ms', 'go_hist', 'go_nhist', 'fill_screen', 'after_open', 'change_theme', 'theme_now', 'set_language', 'tr', 'button_text', 'qrcode_text']);
const RESERVED_START = ['show_', 'on_', 'val_', 'lo_', 'hi_', 'scr_', 'text_', 'data_', 'sample_', 'font_', 'icons_'];
export function nameProblems(design) {
	const err = [], up = new Map();
	for (const s of design.screens) {
		const k = s.id.toUpperCase();
		if (up.has(k)) err.push(`Screens "${up.get(k)}" and "${s.id}" differ only in upper / lower case; C needs them different (UI_SCREEN_${k}). Rename one.`);
		up.set(k, s.id);
		for (const w of s.widgets) {
			if (RESERVED.has(w.id) || (/^tr_\d+$/.test(w.id) && design.languages?.list?.length > 1) || RESERVED_START.some((p) => w.id.startsWith(p)))
				err.push(`Widget id "${w.id}" gives the C name ui_${w.id}, which the generated code already uses. Rename it (for example "${w.type}_${w.id}").`);
		}
	}
	const ids = new Set(design.screens.flatMap((s) => s.widgets.map((w) => w.id)));
	for (const v of design.variables || []) if (ids.has('var_' + v.id)) err.push(`Widget id "var_${v.id}" gives the same C name as the variable "${v.id}". Rename one.`);
	for (const s of design.screens) for (const w of s.widgets)
		if (w.type === 'appbar' && ids.has(w.id + '_action')) err.push(`Widget id "${w.id}_action" gives the same C name as the button hook of the app bar "${w.id}". Rename it.`);
	return err;
}

export function generate(design, reg, target = 'c', opts = {}) {
	const bad = nameProblems(design);
	if (bad.length) throw new Error(bad.join(' '));
	const ir = buildIR(design, reg);
	const emit = EMITTERS[ir.toolkit] || reg.toolkits.get(ir.toolkit)?.emit;
	if (!emit) throw new Error('No code emitter for toolkit "' + ir.toolkit + '".');
	ir.estimate = estimate(ir);
	ir.poolSize = ir.estimate.pool;
	const ui = emit(ir);
	if (target === 'c') return { files: ui, ir, target: 'c', notes: [] };
	const ex = reg.exporters.get(target);
	if (!ex) throw new Error('No exporter "' + target + '".');
	if (ex.editions && !ex.editions.includes(ir.edition)) throw new Error(ex.name + ' is for zerolag-ui ' + ex.editions.join(' / ') + ', this design uses ' + ir.edition + '.');
	const r = ex.project(ir, ui, opts);
	return { files: r.files, ir, target, notes: r.notes || [], main: r.main };
}
