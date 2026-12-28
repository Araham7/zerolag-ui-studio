/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Display shapes. The framebuffer of a display is always a rectangle of
 * W x H pixels; a round or polygon panel just does not show some of them.
 * design.display.shape says which pixels are visible. Studio dims the rest,
 * warns about widgets that go outside, and (option B, later) can export the
 * shape so zerolag-ui skips the hidden pixels.
 *
 * Each shape type comes from a "display-shape" plugin (see
 * editor/plugins/display-shapes/) and turns its settings into an outline:
 * a closed polygon in screen pixels. Everything else here works on that
 * polygon, so a new shape type only has to give an outline.
 *
 *   type definition = {
 *     id, name,
 *     params: [{ key, label, kind: 'number', min, max, step, default }],
 *     outline(shape, W, H, k) -> [[x, y], ...]     k = helpers below
 *   }
 */
import { moveChanges } from './nest.js';

export const SHAPE_DEFAULT = { type: 'rect' };

/* helpers given to outline(): sampled arcs and regular polygons */
export const shapeKit = {
	/* points on an ellipse arc, angles in degrees, 0 = right, clockwise
	 * (screen y goes down) */
	arc(cx, cy, rx, ry, a0, a1, steps) {
		const pts = [];
		for (let i = 0; i <= steps; i++) {
			const a = ((a0 + (a1 - a0) * i / steps) * Math.PI) / 180;
			pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
		}
		return pts;
	},
	/* segments that keep a curve smooth at this radius */
	steps(r, span = 360) { return Math.max(8, Math.min(256, Math.ceil((Math.max(1, r) * span) / 360 * 0.9))); },
	/* regular polygon with n corners in the ellipse (cx, cy, rx, ry);
	 * rotation 0 puts a corner straight up */
	regular(cx, cy, rx, ry, n, rotation = 0) {
		const pts = [];
		for (let i = 0; i < n; i++) {
			const a = ((rotation - 90 + (360 * i) / n) * Math.PI) / 180;
			pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
		}
		return pts;
	},
};

const rectOutline = (W, H) => [[0, 0], [W, 0], [W, H], [0, H]];

export function normalizeShape(s) {
	if (!s || typeof s !== 'object' || typeof s.type !== 'string') return { ...SHAPE_DEFAULT };
	const out = JSON.parse(JSON.stringify(s));
	if (out.points !== undefined && !Array.isArray(out.points)) delete out.points;
	return out;
}

/* Fill in the defaults of a type's settings (missing keys only). */
export function withDefaults(shape, def) {
	const s = { ...shape };
	for (const p of def?.params || []) if (typeof s[p.key] !== 'number') s[p.key] = p.default;
	return s;
}

/* The outline polygon of a display, in screen pixels. An unknown type, or
 * one with too few points, is a plain rectangle. */
export function outlineOf(display, types) {
	const W = display.w, H = display.h, s = display.shape || SHAPE_DEFAULT;
	const def = types?.get(s.type);
	if (!def || s.type === 'rect') return rectOutline(W, H);
	let pts;
	try { pts = def.outline(withDefaults(s, def), W, H, shapeKit); } catch (e) { pts = null; }
	if (!Array.isArray(pts) || pts.length < 3) return rectOutline(W, H);
	return pts;
}

export const isRect = (display) => !display.shape || display.shape.type === 'rect';

/* even-odd point in polygon */
export function inside(pts, x, y) {
	let c = false;
	for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
		const [xi, yi] = pts[i], [xj, yj] = pts[j];
		if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
	}
	return c;
}

/* The rows of the screen that the glass shows, for zerolag-ui's
 * zl_ui_display.visible: two numbers per row, x0 and x1 (x1 not included).
 * A pixel counts by its centre, as in classify(). One span per row: a shape
 * with a hole or two parts in a row gets the outer bounds (zerolag-ui then
 * draws the gap too). A row with nothing visible is 0, 0. Returns null for
 * a rectangle (the whole screen, no table). */
