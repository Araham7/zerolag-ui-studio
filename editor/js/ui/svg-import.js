/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* SVG import for a custom display shape. Takes the first shape in the file
 * (path, polygon, polyline, circle, ellipse or rect), follows its outline
 * with Studio's own geometry (core/raster.js), the same in every browser,
 * and returns the points fitted into the screen as fractions (0 to 1). A path
 * with several parts uses its first part only. Nothing in the file is run. */

import { simplify, simplifyClosed, fitPoints } from '../core/shape.js';
import { firstOutline } from '../core/raster.js';

export function svgToPoints(text, W, H) {
	const p = firstOutline(text), line = [];
	if (!p) throw new Error('The SVG has no path, polygon, circle, ellipse or rect.');
	for (let i = 0; i < p.length; i += 2) if (!i || p[i] !== p[i - 2] || p[i + 1] !== p[i - 1]) line.push([p[i], p[i + 1]]);
	const a = line[0], z = line[line.length - 1]; if (line.length > 1 && a[0] === z[0] && a[1] === z[1]) line.pop();
	const len = line.map((q, i) => Math.hypot(line[(i + 1) % line.length][0] - q[0], line[(i + 1) % line.length][1] - q[1])), all = len.reduce((x, y) => x + y, 0);
	if (!(all > 0)) throw new Error('The shape in the SVG has no outline.');
	/* points at equal steps along the outline, corners kept */
	const step = all / 360, pts = [];
	line.forEach((q, i) => { const r = line[(i + 1) % line.length], n = Math.max(1, Math.ceil(len[i] / step)); for (let k = 0; k < n; k++) pts.push([q[0] + ((r[0] - q[0]) * k) / n, q[1] + ((r[1] - q[1]) * k) / n]); });
	/* tolerance: about half a screen pixel after fitting */
	let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
	for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
	const k = Math.max((x1 - x0) / W, (y1 - y0) / H) || 1;
	const simple = simplifyClosed(simplify(pts, 0.3 * k, 2048), 0.5 * k, 128);
	if (simple.length < 3) throw new Error('The shape in the SVG is too small.');
	return fitPoints(simple, W, H);
}
