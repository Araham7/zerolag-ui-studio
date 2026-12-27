/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Built-in grid styles. A style draws ONE tile of the grid as SVG and the
 * browser repeats it (see editor/js/core/grid.js and docs/editor.md).
 *
 * tile(o, k) gets
 *   o.cell     grid step on screen, in CSS pixels (can be a fraction)
 *   o.opacity  the grid opacity the user picked (0 to 1)
 *   o.major    lines per major line   (only when the style has major: true)
 *   o.minor    false when minor lines would be too close to see
 *   k          drawing helpers: rect, vline, hline, corners, circle
 * and returns { w, h, body } (tile size + SVG shapes). Shapes use the grid
 * colour; a shape can set its own opacity. To add a style, register one
 * more object like these from any plugin. */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/* small marks (dots, crosses) are drawn a bit stronger than lines, so they
 * show as clearly at the same opacity setting */
const strong = (o) => Math.min(1, o.opacity * 2);

const styles = [
	{
		id: 'lines',
		name: 'Lines',
		tile: ({ cell }, k) => ({ w: cell, h: cell, body: k.vline(0, 0, cell) + k.hline(0, 1, cell) }),
	},
	{
		id: 'dots',
		name: 'Dots',
		tile: (o, k) => {
			const r = clamp(o.cell * 0.12, 0.9, 1.6), a = strong(o);
			return { w: o.cell, h: o.cell, body: k.corners(o.cell, o.cell, (x, y) => k.circle(x, y, r, a)) };
		},
	},
	{
		id: 'crosses',
		name: 'Crosses',
		tile: (o, k) => {
			const c = o.cell, arm = Math.round(clamp(c * 0.2, 2, 6)), a = strong(o);
			const body =
				k.rect(0, 0, arm + 1, 1, a) + k.rect(c - arm, 0, arm, 1, a) + /* left and right arms */
				k.rect(0, 1, 1, arm, a) + k.rect(0, c - arm, 1, arm, a); /* down and up arms */
			return { w: c, h: c, body };
		},
	},
	{
		id: 'major-minor',
		name: 'Major + minor lines',
		major: true,
		tile: (o, k) => {
			const T = o.cell * o.major, A = Math.min(1, o.opacity * 2.5);
			let body = '';
			if (o.minor) for (let i = 1; i < o.major; i++) body += k.vline(i * o.cell, 0, T) + k.hline(i * o.cell, 0, T);
			body += k.vline(0, 0, T, 1, A) + k.hline(0, 1, T, 1, A);
			return { w: T, h: T, body };
		},
	},
];

export function register(api) {
	for (const s of styles) api.registerGridStyle(s);
}