export function visibleRows(display, types) {
	if (isRect(display) || !types?.get(display.shape.type)) return null;
	const W = display.w, H = display.h, pts = outlineOf(display, types), rows = new Array(2 * H).fill(0);
	for (let y = 0; y < H; y++) {
		const cy = y + 0.5;
		let lo = Infinity, hi = -Infinity;
		for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
			const [xi, yi] = pts[i], [xj, yj] = pts[j];
			if (yi > cy === yj > cy) continue;
			const x = ((xj - xi) * (cy - yi)) / (yj - yi) + xi;
			if (x < lo) lo = x;
			if (x > hi) hi = x;
		}
		if (lo > hi) continue;
		const x0 = Math.max(0, Math.ceil(lo - 0.5)), x1 = Math.min(W, Math.floor(hi - 0.5) + 1);
		if (x0 < x1) { rows[2 * y] = x0; rows[2 * y + 1] = x1; }
	}
	return rows;
}

/* Is a widget box inside the shape?  'in', 'partial' or 'out'.
 * Checks points along the box edges (every 2 px, at most 48 per edge) and
 * the outline corners that fall in the box, so thin parts are not missed.
 * A pixel counts by its centre, so a box exactly on the border is 'in'. */
export function classify(pts, box) {
	const { x, y, w, h } = box;
	if (w <= 0 || h <= 0) return 'in';
	const x0 = x + 0.5, y0 = y + 0.5, x1 = x + w - 0.5, y1 = y + h - 0.5;
	let nIn = 0, nOut = 0;
	const test = (px, py) => { if (inside(pts, px, py)) nIn++; else nOut++; };
	const nx = Math.min(48, Math.max(1, Math.ceil(w / 2))), ny = Math.min(48, Math.max(1, Math.ceil(h / 2)));
	for (let i = 0; i <= nx; i++) { const px = x0 + ((x1 - x0) * i) / nx; test(px, y0); test(px, y1); }
	for (let i = 1; i < ny; i++) { const py = y0 + ((y1 - y0) * i) / ny; test(x0, py); test(x1, py); }
	/* an outline corner inside the box means part of the box is outside */
	const cornerIn = pts.some(([px, py]) => px > x0 && px < x1 && py > y0 && py < y1);
	if (!nOut && !cornerIn) {
		/* all edge points inside; a hole cannot exist in a simple polygon,
		 * so the box is inside */
		return 'in';
	}
	if (!nIn && !cornerIn) {
		/* the whole outline could still sit inside a big box */
		return inside(pts, x + w / 2, y + h / 2) ? 'partial' : 'out';
	}
	return 'partial';
}

/* Widgets of a screen that are not fully inside the shape:
 * Map id -> 'partial' | 'out'. On a rectangle: not fully on the screen. */
export function outsideWidgets(display, screen, types) {
	const res = new Map();
	const at = place(display, types);
	for (const w of screen.widgets) {
		if (w.hidden || w.parent) continue;        /* in a container: that one counts, it can scroll */
		const c = at(w);
		if (c !== 'in') res.set(w.id, c);
	}
	return res;
}

/* box -> 'in' | 'partial' | 'out' for a display of any shape */
export function place(display, types) {
	const { w: W, h: H } = display;
	const custom = display.shape?.type === 'custom' && (display.shape.points || []).length < 3;
	const pts = isRect(display) || custom ? null : outlineOf(display, types);
	return (b) => {
		if (pts) return classify(pts, b);
		if (b.x >= 0 && b.y >= 0 && b.x + b.w <= W && b.y + b.h <= H) return 'in';
		return b.x >= W || b.y >= H || b.x + b.w <= 0 || b.y + b.h <= 0 ? 'out' : 'partial';
	};
}

/* The nearest box inside the display for a widget that is outside: first the
 * shortest way in, then towards the middle, then smaller. */
export function fitInside(display, types, b) {
	const { w: W, h: H } = display, at = place(display, types);
	for (let k = 1; k > 0.05; k *= 0.9) {
		const w = Math.max(1, Math.round(Math.min(b.w, W) * k)), h = Math.max(1, Math.round(Math.min(b.h, H) * k));
		const x0 = Math.max(0, Math.min(W - w, b.x)), y0 = Math.max(0, Math.min(H - h, b.y));
		for (let i = 0; i <= 16; i++) {
			const x = Math.round(x0 + ((W - w) / 2 - x0) * i / 16), y = Math.round(y0 + ((H - h) / 2 - y0) * i / 16);
			if (at({ x, y, w, h }) === 'in') return { x, y, w, h };
		}
	}
	return { x: b.x, y: b.y, w: b.w, h: b.h };
}

