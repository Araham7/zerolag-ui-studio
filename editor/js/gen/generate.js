/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The code generator: design -> common IR -> the toolkit's emitter ->
 * (optionally) an exporter plugin that wraps the files into a project for one
 * build system. Returns { files: { path: text }, ir, target, notes }. */

import { buildIR } from './ir.js';
import { emitFull } from './emit-full.js';
import { emitLite } from './emit-lite.js';
import { estimate } from './estimate.js';
import { findMedia } from '../core/media.js';
import { withOwnCode } from '../core/code.js';
import { unb64 } from '../core/text.js';

/* emitters by toolkit id; a toolkit plugin from others brings its own */
export const EMITTERS = { 'zerolag-ui': emitFull, 'zerolag-ui-lite': emitLite };

/* reg: plugin registry (toolkits, boards, exporters, manifests).
 * target: exporter id, or 'c' for the three UI files only. */
/* Names the generated code uses itself (ui_init, ui_show_..., ui_val_...). A
 * widget or screen id that would give the same C name is refused with a
 * message that says what to rename. */
const RESERVED = new Set(['init', 'show', 'go', 'current', 'user_init', 'on_screen', 'place', 'forget', 'cur', 'next', 'go_timer', 'go_cb', 'flags', 'go_anim', 'previous_screen', 'go_how', 'go_ms', 'go_hist', 'go_nhist', 'fill_screen', 'after_open', 'change_theme', 'theme_now', 'set_language', 'tr', 'button_text', 'qrcode_text']);
const RESERVED_START = ['media_', 'mesh_', 'show_', 'on_', 'val_', 'lo_', 'hi_', 'scr_', 'text_', 'data_', 'sample_', 'font_', 'icons_'];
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
	/* names that only some designs need */
	const all = design.screens.flatMap((s) => [s, ...s.widgets]), acts = all.flatMap((o) => o.actions || []), films = design.screens.flatMap((s) => (s.films || []).map((f) => f.id));
	const more = new Set([...(films.length ? ['films_stop', 'move_x', 'move_y', 'move_opa', 'move_value', 'move_angle', 'move_zoom', 'move_turn', 'move_grow', 'move_blur', ...films.flatMap((f) => ['film_' + f, 'steps_' + f])] : []),
		...(all.some((w) => w.group) || acts.some((a) => a.do === 'keys') ? ['key', 'group_now', 'group_at', 'group_of', 'group_no', 'group_list'] : []), ...(design.monitor || acts.some((a) => a.do === 'monitor') ? ['monitor_on'] : []),
		...(acts.some((a) => a.do === 'snapshot') ? ['take_picture', 'save_bmp'] : []), ...(acts.some((a) => a.do === 'copy' || a.do === 'cut') ? ['copy_text'] : []), ...(design.fonts?.ttf ? ['ttf', 'ttf_theme', 'ttf_data'] : []),
		...(all.some((w) => w.parent) ? ['make_page', 'pad_height', 'head_height', 'inner_x', 'inner_y'] : []), ...(acts.some((a) => a.when === 'every') ? ['every_timer'] : []), ...(acts.some((a) => a.do === 'log' || a.do === 'alarm') ? ['fill_text'] : []),
		...(all.some((w) => w.type === 'pin' && w.props?.code) ? ['pin_is_right'] : []), ...(films.length || all.some((w) => (w.type === 'image' && w.props?.file) || w.fx || ['svg', 'lottie', 'video', 'model3d'].includes(w.type)) ? ['file_memory'] : []), ...acts.filter((a) => a.do === 'push').map((a) => 'scope_values_' + a.to)]);
	for (const s of design.screens) for (const w of s.widgets) if (more.has(w.id)) err.push(`Widget id "${w.id}" gives the C name ui_${w.id}, which the generated code uses in this design. Rename it.`);
	const ids = new Set(design.screens.flatMap((s) => s.widgets.map((w) => w.id)));
	for (const v of design.variables || []) if (ids.has('var_' + v.id)) err.push(`Widget id "var_${v.id}" gives the same C name as the variable "${v.id}". Rename one.`);
	for (const s of design.screens) for (const w of s.widgets)
		if (w.type === 'appbar' && ids.has(w.id + '_action')) err.push(`Widget id "${w.id}_action" gives the same C name as the button hook of the app bar "${w.id}". Rename it.`);
	return err;
}

/* More displays: display 2 is a design of its own (design.displays[0]); its code is the same
 * with ui2_ in place of ui_, and ui_displays.c switches zerolag-ui between them. */
