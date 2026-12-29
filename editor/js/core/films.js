/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Animations of a screen: several steps on one time line.
 *   screen.films = [{ id: 'intro', repeat: false, steps: [
 *     { widget: 'title', what: 'x', from: -200, to: 0, at: 0, ms: 400, ease: 'out' }, ... ] }]
 * at = when the step starts, ms = how long it takes. x and y are px from the widget's own
 * place, so they stay right when you move the widget. The events film, film_back and
 * film_stop (core/actions.js) start and stop them. */
import { setKind } from './actions.js';
import { parentOf, flows } from './nest.js';

export const MOVES = { x: 'Sideways (px)', y: 'Up, down (px)', opacity: 'Opacity (%)', value: 'Its value', angle: 'Turn (°)', zoom: 'Size (%)', turn: 'Turn with all in it (°)', grow: 'Size with all in it (%)', blur: 'Out of focus (px)' };
const KEYS = Object.keys(MOVES), CB = ['ui_move_x', 'ui_move_y', 'ui_move_opa', 'ui_move_value', 'ui_move_angle', 'ui_move_zoom', 'ui_move_turn', 'ui_move_grow', 'ui_move_blur'];
/* the order is zerolag-ui's ZL_UI_EASE_* */
export const EASES = { linear: 'Even', out: 'Soft end', in_out: 'Soft start and end', bounce: 'Bounce', in: 'Soft start', back: 'Too far and back', curve: 'Your own curve' };
export const MAX_CURVES = 4;
export const canMove = (what, type) => (what === 'value' ? setKind(type) === 'value' : what === 'angle' || what === 'zoom' ? type === 'image' : what in MOVES && type !== 'shade');
export const filmLength = (f) => Math.max(0, ...f.steps.map((s) => (s.at || 0) + (s.ms ?? 400)));
export const findFilm = (s, id) => (s.films || []).find((f) => f.id === id);

const curveKey = (c) => c.map((v) => Math.round(v * 1000)).join();
/* the curves of a design, each once: [[x1, y1, x2, y2] in thousandths] */
export function curves(design) {
	const m = new Map();
	for (const s of design.screens) for (const f of s.films || []) for (const q of f.steps) if (q.ease === 'curve' && q.curve) m.set(curveKey(q.curve), q.curve.map((v) => Math.round(v * 1000)));
	return [...m.values()].slice(0, MAX_CURVES);
}
const easeNumber = (design, q) => (q.ease === 'curve' ? 16 + Math.max(0, curves(design).findIndex((c) => c.join() === curveKey(q.curve))) : Math.max(0, Object.keys(EASES).indexOf(q.ease || 'out')));

/* the steps whose widget is there, as zerolag-ui takes them */
export function steps(design, screen, film) {
	return film.steps.flatMap((q) => {
		const i = screen.widgets.findIndex((w) => w.id === q.widget), w = screen.widgets[i];
		if (!w || !canMove(q.what, w.type)) return [];
		const p = parentOf(screen, w);
		if (flows(p) && (q.what === 'x' || q.what === 'y')) return [];              /* its container puts it */
		const v = { x: (n) => w.x + n, y: (n) => w.y + n, opacity: (n) => n * 2.55, value: (n) => n, angle: (n) => n * 10, zoom: (n) => Math.max(1, n * 2.56), turn: (n) => n * 10, grow: (n) => Math.max(1, n * 2.56), blur: (n) => Math.max(0, Math.min(60, n)) }[q.what], ms = Math.round(q.ms ?? 400);
		return [{ i, id: w.id, inside: !!p && (q.what === 'x' || q.what === 'y') && q.what, dx: Math.round(q.from), dy: Math.round(q.to), what: KEYS.indexOf(q.what), from: Math.round(v(q.from)), to: Math.round(v(q.to)), at: Math.round(q.at || 0), ms, ease: easeNumber(design, q) }];
	});
}

