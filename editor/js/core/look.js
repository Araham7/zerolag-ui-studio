/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The look of one widget: background (colour, gradient, picture), shadow, outline,
 * border sides, corners, text colour and opacity, for each state. In the design:
 *   widget.look = { ms: 150, normal: { fill: 'linear', colors: [...], angle: 45, ... }, pressed: { ... } }
 * A key that is missing stays as in "normal", or as the theme has it.
 * lookScene() is what the engine reads (engine/full.c), lookCode() the same as C. */
import { parseColor, toHex, COLOR_HELP } from './color.js';

export const STATES = { normal: 'Normal', checked: 'On / checked', focused: 'Focused', pressed: 'Pressed', disabled: 'Disabled', hover: 'Mouse over it' };   /* ZL_UI_STATE_* order */
export const FILLS = { color: 'One colour', linear: 'Gradient, straight', radial: 'Gradient, from the middle', conic: 'Gradient, around' };
export const SIDES = { left: 1, top: 2, right: 4, bottom: 8 };
/* key: [kind, min, max, start value] */
export const LOOK = {
	fill: ['select', Object.keys(FILLS)], colors: ['colors', 1, 4, ['#4facfe', '#c471f5']], at: ['numbers', 0, 100], angle: ['number', 0, 359, 90],
	image: ['image'], tile: ['bool'],
	shadow: ['number', 0, 60, 12], shadow_color: ['color', '#000000'], shadow_opa: ['number', 0, 100, 50], shadow_x: ['number', -60, 60, 0], shadow_y: ['number', -60, 60, 4],
	outline: ['number', 0, 20, 2], outline_color: ['color', '#ffffff'], outline_gap: ['number', 0, 20, 2],
	border: ['number', 0, 30, 2], border_color: ['color', '#ffffff'], sides: ['sides'],
	radius: ['number', 0, 255, 8], text: ['color', '#ffffff'], opacity: ['number', 0, 100, 100],
};
const KEYS = Object.keys(LOOK), def = (l, k) => l[k] ?? LOOK[k].at(-1);

/* checks and cleans a look given by hand or by an AI. fail(message) must throw */
export function cleanLook(look, design, fail) {
	const out = {};
	for (const [st, l] of Object.entries(look || {})) {
		if (st === 'ms') { if (!(l >= 0 && l <= 5000)) fail('look.ms must be 0 to 5000.'); if (l) out.ms = Math.round(l); continue; }
		if (!STATES[st]) fail(`look: no state "${st}". States: ${Object.keys(STATES).join(', ')}, and ms (time of the change).`);
		if (!l || typeof l !== 'object') { continue; }
		const o = {};
		for (const [k, v] of Object.entries(l)) {
			const s = LOOK[k], at = `look.${st}.${k}`; if (v === null || v === '') continue;
			const col = (c) => { const q = parseColor(String(c)); if (!q || q.a < 1) fail(`${at}: "${c}" is not a colour without opacity. ${COLOR_HELP}`); return toHex(q); };
			if (!s) fail(`${at}: no such setting. Settings: ${KEYS.join(', ')}.`);
			if (s[0] === 'number') { if (!(v >= s[1] && v <= s[2])) fail(`${at} must be ${s[1]} to ${s[2]}.`); o[k] = Math.round(v); }
			else if (s[0] === 'select') { if (!s[1].includes(v)) fail(`${at} must be one of ${s[1].join(', ')}.`); o[k] = v; }
			else if (s[0] === 'color') o[k] = col(v);
			else if (s[0] === 'bool') o[k] = !!v;
			else if (s[0] === 'colors') { if (!Array.isArray(v) || v.length < 1 || v.length > 4) fail(`${at} must be a list of 1 to 4 colours.`); o[k] = v.map(col); }
			else if (s[0] === 'numbers') { if (!Array.isArray(v) || v.some((x, i) => !(x >= 0 && x <= 100) || (i && x < v[i - 1]))) fail(`${at}: where each colour is, 0 to 100, rising.`); o[k] = v.map(Math.round); }
			else if (s[0] === 'sides') { if (!Array.isArray(v) || v.some((x) => !SIDES[x])) fail(`${at} must be a list of ${Object.keys(SIDES).join(', ')}.`); o[k] = Object.keys(SIDES).filter((x) => v.includes(x)); }
			else if (s[0] === 'image') { if (design && !design.assets?.images?.some((x) => x.id === v)) fail(`${at}: no picture "${v}" in this design. Add it with addImage first.`); o[k] = v; }
		}
		if (o.colors && !o.fill) o.fill = o.colors.length > 1 ? 'linear' : 'color';
		if (Object.keys(o).length) out[st] = o;
	}
	return Object.keys(out).some((k) => k !== 'ms') ? out : undefined;
}