export const displayPrefix = (n) => (n < 2 ? 'ui' : 'ui' + n);
export function withPrefix(code, p) {
	return code.replace(/#include "ui_gen\.h"|"(?:\\.|[^"\\\n])*"|\/\*[\s\S]*?\*\/|\b(?:ui|UI)_/g, (m) => (m[0] === '"' ? m : m[0] === '/' ? m.replace(/\bui_/g, p + '_').replace(/\bUI_/g, p.toUpperCase() + '_') : m[0] === '#' ? `#include "${p}_gen.h"` : (m === 'ui_' ? p : p.toUpperCase()) + '_'));
}
function displaysCode(irs) {
	const N = irs.length, P = irs.map((_, i) => displayPrefix(i + 1)), U = P.map((p) => p.toUpperCase());
	const same = (irs[0].design.variables || []).filter((v) => v.type === 'number').map((v) => ({ id: v.id, on: irs.flatMap((ir, i) => ((ir.design.variables || []).some((x) => x.id === v.id && x.type === 'number') ? [i] : [])) })).filter((v) => v.on.length > 1);
	const h = ['/* ui_displays.h: several displays on one board. Made by zerolag-ui Studio, written new on every export. */', '#ifndef UI_DISPLAYS_H', '#define UI_DISPLAYS_H', ...P.map((p) => `#include "${p}_gen.h"`), '',
		'#ifdef __cplusplus', 'extern "C" {', '#endif', `#define UI_DISPLAYS ${N}`, '',
		'/* in place of zl_ui_init() and ui_init(): your displays, set up as for one. false = not enough memory */', 'bool ui_displays_start(zl_ui_display *const disp[UI_DISPLAYS]);',
		'void ui_displays_tick(uint32_t ms);                                          /* in place of zl_ui_tick() */',
		'void ui_displays_tick_others(uint32_t ms);                                   /* only display 2 and on: when something else ticks display 1 */',
		'void ui_display_pointer(int display, zl_coord x, zl_coord y, bool down);     /* touch of display 1, 2... */',
		'void ui_display_key(int display, uint32_t key);',
		'/* zerolag-ui works for one display at a time. Before you change widgets of another one: ui_display_use(2); ... then',
		' * go back with ui_display_use(1). In a ui_on_..., ui2_on_... function its own display is the one in use. */',
		'void ui_display_use(int display);', 'int  ui_display_now(void);', '#ifdef __cplusplus', '}', '#endif', '#endif', ''].join('\n');
	const c = ['/* ui_displays.c: several displays on one board. Made by zerolag-ui Studio, written new on every export. */', '#include "ui_displays.h"', '#include <stdlib.h>', '',
		...U.map((u, i) => `static uint8_t pool${i + 1}[${u}_POOL_SIZE];`), `static void *kept[${N}];`, 'static int now;', '',
		'int ui_display_now(void) { return now + 1; }', '',
		'void ui_display_use(int display)', '{', '\tint d = display - 1;', `\tif (d < 0 || d >= ${N} || d == now) return;`, '\tzl_ui_context(kept[now], kept[d]);', '\tnow = d;', ...P.map((p, i) => `\t${i ? 'else ' : ''}if (d == ${i}) ${p}_shared_use();`), '}', '',
		...(same.length ? ['/* a number variable with the same name on several displays is one value */', ...same.map((v) => `static int32_t was_${v.id};`),
			'static void same(void)', '{', ...same.flatMap((v) => ['\t{', `\t\tint32_t v = was_${v.id};`, ...v.on.map((i) => `\t\tif (${P[i]}_var_${v.id}.value != was_${v.id}) v = ${P[i]}_var_${v.id}.value;`), `\t\tif (v != was_${v.id}) {`, `\t\t\twas_${v.id} = v;`,
				...v.on.map((i) => `\t\t\tif (${P[i]}_var_${v.id}.value != v) { ui_display_use(${i + 1}); zl_ui_var_set(&${P[i]}_var_${v.id}, v); }`), '\t\t}', '\t}']), '}', ''] : []),
		'bool ui_displays_start(zl_ui_display *const disp[UI_DISPLAYS])', '{', `\tfor (int i = 0; i < ${N}; i++) if (!(kept[i] = malloc(zl_ui_context_size()))) return false;`,
		...P.flatMap((p, i) => [...(i ? [`\tzl_ui_context(kept[${i - 1}], NULL);`, `\tnow = ${i};`] : []), `\tif (zl_ui_init(disp[${i}], pool${i + 1}, sizeof pool${i + 1})) return false;`, `\t${p}_shared_use();`, ...same.filter((v) => i && v.on.includes(i)).map((v) => `\t${p}_var_${v.id}.value = ui_var_${v.id}.value;`), `\t${p}_init();`]),
		...same.map((v) => `\twas_${v.id} = ui_var_${v.id}.value;`), '\tui_display_use(1);', '\treturn true;', '}', '',
		'void ui_displays_tick(uint32_t ms)', '{', `\tfor (int i = 1; i <= ${N}; i++) { ui_display_use(i); zl_ui_tick(ms); }`, ...(same.length ? ['\tsame();'] : []), '\tui_display_use(1);', '}', '',
		'void ui_displays_tick_others(uint32_t ms)', '{', `\tfor (int i = 2; i <= ${N}; i++) { ui_display_use(i); zl_ui_tick(ms); }`, ...(same.length ? ['\tsame();'] : []), '\tui_display_use(1);', '}', '',
		'void ui_display_pointer(int display, zl_coord x, zl_coord y, bool down)', '{', '\tint was = now + 1;', '\tui_display_use(display);', '\tzl_ui_pointer(x, y, down);', ...(same.length ? ['\tsame();'] : []), '\tui_display_use(was);', '}', '',
		'void ui_display_key(int display, uint32_t key)', '{', '\tint was = now + 1;', '\tui_display_use(display);', '\tzl_ui_key(key);', ...(same.length ? ['\tsame();'] : []), '\tui_display_use(was);', '}', ''].join('\n');
	return { 'ui_displays.h': h, 'ui_displays.c': c };
}

/* files that the board reads from its SD card: { 'sdcard/film.avi': bytes }, to copy there */
export function sdFiles(designs) {
	const o = {};
	for (const d of designs) for (const s of d.screens) for (const w of s.widgets) {
		const m = ['svg', 'lottie', 'video'].includes(w.type) && w.props?.file && findMedia(d, w.props.src);
		if (m) o['sdcard/' + (String(w.props.file).split('/').pop().replace(/[^\w.-]/g, '_') || m.id)] = unb64(m.data);
	}
	return o;
}

export function generate(design, reg, target = 'c', opts = {}) {
	const tk0 = reg.toolkits.get(design.toolkit), subs = tk0?.id === 'zerolag-ui' ? design.displays || [] : [];
	const bad = [...nameProblems(design), ...subs.flatMap((d, i) => nameProblems(d).map((m) => `Display ${i + 2}: ${m}`))];
	if (bad.length) throw new Error(bad.join(' '));
	const ir = buildIR(design, reg);
	if (subs.length) {
		ir.displays = subs.map((d, i) => Object.assign(buildIR(d, reg), { iconShift: 0x300 * (i + 1) }));
		for (const q of [ir, ...ir.displays]) q.many = true;
	}
	const emit = EMITTERS[ir.toolkit] || reg.toolkits.get(ir.toolkit)?.emit;
	if (!emit) throw new Error('No code emitter for toolkit "' + ir.toolkit + '".');
	ir.estimate = estimate(ir);
	ir.poolSize = ir.estimate.pool;
	let ui = emit(ir);
	if (ir.displays) {
		/* the core and each kind of widget are in the flash once */
		const one = { ...ir.estimate, flash: estimate({ ...ir, screens: [ir, ...ir.displays].flatMap((q) => q.screens) }).flash };
		ir.displays.forEach((q, i) => {
			const p = displayPrefix(i + 2);
			q.estimate = estimate(q); q.poolSize = q.estimate.pool;
			for (const [n, t] of Object.entries(emit(q))) ui[n.replace(/^ui_/, p + '_')] = withPrefix(t, p);
			one.flash += q.estimate.flash - estimate({ ...q, fonts: null }).flash;   /* its own fonts and pictures; widgets below */
			one.ram += q.estimate.ram; one.pool += q.estimate.pool;
		});
		ui = { ...ui, ...displaysCode([ir, ...ir.displays]) };
		ir.estimate = one;
	}
	ui = withOwnCode(ui, design);
	if (target === 'c') return { files: ui, ir, target: 'c', notes: [] };
	const ex = reg.exporters.get(target);
	if (!ex) throw new Error('No exporter "' + target + '".');
	if (ex.editions && !ex.editions.includes(ir.edition)) throw new Error(ex.name + ' is for zerolag-ui ' + ex.editions.join(' / ') + ', this design uses ' + ir.edition + '.');
	const r = ex.project(ir, ui, opts);
	return { files: { ...r.files, ...sdFiles([design, ...subs]) }, ir, target, notes: r.notes || [], main: r.main };
}
