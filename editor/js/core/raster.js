/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Draws SVG icons and the letters of fonts, in the editor and in Node.js, so
 * they have the same pixels in every browser (the pictures: core/text.js). */

import { FONT_SIZES, OWN_SIZES, pack4, packGlyphs, b64 } from './text.js';

/* ------------------------------------------------ polygons -> alpha */

/* polys: [[x, y, x, y, ...], ...] in pixels. 16 lines per pixel row, exact in x. */
export function fillPolys(polys, w, h, evenodd = false) {
	const SUB = 16, acc = new Float32Array(w * h), rows = Array.from({ length: h * SUB }, () => null);
	for (const p of polys) for (let i = 0, n = p.length; i < n; i += 2) {
		let x0 = p[i], y0 = p[i + 1], x1 = p[(i + 2) % n], y1 = p[(i + 3) % n], dir = 1;
		if (y0 === y1) continue;
		if (y0 > y1) { [x0, y0, x1, y1] = [x1, y1, x0, y0]; dir = -1; }
		const k = (x1 - x0) / (y1 - y0), a = Math.max(0, Math.ceil(y0 * SUB - 0.5)), b = Math.min(h * SUB, Math.ceil(y1 * SUB - 0.5));
		for (let s = a; s < b; s++) (rows[s] ||= []).push([x0 + k * ((s + 0.5) / SUB - y0), dir]);
	}
	rows.forEach((r, s) => {
		if (!r) return;
		r.sort((a, b) => a[0] - b[0]);
		const o = Math.floor(s / SUB) * w;
		let wind = 0;
		for (let i = 0; i + 1 < r.length; i++) {
			wind += r[i][1];
			if (evenodd ? !(i % 2 === 0) : !wind) continue;
			const a = Math.max(0, r[i][0]), b = Math.min(w, r[i + 1][0]);
			for (let x = Math.floor(a); x < b; x++) acc[o + x] += Math.min(b, x + 1) - Math.max(a, x);
		}
	});
	return acc.map((v) => Math.min(1, v / SUB));
}

/* ------------------------------------------------------------- SVG */

const ident = [1, 0, 0, 1, 0, 0];
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const nums = (s) => (String(s || '').match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi) || []).map(Number);

function transformOf(s) {
	let m = ident;
	for (const [, f, a] of String(s || '').matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
		const v = nums(a), r = ((v[0] || 0) * Math.PI) / 180;
		if (f === 'matrix') m = mul(m, v);
		else if (f === 'translate') m = mul(m, [1, 0, 0, 1, v[0], v[1] || 0]);
		else if (f === 'scale') m = mul(m, [v[0], 0, 0, v[1] ?? v[0], 0, 0]);
		else if (f === 'rotate') m = mul(mul(mul(m, [1, 0, 0, 1, v[1] || 0, v[2] || 0]), [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]), [1, 0, 0, 1, -(v[1] || 0), -(v[2] || 0)]);
		else if (f === 'skewX') m = mul(m, [1, 0, Math.tan(r), 1, 0, 0]);
		else if (f === 'skewY') m = mul(m, [1, Math.tan(r), 0, 1, 0, 0]);
	}
	return m;
}

