/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Phase 1 widget drawers for the JS canvas renderer. Each one draws a
 * widget in its own box (0, 0, w, h) with the zerolag-ui theme colors.
 * They are placeholders close to the real look; in phase 2 the real
 * zerolag-ui C code (WebAssembly) draws instead. Written from scratch. */

const TAU = Math.PI * 2;
const lines = (s, def = '') => String(s ?? def).split('\n');
/* this drawing has no icon pictures: a dot stands for one */
const plain = (s) => String(s ?? '').replace(/:[a-z][a-z0-9_]*:/g, '●');
const dot = (P, x, y, r, col) => P.circle(x, y, r, null, col || P.c.primary, 2);
/* zl_ui_mix: t 0 = a, 255 = b (colours as #rrggbb) */
const mix = (a, b, t) => {
	const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16), u = 255 - t;
	const ch = (s) => Math.floor((((A >> s) & 255) * u + ((B >> s) & 255) * t + 127) / 255);
	return '#' + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0');
};
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
const frac = (p, key = 'value') => {
	const lo = num(p.min, 0), hi = num(p.max, 100), v = num(p[key], lo);
	return hi > lo ? Math.max(0, Math.min(1, (v - lo) / (hi - lo))) : 0;
};

export class Pen {
	constructor(ctx, t) { this.x = ctx; this.t = t; this.c = t.c; }

	rr(x, y, w, h, r, fill, stroke, lw = 1) {
		const g = this.x;
		r = Math.max(0, Math.min(r, w / 2, h / 2));
		g.beginPath();
		if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h);
		if (fill) { g.fillStyle = fill; g.fill(); }
		if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
	}

	box(x, y, w, h, fill, stroke, lw) { this.rr(x, y, w, h, this.t.radius, fill, stroke, lw); }

	text(s, x, y, o = {}) {
		const g = this.x, t = this.t;
		g.fillStyle = o.color || this.c.text;
		const px = o.px || t.font[o.size || 'normal'];
		g.font = (o.weight || (t.mono ? '400' : '500')) + ' ' + px + 'px ' + (t.mono ? 'ui-monospace, Menlo, Consolas, monospace' : 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif');
		g.textAlign = o.align || 'left';
		g.textBaseline = o.base || 'middle';
		g.fillText(String(s), x, y, o.max || undefined);
	}

	circle(cx, cy, r, fill, stroke, lw = 1) {
		const g = this.x;
		g.beginPath(); g.arc(cx, cy, Math.max(0, r), 0, TAU);
		if (fill) { g.fillStyle = fill; g.fill(); }
		if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
	}

	arc(cx, cy, r, a0, a1, color, lw) {
		const g = this.x;
		g.beginPath(); g.arc(cx, cy, Math.max(0, r), a0, a1);
		g.strokeStyle = color; g.lineWidth = lw; g.lineCap = this.t.mono ? 'butt' : 'round'; g.stroke(); g.lineCap = 'butt';
	}

	line(x1, y1, x2, y2, color, lw = 1) {
		const g = this.x;
		g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2);
		g.strokeStyle = color; g.lineWidth = lw; g.stroke();
	}

	poly(pts, color, lw = 1, fill) {
		const g = this.x;
		g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
		if (fill) { g.closePath(); g.fillStyle = fill; g.fill(); }
		else { g.strokeStyle = color; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); }
	}
}

/* sample data for charts: same every time, so the canvas does not flicker */
const wave = (n, s = 1) => Array.from({ length: n }, (_, i) => 0.5 + 0.32 * Math.sin(i * 0.9 * s + s) + 0.12 * Math.sin(i * 2.3 + s * 2));

const GLYPH = { home: '⌂', settings: '⚙', wifi: '≋', bell: '♪', heart: '♥', star: '★', power: '⏻', play: '▶' };

function knobRing(P, w, h, p, start, sweep, thick) {
	const { c } = P;
	const r = Math.min(w, h) / 2 - thick / 2 - 1, cx = w / 2, cy = h / 2;
	P.arc(cx, cy, r, start, start + sweep, c.surface2, thick);
	P.arc(cx, cy, r, start, start + sweep * frac(p), c.primary, thick);
	return { cx, cy, r };
}

