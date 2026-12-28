/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Spacing of one widget: widget.space = { pad, pad_v, gap, left, top, right, bottom, min_w, min_h, max_w, max_h }
 *   pad, pad_v   room inside, between the edge and what is in it (left and right, top and bottom)
 *   gap          room between the things inside
 *   left...      margins: room outside. x, y, w, h of the design are with the margins, so a
 *                margin makes the widget smaller and it keeps its place
 *   min_, max_   it is never smaller or bigger than this
 * What is not there stays as the theme has it. The preview, the Play mode and the C code use this. */
const PX = (max) => ({ min: 0, max });
export const SPACE = { pad: ['Padding: left and right', PX(120)], pad_v: ['Padding: top and bottom', PX(120)], gap: ['Gap between things inside', PX(120)],
	left: ['Margin left', PX(400)], top: ['Margin top', PX(400)], right: ['Margin right', PX(400)], bottom: ['Margin bottom', PX(400)],
	min_w: ['Smallest width', PX(4096)], min_h: ['Smallest height', PX(4096)], max_w: ['Biggest width', PX(4096)], max_h: ['Biggest height', PX(4096)] };
const KEYS = Object.keys(SPACE);

export function spaceProblem(s) {
	if (!s || typeof s !== 'object' || Array.isArray(s)) return 'space must be an object';
	for (const [k, v] of Object.entries(s)) {
		if (!SPACE[k]) return `no spacing "${k}": ${KEYS.join(', ')}`;
		if (!Number.isInteger(v) || v < 0 || v > SPACE[k][1].max) return `${k} must be a whole number from 0 to ${SPACE[k][1].max}`;
	}
	for (const a of ['w', 'h']) if (s['min_' + a] && s['max_' + a] && s['min_' + a] > s['max_' + a]) return `min_${a} is more than max_${a}`;
	return '';
}
export const spaceScene = (s) => KEYS.map((k) => s[k] ?? '').join(',').replace(/,+$/, '');
/* what is left of w and h inside the margins */
export const innerSize = (w) => { const s = w.space || {}; return [w.w - (s.left || 0) - (s.right || 0), w.h - (s.top || 0) - (s.bottom || 0)]; };
/* C lines before (padding) and after ui_place() */
export function spaceCode(s, place = true) {
	const a = [], b = [], n = (k) => s[k] || 0;
	if (s.pad !== undefined || s.gap !== undefined) {
		/* pad is left and right only: top and bottom stay what they were */
		const keep = s.pad !== undefined && s.pad_v === undefined, c = `zl_ui_set_pad(o, ${s.pad ?? 'o->st.pad'}, ${s.gap ?? 'o->st.gap'});`;
		a.push(keep ? `{ uint8_t v = o->st.pad_v == 255 ? o->st.pad : o->st.pad_v; ${c} zl_ui_set_pad_v(o, v); }` : c);
	}
	if (s.pad_v !== undefined) a.push(`zl_ui_set_pad_v(o, ${s.pad_v});`);
	if (place) {
		if (n('left') || n('top') || n('right') || n('bottom')) b.push(`zl_ui_set_margin(o, ${n('left')}, ${n('top')}, ${n('right')}, ${n('bottom')});`);
		if (n('min_w') || n('min_h')) b.push(`zl_ui_set_min_size(o, ${n('min_w')}, ${n('min_h')});`);
		if (n('max_w') || n('max_h')) b.push(`zl_ui_set_max_size(o, ${n('max_w')}, ${n('max_h')});`);
	}
	return [a, b];
}