function arc(out, x0, y0, rx, ry, deg, large, sweep, x, y) {
	rx = Math.abs(rx); ry = Math.abs(ry);
	if (!rx || !ry || (x0 === x && y0 === y)) { out.push(x, y); return; }
	const f = (deg * Math.PI) / 180, c = Math.cos(f), s = Math.sin(f), dx = (x0 - x) / 2, dy = (y0 - y) / 2;
	const u = c * dx + s * dy, v = -s * dx + c * dy, big = (u * u) / (rx * rx) + (v * v) / (ry * ry);
	if (big > 1) { rx *= Math.sqrt(big); ry *= Math.sqrt(big); }
	const den = rx * rx * v * v + ry * ry * u * u;
	const q = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - den) / den));
	const cu = (q * rx * v) / ry, cv = (-q * ry * u) / rx, cx = c * cu - s * cv + (x0 + x) / 2, cy = s * cu + c * cv + (y0 + y) / 2;
	const a0 = Math.atan2((v - cv) / ry, (u - cu) / rx);
	let da = Math.atan2((-v - cv) / ry, (-u - cu) / rx) - a0;
	if (sweep && da < 0) da += 2 * Math.PI; else if (!sweep && da > 0) da -= 2 * Math.PI;
	const n = Math.max(2, Math.ceil(Math.abs(da) * 12));
	for (let i = 1; i < n; i++) { const a = a0 + (da * i) / n, p = rx * Math.cos(a), r = ry * Math.sin(a); out.push(c * p - s * r + cx, s * p + c * r + cy); }
	out.push(x, y);
}
function curve(out, p) {   /* p: 3 or 4 points, flat */
	const N = 16;
	for (let i = 1; i <= N; i++) {
		const t = i / N, u = 1 - t;
		if (p.length === 6) out.push(u * u * p[0] + 2 * u * t * p[2] + t * t * p[4], u * u * p[1] + 2 * u * t * p[3] + t * t * p[5]);
		else out.push(u * u * u * p[0] + 3 * u * u * t * p[2] + 3 * u * t * t * p[4] + t * t * t * p[6], u * u * u * p[1] + 3 * u * u * t * p[3] + 3 * u * t * t * p[5] + t * t * t * p[7]);
	}
}

/* path data -> [{ p: [x, y, ...], closed }] */
export function pathLines(d) {
	const subs = [], num = /[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)/iy, flag = /[\s,]*([01])/y;
	let cur = null, x = 0, y = 0, sx = 0, sy = 0, cx = 0, cy = 0, last = '', pos = 0;
	const read = (re) => { re.lastIndex = pos; const m = re.exec(d); if (!m) return null; pos = re.lastIndex; return Number(m[1]); };
	const N = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
	const need = () => { if (!cur) { cur = { p: [x, y], closed: false }; subs.push(cur); } return cur.p; };
	for (;;) {
		const m = /[\s,]*([MLHVCSQTAZ])/iy; m.lastIndex = pos;
		const g = m.exec(d);
		if (!g) break;
		pos = m.lastIndex;
		let c = g[1];
		for (let first = true; ; first = false) {
			const C = c.toUpperCase(), rel = c !== C, a = [];
			for (let i = 0; i < N[C]; i++) { const v = read(C === 'A' && (i === 3 || i === 4) ? flag : num); if (v === null) break; a.push(v); }
			if (a.length < N[C]) break;
			const X = (v) => (rel ? v + x : v), Y = (v) => (rel ? v + y : v);
			if (C === 'Z') { if (cur) { cur.closed = true; cur = null; } x = sx; y = sy; last = 'Z'; break; }
			if (C === 'M') { x = sx = X(a[0]); y = sy = Y(a[1]); cur = null; need(); c = rel ? 'l' : 'L'; }
			else if (C === 'L' || C === 'H' || C === 'V') { const o = need(); if (C !== 'V') x = X(a[0]); if (C !== 'H') y = Y(a[C === 'V' ? 0 : 1]); o.push(x, y); }
			else if (C === 'A') { const o = need(), ex = X(a[5]), ey = Y(a[6]); arc(o, x, y, a[0], a[1], a[2], a[3], a[4], ex, ey); x = ex; y = ey; }
			else {
				const o = need(), q = a.map((v, i) => (i % 2 ? Y(v) : X(v))), cubic = C === 'C' || C === 'S';
				if (C === 'S') q.unshift(...('CS'.includes(last) && last ? [2 * x - cx, 2 * y - cy] : [x, y]));
				if (C === 'T') q.unshift(...('QT'.includes(last) && last ? [2 * x - cx, 2 * y - cy] : [x, y]));
				curve(o, [x, y, ...q]);
				[cx, cy] = cubic ? [q[2], q[3]] : [q[0], q[1]];
				[x, y] = q.slice(-2);
			}
			last = C;
			if (!N[C]) break;
		}
	}
	return subs;
}