/* what is wrong with the films of a screen, or '' */
export function filmsProblem(design, screen, films, isCName) {
	if (!Array.isArray(films) || films.length > 16) return 'animations must be a list of at most 16';
	const taken = new Set(design.screens.filter((s) => s.id !== screen.id).flatMap((s) => (s.films || []).map((f) => f.id)));
	let n = 0;
	for (const f of films) {
		if (!f || !isCName(f.id)) return `animation "${f?.id}": the name must be letters, digits and _, not starting with a digit`;
		if (taken.has(f.id)) return `the animation name "${f.id}" is used twice in this design`;
		taken.add(f.id);
		if (!Array.isArray(f.steps)) return `animation "${f.id}" needs steps`;
		n += f.steps.length; if (n > 256) return 'a screen can have 256 steps';
		for (const [i, q] of f.steps.entries()) {
			const at = `animation "${f.id}", step ${i + 1}`, w = screen.widgets.find((x) => x.id === q?.widget);
			if (!w) return `${at}: no widget "${q?.widget ?? ''}" on screen "${screen.id}"`;
			if (!(q.what in MOVES)) return `${at}: what must be one of ${KEYS.join(', ')}`;
			if (!canMove(q.what, w.type)) return `${at}: ${q.what} does not work for a ${w.type}`;
			for (const k of ['from', 'to']) if (!Number.isFinite(q[k]) || Math.abs(q[k]) > 100000) return `${at}: ${k} must be a number`;
			if (q.at !== undefined && !(q.at >= 0 && q.at <= 600000)) return `${at}: at must be 0 to 600000 ms`;
			if (q.ms !== undefined && !(q.ms >= 0 && q.ms <= 600000)) return `${at}: ms must be 0 to 600000`;
			if (q.ease !== undefined && !(q.ease in EASES)) return `${at}: ease must be one of ${Object.keys(EASES).join(', ')}`;
			if (q.ease === 'curve' && !(Array.isArray(q.curve) && q.curve.length === 4 && q.curve.every((v, k) => Number.isFinite(v) && (k % 2 ? v >= -8 && v <= 8 : v >= 0 && v <= 1)))) return `${at}: curve must be [x1, y1, x2, y2] as in CSS cubic-bezier, x from 0 to 1`;
		}
	}
	const all = { screens: design.screens.map((s) => (s.id === screen.id ? { ...s, films } : s)) }, c = new Set(all.screens.flatMap((s) => (s.films || []).flatMap((f) => f.steps.filter((q) => q.ease === 'curve').map((q) => curveKey(q.curve)))));
	return c.size > MAX_CURVES ? `a design can have ${MAX_CURVES} different curves` : '';
}

/* ---- C code */
export function filmTables(design) {
	const out = [];
	for (const s of design.screens) for (const f of s.films || []) {
		const L = steps(design, s, f);
		if (!L.length) continue;
		out.push({ screen: s, film: f, L, code: [`/* animation "${f.id}" of screen "${s.id}", ${filmLength(f)} ms */`, `static zl_ui_step ui_steps_${f.id}[${L.length}] = {`,
			...L.map((q) => `\t{ NULL, ${CB[q.what]}, ${q.from}, ${q.to}, ${q.at}, ${q.ms}, ${q.ease >= 16 ? `ZL_UI_EASE_CURVE + ${q.ease - 16}` : ['ZL_UI_EASE_LINEAR', 'ZL_UI_EASE_OUT', 'ZL_UI_EASE_IN_OUT', 'ZL_UI_EASE_BOUNCE', 'ZL_UI_EASE_IN', 'ZL_UI_EASE_BACK'][q.ease]} },   /* ${q.id} */`), '};',
			`zl_ui_timeline ui_film_${f.id} = { ui_steps_${f.id}, ${L.length}, 0 };`] });
	}
	return out;
}
export const MOVE_C = [
	'static void ui_move_x(zl_ui_obj *o, int32_t v) { if (o) zl_ui_set_pos(o, (zl_coord)v, o->y); }',
	'static void ui_move_y(zl_ui_obj *o, int32_t v) { if (o) zl_ui_set_pos(o, o->x, (zl_coord)v); }',
	'static void ui_move_opa(zl_ui_obj *o, int32_t v) { if (o) zl_ui_set_opa(o, (uint8_t)(v < 0 ? 0 : v > 255 ? 255 : v)); }',
	'static void ui_move_value(zl_ui_obj *o, int32_t v) { if (o) zl_ui_set_value(o, v, false); }',
	'static void ui_move_angle(zl_ui_obj *o, int32_t v) { if (o) zl_ui_image_set_angle(o, v); }',
	'static void ui_move_zoom(zl_ui_obj *o, int32_t v) { if (o) zl_ui_image_set_zoom(o, v < 1 ? 1 : v); }',
	'static void ui_move_turn(zl_ui_obj *o, int32_t v) { if (o) zl_ui_fx_turn(o, v); }',
	'static void ui_move_grow(zl_ui_obj *o, int32_t v) { if (o) zl_ui_fx_zoom(o, v); }',
	'static void ui_move_blur(zl_ui_obj *o, int32_t v) { if (o) zl_ui_fx_blur(o, v); }'];
export const FX_MOVES = ['turn', 'grow', 'blur'];