/* "Bring inside" for a screen: [{ id, before, after }] for updateWidgets().
 * A design made for a much bigger screen is scaled as a whole, so the widgets
 * keep their places to each other; a stray one only moves. */
export function bringInside(display, screen, types) {
	const { w: W, h: H } = display, out = outsideWidgets(display, screen, types), all = screen.widgets.filter((w) => !w.hidden), changes = [];
	if (!out.size) return changes;
	const X = Math.max(...all.map((w) => w.x + w.w)), Y = Math.max(...all.map((w) => w.y + w.h));
	const scale = out.size > 1 && !all.some((w) => w.parent) && Math.max(X / W, Y / H) > 1.25, sx = scale ? Math.min(1, W / X) : 1, sy = scale ? Math.min(1, H / Y) : 1;
	for (const w of all) {
		if (!scale && !out.has(w.id)) continue;
		const before = { x: w.x, y: w.y, w: w.w, h: w.h };
		const after = fitInside(display, types, { x: Math.round(w.x * sx), y: Math.round(w.y * sy), w: Math.max(1, Math.round(w.w * sx)), h: Math.max(1, Math.round(w.h * sy)) });
		if (JSON.stringify(before) === JSON.stringify(after)) continue;
		changes.push({ id: w.id, before, after });
		if (!scale) for (const c of moveChanges(screen, new Map([[w.id, [after.x - w.x, after.y - w.y]]]))) if (c.id !== w.id) changes.push(c);
	}
	return changes;
}

/* SVG path for the outline (closed). */
export function svgPath(pts, z = 1) {
	return pts.map(([x, y], i) => (i ? 'L' : 'M') + (x * z).toFixed(2) + ' ' + (y * z).toFixed(2)).join('') + 'Z';
}

/* Centre and the biggest radius of a circle that fits in the display. */
export function shapeCenter(display) {
	return { cx: display.w / 2, cy: display.h / 2, r: Math.min(display.w, display.h) / 2 };
}

/* Circular layout helper: where each widget goes so its centre sits on a
 * circle (or an arc). Angles in degrees, 0 = up (12 o'clock), clockwise,
 * like a watch dial. A full circle (span 360) spaces n widgets 360 / n
 * apart; an arc puts the first and last widget on its two ends.
 * Returns [{ id, x, y }] with whole pixels. */
/* widgets into equal cells of a grid: { cols, gap, x, y, w, h, stretch }; row by row.
 * stretch: they fill their cells, else they keep their size in the middle of it */
export function arrangeInGrid(widgets, { cols, gap = 8, x, y, w, h, stretch = true }) {
	const rows = Math.ceil(widgets.length / cols), cw = (w - gap * (cols - 1)) / cols, ch = (h - gap * (rows - 1)) / rows;
	return widgets.map((q, i) => {
		const c = i % cols, r = Math.floor(i / cols), x0 = Math.round(x + c * (cw + gap)), y0 = Math.round(y + r * (ch + gap)), x1 = Math.round(x + c * (cw + gap) + cw), y1 = Math.round(y + r * (ch + gap) + ch);
		return stretch ? { id: q.id, x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) } : { id: q.id, x: Math.round((x0 + x1 - q.w) / 2), y: Math.round((y0 + y1 - q.h) / 2), w: q.w, h: q.h };
	});
}

export function arrangeOnCircle(widgets, { cx, cy, r, start = 0, span = 360 }) {
	const n = widgets.length;
	if (!n) return [];
	const full = Math.abs(span) >= 360;
	const step = n === 1 ? 0 : full ? span / n : span / (n - 1);
	return widgets.map((w, i) => {
		const a = ((start + step * i - 90) * Math.PI) / 180;
		return { id: w.id, x: Math.round(cx + r * Math.cos(a) - w.w / 2), y: Math.round(cy + r * Math.sin(a) - w.h / 2) };
	});
}