/* a line with a width -> polygons that all turn the same way (fill: nonzero) */
function strokePolys(subs, width, cap, join, limit) {
	const r = width / 2, out = [];
	const put = (p) => { let a = 0; for (let i = 0; i < p.length; i += 2) a += p[i] * p[(i + 3) % p.length] - p[(i + 2) % p.length] * p[i + 1]; if (a < 0) { const q = []; for (let i = p.length - 2; i >= 0; i -= 2) q.push(p[i], p[i + 1]); p = q; } out.push(p); };
	const dot = (x, y) => { const p = []; for (let i = 0; i < 24; i++) p.push(x + r * Math.cos((i * Math.PI) / 12), y + r * Math.sin((i * Math.PI) / 12)); put(p); };
	for (const { p, closed } of subs) {
		const q = [];
		for (let i = 0; i < p.length; i += 2) if (!q.length || Math.hypot(p[i] - q[q.length - 1][0], p[i + 1] - q[q.length - 1][1]) > 1e-6) q.push([p[i], p[i + 1]]);
		if (closed && q.length > 1 && Math.hypot(q[0][0] - q[q.length - 1][0], q[0][1] - q[q.length - 1][1]) < 1e-6) q.pop();
		if (q.length < 2) { if (cap === 'round') dot(...q[0]); else if (cap === 'square') put([q[0][0] - r, q[0][1] - r, q[0][0] + r, q[0][1] - r, q[0][0] + r, q[0][1] + r, q[0][0] - r, q[0][1] + r]); continue; }
		const n = closed ? q.length : q.length - 1, seg = [];
		for (let i = 0; i < n; i++) {
			let [ax, ay] = q[i], [bx, by] = q[(i + 1) % q.length];
			const l = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / l, uy = (by - ay) / l;
			seg.push([ux, uy]);
			if (!closed && cap === 'square') { if (i === 0) { ax -= ux * r; ay -= uy * r; } if (i === n - 1) { bx += ux * r; by += uy * r; } }
			put([ax - uy * r, ay + ux * r, bx - uy * r, by + ux * r, bx + uy * r, by - ux * r, ax + uy * r, ay - ux * r]);
		}
		for (let i = closed ? 0 : 1; i < (closed ? q.length : q.length - 1); i++) {
			const [x, y] = q[i], [ax, ay] = seg[(i - 1 + seg.length) % seg.length], [bx, by] = seg[i];
			if (join === 'round') { dot(x, y); continue; }
			const side = ax * by - ay * bx > 0 ? 1 : -1, p1 = [x + ay * r * side, y - ax * r * side], p2 = [x + by * r * side, y - bx * r * side];
			const cos = ax * bx + ay * by, half = Math.sqrt(Math.max(0, (1 + cos) / 2));   /* 1 / miter ratio */
			if (join === 'miter' && half > 1e-3 && 1 / half <= limit) {
				const mx = p1[0] + p2[0] - 2 * x, my = p1[1] + p2[1] - 2 * y, ml = Math.hypot(mx, my) || 1, k = r / half / ml;
				put([x, y, ...p1, x + mx * k, y + my * k, ...p2]);
			} else put([x, y, ...p1, ...p2]);
		}
		if (!closed && cap === 'round') { dot(...q[0]); dot(...q[q.length - 1]); }
	}
	return out;
}

const SKIP = new Set(['defs', 'title', 'desc', 'metadata', 'clippath', 'lineargradient', 'radialgradient', 'symbol', 'marker', 'pattern', 'script']);
const PASS = new Set(['svg', 'g', 'a', 'animate', 'animatetransform', 'animatemotion', 'set']);

