/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* SVG import for a custom display shape. Takes the first shape in the file
 * (path, polygon, polyline, circle, ellipse or rect), follows its outline
 * with the browser's own SVG geometry (getPointAtLength), and returns the
 * points fitted into the screen as fractions (0 to 1). A path with several
 * parts uses its first part only. Nothing in the file is run: scripts,
 * styles and links are never added to the page. */

import { simplify, simplifyClosed, fitPoints } from '../core/shape.js';

const NS = 'http://www.w3.org/2000/svg';
const TAGS = 'path, polygon, polyline, circle, ellipse, rect';

export function svgToPoints(text, W, H) {
	const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
	if (doc.querySelector('parsererror')) throw new Error('This is not a valid SVG file.');
	const src = doc.querySelector(TAGS);
	if (!src) throw new Error('The SVG has no path, polygon, circle, ellipse or rect.');

	/* a clean copy of that one element (geometry attributes only) */
	const keep = { path: ['d'], polygon: ['points'], polyline: ['points'], circle: ['cx', 'cy', 'r'], ellipse: ['cx', 'cy', 'rx', 'ry'], rect: ['x', 'y', 'width', 'height', 'rx', 'ry'] };
	const tag = src.localName, el = document.createElementNS(NS, tag);
	for (const a of [...keep[tag], 'transform']) if (src.hasAttribute(a)) el.setAttribute(a, src.getAttribute(a));
	if (tag === 'path') {
		/* first part only: cut at the second move-to */
		const d = el.getAttribute('d') || '', m = d.slice(1).search(/[Mm]/);
		if (m >= 0) el.setAttribute('d', d.slice(0, m + 1));
	}

	const host = document.createElementNS(NS, 'svg');
	host.setAttribute('style', 'position:absolute;left:-9999px;top:0;width:10px;height:10px;visibility:hidden');
	host.append(el);
	document.body.append(host);
	try {
		const len = el.getTotalLength();
		if (!(len > 0)) throw new Error('The shape in the SVG has no outline.');
		const n = Math.max(48, Math.min(720, Math.round(len)));
		const m = el.transform?.baseVal?.consolidate()?.matrix;
		const pts = [];
		for (let i = 0; i < n; i++) {
			let { x, y } = el.getPointAtLength((len * i) / n);
			if (m) [x, y] = [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
			pts.push([x, y]);
		}
		/* tolerance: about half a screen pixel after fitting */
		let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
		for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
		const k = Math.max((x1 - x0) / W, (y1 - y0) / H) || 1;
		const simple = simplifyClosed(simplify(pts, 0.3 * k, 2048), 0.5 * k, 128);
		if (simple.length < 3) throw new Error('The shape in the SVG is too small.');
		return fitPoints(simple, W, H);
	} finally { host.remove(); }
}