/* Custom shape points are stored as fractions of the screen (0 to 1), so
 * the shape keeps its look when the screen size changes. */
export const toFraction = (x, y, W, H) => [Math.round((x / W) * 10000) / 10000, Math.round((y / H) * 10000) / 10000];
export const fromFraction = ([fx, fy], W, H) => [fx * W, fy * H];

/* Fit points (any units) into W x H, keep the aspect, centre them, and turn
 * them into fractions. Used by the SVG import. */
export function fitPoints(pts, W, H, margin = 0) {
	let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
	for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
	const bw = x1 - x0 || 1, bh = y1 - y0 || 1;
	const k = Math.min((W - 2 * margin) / bw, (H - 2 * margin) / bh);
	const ox = (W - bw * k) / 2, oy = (H - bh * k) / 2;
	return pts.map(([x, y]) => toFraction(ox + (x - x0) * k, oy + (y - y0) * k, W, H));
}

/* Drop points that are closer than tol to the previous one, and the closing
 * point when it repeats the first. Keeps at most max points. */
export function simplify(pts, tol = 0.5, max = 512) {
	const out = [];
	for (const p of pts) {
		const q = out[out.length - 1];
		if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) >= tol) out.push(p);
	}
	if (out.length > 2) {
		const a = out[0], b = out[out.length - 1];
		if (Math.hypot(a[0] - b[0], a[1] - b[1]) < tol) out.pop();
	}
	if (out.length <= max) return out;
	const k = out.length / max;
	return Array.from({ length: max }, (_, i) => out[Math.floor(i * k)]);
}

/* Ramer-Douglas-Peucker on a closed outline: keeps only the points that
 * matter, so a curve from an SVG becomes a few dozen points that are easy
 * to edit. tol = how far (in the same units) the line may move. */
export function simplifyClosed(pts, tol = 0.5, max = 128) {
	if (pts.length <= 4) return pts.slice();
	/* split at the point farthest from the first one */
	let far = 0, fd = -1;
	pts.forEach(([x, y], i) => { const d = (x - pts[0][0]) ** 2 + (y - pts[0][1]) ** 2; if (d > fd) { fd = d; far = i; } });
	const rdp = (list, t) => {
		const keep = new Uint8Array(list.length);
		keep[0] = keep[list.length - 1] = 1;
		const stack = [[0, list.length - 1]];
		while (stack.length) {
			const [a, b] = stack.pop();
			const [ax, ay] = list[a], [bx, by] = list[b], L = Math.hypot(bx - ax, by - ay) || 1;
			let best = -1, bd = t;
			for (let i = a + 1; i < b; i++) {
				const d = Math.abs((bx - ax) * (ay - list[i][1]) - (ax - list[i][0]) * (by - ay)) / L;
				if (d > bd) { bd = d; best = i; }
			}
			if (best > 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
		}
		return list.filter((_, i) => keep[i]);
	};
	let t = tol, out;
	for (;;) {
		const a = rdp(pts.slice(0, far + 1), t), b = rdp([...pts.slice(far), pts[0]], t);
		out = [...a, ...b.slice(1, -1)];
		if (out.length <= max || t > 1e6) break;
		t *= 1.5;
	}
	return out.length >= 3 ? out : pts.slice(0, 3);
}

/* Problems with a shape (for validate()). */
export function shapeProblems(s) {
	const err = [];
	if (!s || typeof s !== 'object' || typeof s.type !== 'string') return ['display.shape needs a type.'];
	for (const k of ['radius', 'sides', 'rotation']) if (s[k] !== undefined && typeof s[k] !== 'number') err.push('display.shape.' + k + ' must be a number.');
	if (s.points !== undefined) {
		if (!Array.isArray(s.points)) err.push('display.shape.points must be a list.');
		else if (s.points.some((p) => !Array.isArray(p) || p.length !== 2 || p.some((v) => typeof v !== 'number' || v < -1 || v > 2))) err.push('display.shape.points must be [x, y] pairs as fractions of the screen (0 to 1).');
	}
	return err;
}