/* SVG code -> shapes [{ polys (in the viewBox's units), evenodd, alpha }], box */
function readSvg(text, first) {
	if (text.length > 1e6) throw new Error('the SVG is bigger than 1 MB');
	const src = text.replace(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>/gi, '');
	const shapes = [], stack = [];
	let box = null, skip = 0, st = { fill: 'black', stroke: 'none', 'stroke-width': '1', 'stroke-linecap': 'butt', 'stroke-linejoin': 'miter', 'stroke-miterlimit': '4', 'fill-rule': 'nonzero', a: 1, m: ident, color: 'black' };
	for (const [, end, tag, attrs, self] of src.matchAll(/<(\/?)([\w:-]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g)) {
		const t = tag.toLowerCase();
		if (end) { if (skip) { if (SKIP.has(t)) skip--; } else if (stack.length) st = stack.pop(); continue; }
		if (skip || SKIP.has(t)) { if (SKIP.has(t) && !self) skip++; continue; }
		const at = {};
		for (const [, k, v1, v2] of attrs.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) at[k.toLowerCase()] = v1 ?? v2;
		for (const [, k, v] of (at.style || '').matchAll(/([\w-]+)\s*:\s*([^;]+)/g)) at[k] = v.trim();
		const s = { ...st };
		for (const k of ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'fill-rule', 'visibility']) if (k in at && at[k] !== 'inherit') s[k] = at[k];
		if (at.display === 'none') s.a = 0;
		if ('opacity' in at) s.a *= parseFloat(at.opacity);
		for (const k of ['fill-opacity', 'stroke-opacity']) if (k in at) s[k] = parseFloat(at[k]);
		if (at.transform) s.m = mul(st.m, transformOf(at.transform));
		if (t === 'svg' && !box) { const v = nums(at.viewbox); box = v.length === 4 && v[2] > 0 && v[3] > 0 ? v : [0, 0, parseFloat(at.width) || 24, parseFloat(at.height) || 24]; }
		const n = (k) => parseFloat(at[k]) || 0;
		let subs = null;
		if (t === 'path') subs = pathLines(at.d || '');
		else if (t === 'circle' || t === 'ellipse') { const rx = t === 'circle' ? n('r') : n('rx'), ry = t === 'circle' ? n('r') : n('ry'), p = []; if (rx && ry) { for (let i = 0; i < 64; i++) p.push(n('cx') + rx * Math.cos((i * Math.PI) / 32), n('cy') + ry * Math.sin((i * Math.PI) / 32)); subs = [{ p, closed: true }]; } }
		else if (t === 'rect') {
			const x = n('x'), y = n('y'), w = n('width'), h = n('height'), rx = Math.min(w / 2, n('rx') || n('ry')), ry = Math.min(h / 2, n('ry') || n('rx'));
			if (w && h) subs = pathLines(rx ? `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z` : `M${x} ${y}H${x + w}V${y + h}H${x}Z`);
		} else if (t === 'line') subs = [{ p: [n('x1'), n('y1'), n('x2'), n('y2')], closed: false }];
		else if (t === 'polyline' || t === 'polygon') { const p = nums(at.points); if (p.length > 3) subs = [{ p: p.slice(0, p.length & ~1), closed: t === 'polygon' }]; }
		else if (!PASS.has(t) && !first) throw Object.assign(new Error(`the SVG uses <${tag}>`), { complex: true });
		if (at.mask && at.mask !== 'none' && !first) throw Object.assign(new Error('the SVG uses a mask'), { complex: true });
		if (first && subs?.[0] && t !== 'line') { const p = subs[0].p, o = []; for (let i = 0; i < p.length; i += 2) o.push(s.m[0] * p[i] + s.m[2] * p[i + 1] + s.m[4], s.m[1] * p[i] + s.m[3] * p[i + 1] + s.m[5]); return o; }
		if (!first && subs && s.a > 0 && s.visibility !== 'hidden') {
			const move = (p) => { const o = []; for (let i = 0; i < p.length; i += 2) o.push(s.m[0] * p[i] + s.m[2] * p[i + 1] + s.m[4], s.m[1] * p[i] + s.m[3] * p[i + 1] + s.m[5]); return o; };
			if (s.fill !== 'none' && s.fill !== 'transparent') shapes.push({ polys: subs.map((x) => move(x.p)), evenodd: s['fill-rule'] === 'evenodd', alpha: s.a * (s['fill-opacity'] ?? 1) });
			if (s.stroke !== 'none' && s.stroke !== 'transparent' && parseFloat(s['stroke-width']) > 0) shapes.push({ polys: strokePolys(subs, parseFloat(s['stroke-width']), s['stroke-linecap'], s['stroke-linejoin'], parseFloat(s['stroke-miterlimit'])).map(move), stroke: true, alpha: s.a * (s['stroke-opacity'] ?? 1) });
		}
		if (!self) { stack.push(st); st = s; }
	}
	if (!box) throw new Error('this is not SVG code');
	if (first) return null;
	return { shapes, box };
}