/* one state as numbers, for the engine and for C */
function parts(l, design) {
	const hex = (c) => String(c).slice(1), o = {};
	if (l.fill) {
		const c = (l.colors?.length ? l.colors : LOOK.colors[3]).slice(0, l.fill === 'color' ? 1 : 4); if (l.fill !== 'color' && c.length < 2) c.push(c[0]);
		o.g = { kind: Math.max(0, ['linear', 'radial', 'conic'].indexOf(l.fill)), angle: def(l, 'angle'), c: c.map(hex), at: c.map((_, i) => Math.round((l.at?.length === c.length ? l.at[i] : i * 100 / Math.max(1, c.length - 1)) * 2.55)) };
	}
	if (l.image && design.assets?.images?.some((x) => x.id === l.image)) o.i = { id: l.image, tile: l.tile ? 1 : 0 };
	if (l.shadow !== undefined) o.s = [hex(def(l, 'shadow_color')), Math.round(def(l, 'shadow_opa') * 2.55), l.shadow, def(l, 'shadow_x'), def(l, 'shadow_y')];
	if (l.outline !== undefined) o.o = [hex(def(l, 'outline_color')), l.outline, def(l, 'outline_gap')];
	if (l.border !== undefined) o.b = [hex(def(l, 'border_color')), l.border, (l.sides?.length ? l.sides : Object.keys(SIDES)).reduce((a, k) => a | SIDES[k], 0)];
	if (l.radius !== undefined) o.r = l.radius;
	if (l.text) o.t = hex(l.text);
	if (l.opacity !== undefined) o.a = Math.round(l.opacity * 2.55);
	return o;
}
const states = (look, design) => Object.keys(STATES).map((k, i) => [i, k, look?.[k]]).filter(([, , l]) => l).map(([i, k, l]) => [i, k, parts(l, design)]).filter(([, , p]) => Object.keys(p).length);

/* "0;g:0,45,4facfe,0,c471f5,255;s:000000,128,12,0,4|3;g:..." and "|m;150" */
export function lookScene(look, design) {
	const s = states(look, design).map(([i, , p]) => i + Object.entries(p).map(([k, v]) => ';' + k + ':' + (k === 'g' ? [v.kind, v.angle, ...v.c.flatMap((c, j) => [c, v.at[j]])] : k === 'i' ? [v.id, v.tile] : [v].flat()).join(',')).join(''));
	if (s.length && look.ms) s.push('m;' + look.ms);
	return s.join('|');
}

/* C statements for the widget "o" */
export function lookCode(look, design) {
	const L = [], S = states(look, design);
	for (const [, k, p] of S) {
		const st = 'ZL_UI_STATE_' + k.toUpperCase();
		if (p.g?.c.length === 1) L.push(`zl_ui_look_fill(o, ${st}, 0x${p.g.c[0]});`);
		else if (p.g) L.push(`{ static const zl_ui_gradient g = { ZL_UI_GRAD_${['LINEAR', 'RADIAL', 'CONIC'][p.g.kind]}, ${p.g.c.length}, ${p.g.angle}, { ${p.g.c.map((c) => '0x' + c).join(', ')} }, { ${p.g.at.join(', ')} } }; zl_ui_look_gradient(o, ${st}, &g); }`);
		if (p.i) { const m = design.assets.images.find((x) => x.id === p.i.id); L.push(`zl_ui_look_image(o, ${st}, ${m.frames.length > 1 ? '' : '&'}ui_img_${p.i.id}, ${!!p.i.tile});`); }
		if (p.s) L.push(`zl_ui_look_shadow(o, ${st}, 0x${p.s.join(', ')});`);
		if (p.o) L.push(`zl_ui_look_outline(o, ${st}, 0x${p.o.join(', ')});`);
		if (p.b) L.push(`zl_ui_look_border(o, ${st}, 0x${p.b[0]}, ${p.b[1]}, ${p.b[2] === 15 ? 'ZL_UI_SIDE_ALL' : Object.entries(SIDES).filter(([, b]) => p.b[2] & b).map(([n]) => 'ZL_UI_SIDE_' + n.toUpperCase()).join(' | ')});`);
		if (p.r !== undefined) L.push(`zl_ui_look_radius(o, ${st}, ${p.r});`);
		if (p.t) L.push(`zl_ui_look_text(o, ${st}, 0x${p.t});`);
		if (p.a !== undefined) L.push(`zl_ui_look_opa(o, ${st}, ${p.a});`);
	}
	if (S.length && look.ms) L.push(`zl_ui_look_transition(o, ${look.ms});`);
	return L;
}
/* styles of the design: [{ id, name, look }], a widget has style: 'id'. What the widget has of its own
 * goes over the style, piece by piece, as zl_ui_add_style does it */
const PIECES = [['fill', 'colors', 'at', 'angle'], ['image', 'tile'], ['shadow', 'shadow_color', 'shadow_opa', 'shadow_x', 'shadow_y'], ['outline', 'outline_color', 'outline_gap'], ['border', 'border_color', 'sides'], ['radius'], ['text'], ['opacity']];
export function mergeLook(base, own) {
	if (!base) return own; if (!own) return base;
	const o = {}, ms = own.ms || base.ms;
	for (const st of Object.keys(STATES)) {
		const a = base[st], b = own[st]; if (!a || !b) { if (a || b) o[st] = a || b; continue; }
		const r = {};
		for (const P of PIECES) { const from = b[P[0]] !== undefined ? b : a; for (const k of P) if (from[k] !== undefined && from[P[0]] !== undefined) r[k] = from[k]; }
		if (b.fill && !b.image) { delete r.image; delete r.tile; }
		o[st] = r;
	}
	if (ms) o.ms = ms;
	return o;
}
export const styleOf = (design, w) => (w.style && (design.styles || []).find((s) => s.id === w.style)) || null;
export const lookOf = (design, w) => mergeLook(styleOf(design, w)?.look, w.look);
export const lookImages = (look) => Object.keys(STATES).map((k) => look?.[k]?.image).filter(Boolean);
