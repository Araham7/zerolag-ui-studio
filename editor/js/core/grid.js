/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The editor grid: units, spacing, snap and the picture of the grid.
 * The grid is only an editor overlay. It is saved in the design file
 * (design.grid) but it is never drawn into the WebAssembly framebuffer
 * and never written into exported code.
 *
 * Grid styles are plugins (kind "grid-style", see docs/editor.md). A style
 * draws one repeating tile as SVG; the canvas uses it as a CSS background,
 * so the browser repeats it for free, also on phones. */

export const DEFAULT_DPI = 160;

/* min / max / input step of the spacing in each unit */
export const UNITS = {
	px: { name: 'Pixels (px)', short: 'px', min: 1, max: 256, step: 1 },
	mm: { name: 'Millimetres (mm)', short: 'mm', min: 0.1, max: 100, step: 0.1 },
	in: { name: 'Inches (in)', short: 'in', min: 0.01, max: 4, step: 0.01 },
};

export const GRID_DEFAULTS = Object.freeze({
	show: true,
	snap: true,
	unit: 'px',
	spacing: 8,
	style: 'lines',
	majorEvery: 4,
	color: '#78a0ff',
	opacity: 0.16,
});

const HEX = /^#[0-9a-fA-F]{6}$/;
const MM_PER_IN = 25.4;

/* Pixel density of the screen: the user's own value, else the board's,
 * else 160 dpi. */
export function dpiOf(design, board) {
	const own = design?.display?.dpi;
	if (own > 0) return own;
	if (board?.dpi > 0) return board.dpi;
	return DEFAULT_DPI;
}

export function toPx(value, unit, dpi) {
	if (unit === 'mm') return (value / MM_PER_IN) * dpi;
	if (unit === 'in') return value * dpi;
	return value;
}

export function fromPx(px, unit, dpi) {
	if (unit === 'mm') return (px / dpi) * MM_PER_IN;
	if (unit === 'in') return px / dpi;
	return px;
}

/* Keep a spacing inside its unit's range and round it to the unit's step. */
export function clampSpacing(v, unit) {
	const u = UNITS[unit] || UNITS.px;
	if (!Number.isFinite(v)) v = u.min;
	v = Math.max(u.min, Math.min(u.max, v));
	return Number((Math.round(v / u.step) * u.step).toFixed(2));
}

/* Same physical size in another unit (used when the user changes the unit). */
export function convertSpacing(spacing, from, to, dpi) {
	return clampSpacing(fromPx(toPx(spacing, from, dpi), to, dpi), to);
}

/* Grid step in screen pixels. Never below 1 px, because widgets sit on
 * whole pixels. */
export function gridStep(design, board) {
	const g = design.grid || GRID_DEFAULTS;
	return Math.max(1, toPx(g.spacing, g.unit, dpiOf(design, board)));
}

/* Snap a value to the grid. The result is a whole pixel. */
export function snapTo(v, step) {
	if (!(step > 1)) return Math.round(v);
	return Math.round(Math.round(v / step) * step);
}

/* Fill in and check grid settings (also for hand-written files). */
export function normalizeGrid(g = {}) {
	const out = { ...GRID_DEFAULTS, ...g };
	if (!UNITS[out.unit]) out.unit = 'px';
	out.spacing = clampSpacing(Number(out.spacing), out.unit);
	out.majorEvery = Math.max(2, Math.min(20, Math.round(Number(out.majorEvery) || GRID_DEFAULTS.majorEvery)));
	if (!HEX.test(out.color)) out.color = GRID_DEFAULTS.color;
	out.opacity = Math.max(0, Math.min(1, Number.isFinite(Number(out.opacity)) ? Number(out.opacity) : GRID_DEFAULTS.opacity));
	out.show = !!out.show;
	out.snap = !!out.snap;
	if (typeof out.style !== 'string' || !out.style) out.style = 'lines';
	delete out.size;
	return out;
}

/* ------------------------------------------------------ tile drawing
 * Helpers that grid-style plugins get. A grid line is 1 CSS pixel wide and
 * starts on the grid position (x = 0 of the tile), like a widget's left
 * edge, so lines stay sharp on every screen. Things that stick out over
 * the tile edge (dots, cross arms) are drawn at all four corners; the
 * browser repeats the tile, so the pieces join up. */

const n = (v) => Number(v.toFixed(3));

export const svgKit = {
	/* rectangle; alpha is its own opacity (0 to 1), leave it out to use the grid opacity */
	rect(x, y, w, h, alpha) {
		return `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${alpha !== undefined ? ` fill-opacity="${n(alpha)}"` : ''}/>`;
	},
	/* vertical line at x, from y0 to y1 */
	vline(x, y0, y1, t = 1, alpha) { return svgKit.rect(x, y0, t, y1 - y0, alpha); },
	/* horizontal line at y, from x0 to x1 */
	hline(y, x0, x1, t = 1, alpha) { return svgKit.rect(x0, y, x1 - x0, t, alpha); },
	/* draw(cx, cy) at every corner of a w x h tile (cx, cy = centre of the 1 px grid point) */
	corners(w, h, draw) { return draw(0.5, 0.5) + draw(w + 0.5, 0.5) + draw(0.5, h + 0.5) + draw(w + 0.5, h + 0.5); },
	circle(cx, cy, r, alpha) {
		return `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" shape-rendering="geometricPrecision"${alpha !== undefined ? ` fill-opacity="${n(alpha)}"` : ''}/>`;
	},
};

/* The fallback style, used when the grid-styles plugin did not load. */
export const FALLBACK_STYLE = {
	id: 'lines',
	name: 'Lines',
	tile: ({ cell }, k) => ({ w: cell, h: cell, body: k.vline(0, 0, cell) + k.hline(0, 1, cell) }),
};

/* Smallest gap between lines on screen, in CSS pixels. When zoomed far
 * out, every 2nd, 4th ... line is shown, so the grid stays readable and
 * cheap to draw. */
export const MIN_GAP = 5;

/* Build the CSS background for the grid.
 *   g     design.grid
 *   step  grid step in screen pixels (gridStep)
 *   zoom  canvas zoom (CSS pixels per screen pixel)
 *   style a registered grid style (or undefined for the fallback)
 * A style gets { cell, opacity, zoom } (and { major, minor } when it
 * says major: true) plus the svgKit helpers, and returns { w, h, body }.
 * Returns { image, size } for backgroundImage / backgroundSize. */
export function gridBackground(g, step, zoom, style = FALLBACK_STYLE) {
	const base = step * zoom;
	let every = 1, opts;
	if (style.major) {
		/* major + minor: minor lines go when they would be too close */
		while (base * g.majorEvery * every < MIN_GAP) every *= 2;
		opts = { cell: base, major: g.majorEvery * every, minor: base >= MIN_GAP };
	} else {
		while (base * every < MIN_GAP) every *= 2;
		opts = { cell: base * every };
	}
	opts.opacity = g.opacity;
	opts.zoom = zoom;
	const t = style.tile(opts, svgKit);
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${n(t.w)}" height="${n(t.h)}" viewBox="0 0 ${n(t.w)} ${n(t.h)}" fill="${g.color}" fill-opacity="${n(g.opacity)}" shape-rendering="crispEdges">${t.body}</svg>`;
	return { image: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`, size: `${n(t.w)}px ${n(t.h)}px`, svg };
}