/* the outline of the first shape in SVG code: [x, y, ...] */
export const firstOutline = (text) => readSvg(text, true);
/* SVG code -> { 16: base64, 24: ..., 32: ..., 48: ... } */
export function svgPictures(text) {
	const { shapes, box: [bx, by, bw, bh] } = readSvg(text), out = {};
	let ink = 0;
	for (const px of OWN_SIZES) {
		const k = Math.min(px / bw, px / bh), ox = (px - bw * k) / 2 - bx * k, oy = (px - bh * k) / 2 - by * k, sum = new Float32Array(px * px);
		for (const s of shapes) {
			let polys = s.polys.map((p) => p.map((v, i) => v * k + (i % 2 ? oy : ox)));
			if (s.stroke) polys = polys.map(turn);
			const a = fillPolys(polys, px, px, s.evenodd);
			for (let i = 0; i < a.length; i++) sum[i] += a[i] * s.alpha * (1 - sum[i]);
		}
		const a = new Uint8Array(px * px);
		for (let i = 0; i < a.length; i++) { a[i] = Math.round(sum[i] * 255); ink += a[i]; }
		out[px] = b64(pack4(a, px, px));
	}
	if (!ink) throw new Error('the picture is empty');
	return out;
}
/* the same turning direction after a mirrored transform */
function turn(p) {
	let a = 0;
	for (let i = 0; i < p.length; i += 2) a += p[i] * p[(i + 3) % p.length] - p[(i + 2) % p.length] * p[i + 1];
	if (a >= 0) return p;
	const q = [];
	for (let i = p.length - 2; i >= 0; i -= 2) q.push(p[i], p[i + 1]);
	return q;
}

/* ---------------------------------------------------------- letters */

/* The rupee sign for a font that has none (Orbitron, for example), drawn from
 * lines in the font's own height and weight. px: size, cap: height of H and
 * bar: thickness of the hyphen, both as a part of the size, base: baseline. */
export const RUPEE = 0x20B9;
export function rupee(px, cap, bar, base) {
	const h = cap * px, t = Math.max(1, Math.min(0.135 * h, Math.max(0.07 * h, bar * px))), w = Math.max(3, 0.62 * h), m = t / 2, side = Math.max(1, Math.round(0.08 * h));
	const mid = 0.52 * h, up = 0.26 * h + m / 2, r = (mid - t) / 2 + m / 2;   /* the bowl: from the top bar round to the middle */
	const subs = pathLines(`M0 ${m}H${w}M0 ${up}H${w}M0 ${m}H${w * 0.3}C${w * 0.3 + r * 2} ${m} ${w * 0.3 + r * 2} ${mid} ${w * 0.3} ${mid}H0M${w * 0.14} ${mid}L${w * 0.72} ${h - m * 0.6}`);
	const W = Math.ceil(w), H = Math.ceil(h), a = fillPolys(strokePolys(subs, t, 'butt', 'miter', 4), W, H);
	return { cp: RUPEE, adv: Math.min(255, W + 2 * side), w: W, h: H, x: side, y: Math.round(base - h), bits: pack4(Uint8Array.from(a, (v) => Math.round(v * 255)), W, H) };
}

/* ---------------------------------------------------------- TrueType */

