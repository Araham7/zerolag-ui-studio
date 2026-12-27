/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Built-in display shapes. Each one turns its settings into an outline
 * polygon in screen pixels (see editor/js/core/shape.js and
 * docs/display-shapes.md). To add a shape, register one more object like
 * these from any plugin of kind "display-shape".
 *
 * outline(s, W, H, k) gets the shape settings (defaults filled in), the
 * screen size and helpers: k.arc(), k.steps(), k.regular(). */

const shapes = [
	{
		id: 'rect',
		name: 'Rectangle',
		params: [],
		outline: (s, W, H) => [[0, 0], [W, 0], [W, H], [0, H]],
	},
	{
		id: 'rounded',
		name: 'Rounded rectangle',
		params: [{ key: 'radius', label: 'Corner radius', kind: 'number', min: 0, max: 2048, step: 1, default: 24, unit: 'px' }],
		outline: (s, W, H, k) => {
			const r = Math.max(0, Math.min(s.radius, W / 2, H / 2));
			if (!r) return [[0, 0], [W, 0], [W, H], [0, H]];
			const n = k.steps(r, 90);
			return [
				...k.arc(W - r, r, r, r, -90, 0, n),
				...k.arc(W - r, H - r, r, r, 0, 90, n),
				...k.arc(r, H - r, r, r, 90, 180, n),
				...k.arc(r, r, r, r, 180, 270, n),
			];
		},
	},
	{
		id: 'circle',
		name: 'Circle',
		params: [],
		/* the biggest circle that fits, in the middle (a 240 x 240 round
		 * panel = a circle of diameter 240) */
		outline: (s, W, H, k) => {
			const r = Math.min(W, H) / 2;
			return k.arc(W / 2, H / 2, r, r, 0, 360, k.steps(r)).slice(0, -1);
		},
	},
	{
		id: 'ellipse',
		name: 'Ellipse',
		params: [],
		outline: (s, W, H, k) => k.arc(W / 2, H / 2, W / 2, H / 2, 0, 360, k.steps(Math.max(W, H) / 2)).slice(0, -1),
	},
	{
		id: 'polygon',
		name: 'Regular polygon',
		params: [
			{ key: 'sides', label: 'Sides', kind: 'number', min: 3, max: 12, step: 1, default: 6, unit: '' },
			{ key: 'rotation', label: 'Rotation', kind: 'number', min: -360, max: 360, step: 1, default: 0, unit: '°' },
		],
		/* corners on the biggest circle that fits; rotation 0 = a corner up */
		outline: (s, W, H, k) => {
			const n = Math.max(3, Math.min(12, Math.round(s.sides))), r = Math.min(W, H) / 2;
			return k.regular(W / 2, H / 2, r, r, n, s.rotation);
		},
	},
	{
		id: 'custom',
		name: 'Custom (points or SVG)',
		params: [],
		custom: true,
		/* points are fractions of the screen (0 to 1), see the design format */
		outline: (s, W, H) => (Array.isArray(s.points) ? s.points.map(([x, y]) => [x * W, y * H]) : []),
	},
];

export function register(api) {
	for (const s of shapes) api.registerShape(s);
}