export const drawers = {
	container(P, w, h) { P.box(0.5, 0.5, w - 1, h - 1, P.c.surface, P.c.border, 1); },

	label(P, w, h, p) {
		if (p.inverted) { P.box(0, 0, w, h, P.c.text); }
		const al = p.align || 'left', x = al === 'center' ? w / 2 : al === 'right' ? w : 0;
		P.text(p.text ?? 'Label', x, h / 2, { size: p.size || 'normal', align: al, color: p.inverted ? P.c.bg : P.c.text, max: w });
	},

	button(P, w, h, p) {
		const { c, t } = P, k = p.kind || 'filled';
		const r = k === 'round' ? h / 2 : t.radius;
		let fg = c.on_primary;
		if (t.mono || k === 'outline') { P.rr(0.5, 0.5, w - 1, h - 1, r, null, c.primary, t.border); fg = c.primary; }
		else if (k === 'text') fg = c.primary;
		else P.rr(0, 0, w, h, r, k === 'danger' ? c.danger : c.primary);
		P.text(p.text ?? 'Button', w / 2, h / 2, { align: 'center', color: fg, max: w - 4 });
	},

	checkbox(P, w, h, p) {
		const { c, t } = P, s = Math.min(h, t.font.normal + 4);
		const y = (h - s) / 2;
		if (p.checked) {
			P.rr(0, y, s, s, t.radius / 2, c.primary);
			P.poly([[s * 0.22, y + s * 0.52], [s * 0.42, y + s * 0.72], [s * 0.8, y + s * 0.3]], c.on_primary, Math.max(1, s / 8));
		} else P.rr(0.5, y + 0.5, s - 1, s - 1, t.radius / 2, null, c.border, t.border);
		P.text(p.text ?? '', s + t.gap, h / 2, { max: w - s - t.gap });
	},

	radio(P, w, h, p) {
		const { c, t } = P, s = Math.min(h, t.font.normal + 4), r = s / 2;
		P.circle(r, h / 2, r - 1, null, p.checked ? c.primary : c.border, t.border + (p.checked ? 1 : 0));
		if (p.checked) P.circle(r, h / 2, r * 0.45, c.primary);
		P.text(p.text ?? '', s + t.gap, h / 2, { max: w - s - t.gap });
	},

	switch(P, w, h, p) {
		const { c, t } = P, on = !!p.checked;
		if (t.mono) {
			P.rr(0.5, 0.5, w - 1, h - 1, 0, null, c.primary, 1);
			P.rr(on ? w / 2 : 2, 2, w / 2 - 2, h - 4, 0, c.primary);
			return;
		}
		P.rr(0, 0, w, h, h / 2, on ? c.primary : c.surface2, on ? null : c.border, 1);
		P.circle(on ? w - h / 2 : h / 2, h / 2, h / 2 - 3, on ? c.on_primary : c.muted);
	},

	led(P, w, h, p) {
		const { c, t } = P;
		if (t.mono) {
			const s = Math.min(h, 8);
			p.state === 'off' ? P.circle(s / 2, h / 2, s / 2 - 0.5, null, c.text, 1) : P.circle(s / 2, h / 2, s / 2, c.text);
			if (p.text) P.text(p.text, s + 3, h / 2, { max: w - s - 3 });
			return;
		}
		const r = Math.min(w, h) / 2, col = p.color || c.success, a = num(p.brightness, 255) / 255;
		const g = P.x, grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, r);
		grad.addColorStop(0, col); grad.addColorStop(1, 'transparent');
		g.globalAlpha = 0.45 * a; P.circle(w / 2, h / 2, r, grad); g.globalAlpha = 1;
		g.globalAlpha = 0.3 + 0.7 * a; P.circle(w / 2, h / 2, r * 0.6, col); g.globalAlpha = 1;
	},

	divider(P, w, h, p) {
		if (P.t.mono) { for (let x = 0; x < w; x += 2) P.x.fillRect(x, Math.floor(h / 2), 1, 1); return; }
		p.vertical ? P.line(w / 2, 0, w / 2, h, P.c.border, 1) : P.line(0, h / 2, w, h / 2, P.c.border, Math.max(1, h));
	},

	badge(P, w, h, p) {
		P.rr(0, 0, w, h, h / 2, P.c.danger);
		P.text(num(p.value, 0) > 99 ? '99+' : num(p.value, 0), w / 2, h / 2, { size: 'small', align: 'center', color: '#ffffff' });
	},

	chip(P, w, h, p) {
		const { c, t } = P;
		P.rr(0.5, 0.5, w - 1, h - 1, h / 2, c.surface2, c.border, 1);
		P.text(p.text ?? 'Tag', h / 2, h / 2, { size: 'small', max: w - h });
		if (p.closable) P.text('×', w - h / 2, h / 2, { align: 'center', color: c.muted });
	},

	card(P, w, h, p) {
		const { c, t } = P, g = P.x;
		if (!t.mono) { g.shadowColor = 'rgba(0,0,0,0.25)'; g.shadowBlur = 10; g.shadowOffsetY = 3; }
		P.box(0, 0, w, h, c.surface);
		g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
		if (p.title) P.text(p.title, t.pad, t.pad + t.font.normal / 2, { size: 'large', weight: '600', max: w - 2 * t.pad });
	},

	image(P, w, h, p) {
		const { c } = P;
		P.box(0.5, 0.5, w - 1, h - 1, c.surface2, c.border, 1);
		P.poly([[w * 0.15, h * 0.8], [w * 0.4, h * 0.45], [w * 0.6, h * 0.65], [w * 0.72, h * 0.52], [w * 0.88, h * 0.8]], null, 1, c.muted);
		P.circle(w * 0.7, h * 0.28, Math.min(w, h) * 0.09, c.muted);
	},

	icon(P, w, h, p) {
		P.text(GLYPH[p.symbol] || '●', w / 2, h / 2 + 1, { px: Math.min(w, h) * 0.85, align: 'center', color: P.t.mono ? P.c.text : P.c.primary });
	},

	avatar(P, w, h, p) {
		const r = Math.min(w, h) / 2;
		P.circle(w / 2, h / 2, r, p.color || P.c.primary);
		P.text(p.text ?? 'AA', w / 2, h / 2, { px: r * 0.8, align: 'center', color: '#ffffff', weight: '600' });
	},

	line(P, w, h, p) {
		P.poly([[2, h - 2], [w * 0.35, 2], [w * 0.65, h - 2], [w - 2, 2]], P.c.primary, num(p.width, 2));
	},

	slider(P, w, h, p) {
		const { c, t } = P, f = frac(p), th = t.mono ? 3 : Math.max(4, h / 4), y = h / 2;
		if (t.mono) {
			P.rr(0.5, y - th / 2, w - 1, th, 0, null, c.text, 1);
			P.x.fillStyle = c.text; P.x.fillRect(f * (w - 4), 0, 4, h);
			return;
		}
		const kr = Math.min(h / 2, 11);
		P.rr(kr, y - th / 2, w - 2 * kr, th, th / 2, c.surface2);
		P.rr(kr, y - th / 2, (w - 2 * kr) * f, th, th / 2, c.primary);
		P.circle(kr + (w - 2 * kr) * f, y, kr - 1, c.primary, c.surface, 2);
	},

	range(P, w, h, p) {
		const { c } = P, lo = num(p.min, 0), hi = num(p.max, 100), th = Math.max(4, h / 4), kr = Math.min(h / 2, 11);
		const a = (num(p.lo, 25) - lo) / (hi - lo || 1), b = (num(p.hi, 75) - lo) / (hi - lo || 1), L = w - 2 * kr;
		P.rr(kr, h / 2 - th / 2, L, th, th / 2, c.surface2);
		P.rr(kr + L * a, h / 2 - th / 2, L * (b - a), th, 0, c.primary);
		P.circle(kr + L * a, h / 2, kr - 1, c.primary, c.surface, 2);
		P.circle(kr + L * b, h / 2, kr - 1, c.primary, c.surface, 2);
	},

	bar(P, w, h, p) {
		const { c, t } = P, f = frac(p), vert = h > w;
		if (t.mono) {
			P.rr(0.5, 0.5, w - 1, h - 1, 0, null, c.text, 1);
			P.x.fillStyle = c.text;
			vert ? P.x.fillRect(2, 2 + (h - 4) * (1 - f), w - 4, (h - 4) * f) : P.x.fillRect(2, 2, (w - 4) * f, h - 4);
			return;
		}
		const r = Math.min(w, h) / 2;
		P.rr(0, 0, w, h, r, c.surface2);
		vert ? P.rr(0, h * (1 - f), w, h * f, r, c.primary) : P.rr(0, 0, w * f, h, r, c.primary);
	},

	arc(P, w, h, p) {
		const th = Math.max(6, Math.min(w, h) / 9);
		const { cx, cy, r } = knobRing(P, w, h, p, Math.PI * 0.75, Math.PI * 1.5, th);
		const a = Math.PI * 0.75 + Math.PI * 1.5 * frac(p);
		P.circle(cx + r * Math.cos(a), cy + r * Math.sin(a), th * 0.75, P.c.primary, P.c.surface, 2);
		P.text(Math.round(num(p.value)), cx, cy, { size: 'title', align: 'center', weight: '600' });
	},

	knob(P, w, h, p) {
		const { c, t } = P, r = Math.min(w, h) / 2 - 2, cx = w / 2, cy = h / 2;
		for (let i = 0; i <= 10; i++) {
			const a = Math.PI * 0.75 + Math.PI * 1.5 * (i / 10);
			P.line(cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86, cx + Math.cos(a) * r, cy + Math.sin(a) * r, c.muted, 1);
		}
		P.circle(cx, cy, r * 0.72, t.mono ? null : c.surface2, t.mono ? c.text : c.border, t.mono ? 1 : 2);
		const a = Math.PI * 0.75 + Math.PI * 1.5 * frac(p);
		P.line(cx + Math.cos(a) * r * 0.25, cy + Math.sin(a) * r * 0.25, cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, c.primary, t.mono ? 1 : 3);
	},

	progress_ring(P, w, h, p) {
		const th = Math.max(5, Math.min(w, h) / 10);
		const { cx, cy } = knobRing(P, w, h, { min: 0, max: 100, value: p.value }, -Math.PI / 2, TAU, th);
		P.text(Math.round(num(p.value)) + '%', cx, cy, { size: 'large', align: 'center', weight: '600' });
	},

	spinbox(P, w, h, p) {
		const { c, t } = P;
		if (t.mono) { P.text('< ' + num(p.value) + ' >', w / 2, h / 2, { align: 'center' }); return; }
		const b = h;
		P.box(0.5, 0.5, w - 1, h - 1, c.surface, c.border, 1);
		P.rr(0, 0, b, h, t.radius, c.surface2); P.rr(w - b, 0, b, h, t.radius, c.surface2);
		P.text('−', b / 2, h / 2, { size: 'large', align: 'center', color: c.primary });
		P.text('+', w - b / 2, h / 2, { size: 'large', align: 'center', color: c.primary });
		P.text(num(p.value), w / 2, h / 2, { align: 'center', weight: '600' });
	},

	rating(P, w, h, p) {
		const n = Math.max(1, num(p.stars, 5)), s = Math.min(h, w / n);
		for (let i = 0; i < n; i++) P.text('★', s * i + s / 2, h / 2, { px: s * 0.95, align: 'center', color: i < num(p.value, 0) ? P.c.warning : P.c.surface2 });
	},

	segmented(P, w, h, p) {
		const { c, t } = P, it = lines(p.items, 'A\nB'), n = it.length, sel = num(p.selected, 0), cw = w / n;
		if (t.mono) {
			it.forEach((s, i) => {
				if (i === sel) { P.x.fillStyle = c.text; P.x.fillRect(i * cw, 0, cw, h); }
				P.text(s, i * cw + cw / 2, h / 2, { align: 'center', color: i === sel ? c.bg : c.text, max: cw - 2 });
			});
			P.line(0, h - 0.5, w, h - 0.5, c.text, 1);
			return;
		}
		P.box(0, 0, w, h, c.surface2);
		it.forEach((s, i) => {
			if (i === sel) P.rr(i * cw + 2, 2, cw - 4, h - 4, t.radius - 2, c.primary);
			P.text(s, i * cw + cw / 2, h / 2, { size: 'small', align: 'center', color: i === sel ? c.on_primary : c.text, max: cw - 4 });
		});
	},

	stepper(P, w, h, p) {
		const { c, t } = P, n = Math.max(2, num(p.steps, 4)), cur = num(p.current, 0), r = Math.min(h / 2 - 1, t.mono ? 4 : 12);
		const gx = (w - 2 * r) / (n - 1);
		P.line(r, h / 2, w - r, h / 2, c.border, t.mono ? 1 : 2);
		P.line(r, h / 2, r + gx * Math.min(cur, n - 1), h / 2, c.primary, t.mono ? 1 : 2);
		for (let i = 0; i < n; i++) {
			const x = r + gx * i, done = i <= cur;
			P.circle(x, h / 2, r, done ? c.primary : c.surface, done ? null : c.border, 1);
			if (!t.mono) P.text(i + 1, x, h / 2, { size: 'small', align: 'center', color: done ? c.on_primary : c.muted });
		}
	},

	colorpicker(P, w, h, p) {
		const g = P.x, r = Math.min(w, h) / 2 - 2, cx = w / 2, cy = h / 2, th = r * 0.24;
		for (let i = 0; i < 72; i++) P.arc(cx, cy, r - th / 2, (i / 72) * TAU, ((i + 1.4) / 72) * TAU, 'hsl(' + i * 5 + ',85%,55%)', th);
		const a = (num(p.hue, 200) / 360) * TAU;
		P.circle(cx, cy, r * 0.45, 'hsl(' + num(p.hue, 200) + ',85%,55%)');
		P.circle(cx + Math.cos(a) * (r - th / 2), cy + Math.sin(a) * (r - th / 2), th * 0.55, null, '#ffffff', 2);
	},

	joystick(P, w, h) {
		const { c } = P, r = Math.min(w, h) / 2 - 1;
		P.circle(w / 2, h / 2, r, c.surface2, c.border, 1);
		P.circle(w / 2, h / 2, r * 0.38, c.primary);
	},

	spinner(P, w, h) {
		const th = Math.max(2, Math.min(w, h) / 9), r = Math.min(w, h) / 2 - th;
		P.arc(w / 2, h / 2, r, 0, TAU, P.c.surface2, th);
		P.arc(w / 2, h / 2, r, -Math.PI / 2, Math.PI * 0.3, P.c.primary, th);
	},

	level(P, w, h, p) {
		const { c, t } = P, n = Math.max(2, num(p.segments, 10)), v = num(p.value, 0), vert = h >= w;
		const L = vert ? h : w, s = L / n, gap = Math.max(1, s * 0.2);
		for (let i = 0; i < n; i++) {
			const on = i < v, col = t.mono ? c.text : i >= n * 0.85 ? c.danger : i >= n * 0.65 ? c.warning : c.success;
			const x = vert ? 0 : i * s, y = vert ? h - (i + 1) * s : 0;
			const bw = vert ? w : s - gap, bh = vert ? s - gap : h;
			on ? P.rr(x, y, bw, bh, 1, col) : P.rr(x + 0.5, y + 0.5, bw - 1, bh - 1, 1, t.mono ? null : c.surface2, t.mono ? c.text : null, 1);
		}
	},

	textarea(P, w, h, p) {
		const { c, t } = P;
		t.mono ? P.line(0, h - 0.5, w, h - 0.5, c.text, 1) : P.box(0.5, 0.5, w - 1, h - 1, c.surface, c.primary, t.border);
		const has = p.text != null && p.text !== '';
		const s = has ? (p.password ? '•'.repeat(String(p.text).length) : p.text) : p.placeholder || '';
		P.text(s, t.mono ? 0 : t.pad, t.mono ? h / 2 : p.one_line === false ? t.pad + t.font.normal / 2 : h / 2, { color: has ? c.text : c.muted, max: w - 2 * t.pad });
		if (!t.mono && has) { const tw = P.x.measureText(String(s)).width; P.line(t.pad + tw + 2, h * 0.25, t.pad + tw + 2, h * 0.75, c.primary, 2); }
	},

	keyboard(P, w, h, p) {
		/* zerolag-ui's own key maps (w_text.c); a number before a key is its width */
		const M = {
			abc: ['q w e r t y u i o p', 'a s d f g h j k l', '2⇧ z x c v b n m 2⌫', '21# , 5␣ . 2⏎'],
			ABC: ['Q W E R T Y U I O P', 'A S D F G H J K L', '2⇧ Z X C V B N M 2⌫', '21# , 5␣ . 2⏎'],
			symbols: ['1 2 3 4 5 6 7 8 9 0', '@ # $ % & * - + ( )', '2abc ! " \' : ; / ? 2⌫', '2abc , 5␣ . 2⏎'],
			number: ['1 2 3 ⌫', '4 5 6 -', '7 8 9 .', '20 ← ⏎'],
		};
		const rows = (M[p.mode] || M.abc).map((r) => r.split(' ').map((k) => (/^[25]./.test(k) ? { k: k.slice(1), n: +k[0] } : { k, n: 1 })));
		const { c, t } = P, rh = h / rows.length, g = 2;
		P.rr(0, 0, w, h, 0, c.surface2);
		rows.forEach((row, ri) => {
			const units = row.reduce((s, k) => s + k.n, 0), u = (w - g) / units;
			let x = g / 2;
			row.forEach(({ k, n }) => {
				const kx = x + g / 2, ky = ri * rh + g, kwid = u * n - g, kh = rh - g * 1.5;
				/* as zerolag-ui: in dark themes a key is a little lighter than the keyboard, with a thin outline */
				P.rr(kx, ky, kwid, kh, Math.min(4, t.radius), t.dark ? mix(c.surface2, c.text, 30) : c.surface, t.dark ? mix(c.surface2, c.text, 55) : c.border, 1);
				if (k === '␣') {                         /* space: open box sign under the middle */
					const sw = Math.max(10, Math.min(kwid / 3, 48)), sh = Math.max(4, kh / 5), lw = kh >= 30 ? 2 : 1;
					const sx = kx + (kwid - sw) / 2, sy = ky + (kh * 2) / 3;
					P.x.fillStyle = c.muted;
					P.x.fillRect(sx, sy - lw, sw, lw); P.x.fillRect(sx, sy - sh, lw, sh); P.x.fillRect(sx + sw - lw, sy - sh, lw, sh);
				} else P.text(k, kx + kwid / 2, ky + kh / 2, { size: 'small', align: 'center', max: kwid - 2 });
				x += u * n;
			});
		});
	},

	buttons(P, w, h, p) {
		const { c, t } = P, rows = String(p.map ?? '1\n2\n3').split('\n\n').map((r) => r.split('\n'));
		const rh = h / rows.length, g = t.mono ? 1 : t.gap / 2;
		rows.forEach((r, ri) => r.forEach((k, ki) => {
			const kw = w / r.length;
			t.mono ? P.rr(ki * kw + 0.5, ri * rh + 0.5, kw - 1, rh - 1, 0, null, c.text, 1) : t.dark ? P.box(ki * kw + g / 2, ri * rh + g / 2, kw - g, rh - g, mix(c.surface2, c.text, 30), mix(c.surface2, c.text, 55), 1) : P.box(ki * kw + g / 2, ri * rh + g / 2, kw - g, rh - g, c.surface2);
			P.text(k, ki * kw + kw / 2, ri * rh + rh / 2, { align: 'center', max: kw - 2 });
		}));
	},

	list(P, w, h, p) {
		const { c, t } = P, it = lines(p.items, 'Item'), rh = t.mono ? 10 : t.font.normal + 2 * t.pad;
		if (!t.mono) P.box(0, 0, w, h, c.surface);
		it.forEach((s, i) => {
			const y = i * rh;
			if (y > h) return;
			if (t.mono && i === 0) { P.x.fillStyle = c.text; P.x.fillRect(0, y, w - 3, rh); }
			P.text(s, t.mono ? 2 : t.pad, y + rh / 2, { color: t.mono && i === 0 ? c.bg : c.text, max: w - 2 * t.pad });
			if (!t.mono) { P.text('›', w - t.pad, y + rh / 2, { align: 'right', color: c.muted }); if (i < it.length - 1) P.line(t.pad, y + rh, w - t.pad, y + rh, c.border, 1); }
		});
		if (t.mono) { P.rr(w - 2, 0, 2, h, 0, null, c.text, 0.5); P.x.fillStyle = c.text; P.x.fillRect(w - 2, 0, 2, h / 3); }
	},

	dropdown(P, w, h, p) {
		const { c, t } = P, it = lines(p.items, 'A');
		P.box(0.5, 0.5, w - 1, h - 1, c.surface, c.border, t.border);
		P.text(it[Math.min(num(p.selected, 0), it.length - 1)] ?? '', t.pad, h / 2, { max: w - 2 * t.pad - 12 });
		P.text('▾', w - t.pad, h / 2, { align: 'right', color: c.muted });
	},

	roller(P, w, h, p) {
		const { c, t } = P, it = lines(p.items, 'A'), rows = Math.max(1, num(p.rows, 3)), rh = h / rows, sel = num(p.selected, 0);
		if (!t.mono) P.box(0, 0, w, h, c.surface);
		const mid = Math.floor(rows / 2);
		t.mono ? P.rr(0.5, mid * rh + 0.5, w - 1, rh - 1, 0, null, c.text, 1) : P.rr(2, mid * rh, w - 4, rh, t.radius / 2, c.surface2);
		for (let r = 0; r < rows; r++) {
			const i = sel - mid + r;
			if (i < 0 || i >= it.length) continue;
			P.text(it[i], w / 2, r * rh + rh / 2, { align: 'center', color: r === mid ? c.text : c.muted, weight: r === mid ? '600' : '400', max: w - 4 });
		}
	},

	accordion(P, w, h, p) {
		const { c, t } = P, hh = Math.min(h, t.font.normal + 2 * t.pad);
		P.box(0.5, 0.5, w - 1, h - 1, c.surface, c.border, 1);
		P.text(p.title ?? 'Details', t.pad, hh / 2, { weight: '600', max: w - 3 * t.pad });
		P.text(p.open ? '▴' : '▾', w - t.pad, hh / 2, { align: 'right', color: c.muted });
		if (p.open && h > hh + 4) { P.line(0, hh, w, hh, c.border, 1); P.text('Content', t.pad, hh + t.pad + t.font.small / 2, { size: 'small', color: c.muted }); }
	},

	tooltip(P, w, h, p) {
		const { c, t } = P, ah = Math.min(6, h / 4);
		P.box(0, 0, w, h - ah, c.text);
		P.poly([[w / 2 - ah, h - ah], [w / 2 + ah, h - ah], [w / 2, h]], null, 1, c.text);
		P.text(p.text ?? 'Help', w / 2, (h - ah) / 2, { size: 'small', align: 'center', color: c.bg, max: w - 4 });
	},

	tabview(P, w, h, p) {
		const { c, t } = P, tabs = lines(p.tabs, 'Tab'), th = Math.min(h, t.font.normal + 2 * t.pad), sel = num(p.selected, 0), tw = w / tabs.length;
		P.box(0, 0, w, h, c.surface);
		tabs.forEach((s, i) => P.text(s, i * tw + tw / 2, th / 2, { size: 'small', align: 'center', color: i === sel ? c.primary : c.muted, weight: i === sel ? '600' : '400', max: tw - 4 }));
		P.line(0, th, w, th, c.border, 1);
		P.rr(sel * tw + tw * 0.15, th - 3, tw * 0.7, 3, 1.5, c.primary);
	},

	tileview(P, w, h, p) {
		const { c } = P, n = Math.max(1, num(p.tiles, 3));
		P.box(0, 0, w, h, c.surface2);
		P.text('Tile 1 / ' + n, w / 2, h / 2, { align: 'center', color: c.muted });
		drawers.dots(P, w, h, { count: n, current: 0 }, Math.min(12, h / 6), true);
	},

	dots(P, w, h, p, size, bottom) {
		const { c } = P, n = Math.max(1, num(p.count, 4)), cur = num(p.current, 0), d = size || Math.min(h, 10), gap = d * 0.9;
		const total = n * d + (n - 1) * gap, x0 = (w - total) / 2, y = bottom ? h - d * 1.5 : h / 2;
		for (let i = 0; i < n; i++) i === cur ? P.circle(x0 + i * (d + gap) + d / 2, y, d / 2, c.primary) : P.circle(x0 + i * (d + gap) + d / 2, y, d / 2 - 0.5, P.t.mono ? null : c.surface2, P.t.mono ? c.text : null, 1);
	},

	statusbar(P, w, h, p) {
		const { c, t } = P;
		if (t.mono) {
			P.text(p.title || p.time || '', 0, h / 2);
			drawers.battery(P, w, h, { value: p.battery }, true);
			P.line(0, h - 0.5, w, h - 0.5, c.text, 1);
			return;
		}
		P.rr(0, 0, w, h, 0, c.surface);
		P.text(p.time ?? '12:45', t.pad, h / 2, { size: 'small', weight: '600' });
		const bw = h * 1.1, bx = w - t.pad - bw;
		P.rr(bx, h * 0.3, bw, h * 0.4, 2, null, c.text, 1);
		P.rr(bx + 1.5, h * 0.3 + 1.5, (bw - 3) * num(p.battery, 80) / 100, h * 0.4 - 3, 1, c.text);
		for (let i = 0; i < 4; i++) P.rr(bx - 8 - (4 - i) * 4, h * (0.7 - 0.1 * (i + 1)), 3, h * 0.1 * (i + 1), 0.5, i < num(p.wifi, 3) ? c.text : c.surface2);
	},

	menu(P, w, h, p) {
		const { c, t } = P, hh = t.font.title + t.pad;
		P.box(0, 0, w, h, c.surface);
		P.text('‹  ' + (p.title ?? 'Settings'), t.pad, hh / 2, { weight: '600', max: w - 2 * t.pad });
		P.line(0, hh, w, hh, c.border, 1);
		P.x.save(); P.x.translate(0, hh);
		drawers.list(P, w, h - hh, { items: p.items });
		P.x.restore();
	},

	window(P, w, h, p) {
		const { c, t } = P, hh = t.mono ? 10 : t.font.title + t.pad;
		if (t.mono) {
			P.rr(0.5, 0.5, w - 1, h - 1, 0, null, c.text, 1);
			P.x.fillStyle = c.text; P.x.fillRect(0, 0, w, hh);
			P.text((p.back ? '< ' : '') + (p.title ?? ''), 2, hh / 2, { color: c.bg, max: w - 4 });
			return;
		}
		P.box(0, 0, w, h, c.bg, c.border, 1);
		P.rr(0, 0, w, hh, t.radius, c.surface); P.rr(0, hh / 2, w, hh / 2, 0, c.surface);
		P.text((p.back ? '‹  ' : '') + (p.title ?? 'Window'), t.pad, hh / 2, { weight: '600', max: w - 2 * t.pad });
		P.line(0, hh, w, hh, c.border, 1);
	},

	msgbox(P, w, h, p) {
		const { c, t } = P, bt = lines(p.buttons, 'OK'), bh = t.mono ? 11 : t.font.normal + t.pad * 1.6;
		if (t.mono) {
			P.rr(0.5, 0.5, w - 1, h - 1, 0, c.bg, c.text, 1);
			P.text(p.title ?? '', w / 2, 6, { align: 'center', max: w - 4 });
			P.text(p.text ?? '', w / 2, h / 2, { align: 'center', max: w - 4 });
		} else {
			const g = P.x; g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 16; g.shadowOffsetY = 4;
			P.box(0, 0, w, h, c.surface); g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
			P.text(p.title ?? '', t.pad, t.pad + t.font.large / 2, { size: 'large', weight: '600', max: w - 2 * t.pad });
			P.text(p.text ?? '', t.pad, t.pad * 2 + t.font.large + t.font.small / 2, { size: 'small', color: c.muted, max: w - 2 * t.pad });
		}
		const bw = (w - t.pad * (bt.length + 1)) / bt.length;
		bt.forEach((s, i) => {
			const x = t.pad + i * (bw + t.pad), y = h - bh - (t.mono ? 2 : t.pad), last = i === bt.length - 1;
			if (t.mono) { if (last) { P.x.fillStyle = c.text; P.x.fillRect(x, y, bw, bh); } else P.rr(x + 0.5, y + 0.5, bw - 1, bh - 1, 0, null, c.text, 1); }
			else if (!last && t.dark) P.box(x, y, bw, bh, mix(c.surface2, c.text, 30), mix(c.surface2, c.text, 55), 1);
			else P.box(x, y, bw, bh, last ? c.primary : c.surface2);
			P.text(s, x + bw / 2, y + bh / 2, { size: 'small', align: 'center', color: last ? (t.mono ? c.bg : c.on_primary) : c.text, max: bw - 2 });
		});
	},

	toast(P, w, h, p) {
		const { c, t } = P;
		t.mono ? P.rr(0.5, 0.5, w - 1, h - 1, 0, c.bg, c.text, 1) : P.rr(0, 0, w, h, h / 2, c.text);
		P.text(p.text ?? 'Saved', w / 2, h / 2, { size: 'small', align: 'center', color: t.mono ? c.text : c.bg, max: w - 6 });
	},

	alert(P, w, h, p) {
		P.x.fillStyle = P.c.text; P.x.fillRect(0, 0, w, h);
		P.text('! ' + (p.text ?? 'ALERT'), w / 2, h / 2, { align: 'center', color: P.c.bg, max: w - 2 });
	},

	chart(P, w, h, p) {
		const { c, t } = P, n = Math.max(2, Math.min(num(p.points, 12), 64)), series = Math.max(1, Math.min(4, num(p.series, 1)));
		const pad = t.mono ? 1 : 4;
		t.mono ? P.rr(0.5, 0.5, w - 1, h - 1, 0, null, c.text, 1) : P.box(0, 0, w, h, c.surface);
		if (!t.mono) for (let i = 1; i < 4; i++) P.line(pad, (h * i) / 4, w - pad, (h * i) / 4, c.border, 0.5);
		const cols = [c.primary, c.success, c.warning, c.danger];
		for (let s = 0; s < series; s++) {
			const d = wave(n, s + 1), dx = (w - 2 * pad) / (n - (p.kind === 'bar' ? 0 : 1));
			if (p.kind === 'bar') {
				d.forEach((v, i) => P.rr(pad + i * dx + dx * 0.15 + (s * dx * 0.7) / series, h - pad - v * (h - 2 * pad), (dx * 0.7) / series, v * (h - 2 * pad), t.mono ? 0 : 2, cols[s]));
				continue;
			}
			const pts = d.map((v, i) => [pad + i * dx, h - pad - v * (h - 2 * pad)]);
			if (p.kind === 'area') { P.x.globalAlpha = 0.25; P.poly([[pad, h - pad], ...pts, [w - pad, h - pad]], null, 1, cols[s]); P.x.globalAlpha = 1; }
			P.poly(pts, cols[s], t.mono ? 1 : 2);
		}
	},

	sparkline(P, w, h, p) {
		const n = Math.max(2, num(p.points, 16)), d = wave(n, 2), dx = (w - 2) / (n - 1);
		P.poly(d.map((v, i) => [1 + i * dx, h - 1 - v * (h - 2)]), P.c.primary, P.t.mono ? 1 : 1.5);
	},

	pie(P, w, h, p) {
		const { c } = P, vals = lines(p.values, '1').map((v) => Math.max(0, num(v, 0))), sum = vals.reduce((a, b) => a + b, 0) || 1;
		const cols = [c.primary, c.success, c.warning, c.danger, c.muted], r = Math.min(w, h) / 2 - 1, cx = w / 2, cy = h / 2, g = P.x;
		let a = -Math.PI / 2;
		vals.forEach((v, i) => {
			const b = a + (v / sum) * TAU;
			g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, a, b); g.closePath(); g.fillStyle = cols[i % cols.length]; g.fill();
			a = b;
		});
		if (p.donut) P.circle(cx, cy, r * 0.55, c.bg);
	},

	heatmap(P, w, h, p) {
		const cols = Math.max(1, num(p.cols, 8)), rows = Math.max(1, num(p.rows, 5)), cw = w / cols, ch = h / rows;
		for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
			const v = 0.5 + 0.5 * Math.sin(x * 0.8 + y * 1.3) * Math.cos(y * 0.5 - x * 0.3);
			P.x.fillStyle = 'hsl(' + (240 - v * 240) + ',80%,55%)';
			P.x.fillRect(x * cw + 0.5, y * ch + 0.5, cw - 1, ch - 1);
		}
	},

	table(P, w, h, p) {
		const { c, t } = P, rows = Math.max(1, num(p.rows, 4)), cols = Math.max(1, num(p.cols, 3)), hd = lines(p.header, '');
		const rh = Math.min(h / (rows + 1), t.mono ? 10 : t.font.normal + t.pad * 1.4), cw = w / cols;
		t.mono ? P.rr(0.5, 0.5, w - 1, h - 1, 0, null, c.text, 1) : P.box(0, 0, w, h, c.surface, c.border, 1);
		if (t.mono) { P.x.fillStyle = c.text; P.x.fillRect(0, 0, w, rh); } else P.rr(0, 0, w, rh, 0, c.surface2);
		for (let ci = 0; ci < cols; ci++) {
			P.text(hd[ci] ?? 'Col ' + (ci + 1), ci * cw + 3, rh / 2, { size: 'small', weight: '600', color: t.mono ? c.bg : c.text, max: cw - 6 });
			for (let r = 0; r < rows; r++) if ((r + 1) * rh + rh / 2 < h) P.text(ci === 0 ? 'Row ' + (r + 1) : String((r + 1) * (ci + 3)), ci * cw + 3, (r + 1) * rh + rh / 2, { size: 'small', color: c.muted, max: cw - 6 });
		}
		for (let r = 1; r <= rows; r++) if (r * rh < h) P.line(0, r * rh, w, r * rh, c.border, 0.5);
	},

	calendar(P, w, h, p) {
		const { c, t } = P, y = num(p.year, 2026), m = num(p.month, 1), d = num(p.day, 1);
		const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
		const first = (new Date(y, m - 1, 1).getDay() + 6) % 7, days = new Date(y, m, 0).getDate();
		const hh = t.mono ? 8 : t.font.normal + t.pad, cw = w / 7, rh = (h - hh * 2) / 6;
		if (!t.mono) P.box(0, 0, w, h, c.surface);
		P.text(names[(m - 1 + 12) % 12] + ' ' + y, w / 2, hh / 2 + 1, { size: t.mono ? 'small' : 'normal', align: 'center', weight: '600' });
		if (!t.mono) 'MTWTFSS'.split('').forEach((s, i) => P.text(s, i * cw + cw / 2, hh * 1.5, { size: 'small', align: 'center', color: c.muted }));
		const top = t.mono ? hh : hh * 2;
		const rhh = t.mono ? (h - hh) / 6 : rh;
		for (let i = 1; i <= days; i++) {
			const k = first + i - 1, x = (k % 7) * cw, yy = top + Math.floor(k / 7) * rhh;
			if (i === d) t.mono ? (P.x.fillStyle = c.text, P.x.fillRect(x, yy, cw, rhh)) : P.circle(x + cw / 2, yy + rhh / 2, Math.min(cw, rhh) / 2 - 1, c.primary);
			P.text(i, x + cw / 2, yy + rhh / 2, { px: t.mono ? 5 : t.font.small, align: 'center', color: i === d ? (t.mono ? c.bg : c.on_primary) : c.text });
		}
	},

	gauge(P, w, h, p) {
		const { c, t } = P;
		if (t.mono) {
			const r = Math.min(w / 2, h) - 2, cx = w / 2, cy = h - 1;
			P.arc(cx, cy, r, Math.PI, TAU, c.text, 1);
			const a = Math.PI + Math.PI * frac(p);
			P.line(cx, cy, cx + Math.cos(a) * r * 0.85, cy + Math.sin(a) * r * 0.85, c.text, 1);
			return;
		}
		const th = Math.max(6, Math.min(w, h) / 12);
		const { cx, cy, r } = knobRing(P, w, h, p, Math.PI * 0.75, Math.PI * 1.5, th);
		const a = Math.PI * 0.75 + Math.PI * 1.5 * frac(p);
		P.line(cx, cy, cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8, c.danger, 2.5);
		P.circle(cx, cy, th * 0.6, c.text);
		P.text(Math.round(num(p.value)), cx, cy + r * 0.45, { size: 'large', align: 'center', weight: '600' });
		if (p.unit) P.text(p.unit, cx, cy + r * 0.72, { size: 'small', align: 'center', color: c.muted });
	},

	scale(P, w, h, p) {
		const { c } = P, lo = num(p.min, 0), hi = num(p.max, 100), maj = Math.max(1, num(p.major, 5)), mi = num(p.minor, 4), vert = !!p.vertical;
		const L = (vert ? h : w) - 16, n = maj * (mi + 1);
		for (let i = 0; i <= n; i++) {
			const big = i % (mi + 1) === 0, q = 8 + (L * i) / n, len = big ? 10 : 5;
			vert ? P.line(w - len, h - q, w, h - q, c.text, 1) : P.line(q, 0, q, len, c.text, 1);
			if (big) { const v = Math.round(lo + ((hi - lo) * i) / n); vert ? P.text(v, w - 14, h - q, { size: 'small', align: 'right', color: c.muted }) : P.text(v, q, 18, { size: 'small', align: 'center', color: c.muted, base: 'top' }); }
		}
	},

	clock(P, w, h, p) {
		const { c, t } = P, r = Math.min(w, h) / 2 - 1, cx = w / 2, cy = h / 2;
		P.circle(cx, cy, r, t.mono ? null : c.surface, t.mono ? c.text : c.border, t.mono ? 1 : 2);
		for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; P.line(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82, cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94, c.muted, i % 3 ? 1 : 2); }
		const hand = (v, n, len, col, lw) => { const a = (v / n) * TAU - Math.PI / 2; P.line(cx, cy, cx + Math.cos(a) * r * len, cy + Math.sin(a) * r * len, col, lw); };
		const H = num(p.h, 10), M = num(p.m, 10);
		hand((H % 12) + M / 60, 12, 0.5, c.text, t.mono ? 1 : 3);
		hand(M, 60, 0.75, c.text, t.mono ? 1 : 2);
		if (!t.mono) hand(num(p.s, 30), 60, 0.82, c.danger, 1);
		P.circle(cx, cy, t.mono ? 1 : 3, c.text);
	},

	digital_clock(P, w, h, p) { P.text(p.text ?? '12:45' + (p.seconds ? ':30' : ''), 0, h / 2, { px: 8 * num(p.scale, 1) }); },

	segment_display(P, w, h, p) {
		const { c, t } = P, s = String(p.text ?? '12:45'), dw = Math.min(h * 0.55, w / Math.max(1, s.replace(/[.:]/g, '').length + 0.4));
		const map = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', ' ': '' };
		if (!t.mono) P.box(0, 0, w, h, c.surface2);
		const th = Math.max(1.5, dw * 0.16), dh = h - th * 3, y0 = th * 1.5;
		let x = (w - [...s].reduce((a, ch) => a + (ch === ':' || ch === '.' ? th * 2.5 : dw + th * 1.2), 0)) / 2;
		const seg = (ch) => {
			const on = map[ch] ?? '', W = dw - th, H = dh / 2;
			const S = { a: [x + th / 2, y0, W, th], d: [x + th / 2, y0 + dh - th, W, th], g: [x + th / 2, y0 + H - th / 2, W, th],
				f: [x, y0 + th / 2, th, H - th / 2], b: [x + W, y0 + th / 2, th, H - th / 2], e: [x, y0 + H, th, H - th / 2], c: [x + W, y0 + H, th, H - th / 2] };
			for (const [k, r] of Object.entries(S)) { P.x.fillStyle = on.includes(k) ? c.primary : t.mono ? 'transparent' : c.surface; P.x.fillRect(...r); }
		};
		for (const ch of s) {
			if (ch === ':') { P.x.fillStyle = c.primary; P.x.fillRect(x + th * 0.6, y0 + dh * 0.28, th, th); P.x.fillRect(x + th * 0.6, y0 + dh * 0.68, th, th); x += th * 2.5; continue; }
			if (ch === '.') { P.x.fillStyle = c.primary; P.x.fillRect(x + th * 0.4, y0 + dh - th, th, th); x += th * 2.5; continue; }
			seg(ch); x += dw + th * 1.2;
		}
	},

	battery(P, w, h, p, right) {
		const { c, t } = P, v = num(p.value, 70), bw = right ? 14 : w - 3, bh = right ? 7 : h, x = right ? w - 16 : 0, y = right ? (h - 7) / 2 : 0;
		const col = t.mono ? c.text : v < 20 ? c.danger : v < 50 ? c.warning : c.success;
		P.rr(x + 0.5, y + 0.5, bw - 1, bh - 1, t.mono ? 0 : 3, null, c.text, 1);
		P.x.fillStyle = c.text; P.x.fillRect(x + bw, y + bh * 0.3, 2, bh * 0.4);
		P.rr(x + 2, y + 2, (bw - 4) * v / 100, bh - 4, t.mono ? 0 : 1.5, col);
		if (p.charging) P.text('⚡', x + bw / 2, y + bh / 2, { size: 'small', align: 'center', color: c.text });
	},

	signal(P, w, h, p) {
		const { c } = P, b = num(p.bars, 3), bw = w / 4;
		for (let i = 0; i < 4; i++) { const bh = (h * (i + 1)) / 4; P.rr(i * bw + 0.5, h - bh, bw - 1.5, bh, P.t.mono ? 0 : 1, i < b ? c.text : P.t.mono ? null : c.surface2, i < b ? null : P.t.mono ? c.text : null, 0.5); }
	},

	thermometer(P, w, h, p) {
		const { c, t } = P, bw = Math.min(w * 0.4, 14), br = Math.min(w / 2 - 1, bw), cx = w / 2, f = frac(p), tube = h - br * 2 - 2;
		const hot = t.mono ? c.text : c.danger;
		P.rr(cx - bw / 2, 1, bw, tube + br, bw / 2, t.mono ? null : c.surface2, t.mono ? c.text : null, 1);
		P.rr(cx - bw / 2 + 2, 1 + tube * (1 - f) + 2, bw - 4, tube * f + br, (bw - 4) / 2, hot);
		P.circle(cx, h - br - 1, br, hot);
	},

	compass(P, w, h, p) {
		const { c, t } = P, r = Math.min(w, h) / 2 - 1, cx = w / 2, cy = h / 2, a = (num(p.heading, 0) / 180) * Math.PI;
		P.circle(cx, cy, r, t.mono ? null : c.surface, t.mono ? c.text : c.border, t.mono ? 1 : 2);
		if (!t.mono) ['N', 'E', 'S', 'W'].forEach((s, i) => { const b = (i / 4) * TAU - Math.PI / 2; P.text(s, cx + Math.cos(b) * r * 0.75, cy + Math.sin(b) * r * 0.75, { size: 'small', align: 'center', color: i ? c.muted : c.danger, weight: '600' }); });
		const tip = (k, col) => { const b = a - Math.PI / 2 + (k ? Math.PI : 0); P.poly([[cx + Math.cos(b) * r * 0.55, cy + Math.sin(b) * r * 0.55], [cx + Math.cos(b + Math.PI / 2) * r * 0.1, cy + Math.sin(b + Math.PI / 2) * r * 0.1], [cx + Math.cos(b - Math.PI / 2) * r * 0.1, cy + Math.sin(b - Math.PI / 2) * r * 0.1]], null, 1, col); };
		tip(0, t.mono ? c.text : c.danger); if (!t.mono) tip(1, c.muted);
	},

	canvas(P, w, h) {
		const { c } = P, s = 8;
		for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) { P.x.fillStyle = ((x + y) / s) % 2 ? c.surface2 : c.surface; P.x.fillRect(x, y, s, s); }
		P.rr(0.5, 0.5, w - 1, h - 1, 0, null, c.border, 1);
	},

	marquee(P, w, h, p) { P.text(plain(p.text), 0, h / 2, { size: p.size }); },
	appbar(P, w, h, p) {
		const n = lines(p.actions).filter(Boolean).length;
		P.rr(0, 0, w, h, 0, P.c.surface); P.line(0, h - 0.5, w, h - 0.5, P.c.border);
		if (p.icon) dot(P, h / 2, h / 2, h / 6);
		P.text(plain(p.title), p.icon ? h : P.t.pad, h / 2, { size: 'large', max: w - h * (n + 1) });
		for (let i = 0; i < n; i++) dot(P, w - h * (i + 0.5), h / 2, h / 6, P.c.text);
	},
	bottomnav(P, w, h, p) {
		const it = lines(p.items).slice(0, 5), cw = w / it.length;
		P.rr(0, 0, w, h, 0, P.c.surface); P.line(0, 0.5, w, 0.5, P.c.border);
		it.forEach((s, i) => {
			const col = i === num(p.value) ? P.c.primary : P.c.muted;
			dot(P, cw * (i + 0.5), h * 0.35, h / 8, col);
			P.text(plain(s).replace(/^● */, ''), cw * (i + 0.5), h * 0.78, { size: 'small', align: 'center', color: col, max: cw });
		});
	},
	settings_row(P, w, h, p) {
		const x = p.icon ? h * 0.8 : P.t.pad;
		if (p.icon) dot(P, h * 0.4, h / 2, h / 7);
		P.text(plain(p.title), x, p.detail ? h * 0.33 : h / 2);
		if (p.detail) P.text(plain(p.detail), x, h * 0.72, { size: 'small', color: P.c.muted });
		if (p.right === 'value') P.text(plain(p.text) + ' ›', w - P.t.pad, h / 2, { align: 'right', color: P.c.muted });
		if ((p.right ?? 'switch') === 'switch') { P.x.save(); P.x.translate(w - P.t.pad - 40, h / 2 - 11); drawers.switch(P, 40, 22, p); P.x.restore(); }
	},
	tile(P, w, h, p) {
		const on = p.checked, fg = P.t.mono ? (on ? P.c.bg : P.c.text) : on ? P.c.on_primary : P.c.text;
		P.box(0.5, 0.5, w - 1, h - 1, on ? P.c.primary : P.t.mono ? null : P.c.surface2, P.t.mono ? P.c.text : null);
		if (P.t.mono) { dot(P, w / 2, h * 0.35, 6, fg); P.text(p.text, w / 2, h - 7, { align: 'center', color: fg }); return; }
		dot(P, P.t.pad + 8, h / 2, 7, fg);
		P.text(plain(p.title), P.t.pad + 24, p.detail ? h * 0.35 : h / 2, { color: fg });
		if (p.detail) P.text(plain(p.detail), P.t.pad + 24, h * 0.7, { size: 'small', color: fg });
	},
	shade(P, w, h, p) {
		if (!p.open) return;
		const c = P.c, pad = P.t.pad, ti = lines(p.tiles).filter(Boolean);
		P.rr(0, 0, w, h, 0, c.bg);
		ti.forEach((s, i) => { const [t, on] = s.split('|'), bw = (w - pad * 3) / 2, x = pad + (i % 2) * (bw + pad), y = pad + Math.floor(i / 2) * 44; P.box(x, y, bw, 38, on === 'on' ? c.primary : c.surface2); P.text(plain(t), x + 8, y + 19, { color: on === 'on' ? c.on_primary : c.text }); });
		let y = pad * 2 + Math.ceil(ti.length / 2) * 44;
		for (const s of lines(p.notes).filter(Boolean)) { const [t, m, z] = s.split('|'); P.box(pad, y, w - 2 * pad, 50, c.surface); P.text(plain(t), pad * 2, y + 15); P.text(plain(m), pad * 2, y + 36, { size: 'small', color: c.muted, max: w - 5 * pad }); P.text(z || '', w - 2 * pad, y + 15, { size: 'small', align: 'right', color: c.muted }); y += 56; }
	},
	pin(P, w, h, p) {
		const n = Math.max(1, num(p.digits, 4));
		if (P.t.mono) { for (let i = 0; i < n; i++) P.rr(i * 14 + 1.5, 1.5, 11, h - 3, 0, null, P.c.text); return; }
		for (let i = 0; i < n; i++) P.circle(w / 2 + (i - (n - 1) / 2) * 18, h * 0.08, 5, null, P.c.muted, 2);
		['1', '2', '3', '4', '5', '6', '7', '8', '9', p.ok === false ? '' : '✓', '0', '⌫'].forEach((k, i) => { if (!k) return; const x = (i % 3) * w / 3, y = h * 0.17 + Math.floor(i / 3) * h * 0.2; P.box(x + 3, y + 3, w / 3 - 6, h * 0.2 - 6, P.c.surface2); P.text(k, x + w / 6, y + h * 0.1, { align: 'center', size: 'large' }); });
	},
	swipe(P, w, h, p) { P.rr(0, 0, w, h, h / 2, P.c.surface2); P.text(plain(p.text), w / 2 + h / 3, h / 2, { align: 'center', color: P.c.muted, max: w - h }); P.circle(h / 2, h / 2, h / 2 - 3, P.c.primary); },
	tank(P, w, h, p) {
		const f = frac(p), v = num(p.value), warn = p.limits && (v < num(p.low) || v > num(p.high)), ink = P.t.mono ? P.c.text : warn ? P.c.warning : P.c.primary;
		P.rr(1, 1, w - 2, h - 2, P.t.mono ? 0 : 8, P.t.mono ? null : P.c.surface2, P.t.mono ? P.c.text : P.c.border, P.t.mono ? 1 : 2);
		P.rr(3, 3 + (h - 6) * (1 - f), w - 6, (h - 6) * f, P.t.mono ? 0 : 5, ink);
		P.text(P.t.mono ? Math.round(f * 100) + '%' : v + ' ' + (p.unit || ''), w / 2, h / 2, { align: 'center', color: P.t.mono && f > 0.5 ? P.c.bg : P.c.text });
	},
	alarms(P, w, h, p) {
		P.box(0.5, 0.5, w - 1, h - 1, P.c.surface, P.c.border);
		lines(p.items).filter(Boolean).reverse().forEach((s, i) => { const [k, t, z] = s.split('|'), y = 18 + i * 30; P.circle(14, y, 5, { error: P.c.danger, warning: P.c.warning }[k] || P.c.primary); P.text(plain(t), 28, y, { max: w - 80 }); P.text(z || '', w - 8, y, { size: 'small', align: 'right', color: P.c.muted }); });
	},
	log(P, w, h, p) {
		const lh = P.t.mono ? 8 : P.t.font.small + 4, n = Math.floor(h / lh);
		if (!P.t.mono) P.box(0.5, 0.5, w - 1, h - 1, P.c.surface, P.c.border);
		lines(p.text).filter(Boolean).slice(-n).forEach((s, i) => { const m = /^(normal|dim|ok|warn|error)\|(.*)$/.exec(s); P.text(plain(m ? m[2] : s), P.t.mono ? 0 : 6, (i + 0.5) * lh + (P.t.mono ? 0 : 3), { size: 'small', max: w - 8, color: { dim: P.c.muted, ok: P.c.success, warn: P.c.warning, error: P.c.danger }[m?.[1]] || P.c.text }); });
	},
	scope(P, w, h, p) {
		P.box(0.5, 0.5, w - 1, h - 1, P.c.surface, P.c.border);
		for (let i = 1; i < 5; i++) P.line(4, (h * i) / 5, w - 4, (h * i) / 5, P.c.border);
		lines(p.traces).filter(Boolean).slice(0, 4).forEach((s, i) => { const col = [P.c.primary, P.c.success, P.c.warning, P.c.danger][i]; P.poly(wave(40, 1 + i * 0.4).map((v, k) => [6 + (k * (w - 12)) / 39, h * (0.95 - v * 0.8)]), col, 2); P.text(plain(s), 8 + i * 50, 10, { size: 'small', color: col }); });
	},
	imgbutton(P, w, h, p) { drawers.image(P, w, h, p); },
	arctext(P, w, h, p) { P.text(plain(p.text), w / 2, num(p.mid, 270) > 180 ? 10 : h - 10, { align: 'center' }); },
	qrcode(P, w, h, p) {
		const s = Math.min(w, h) / 33, x0 = (w - 25 * s) / 2, y0 = (h - 25 * s) / 2, B = (x, y, n, c) => P.rr(x0 + x * s, y0 + y * s, n * s, n * s, 0, c);
		P.rr(0, 0, w, h, 0, '#ffffff');
		for (const [x, y] of [[0, 0], [18, 0], [0, 18]]) { B(x, y, 7, '#000000'); B(x + 1, y + 1, 5, '#ffffff'); B(x + 2, y + 2, 3, '#000000'); }
		let r = [...String(p.text)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
		for (let y = 0; y < 25; y++) for (let x = 0; x < 25; x++) { r = (r * 1103515245 + 12345) >>> 0; if ((x < 8 && (y < 8 || y > 16)) || (x > 16 && y < 8)) continue; if (r >>> 16 & 1) B(x, y, 1, '#000000'); }
	},
	barcode(P, w, h, p) {
		P.rr(0, 0, w, h, 0, '#ffffff');
		let r = 7; for (let x = 10; x < w - 10; x += 2) { r = (r * 1103515245 + 12345) >>> 0; if (r >>> 16 & 1) P.rr(x, 4, 2, h - (p.show_text === false ? 8 : 22), 0, '#000000'); }
		if (p.show_text !== false) P.text(p.text, w / 2, h - 9, { align: 'center', size: 'small', color: '#000000' });
	},
	drive(P, w, h, p) {
		P.box(0.5, 0.5, w - 1, h - 1, P.c.surface, P.c.border);
		P.text(plain(p.name), 10, 16); P.text('No data', w - 10, 16, { align: 'right', color: P.c.muted });
		P.text('-- ' + (p.unit || ''), w / 2, h * 0.38, { align: 'center', size: 'title' });
		['Start', 'Stop', 'Reset'].forEach((s, i) => { P.box(8 + (i * (w - 16)) / 3 + 2, h - 40, (w - 16) / 3 - 4, 32, [P.c.success, P.c.danger, P.c.surface2][i]); P.text(s, 8 + ((i + 0.5) * (w - 16)) / 3, h - 24, { align: 'center', color: i < 2 ? P.c.on_primary : P.c.text }); });
	},

	/* lite only */
	iconbar(P, w, h, p) {
		const n = lines(p.icons).slice(0, 10).length;
		for (let i = 0; i < n; i++) { const on = i === num(p.selected); if (on) P.rr((w * i) / n, 0, w / n, h, 0, P.c.text); P.rr((w * (i + 0.5)) / n - 3, h / 2 - 3, 6, 6, 0, on ? P.c.bg : P.c.text); }
	},
	number(P, w, h, p) {
		P.text(p.text ?? 'Value', 0, h / 2, { max: w * 0.6 });
		P.text(num(p.value) + (p.unit ? ' ' + p.unit : ''), w, h / 2, { align: 'right' });
		for (let x = P.x.measureText(String(p.text ?? 'Value')).width + 2; x < w * 0.55; x += 2) P.x.fillRect(x, h / 2 + 3, 1, 1);
	},
	bignum(P, w, h, p) {
		if (P.t.mono) return P.text(num(p.value, 0), w / 2, h / 2, { px: 8 * num(p.scale, 3), align: 'center' });
		P.text(num(p.value, 0) + ' ' + (p.unit ?? ''), 0, h / 2, { px: Math.min(h, p.size === '64 px' ? 64 : P.t.font[p.size] || P.t.font.huge) });
	},
	progress_text(P, w, h, p) {
		const v = num(p.value, 0), n = 8, k = Math.round((v / 100) * n);
		P.text('[' + '='.repeat(k) + ' '.repeat(n - k) + '] ' + v + '%', 0, h / 2, { max: w });
	},
	scrollbar(P, w, h, p) {
		if (!P.t.mono) {
			const v = p.vertical !== false, L = v ? h : w, tot = Math.max(1, num(p.total, 100)), a = (L * num(p.value)) / tot, k = (L * num(p.visible, 30)) / tot;
			P.rr(0, 0, w, h, 6, P.c.surface2);
			return v ? P.rr(1, a, w - 2, k, 6, P.c.muted) : P.rr(a, 1, k, h - 2, 6, P.c.muted);
		}
		P.rr(0.5, 0.5, w - 1, h - 1, 0, null, P.c.text, 1);
		P.x.fillStyle = P.c.text; P.x.fillRect(0, (h * 0.7 * num(p.value, 0)) / 100, w, h * 0.3);
	},
};

export function drawUnknown(P, w, h, type) {
	const g = P.x;
	g.setLineDash([4, 3]);
	P.rr(0.5, 0.5, w - 1, h - 1, 0, null, P.c.danger, 1);
	g.setLineDash([]);
	P.text('? ' + type, w / 2, h / 2, { size: 'small', align: 'center', color: P.c.danger, max: w - 4 });
}