/* .ttf bytes -> { ascent, descent, upem, glyph(code point) -> { adv, subs } | null } */
export function readTtf(buffer, otf) {
	const v = new DataView(buffer instanceof ArrayBuffer ? buffer : buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
	const kind = v.byteLength > 12 ? v.getUint32(0) : 0;
	if (kind !== 0x00010000 && kind !== 0x74727565 && !(kind === 0x4F54544F && otf)) throw new Error('this is not a font file (.ttf, .otf, .woff or .woff2)');
	const T = {};
	for (let i = 0; i < v.getUint16(4); i++) { const o = 12 + i * 16; T[String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3))] = v.getUint32(o + 8); }
	if (!T.cmap || !T.hmtx || !(otf || (T.glyf && T.loca))) throw new Error('the font file has no TrueType outlines');
	const upem = v.getUint16(T.head + 18), long = v.getInt16(T.head + 50), nHM = v.getUint16(T.hhea + 34);
	let ascent = v.getInt16(T.hhea + 4), descent = -v.getInt16(T.hhea + 6);
	if (T['OS/2'] && v.getUint16(T['OS/2'] + 62) & 128) { ascent = v.getInt16(T['OS/2'] + 68); descent = -v.getInt16(T['OS/2'] + 70); }
	const maps = {};
	for (let i = 0; i < v.getUint16(T.cmap + 2); i++) { const o = T.cmap + v.getUint32(T.cmap + 8 + i * 8); maps[v.getUint16(o)] ??= o; }
	const gid = (cp) => {
		if (maps[12]) for (let o = maps[12], i = 0; i < v.getUint32(o + 12); i++) { const g = o + 16 + i * 12, a = v.getUint32(g); if (cp >= a && cp <= v.getUint32(g + 4)) return v.getUint32(g + 8) + cp - a; }
		if (maps[4] && cp < 0x10000) {
			const o = maps[4], n = v.getUint16(o + 6);
			for (let i = 0; i < n; i += 2) if (cp <= v.getUint16(o + 14 + i)) {
				const s = v.getUint16(o + 16 + n + i), d = v.getUint16(o + 16 + 2 * n + i), ro = o + 16 + 3 * n + i, r = v.getUint16(ro);
				if (cp < s) return 0;
				const g = r ? v.getUint16(ro + r + (cp - s) * 2) : cp;
				return g ? (g + d) & 0xFFFF : 0;
			}
		}
		return 0;
	};
	const at = (g) => (long ? v.getUint32(T.loca + g * 4) : v.getUint16(T.loca + g * 2) * 2);
	const outline = (g, depth = 0) => {
		if (otf) return pathLines(otf(g)).map((x) => x.p);
		const a = at(g), subs = [];
		if (a === at(g + 1) || depth > 6) return subs;
		let o = T.glyf + a;
		const n = v.getInt16(o);
		o += 10;
		if (n < 0) {
			for (let fl = 32; fl & 32;) {
				fl = v.getUint16(o); const sub = v.getUint16(o + 2); o += 4;
				let dx, dy, m = [1, 0, 0, 1];
				if (fl & 1) { dx = v.getInt16(o); dy = v.getInt16(o + 2); o += 4; } else { dx = v.getInt8(o); dy = v.getInt8(o + 1); o += 2; }
				if (!(fl & 2)) dx = dy = 0;
				const f = () => { const q = v.getInt16(o) / 16384; o += 2; return q; };
				if (fl & 8) { const s = f(); m = [s, 0, 0, s]; } else if (fl & 64) m = [f(), 0, 0, f()]; else if (fl & 128) m = [f(), f(), f(), f()];
				for (const p of outline(sub, depth + 1)) subs.push(p.map((_, i) => (i % 2 ? m[1] * p[i - 1] + m[3] * p[i] + dy : m[0] * p[i] + m[2] * p[i + 1] + dx)));
			}
			return subs;
		}
		const ends = [];
		for (let i = 0; i < n; i++, o += 2) ends.push(v.getUint16(o));
		o += 2 + v.getUint16(o);
		const N = (ends[n - 1] ?? -1) + 1, fl = [], xy = [[], []];
		while (fl.length < N) { const f = v.getUint8(o++); fl.push(f); if (f & 8) for (let r = v.getUint8(o++); r--;) fl.push(f); }
		for (const [k, short, same] of [[0, 2, 16], [1, 4, 32]]) for (let i = 0, c = 0; i < N; i++) {
			if (fl[i] & short) c += v.getUint8(o++) * (fl[i] & same ? 1 : -1); else if (!(fl[i] & same)) { c += v.getInt16(o); o += 2; }
			xy[k].push(c);
		}
		for (let c = 0, s = 0; c < n; s = ends[c++] + 1) {
			const pts = [];
			for (let i = s; i <= ends[c]; i++) pts.push([xy[0][i], xy[1][i], fl[i] & 1]);
			if (pts.length < 2) continue;
			const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 1];
			while (!pts[0][2]) { if (pts[pts.length - 1][2]) pts.unshift(pts.pop()); else pts.unshift(mid(pts[0], pts[pts.length - 1])); }
			const p = [pts[0][0], pts[0][1]];
			for (let i = 1; i <= pts.length; i++) {
				const q = pts[i % pts.length];
				if (q[2]) { p.push(q[0], q[1]); continue; }
				const nx = pts[(i + 1) % pts.length], e = nx[2] ? nx : mid(q, nx);
				curve(p, [...p.slice(-2), q[0], q[1], e[0], e[1]]);
				if (nx[2]) i++;
			}
			subs.push(p);
		}
		return subs;
	};
	return { ascent, descent, upem, glyph(cp) { const g = gid(cp); return g ? { adv: v.getUint16(T.hmtx + Math.min(g, nHM - 1) * 4), subs: outline(g) } : null; } };
}

