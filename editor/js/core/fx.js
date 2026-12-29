/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Effects on one widget with all that is in it (zl_ui_fx_...):
 *   widget.fx = { turn, zoom, px, py, blend, mask, fade, sides, blur, glass }
 * turn in degrees, zoom in %, px and py = the point that stays, in % of the widget. */
export const BLENDS = { normal: 'Normal', add: 'Add light', subtract: 'Take light', multiply: 'Multiply', screen: 'Screen', darken: 'Darker one', lighten: 'Lighter one', difference: 'Difference' };
export const FX_SIDES = { left: 1, top: 2, right: 4, bottom: 8 };
export const FX = { turn: ['Turn (degrees)', -360, 360, 0], zoom: ['Size (%)', 1, 1600, 100], px: ['Turns around: across (%)', 0, 100, 50], py: ['Turns around: down (%)', 0, 100, 50], blur: ['Out of focus (px)', 0, 60, 0], glass: ['Glass: what is behind is out of focus (px)', 0, 60, 0], fade: ['Fades away at the edge (px)', 0, 1000, 0] };

export function cleanFx(fx, design, fail) {
	const o = {};
	for (const [k, v] of Object.entries(fx || {})) {
		if (v === null || v === '' || v === undefined) continue;
		if (FX[k]) { if (!(v >= FX[k][1] && v <= FX[k][2])) fail(`fx.${k} must be ${FX[k][1]} to ${FX[k][2]}.`); if (Math.round(v) !== FX[k][3]) o[k] = Math.round(v); }
		else if (k === 'blend') { if (!(v in BLENDS)) fail(`fx.blend must be one of ${Object.keys(BLENDS).join(', ')}.`); if (v !== 'normal') o.blend = v; }
		else if (k === 'mask') { if (design && !design.assets?.images?.some((x) => x.id === v)) fail(`fx.mask: no picture "${v}" in this design. Add it with addImage first.`); o.mask = v; }
		else if (k === 'sides') { if (!Array.isArray(v) || v.some((x) => !FX_SIDES[x])) fail(`fx.sides must be a list of ${Object.keys(FX_SIDES).join(', ')}.`); o.sides = Object.keys(FX_SIDES).filter((x) => v.includes(x)); }
		else fail(`fx: no setting "${k}". Settings: ${[...Object.keys(FX), 'blend', 'mask', 'sides'].join(', ')}.`);
	}
	if (!o.fade) delete o.sides;
	return Object.keys(o).length ? o : undefined;
}
const sidesOf = (f) => (f.sides?.length ? f.sides : ['right']).reduce((a, k) => a | FX_SIDES[k], 0);
const picture = (f, design) => (f.mask && design.assets?.images?.some((x) => x.id === f.mask) ? f.mask : '');
/* what the engine reads: turn, zoom, px, py, blend, fade, sides, blur, glass, mask */
export const fxScene = (f, design) => [(f.turn || 0) * 10, Math.max(1, Math.trunc((f.zoom ?? 100) * 256 / 100)), f.px ?? 50, f.py ?? 50, Object.keys(BLENDS).indexOf(f.blend || 'normal'), f.fade || 0, sidesOf(f), f.blur || 0, f.glass || 0, picture(f, design)].join();
export function fxCode(f, design) {
	const o = [], m = picture(f, design);
	if (f.px !== undefined || f.py !== undefined) o.push(`zl_ui_fx_pivot(o, ${f.px ?? 50}, ${f.py ?? 50});`);
	if (f.turn) o.push(`zl_ui_fx_turn(o, ${f.turn * 10});`);
	if (f.zoom) o.push(`zl_ui_fx_zoom(o, ${Math.max(1, Math.trunc(f.zoom * 256 / 100))});`);
	if (f.blend) o.push(`zl_ui_fx_blend(o, ZL_UI_BLEND_${f.blend.toUpperCase()});`);
	if (m) o.push(`zl_ui_fx_mask(o, ${design.assets.images.find((x) => x.id === m).frames.length > 1 ? '' : '&'}ui_img_${m});`);
	if (f.fade) o.push(`zl_ui_fx_fade(o, ${(f.sides?.length ? f.sides : ['right']).map((k) => 'ZL_UI_SIDE_' + k.toUpperCase()).join(' | ')}, ${f.fade});`);
	if (f.blur) o.push(`zl_ui_fx_blur(o, ${f.blur});`);
	if (f.glass) o.push(`zl_ui_fx_glass(o, ${f.glass});`);
	return o;
}
export const fxImages = (f) => (f?.mask ? [f.mask] : []);