/* font bytes -> { px: glyph set }. otf: outlines of an .otf file (image/codecs.js) */
export function fontPictures(buffer, chars, otf) {
	const f = readTtf(buffer, otf), list = chars.map((cp) => [cp, f.glyph(cp)]).filter(([, g]) => g), sizes = {};
	if (list.length < 10) throw new Error('this font has no Latin letters. For Hindi, Urdu, Bangla and other languages Studio uses zerolag-ui\'s own fonts.');
	const top = (cp) => Math.max(0, ...(f.glyph(cp)?.subs || []).flatMap((p) => p.filter((_, i) => i % 2))) / f.upem;
	const low = (cp) => Math.min(...(f.glyph(cp)?.subs || [[0, 0]]).flatMap((p) => p.filter((_, i) => i % 2))) / f.upem;
	for (const px of FONT_SIZES) {
		const k = px / f.upem, base = Math.round(f.ascent * k), line_h = base + Math.round(f.descent * k);
		if (line_h > 255) throw new Error('its lines are too high');
		const glyphs = list.map(([cp, g]) => {
			const adv = Math.max(0, Math.min(255, Math.round(g.adv * k))), polys = g.subs.map((p) => p.map((v, i) => (i % 2 ? -v * k : v * k)));
			let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
			for (const p of polys) for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
			x0 = Math.floor(x0); y0 = Math.floor(y0);
			const w = Math.ceil(x1) - x0, h = Math.ceil(y1) - y0;
			if (!(w > 0 && h > 0)) return { cp, adv, w: 0, h: 0, x: 0, y: 0, bits: new Uint8Array(0) };
			const a = Uint8Array.from(fillPolys(polys.map((p) => p.map((v, i) => v - (i % 2 ? y0 : x0))), w, h), (v) => Math.round(v * 255));
			return { cp, adv, w, h, x: Math.max(-128, Math.min(127, x0)), y: Math.max(-128, Math.min(127, base + y0)), bits: pack4(a, w, h) };
		});
		if (!f.glyph(RUPEE)) glyphs.push(rupee(px, top(72), top(45) - low(45), base));
		sizes[px] = packGlyphs(glyphs, px, line_h, base);
	}
	return sizes;
}
