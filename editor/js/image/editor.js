/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The image editor: a full-window editor for pictures and for icons drawn
 * pixel by pixel. All work is done by ops.js and formats.js on this device.
 * Pictures never change in place: every step makes new ones, so undo only
 * keeps references. A slider shows a quick preview first; the change is made
 * at full size when you press Apply or go on with something else. */

import * as O from './ops.js';
import * as F from './formats.js';
import { openFile, openPdf, drawSvg, toCanvas, fromCanvas, browserFile, ACCEPT } from './open.js';
import { packImage, imageFrames, findImage } from './store.js';
import { icon } from '../ui/icons.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; if (tag === 'button') e.type = 'button'; return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const size = (n) => (n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
const fileName = (s) => String(s || 'picture').trim().replace(/[^\p{L}\p{N}_\- .]+/gu, '').replace(/\s+/g, '-') || 'picture';
export function download(data, name, type = 'application/octet-stream') { const a = el('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }

const TOOLS = [['size', 'Size', 'resize'], ['crop', 'Crop', 'crop'], ['turn', 'Turn', 'rotate'], ['colour', 'Colour', 'sliders'], ['effects', 'Effects', 'wand'], ['draw', 'Draw', 'pen'], ['select', 'Select', 'select'], ['save', 'Save', 'save']];
const PENS = [['pen', 'Pen', 'pen'], ['eraser', 'Eraser', 'eraser'], ['line', 'Line', 'line'], ['rect', 'Box', 'box'], ['oval', 'Circle', 'oval'], ['fill', 'Fill', 'bucket'], ['cut', 'Clear a colour', 'wand'], ['pick', 'Pick colour', 'dropper'], ['text', 'Text', 'text']];
const RATIOS = { Free: 0, '1:1': 1, '4:3': 4 / 3, '3:4': 3 / 4, '16:9': 16 / 9, '9:16': 9 / 16 };
const ICON_MAX = 256;
let clip = null;   /* copied picture, kept between two pictures */

export class ImageEditor {
	constructor(app) { this.app = app; this.pen = { tool: 'pen', colour: '#ffffff', size: 1, solid: false, mirror: 'off', smooth: false }; this.out = {}; }

	get frame() { return this.frames[this.cur].img; }

	/* doc: { name, frames, svg?, id? (picture of the design), icon?: true (Icon Maker) } */
	open(doc) {
		if (this.root) this.close(true);
		Object.assign(this, { name: doc.name || 'picture', frames: doc.frames, svg: doc.svg || null, id: doc.id || null, isIcon: !!doc.icon, cur: 0, hist: [], redos: [], draft: null, sel: null, float: null, play: 0, dirty: !!doc.dirty, tool: null, own: false, eff: null, adj: {}, rot: {}, view: null, onDone: doc.onDone });
		this.out.what = doc.icon ? 'icon' : 'design'; if (doc.icon) this.out.designFmt = null;
		this.pen.smooth = !doc.icon && Math.max(this.frame.w, this.frame.h) > 96;
		if (doc.icon) Object.assign(this.pen, { tool: 'pen', size: 1, colour: '#ffffff' });
		this.build();
		this.setTool(doc.tool || (doc.icon ? 'draw' : 'size'));
		this.fit();
	}
	close(force) {
		if (!this.root) return true;
		if (!force && this.dirty && !confirm('Close without saving this picture?')) return false;
		clearInterval(this.play); this.ro.disconnect();
		removeEventListener('keydown', this.onkey, true); removeEventListener('paste', this.onpaste, true);
		this.root.remove(); this.root = null; this.frames = []; this.hist = []; this.redos = [];
		return true;
	}

	build() {
		const r = this.root = el('div', 'ied');
		r.setAttribute('role', 'dialog'); r.setAttribute('aria-label', this.isIcon ? 'Icon Maker' : 'Image editor');
		r.innerHTML = `<header class="ied-top"><button class="tb" type="button" data-a="close" title="Close">${icon('close')}</button><input class="design-name" aria-label="Picture name" spellcheck="false" value="${esc(this.name)}"><span class="ied-info"></span><span class="grow"></span>
			<button class="tb" type="button" data-a="undo" title="Undo (Ctrl Z)">${icon('undo')}</button><button class="tb" type="button" data-a="redo" title="Redo (Ctrl Shift Z)">${icon('redo')}</button><button class="tb primary" type="button" data-a="done"></button></header>
			<div class="ied-work"><nav class="ied-tools" role="tablist">${TOOLS.map(([k, t, i]) => `<button type="button" role="tab" data-t="${k}">${icon(i)}<span>${t}</span></button>`).join('')}</nav>
			<div class="ied-stage"><canvas></canvas><div class="ied-zoom"><button type="button" data-a="out" title="Smaller">${icon('minus')}</button><span></span><button type="button" data-a="in" title="Bigger">${icon('plus')}</button><button type="button" data-a="fit" title="Fit">${icon('fit')}</button></div><div class="ied-frames" hidden></div></div>
			<div class="ied-panel"></div></div>`;
		document.body.append(r);
		this.cv = r.querySelector('canvas'); this.panel = r.querySelector('.ied-panel'); this.stage = r.querySelector('.ied-stage');
		r.querySelector('.design-name').oninput = (e) => { this.name = e.target.value; };
		for (const b of r.querySelectorAll('[data-t]')) b.onclick = () => this.setTool(b.dataset.t);
		const act = { close: () => this.close(), undo: () => this.undo(), redo: () => this.redo(), done: () => this.done(), out: () => this.zoomBy(1 / 1.4), in: () => this.zoomBy(1.4), fit: () => this.fit() };
		for (const b of r.querySelectorAll('[data-a]')) b.onclick = act[b.dataset.a];
		r.querySelector('[data-a=done]').textContent = this.isIcon ? 'Save icon' : this.id ? 'Update' : 'Use in design';
		this.pointer();
		this.ro = new ResizeObserver(() => { this.sized = false; if (!this.moved) this.fit(); else this.draw(); });
		this.ro.observe(this.stage);
		this.onkey = (e) => this.key(e); this.onpaste = (e) => this.pasteEvent(e);
		addEventListener('keydown', this.onkey, true); addEventListener('paste', this.onpaste, true);
		r.ondragover = (e) => { e.preventDefault(); e.stopPropagation(); };
		r.ondrop = (e) => { e.preventDefault(); e.stopPropagation(); const f = e.dataTransfer.files[0]; if (f) this.place(f); };
		this.info(); this.frameBar();
	}
	info() {
		const m = this.frame;
		this.root.querySelector('.ied-info').textContent = `${m.w} × ${m.h}`;
		this.root.querySelector('[data-a=undo]').disabled = !this.hist.length && !this.draft;
		this.root.querySelector('[data-a=redo]').disabled = !this.redos.length;
	}

	/* --------------------------------------------------------- history */

	push() {
		this.hist.push({ frames: this.frames, cur: this.cur, svg: this.svg });
		let bytes = 0;
		for (let i = this.hist.length - 1; i >= 0; i--) { bytes += this.hist[i].frames.reduce((a, f) => a + f.img.d.length, 0); if (bytes > 3e8 || this.hist.length - i > 60) { this.hist.splice(0, i); break; } }
		this.redos = []; this.dirty = true; this.view = null;
	}
	/* fn(image) on every frame (or only on the one shown) */
	apply(fn, { all = true, keepSvg = false } = {}) {
		this.drop();
		try {
			const next = this.frames.map((f, i) => (all || i === this.cur ? { ...f, img: fn(f.img) } : f)), same = next[this.cur].img.w === this.frame.w && next[this.cur].img.h === this.frame.h;
			this.push(); this.frames = next;
			if (!keepSvg) this.svg = null;
			if (same) this.draw(); else this.fit();
		} catch (e) { this.app.toast('That did not work: ' + e.message, true); }
		this.info(); this.frameBar();
	}
	/* makes a preview (sliders) real */
	settle() { const d = this.draft; if (!d) return; this.draft = null; this.apply(d.full); }
	undo() { if (this.draft) { this.draft = null; this.adj = {}; this.rot = {}; this.setTool(this.tool); return this.draw(); } if (this.float) { this.float = null; return this.draw(); } const h = this.hist.pop(); if (h) { this.redos.push({ frames: this.frames, cur: this.cur, svg: this.svg }); this.back(h); } }
	redo() { const h = this.redos.pop(); if (h) { this.hist.push({ frames: this.frames, cur: this.cur, svg: this.svg }); this.back(h); } }
	back(h) { const s = this.frame; Object.assign(this, h); this.cur = Math.min(this.cur, this.frames.length - 1); this.view = null; this.sel = null; if (s.w !== this.frame.w || s.h !== this.frame.h) this.fit(); this.info(); this.frameBar(); this.setTool(this.tool, true); this.draw(); }

	/* quick preview of fn(image, k) on a small copy (k = its scale) */
	preview(make) {
		const m = this.frame, k = Math.min(1, 700 / Math.max(m.w, m.h));
		if (this.small?.of !== m) this.small = { of: m, img: k < 1 ? O.resize(m, m.w * k, m.h * k, 'soft') : m, k };
		this.draft = { img: make(this.small.img, this.small.k), full: (x) => make(x, 1), k: this.small.k };
		this.view = null; this.info();
		cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(() => this.root && this.draw());
	}

	/* ---------------------------------------------------------- canvas */

	fit() { const b = this.stage.getBoundingClientRect(), m = this.draftSize(); if (!b.width) return; const z = Math.min((b.width - 40) / m.w, (b.height - 70) / m.h); this.z = z > 1 ? Math.max(1, Math.min(48, Math.floor(z))) : z; this.moved = false; this.px = (b.width - m.w * this.z) / 2; this.py = (b.height - 26 - m.h * this.z) / 2; this.draw(); }
	draftSize() { const d = this.draft; return d ? { w: d.img.w / d.k, h: d.img.h / d.k } : this.frame; }
	zoomBy(f, x, y) { const b = this.stage.getBoundingClientRect(); x ??= b.width / 2; y ??= b.height / 2; const z = clamp(this.z * f, 0.02, 80); this.px = x - ((x - this.px) * z) / this.z; this.py = y - ((y - this.py) * z) / this.z; this.z = z; this.moved = true; this.draw(); }
	draw() {
		if (!this.root) return;
		const c = this.cv, b = this.stage.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), g = c.getContext('2d');
		if (!this.sized) { c.width = Math.max(1, b.width * dpr); c.height = Math.max(1, b.height * dpr); this.sized = true; }
		const d = this.draft, src = this.view || (d ? d.img : this.frame), m = this.draftSize(), z = this.z, w = m.w * z, h = m.h * z;
		if (this.shown !== src) { this.pic = toCanvas(src, this.pic); this.shown = src; }
		g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, b.width, b.height);
		const x = Math.round(this.px), y = Math.round(this.py);
		this.check ||= (() => { const t = el('canvas'); t.width = t.height = 16; const q = t.getContext('2d'); q.fillStyle = '#8a93a5'; q.fillRect(0, 0, 16, 16); q.fillStyle = '#6f7889'; q.fillRect(0, 0, 8, 8); q.fillRect(8, 8, 8, 8); return g.createPattern(t, 'repeat'); })();
		const q = z >= 6 ? z / 8 : 1;   /* one square = one pixel, when they are big */
		g.save(); g.translate(x, y); g.scale(q, q); g.fillStyle = this.check; g.fillRect(0, 0, w / q, h / q); g.restore();
		g.imageSmoothingEnabled = z < 1; g.imageSmoothingQuality = 'high';
		g.drawImage(this.pic, x, y, w, h);
		if (this.float) { const f = this.float; f.cv ||= toCanvas(f.img); g.drawImage(f.cv, x + f.x * z, y + f.y * z, f.w * z, f.h * z); }
		if (this.stroke?.shape) { g.save(); g.translate(x, y); g.scale(z, z); this.paintShape(g, this.stroke); g.restore(); }
		if (z >= 7) { g.strokeStyle = 'rgba(120,135,165,.45)'; g.lineWidth = 1; g.beginPath(); for (let i = 0; i <= m.w; i++) { g.moveTo(x + i * z + 0.5, y); g.lineTo(x + i * z + 0.5, y + h); } for (let j = 0; j <= m.h; j++) { g.moveTo(x, y + j * z + 0.5); g.lineTo(x + w, y + j * z + 0.5); } g.stroke(); if (m.w % 8 === 0 && m.h % 8 === 0) { g.strokeStyle = 'rgba(91,147,255,.75)'; g.beginPath(); for (let i = 0; i <= m.w; i += 8) { g.moveTo(x + i * z + 0.5, y); g.lineTo(x + i * z + 0.5, y + h); } for (let j = 0; j <= m.h; j += 8) { g.moveTo(x, y + j * z + 0.5); g.lineTo(x + w, y + j * z + 0.5); } g.stroke(); } }
		if (this.tool === 'draw' && this.pen.mirror !== 'off') { g.strokeStyle = '#f59e0b'; g.setLineDash([5, 4]); g.beginPath(); if (this.pen.mirror !== 'up / down') { g.moveTo(x + w / 2, y); g.lineTo(x + w / 2, y + h); } if (this.pen.mirror !== 'left / right') { g.moveTo(x, y + h / 2); g.lineTo(x + w, y + h / 2); } g.stroke(); g.setLineDash([]); }
		const s = this.float || (['crop', 'select'].includes(this.tool) && this.sel);
		if (s) {
			const [X, Y, W, H] = [x + s.x * z, y + s.y * z, s.w * z, s.h * z];
			if (this.tool === 'crop' && !this.float) { g.fillStyle = 'rgba(8,12,20,.6)'; g.beginPath(); g.rect(x, y, w, h); g.rect(X, Y + H, W, -H); g.fill('evenodd'); g.strokeStyle = 'rgba(255,255,255,.35)'; g.beginPath(); for (const t of [1 / 3, 2 / 3]) { g.moveTo(X + W * t, Y); g.lineTo(X + W * t, Y + H); g.moveTo(X, Y + H * t); g.lineTo(X + W, Y + H * t); } g.stroke(); }
			g.lineWidth = 1.5; g.strokeStyle = '#0b1220'; g.strokeRect(X, Y, W, H); g.setLineDash([5, 4]); g.strokeStyle = '#fff'; g.strokeRect(X, Y, W, H); g.setLineDash([]);
			for (const [hx, hy] of this.handles(s)) { g.beginPath(); g.arc(x + hx * z, y + hy * z, 7, 0, 7); g.fillStyle = '#2f6fe4'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
		}
		this.root.querySelector('.ied-zoom span').textContent = Math.round(z * 100) + '%';
	}
	handles(s) { return [[s.x, s.y], [s.x + s.w, s.y], [s.x + s.w, s.y + s.h], [s.x, s.y + s.h]]; }

	/* --------------------------------------------------------- pointer */

	pointer() {
		const c = this.cv, pts = new Map(); let g = null;
		const at = (e) => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }, im = ([x, y]) => [(x - this.px) / this.z, (y - this.py) / this.z];
		c.onpointerdown = (e) => {
			c.setPointerCapture(e.pointerId); pts.set(e.pointerId, at(e));
			if (pts.size === 2) { if (g?.kind === 'pen') this.cancelStroke(); const [a, b] = [...pts.values()]; g = { kind: 'pinch', d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: this.z, c: im([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]) }; return; }
			if (pts.size > 2) return;
			const p = at(e), q = im(p), s = this.float || this.sel;
			if (e.button === 1 || (this.space && e.button === 0)) { g = { kind: 'pan', p, x: this.px, y: this.py }; return; }
			if (this.float || this.tool === 'crop' || this.tool === 'select') {
				if (s) { const i = this.handles(s).findIndex(([x, y]) => Math.hypot(this.px + x * this.z - p[0], this.py + y * this.z - p[1]) < (e.pointerType === 'touch' ? 26 : 13)); if (i >= 0) { g = { kind: 'corner', i, s: { ...s }, q }; return; } if (q[0] >= s.x && q[1] >= s.y && q[0] <= s.x + s.w && q[1] <= s.y + s.h) { g = { kind: 'move', s: { ...s }, q }; return; } }
				if (this.float) { this.drop(); return; }
				g = { kind: 'new', q: [clamp(Math.floor(q[0]), 0, this.frame.w), clamp(Math.floor(q[1]), 0, this.frame.h)] }; return;
			}
			if (this.tool === 'draw') { g = { kind: 'pen' }; this.penDown(q); return; }
			g = { kind: 'pan', p, x: this.px, y: this.py };
		};
		c.onpointermove = (e) => {
			if (!pts.has(e.pointerId)) return;
			const p = at(e); pts.set(e.pointerId, p);
			if (!g) return;
			if (g.kind === 'pinch') { const [a, b] = [...pts.values()]; if (!b) return; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; this.z = clamp((g.z * Math.hypot(a[0] - b[0], a[1] - b[1])) / g.d, 0.02, 80); this.px = m[0] - g.c[0] * this.z; this.py = m[1] - g.c[1] * this.z; this.moved = true; return this.draw(); }
			if (g.kind === 'pan') { this.px = g.x + p[0] - g.p[0]; this.py = g.y + p[1] - g.p[1]; this.moved = true; return this.draw(); }
			const q = im(p), M = this.frame;
			if (g.kind === 'pen') { for (const v of e.getCoalescedEvents?.() || [e]) this.penMove(im(at(v))); return; }
			if (g.kind === 'move') { const s = this.float || this.sel; s.x = Math.round(g.s.x + q[0] - g.q[0]); s.y = Math.round(g.s.y + q[1] - g.q[1]); if (!this.float) { s.x = clamp(s.x, 0, M.w - s.w); s.y = clamp(s.y, 0, M.h - s.h); } }
			else {
				const o = g.kind === 'new' ? g.q : this.handles(g.s)[(g.i + 2) % 4], free = !!this.float, v = [free ? Math.round(q[0]) : clamp(Math.round(q[0]), 0, M.w), free ? Math.round(q[1]) : clamp(Math.round(q[1]), 0, M.h)], r = this.float ? (e.shiftKey ? 0 : g.s.w / g.s.h) : this.tool === 'crop' ? this.ratio || 0 : 0;
				let w = Math.max(1, Math.abs(v[0] - o[0])), h = Math.max(1, Math.abs(v[1] - o[1]));
				if (r) { if (w / h > r) w = h * r; else h = w / r; if (!free) { const W = v[0] < o[0] ? o[0] : M.w - o[0], H = v[1] < o[1] ? o[1] : M.h - o[1], k = Math.min(1, W / w, H / h); w *= k; h *= k; } w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); }
				const s = { x: v[0] < o[0] ? o[0] - w : o[0], y: v[1] < o[1] ? o[1] - h : o[1], w, h };
				if (this.float) Object.assign(this.float, s); else this.sel = s;
			}
			this.selInfo?.(); this.draw();
		};
		c.onpointerup = c.onpointercancel = (e) => {
			pts.delete(e.pointerId);
			if (g?.kind === 'pen' && !pts.size) this.penUp(e.type === 'pointercancel');
			if (g?.kind === 'new' && (!this.sel || this.sel.w * this.sel.h < 2) && this.frame.w > 8) { this.sel = null; this.selInfo?.(); this.draw(); }
			if (!pts.size) g = null; else if (g?.kind === 'pinch') { const p = [...pts.values()][0]; g = { kind: 'pan', p, x: this.px, y: this.py }; }
		};
		c.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), ...at(e)); }, { passive: false });
	}

	/* --------------------------------------------------------- drawing */

	penDown([x, y]) {
		const p = this.pen, m = this.frame, X = Math.floor(x), Y = Math.floor(y), inside = X >= 0 && Y >= 0 && X < m.w && Y < m.h;
		if (p.tool === 'pick') { if (inside) { const i = (Y * m.w + X) * 4; p.colour = '#' + [0, 1, 2].map((c) => m.d[i + c].toString(16).padStart(2, '0')).join(''); p.tool = 'pen'; this.setTool('draw'); } return; }
		if (p.tool === 'fill') { if (inside) this.apply((f) => O.floodFill(f, X, Y, [...O.hex(p.colour), 255], this.isIcon ? 0 : 8), { all: false }); return; }
		if (p.tool === 'cut') { if (inside) this.apply((f) => O.removeColour(f, X, Y, p.tol ?? 12), { all: false }); return; }
		if (p.tool === 'text') { if (inside) this.addText(X, Y); return; }
		if (['line', 'rect', 'oval'].includes(p.tool)) { this.stroke = { shape: p.tool, a: [x, y], b: [x, y] }; return this.draw(); }
		const c = toCanvas(m); this.stroke = { cv: c, g: c.getContext('2d'), last: [x, y] };
		this.dab([x, y], [x, y]);
	}
	penMove(q) { const s = this.stroke; if (!s) return; if (s.shape) { s.b = q; return this.draw(); } this.dab(s.last, q); s.last = q; }
	cancelStroke() { this.stroke = null; this.view = null; this.shown = null; this.draw(); }
	penUp(cancel) {
		const s = this.stroke; if (!s) return;
		if (cancel) return this.cancelStroke();
		if (s.shape) { const c = toCanvas(this.frame); this.paintShape(c.getContext('2d'), s); s.cv = c; }
		this.stroke = null; const img = fromCanvas(s.cv);
		this.apply(() => img, { all: false });
	}
	mirrors([x, y]) { const { w, h } = this.frame, k = this.pen.mirror, o = [[x, y]]; if (k === 'left / right' || k === 'both') o.push([w - x, y]); if (k === 'up / down' || k === 'both') o.push([x, h - y]); if (k === 'both') o.push([w - x, h - y]); return o; }
	/* hard pixels: squares on the pixel grid; smooth: round line */
	dab(a, b) {
		const { g, cv } = this.stroke, p = this.pen, A = this.mirrors(a), B = this.mirrors(b);
		g.globalCompositeOperation = p.tool === 'eraser' ? 'destination-out' : 'source-over'; g.fillStyle = g.strokeStyle = p.colour;
		A.forEach((s, i) => this.line(g, s, B[i]));
		this.pic = cv; this.shown = this.view || this.frame; this.draw();
	}
	line(g, a, b) {
		const n = this.pen.size;
		if (this.pen.smooth) { g.lineWidth = n; g.lineCap = 'round'; g.beginPath(); g.moveTo(...a); g.lineTo(b[0] + (a[0] === b[0] && a[1] === b[1] ? 0.01 : 0), b[1]); g.stroke(); return; }
		const cell = (v) => Math.floor(n % 2 ? v : v + 0.5) - (n >> 1), x0 = cell(a[0]), y0 = cell(a[1]), x1 = cell(b[0]), y1 = cell(b[1]), k = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
		for (let i = 0; i <= k; i++) g.fillRect(Math.round(x0 + ((x1 - x0) * i) / k), Math.round(y0 + ((y1 - y0) * i) / k), n, n);
	}
	paintShape(g, s) {
		const p = this.pen, A = this.mirrors(s.a), B = this.mirrors(s.b);
		g.fillStyle = g.strokeStyle = p.colour; g.globalCompositeOperation = 'source-over';
		A.forEach((a, i) => {
			const b = B[i];
			if (s.shape === 'line') return this.line(g, a, b);
			let x0 = Math.min(a[0], b[0]), y0 = Math.min(a[1], b[1]), x1 = Math.max(a[0], b[0]), y1 = Math.max(a[1], b[1]); const n = p.size;
			if (!p.smooth) {
				x0 = Math.floor(x0); y0 = Math.floor(y0); x1 = Math.floor(x1 - 1e-6) + 1; y1 = Math.floor(y1 - 1e-6) + 1; const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
				if (s.shape === 'rect') { if (p.solid) g.fillRect(x0, y0, w, h); else { g.fillRect(x0, y0, w, Math.min(n, h)); g.fillRect(x0, y0 + h - Math.min(n, h), w, Math.min(n, h)); g.fillRect(x0, y0, Math.min(n, w), h); g.fillRect(x0 + w - Math.min(n, w), y0, Math.min(n, w), h); } return; }
				const inO = (i, j, q) => { const rx = w / 2 - q, ry = h / 2 - q; return rx > 0 && ry > 0 && ((i + 0.5 - w / 2) / rx) ** 2 + ((j + 0.5 - h / 2) / ry) ** 2 <= 1.02; };
				for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (inO(i, j, 0) && (p.solid || !(inO(i - n, j, 0) && inO(i + n, j, 0) && inO(i, j - n, 0) && inO(i, j + n, 0)))) g.fillRect(x0 + i, y0 + j, 1, 1);
				return;
			}
			g.lineWidth = n; g.lineJoin = 'round'; g.beginPath();
			if (s.shape === 'rect') g.rect(x0, y0, x1 - x0, y1 - y0); else g.ellipse((x0 + x1) / 2, (y0 + y1) / 2, Math.max(0.5, (x1 - x0) / 2), Math.max(0.5, (y1 - y0) / 2), 0, 0, 7);
			if (p.solid) g.fill(); else g.stroke();
		});
	}
	async addText(x, y) {
		const m = this.frame, r = await this.app.dialog('Text on the picture', `<div class="f stack"><span>Text</span><textarea name="t" rows="2"></textarea></div><div class="f"><span>Height (px)</span><input type="number" name="s" value="${Math.max(8, Math.round(m.h / 8))}" min="5" max="1000"></div><div class="f"><span>Font</span><select name="f"><option value="sans-serif">Sans</option><option value="serif">Serif</option><option value="monospace">Code</option></select></div><div class="f"><span>Bold</span><input type="checkbox" name="b"></div>`, [['cancel', 'Cancel'], ['ok', 'Add', 'primary']]);
		if (r.button !== 'ok' || !r.data.t?.trim()) return;
		const s = clamp(Number(r.data.s) || 16, 5, 1000), font = `${r.data.b ? 'bold ' : ''}${s}px ${r.data.f}`, c = el('canvas'), g = c.getContext('2d'), L = r.data.t.replace(/\s+$/, '').split('\n');
		g.font = font; c.width = Math.ceil(Math.max(...L.map((l) => g.measureText(l).width))) + 4; c.height = Math.ceil(L.length * s * 1.25) + 2;
		g.font = font; g.fillStyle = this.pen.colour; g.textBaseline = 'top'; L.forEach((l, i) => g.fillText(l, 2, 2 + i * s * 1.25));
		this.setFloat(O.trim(fromCanvas(c)), x, y); this.after = 'draw';
	}

	/* ------------------------------------------- floating piece, clipboard */

	setFloat(img, x, y) {
		const m = this.frame, k = Math.min(1, m.w / img.w, m.h / img.h), w = Math.max(1, Math.round(img.w * k)), h = Math.max(1, Math.round(img.h * k));
		this.settle(); this.drop();
		if (this.tool !== 'select') this.setTool('select');
		this.float = { img, w, h, x: Math.round(x ?? (m.w - w) / 2), y: Math.round(y ?? (m.h - h) / 2) }; this.setTool('select', true); this.draw();
	}
	/* puts the floating piece down */
	drop() {
		const f = this.float; if (!f) return; this.float = null;
		const img = f.w === f.img.w && f.h === f.img.h ? f.img : O.resize(f.img, f.w, f.h, Math.max(f.img.w, f.img.h) <= 64 ? 'pixel' : 'smooth');
		this.apply((m) => O.paste(m, img, f.x, f.y), { all: false });
		const t = this.after; this.after = null;
		if (t) this.setTool(t); else if (this.tool === 'select') this.setTool('select', true);
	}
	part() { const s = this.sel, m = this.frame; return s ? O.crop(m, s.x, s.y, s.w, s.h) : m; }
	async copy(cut) {
		this.settle(); this.drop(); clip = this.part();
		if (cut) this.clear();
		try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': browserFile(clip, 'image/png') })]); } catch { /* the browser says no: the copy inside Studio still works */ }
		this.app.toast(`Copied ${clip.w} × ${clip.h} pixels`);
		this.setTool(this.tool, true);
	}
	clear(col) { const s = this.sel || { x: 0, y: 0, w: this.frame.w, h: this.frame.h }, c = col ? [...O.hex(col), 255] : [0, 0, 0, 0]; this.apply((m) => { const o = O.copyOf(m); for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) o.d.set(c, (y * m.w + x) * 4); return o; }, { all: false }); }
	async paste() {
		try { for (const it of await navigator.clipboard.read()) { const t = it.types.find((x) => x.startsWith('image/')); if (t) return this.place(await it.getType(t)); } } catch { /* not allowed or empty: the inner copy */ }
		if (clip) this.setFloat(clip); else this.app.toast('Nothing copied yet. Copy a part here, or a picture in another app.', true);
	}
	pasteEvent(e) { if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) || document.querySelector('dialog[open]')) return; const f = [...e.clipboardData.files].find((x) => x.type.startsWith('image/')), t = e.clipboardData.getData('text/plain'); e.preventDefault(); e.stopPropagation(); if (f) this.place(f); else if (/^\s*(<\?xml|<svg)/i.test(t)) this.place(new File([t], 'pasted.svg', { type: 'image/svg+xml' })); else if (clip) this.setFloat(clip); }
	/* a file on top of this picture */
	async place(file) { try { const r = await openFile(file); let img = r.frames?.[0].img; if (r.pdf) { const p = await openPdf(r.pdf); img = await p.page(1); p.close(); } this.setFloat(img); } catch (e) { this.app.toast('Not opened: ' + e.message, true); } }

	key(e) {
		if (document.querySelector('dialog[open]')) return;
		const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !['range', 'checkbox', 'color'].includes(e.target.type), k = (e.key || '').toLowerCase(), mod = e.ctrlKey || e.metaKey;
		if (typing) { e.stopPropagation(); if (k === 'escape') e.target.blur(); return; }
		const go = (fn) => { e.preventDefault(); fn(); };
		if (mod && k === 'z') go(() => (e.shiftKey ? this.redo() : this.undo())); else if (mod && k === 'y') go(() => this.redo());
		else if (mod && k === 'c') go(() => this.copy()); else if (mod && k === 'x') go(() => this.copy(true));
		else if (mod && k === 'a') go(() => { this.setTool('select'); this.sel = { x: 0, y: 0, w: this.frame.w, h: this.frame.h }; this.selInfo?.(); this.draw(); });
		else if (mod && k === 's') go(() => this.setTool('save'));
		else if (k === 'delete' || k === 'backspace') go(() => { if (this.float) { this.float = null; this.draw(); } else if (this.sel) this.clear(); });
		else if (k === 'escape') go(() => { if (this.float || this.sel || this.draft) { this.draft = null; this.float = this.sel = null; this.setTool(this.tool, true); this.draw(); } else this.close(); });
		else if (k === 'enter' && this.float) go(() => this.drop()); else if (k === 'enter' && this.tool === 'crop') go(() => this.doCrop());
		else if (k.startsWith('arrow') && (this.float || this.sel)) go(() => { const s = this.float || this.sel, n = e.shiftKey ? 8 : 1; s.x += (k === 'arrowright') * n - (k === 'arrowleft') * n; s.y += (k === 'arrowdown') * n - (k === 'arrowup') * n; if (!this.float) { s.x = clamp(s.x, 0, this.frame.w - s.w); s.y = clamp(s.y, 0, this.frame.h - s.h); } this.selInfo?.(); this.draw(); });
		else if (k === '+' || k === '=') go(() => this.zoomBy(1.4)); else if (k === '-') go(() => this.zoomBy(1 / 1.4)); else if (k === '0') go(() => this.fit());
		if (!mod || !'cv'.includes(k)) e.stopPropagation();
	}

	/* ---------------------------------------------------------- frames */

	frameBar() {
		const b = this.root.querySelector('.ied-frames'), n = this.frames.length; b.hidden = n < 2; if (n < 2) return;
		b.innerHTML = `<button type="button" data-f="prev" title="Frame before">${icon('back')}</button><span>${this.cur + 1} / ${n}</span><button type="button" data-f="next" title="Next frame">${icon('fwd')}</button><button type="button" data-f="play">${this.play ? 'Stop' : 'Play'}</button><label><input type="number" min="20" max="60000" step="10" value="${this.frames[this.cur].ms}" aria-label="Milliseconds"> ms</label><button type="button" data-f="del">Delete</button><button type="button" data-f="one">Keep only this</button>`;
		const go = (i) => { this.settle(); this.drop(); this.cur = (i + n) % n; this.view = null; this.frameBar(); this.draw(); };
		const A = { prev: () => go(this.cur - 1), next: () => go(this.cur + 1), del: () => { this.push(); this.frames = this.frames.filter((_, i) => i !== this.cur); this.cur = Math.min(this.cur, this.frames.length - 1); this.frameBar(); this.info(); this.draw(); }, one: () => { this.push(); this.frames = [this.frames[this.cur]]; this.cur = 0; this.frameBar(); this.info(); this.setTool(this.tool, true); this.draw(); },
			play: () => { if (this.play) { clearTimeout(this.play); this.play = 0; } else { const step = () => { if (!this.root || this.frames.length < 2) { this.play = 0; return; } this.cur = (this.cur + 1) % this.frames.length; this.view = null; this.draw(); b.querySelector('span').textContent = `${this.cur + 1} / ${this.frames.length}`; this.play = setTimeout(step, this.frames[this.cur].ms); }; this.settle(); this.play = setTimeout(step, 50); } this.frameBar(); } };
		for (const x of b.querySelectorAll('[data-f]')) x.onclick = A[x.dataset.f];
		b.querySelector('input').onchange = (e) => { const ms = clamp(Number(e.target.value) || 100, 20, 60000); this.push(); this.frames = this.frames.map((f) => ({ ...f, ms })); this.info(); };
	}

	/* ---------------------------------------------------------- panels */

	setTool(t, again) {
		if (!again) { this.settle(); if (this.float && t !== 'select') this.drop(); }
		if (t !== this.tool) { this.sel = t === 'crop' ? { x: 0, y: 0, w: this.frame.w, h: this.frame.h } : null; this.view = null; this.eff = null; }
		this.tool = t; this.selInfo = null;
		for (const b of this.root.querySelectorAll('[data-t]')) b.setAttribute('aria-selected', b.dataset.t === t);
		this.panel.replaceChildren(); this.panel.scrollTop = 0;
		this['p_' + t](); this.info(); if (this.moved) this.draw(); else this.fit();
	}
	add(html) { const d = el('div', 'ied-sec', html); this.panel.append(d); return d; }
	row(items, cls = 'row-btns') { const d = el('div', cls); for (const [t, fn, o = ''] of items) { const b = el('button', 'btn ' + o, t); b.onclick = fn; d.append(b); } this.panel.append(d); return d; }
	slider(label, min, max, value, on, step = 1) {
		const d = el('div', 'ied-slider', `<label>${esc(label)}</label><input type="range" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${esc(label)}"><input type="number" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${esc(label)}">`), [, r, n] = d.children;
		r.oninput = () => { n.value = r.value; on(Number(r.value)); }; n.oninput = () => { if (n.value === '') return; r.value = n.value; on(clamp(Number(n.value) || 0, min, max)); };
		r.ondblclick = () => { r.value = n.value = value; on(Number(value)); };
		d.set = (v) => { r.value = n.value = v; }; this.panel.append(d); return d;
	}
	choice(label, options, value, on) { const d = el('label', 'f', `<span>${esc(label)}</span><select>${options.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(t)}</option>`; }).join('')}</select>`); d.lastChild.onchange = (e) => on(e.target.value); this.panel.append(d); return d; }
	check_(label, value, on) { const d = el('label', 'f', `<span>${esc(label)}</span><input type="checkbox"${value ? ' checked' : ''}>`); d.lastChild.onchange = (e) => on(e.target.checked); this.panel.append(d); return d; }
	colourBox(label, value, on) { const d = el('label', 'f', `<span>${esc(label)}</span><input type="color" value="${value}">`); d.lastChild.oninput = (e) => on(e.target.value); this.panel.append(d); return d; }

	p_size() {
		const m = this.frame, D = this.app.model.design.display, st = this.rs ||= { lock: true, how: 'auto', mode: 'stretch', bg: '' }; let w = m.w, h = m.h;
		const s = this.add(`<div class="grid4 g3"><label>Width<input type="number" min="1" max="4096" value="${w}"></label><label>Height<input type="number" min="1" max="4096" value="${h}"></label><label class="lock"><input type="checkbox"${st.lock ? ' checked' : ''}> Keep shape</label></div><p class="hint"></p>`), [iw, ih, lk] = s.querySelectorAll('input'), note = s.lastChild;
		const say = () => { const kb = (a, b) => size(Math.ceil(a * b * 2)); note.textContent = `${m.w} × ${m.h} → ${w} × ${h}. As RGB565: ${kb(m.w, m.h)} → ${kb(w, h)}`; pc.set(Math.round((w / m.w) * 100)); };
		iw.oninput = () => { w = clamp(Math.round(Number(iw.value)) || 1, 1, 4096); if (st.lock) ih.value = h = clamp(Math.round((w * m.h) / m.w), 1, 4096); say(); }; ih.oninput = () => { h = clamp(Math.round(Number(ih.value)) || 1, 1, 4096); if (st.lock) iw.value = w = clamp(Math.round((h * m.w) / m.h), 1, 4096); say(); }; lk.onchange = () => { st.lock = lk.checked; };
		const pc = this.slider('Percent', 1, 400, 100, (v) => { iw.value = w = clamp(Math.round((m.w * v) / 100), 1, 4096); ih.value = h = clamp(Math.round((m.h * v) / 100), 1, 4096); say(); });
		const go = (W, H, mode) => {
			const how = st.how === 'auto' ? (this.isIcon || Math.max(m.w, m.h) <= 64 ? 'pixel' : 'smooth') : st.how, svg = this.svg && this.frames.length === 1 && mode === 'stretch';
			/* an SVG is drawn again at the new size, so it stays sharp */
			if (svg) return drawSvg(this.svg, W, H).then((img) => { this.apply(() => img, { keepSvg: true }); this.setTool('size'); });
			this.apply((x) => O.resizeTo(x, W, H, mode, how, st.bg || null)); this.setTool('size');
		};
		this.row([['Resize', () => go(w, h, st.mode), 'primary']]);
		const chips = el('div', 'chips');
		for (const [t, W, H, mode] of [[`Fit this screen (${D.w} × ${D.h})`, D.w, D.h, 'in'], [`Fill this screen`, D.w, D.h, 'fill'], ['Half', m.w / 2, m.h / 2], ['Double', m.w * 2, m.h * 2], ['64 × 64', 64, 64, 'fit'], ['48 × 48', 48, 48, 'fit'], ['32 × 32', 32, 32, 'fit'], ['16 × 16', 16, 16, 'fit']]) { const b = el('button', '', t); b.onclick = () => { if (mode === 'in') { const k = Math.min(W / m.w, H / m.h); go(Math.max(1, Math.round(m.w * k)), Math.max(1, Math.round(m.h * k)), 'stretch'); } else go(clamp(Math.round(W), 1, 4096), clamp(Math.round(H), 1, 4096), mode || 'stretch'); }; chips.append(b); }
		this.panel.append(chips);
		this.choice('Quality', [['auto', 'Automatic'], ['smooth', 'Smooth (photos)'], ['sharp', 'Sharp (more detail)'], ['soft', 'Soft'], ['pixel', 'Hard pixels (icons)']], st.how, (v) => { st.how = v; });
		this.choice('Other shape', [['stretch', 'Stretch the picture'], ['fit', 'Whole picture, add edges'], ['fill', 'Fill, cut the edges']], st.mode, (v) => { st.mode = v; if (v !== 'stretch') { st.lock = false; lk.checked = false; } });
		this.row([['Cut empty edges', () => { this.apply((x) => O.trim(x)); this.setTool('size'); }]]);
		say();
	}

	p_crop() {
		const D = this.app.model.design.display, m = this.frame, chips = el('div', 'chips');
		this.ratio ||= 0;
		for (const [t, r] of [...Object.entries(RATIOS), [`Screen ${D.w}:${D.h}`, D.w / D.h]]) { const b = el('button', '', t); b.setAttribute('aria-pressed', r === this.ratio); b.onclick = () => { this.ratio = r; if (r) { const w = Math.min(m.w, m.h * r), h = w / r; this.sel = { x: Math.round((m.w - w) / 2), y: Math.round((m.h - h) / 2), w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) }; } this.setTool('crop', true); }; chips.append(b); }
		this.panel.append(chips);
		const s = this.add('<div class="grid4">' + ['X', 'Y', 'W', 'H'].map((t) => `<label>${t}<input type="number" min="0" max="4096"></label>`).join('') + '</div><p class="hint">Drag on the picture, or drag the blue corners.</p>'), I = [...s.querySelectorAll('input')];
		const show = this.selInfo = () => { const q = this.sel || { x: 0, y: 0, w: m.w, h: m.h };['x', 'y', 'w', 'h'].forEach((k, i) => { I[i].value = q[k]; }); };
		I.forEach((x) => { x.onchange = () => { const v = I.map((q) => Math.round(Number(q.value)) || 0), X = clamp(v[0], 0, m.w - 1), Y = clamp(v[1], 0, m.h - 1); this.sel = { x: X, y: Y, w: clamp(v[2], 1, m.w - X), h: clamp(v[3], 1, m.h - Y) }; show(); this.draw(); }; });
		show();
		this.row([['Crop', () => this.doCrop(), 'primary'], ['Cut empty edges', () => { this.apply((x) => O.trim(x)); this.sel = null; this.tool = null; this.setTool('crop'); }]]);
	}
	doCrop() { const s = this.sel; if (!s) return; this.apply((m) => O.crop(m, s.x, s.y, s.w, s.h)); this.tool = null; this.setTool('crop'); }

	p_turn() {
		const quick = (t, i, fn) => [`${icon(i)}<span>${t}</span>`, () => { this.settle(); this.rot = {}; this.apply(fn); this.setTool('turn'); }];
		this.row([quick('90°', 'undo', (m) => O.turn(m, 3)), quick('90°', 'redo', (m) => O.turn(m, 1)), quick('180°', 'rotate', (m) => O.turn(m, 2)), quick('Flip ↔', 'fliph', O.flipH), quick('Flip ↕', 'flipv', O.flipV)], 'row-btns five');
		const r = this.rot = { deg: 0, skewX: 0, skewY: 0, grow: this.rot.grow ?? true, bg: this.rot.bg ?? '', hard: this.rot.hard ?? this.isIcon };
		const live = () => { if (!r.deg && !r.skewX && !r.skewY) { this.draft = null; this.view = null; this.info(); return this.fit(); } this.preview((m) => O.rotate(m, r.deg, { grow: r.grow, bg: r.bg || null, smooth: !r.hard, skewX: r.skewX, skewY: r.skewY })); if (!this.moved) this.fit(); };
		const d = this.add(`<div class="gauge"><svg viewBox="0 0 200 200" role="slider" tabindex="0" aria-label="Angle" aria-valuemin="-180" aria-valuemax="180" aria-valuenow="0"><circle cx="100" cy="100" r="82" class="g-ring"/>${Array.from({ length: 72 }, (_, i) => { const a = (i * 5 * Math.PI) / 180, l = i % 18 === 0 ? 16 : i % 3 === 0 ? 11 : 6; return `<line x1="${100 + 82 * Math.sin(a)}" y1="${100 - 82 * Math.cos(a)}" x2="${100 + (82 - l) * Math.sin(a)}" y2="${100 - (82 - l) * Math.cos(a)}" class="${i % 18 === 0 ? 'g-big' : 'g-tick'}"/>`; }).join('')}${[[45, 141, 65], [90, 150, 104], [135, 141, 146], [180, 100, 162], [-135, 59, 146], [-90, 50, 104], [-45, 59, 65]].map(([t, x, y]) => `<text x="${x}" y="${y}">${t}°</text>`).join('')}<path class="g-arc"/><g class="g-hand"><line x1="100" y1="100" x2="100" y2="30"/><circle cx="100" cy="24" r="11"/></g><circle cx="100" cy="100" r="6" class="g-mid"/></svg><label class="g-val"><input type="number" min="-360" max="360" step="0.1" value="0" aria-label="Degrees">°</label></div>`);
		const svg = d.querySelector('svg'), num = d.querySelector('input'), hand = svg.querySelector('.g-hand'), arc = svg.querySelector('.g-arc');
		const set = (v, typed) => { v = Math.round((((v + 180) % 360 + 360) % 360 - 180) * 10) / 10; if (v === -180) v = 180; r.deg = v; if (!typed) num.value = v; svg.setAttribute('aria-valuenow', v); hand.setAttribute('transform', `rotate(${v} 100 100)`); const a = (v * Math.PI) / 180; arc.setAttribute('d', v ? `M100 38A62 62 0 0 ${v > 0 ? 1 : 0} ${100 + 62 * Math.sin(a)} ${100 - 62 * Math.cos(a)}` : ''); live(); };
		const turn = (e) => { const b = svg.getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2; let v = (Math.atan2(x, -y) * 180) / Math.PI; const near = Math.round(v / 45) * 45; v = Math.abs(v - near) < 2.5 ? near : e.shiftKey ? Math.round(v / 15) * 15 : Math.round(v); set(v); };
		svg.onpointerdown = (e) => { svg.setPointerCapture(e.pointerId); svg.classList.add('on'); turn(e); }; svg.onpointermove = (e) => { if (svg.hasPointerCapture(e.pointerId)) turn(e); }; svg.onpointerup = () => svg.classList.remove('on');
		svg.onkeydown = (e) => { const k = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (k) { e.preventDefault(); e.stopPropagation(); set(r.deg + k * (e.shiftKey ? 15 : 1)); } };
		num.oninput = () => { if (num.value !== '') set(Number(num.value) || 0, true); };
		this.row([['−1°', () => set(r.deg - 1)], ['+1°', () => set(r.deg + 1)], ['0°', () => set(0)], ['Apply', () => { this.settle(); this.setTool('turn'); }, 'primary']]);
		this.slider('Slant ↔', -60, 60, 0, (v) => { r.skewX = v; live(); }); this.slider('Slant ↕', -60, 60, 0, (v) => { r.skewY = v; live(); });
		this.check_('Make room (cut nothing)', r.grow, (v) => { r.grow = v; live(); });
		this.check_('Hard pixels', r.hard, (v) => { r.hard = v; live(); });
		this.choice('New corners', [['', 'See-through'], ['#000000', 'Black'], ['#ffffff', 'White'], [this.pen.colour, 'Pen colour']], r.bg, (v) => { r.bg = v; live(); });
	}

	p_colour() {
		const a = this.adj = {}, live = () => { if (!Object.values(a).some(Boolean)) { this.draft = null; this.info(); return this.draw(); } this.preview((m) => O.adjust(m, a)); };
		const once = (t, id) => [t, () => { this.settle(); this.apply((m) => O.effect(m, id)); this.setTool('colour'); }];
		this.row([once('Enhance', 'enhance'), once('Negative', 'negative'), once('Grayscale', 'gray'), once('Auto levels', 'levels')], 'row-btns two');
		const S = O.ADJUST.map((p) => this.slider(p.label, p.min, p.max, 0, (v) => { a[p.key] = v; live(); }));
		this.row([['Reset', () => { for (const k in a) delete a[k]; S.forEach((s) => s.set(0)); live(); }], ['Apply', () => { this.settle(); this.setTool('colour'); }, 'primary']]);
	}

	p_effects() {
		if (this.eff) {
			const e = O.EFFECTS.find((x) => x.id === this.eff), v = Object.fromEntries(e.params.map((p) => [p.key, p.default]));
			const live = () => this.preview((m, k) => O.effect(m, e.id, k === 1 ? v : { ...v, ...Object.fromEntries(e.params.filter((p) => /^(radius|size|smooth)$/.test(p.key)).map((p) => [p.key, Math.max(p.min, v[p.key] * k)])) }));
			this.add(`<h3>${esc(e.name)}</h3>`);
			for (const p of e.params) { if (p.colour) this.colourBox(p.label, p.default, (x) => { v[p.key] = x; live(); }); else if (p.options) this.choice(p.label, p.options, p.default, (x) => { v[p.key] = x; live(); }); else this.slider(p.label, p.min, p.max, p.default, (x) => { v[p.key] = x; live(); }); }
			this.row([['Back', () => { this.draft = null; this.eff = null; this.setTool('effects', true); this.draw(); }], ['Apply', () => { this.settle(); this.eff = null; this.setTool('effects'); }, 'primary']]);
			live(); return;
		}
		const m = this.frame, k = Math.min(1, 72 / Math.max(m.w, m.h)), t = k < 1 ? O.resize(m, m.w * k, m.h * k) : m, groups = [...new Set(O.EFFECTS.map((e) => e.group))];
		for (const g of groups) { const s = this.add(`<h3>${esc(g)}</h3><div class="ied-fx"></div>`); for (const e of O.EFFECTS.filter((x) => x.group === g)) { const b = el('button', '', `<span>${esc(e.name)}</span>`); b.dataset.fx = e.id; try { b.prepend(toCanvas(O.effect(t, e.id, Object.fromEntries(e.params.filter((p) => /^(radius|size)$/.test(p.key)).map((p) => [p.key, Math.max(p.min, Math.round(p.default * Math.max(k, 0.25)))]))))); } catch { /* no thumbnail */ } b.onclick = () => { this.eff = e.id; this.setTool('effects', true); }; s.lastChild.append(b); } }
	}

	p_draw() {
		const p = this.pen, d = el('div', 'ied-pens');
		for (const [k, t, i] of PENS) { const b = el('button', '', `${icon(i)}<span>${t}</span>`); b.title = t; b.dataset.pen = k; b.setAttribute('aria-pressed', p.tool === k); b.onclick = () => { p.tool = k; this.setTool('draw', true); }; d.append(b); }
		this.panel.append(d);
		if (p.tool !== 'eraser' && p.tool !== 'cut') {
			const c = this.colourBox('Colour', p.colour, (v) => { p.colour = v; }), sw = el('div', 'ied-sw');
			for (const v of ['#ffffff', '#000000', '#ef4444', '#f59e0b', '#22c55e', '#38bdf8', '#3b82f6', '#a855f7']) { const b = el('button'); b.style.background = v; b.title = v; b.onclick = () => { p.colour = v; c.lastChild.value = v; }; sw.append(b); }
			this.panel.append(sw);
		}
		if (['pen', 'eraser', 'line', 'rect', 'oval'].includes(p.tool)) this.slider('Thickness', 1, Math.max(8, Math.round(Math.max(this.frame.w, this.frame.h) / 8)), p.size, (v) => { p.size = v; });
		if (p.tool === 'cut') { this.slider('Tolerance', 0, 60, p.tol ?? 12, (v) => { p.tol = v; }); this.add('<p class="hint">Tap a colour in the picture: that area becomes see-through.</p>'); }
		if (p.tool === 'rect' || p.tool === 'oval') this.check_('Filled', p.solid, (v) => { p.solid = v; });
		if (['pen', 'eraser', 'line', 'rect', 'oval'].includes(p.tool)) { this.choice('Mirror', ['off', 'left / right', 'up / down', 'both'], p.mirror, (v) => { p.mirror = v; this.draw(); }); this.check_('Smooth edges', p.smooth, (v) => { p.smooth = v; }); }
		if (this.isIcon) {
			const m = this.frame, n = [8, 16, 24, 32, 48], mv = (x, y) => () => this.apply((q) => O.paste(O.image(q.w, q.h), q, x, y), { all: false });
			const ready = n.includes(m.w) && m.w === m.h, own = this.own || !ready, to = (w, h) => { this.own = !(w === h && n.includes(w)); if (w !== m.w || h !== m.h) this.apply((q) => O.resizeTo(q, w, h, 'fit', 'pixel')); this.setTool('draw', true); };
			this.choice('Icon size', [...n.map((v) => [String(v), `${v} × ${v}`]), ['own', 'Own size…']], own ? 'own' : String(m.w), (v) => { if (v === 'own') { this.own = true; this.setTool('draw', true); this.panel.querySelector('.ied-own input').focus(); } else to(+v, +v); });
			if (own) {
				const d = this.add(`<div class="ied-own"><input type="number" inputmode="numeric" min="4" max="${ICON_MAX}" value="${m.w}" aria-label="Icon width"><span>×</span><input type="number" inputmode="numeric" min="4" max="${ICON_MAX}" value="${m.h}" aria-label="Icon height"><button type="button" class="btn primary">Set</button></div>`), [iw, ih] = d.querySelectorAll('input');
				for (const i of [iw, ih]) i.onfocus = () => i.select();
				d.querySelector('button').onclick = () => {
					const [w, h] = [iw, ih].map((i) => Math.round(Number(i.value)));
					if (![w, h].every((v) => v >= 4 && v <= ICON_MAX)) return this.app.toast(`Width and height: 4 to ${ICON_MAX} pixels.`, true);
					to(w, h);
				};
				if (!ready) {
					this.add(`<p class="hint">As an icon in texts and buttons, the board has it at 16, 24, 32 and 48 pixels. To keep it exactly ${m.w} × ${m.h}, use it as a picture.</p>`);
					this.row([[`Use at ${m.w} × ${m.h}`, () => { this.out.what = 'design'; this.setTool('save'); }]]);
				}
			}
			this.row([['←', mv(-1, 0)], ['→', mv(1, 0)], ['↑', mv(0, -1)], ['↓', mv(0, 1)], ['Swap on / off', () => this.apply((q) => O.mapPixels(q, (r, g, b, a) => (a > 127 ? [0, 0, 0, 0] : [255, 255, 255, 255])), { all: false })], ['Empty', () => this.apply((q) => O.image(q.w, q.h), { all: false })]]);
		}
		this.add('<p class="hint">Two fingers (or the wheel) zoom and move the picture.</p>');
	}

	p_select() {
		if (this.float) { const f = this.float; this.add(`<p class="hint">Drag the piece, or its corners to make it bigger or smaller. It is put down when you go on.</p>`); this.row([['Put it here', () => this.drop(), 'primary'], ['Flip ↔', () => { f.img = O.flipH(f.img); f.cv = null; this.draw(); }], ['Turn 90°', () => { f.img = O.turn(f.img, 1); [f.w, f.h] = [f.h, f.w]; f.cv = null; this.draw(); }], ['Throw away', () => { this.float = null; this.setTool('select', true); }, 'danger']]); return; }
		const s = this.add('<p class="hint"></p>').lastChild, show = this.selInfo = () => { const q = this.sel; s.textContent = q ? `Selected: ${q.w} × ${q.h} at ${q.x}, ${q.y}` : 'Drag a box on the picture. With no box, the whole picture counts.'; }; show();
		this.row([['Copy', () => this.copy()], ['Cut', () => this.copy(true)], ['Paste', () => this.paste()], ['Pick up and move', () => { const q = this.sel; if (!q) return this.app.toast('Drag a box first.', true); const img = this.part(); this.clear(); this.setFloat(img, q.x, q.y); }], ['Delete', () => this.clear()], ['Fill with colour', () => this.clear(this.pen.colour)], ['Crop to the box', () => { if (this.sel) { this.doCrop(); this.setTool('select'); } }], ['Add another picture', () => this.pick()]], 'row-btns two');
		this.colourBox('Fill colour', this.pen.colour, (v) => { this.pen.colour = v; });
	}
	pick() { const f = el('input'); f.type = 'file'; f.accept = ACCEPT; f.onchange = () => f.files[0] && this.place(f.files[0]); f.click(); }

	/* ------------------------------------------------------------ save */

	options() { const o = this.out; return { dither: o.dither || 'none', level: o.level ?? 128, invert: !!o.invert, palette: o.palette || 'auto', bg: o.bg || '#000000', swap: !!o.swap }; }
	/* the format this board uses when nothing is chosen */
	best() { const mono = this.app.toolkit().mono, a = O.hasAlpha(this.frame); return mono ? 'mono_page' : this.isIcon ? 'i4' : a ? 'argb8888' : 'rgb565'; }
	p_save() {
		const o = this.out, mono = this.app.toolkit().mono, app = this.app; o.what ||= this.isIcon ? 'icon' : 'design';
		const seg = el('div', 'seg'); seg.style.gridTemplateColumns = 'repeat(4, auto)';
		for (const [k, t] of [['design', 'Design'], ['icon', 'Icon'], ['file', 'File'], ['code', 'C code']]) { const b = el('button', '', t); b.dataset.w = k; b.setAttribute('aria-selected', o.what === k); b.onclick = () => { o.what = k; this.setTool('save', true); }; seg.append(b); }
		this.panel.append(seg); this.view = null;
		if (o.what === 'icon') { this.add('<p class="hint">The shape goes into <b>Icons → Yours</b> and takes the colour of its text. What is see-through stays empty; a picture with no see-through parts uses its dark parts.</p>'); this.row([['Save icon', () => this.saveIcon(), 'primary']]); return this.draw(); }
		if (o.what === 'file') return this.saveFile();
		const list = o.what === 'code' ? F.LIBS[(o.lib ||= mono ? 'gfx' : 'tft')].takes : mono ? ['mono_page'] : F.LIBS.zerolag.takes;
		if (o.what === 'code') this.choice('Library', Object.entries(F.LIBS).map(([k, l]) => [k, l.name]), o.lib, (v) => { o.lib = v; this.setTool('save', true); });
		const key = o.what + 'Fmt'; if (!list.includes(o[key])) o[key] = list.includes(this.best()) ? this.best() : list[0];
		const id = o[key], f = F.pixelFormat(id), m = this.frame;
		if (list.length > 1) this.choice('Format', list.map((x) => { const q = F.pixelFormat(x); return [x, `${q.name}, ${size(F.byteSize(q, m.w, m.h) * this.frames.length)}`]; }), id, (v) => { o[key] = v; this.setTool('save', true); });
		const live = () => { try { this.view = F.toPixels(this.frame, id, this.options()).view; if (f.mask) this.view = O.mapPixels(this.view, (r, g, b, a) => [255, 255, 255, a]); } catch (e) { this.view = null; } this.draw(); };
		this.add(`<p class="hint">${esc(f.note)} The picture now shows the board's own pixels.</p>`);
		if (!['argb8888', 'rgb888', 'a8', 'l8'].includes(id)) this.choice('Dithering', Object.entries(F.DITHER), o.dither || 'none', (v) => { o.dither = v; live(); });
		if (f.pal) this.choice('Palette', Object.keys(F.PALETTES).filter((k) => k === 'auto' || F.PALETTES[k].length <= f.pal).map((k) => [k, k === 'auto' ? 'Best for this picture' : k]), o.palette || 'auto', (v) => { o.palette = v; live(); });
		if (f.mono) this.slider('Light / dark', 0, 255, o.level ?? 128, (v) => { o.level = v; live(); });
		if (f.mono || f.gray || f.mask) this.check_('Invert', o.invert, (v) => { o.invert = v; live(); });
		if (!f.alpha && O.hasAlpha(m)) this.colourBox('Behind see-through', o.bg || '#000000', (v) => { o.bg = v; live(); });
		if (id === 'rgb565' && o.what === 'code' && ['tft', 'gfx', 'plain'].includes(o.lib)) this.check_('High byte first', o.swap, (v) => { o.swap = v; });
		const bytes = F.byteSize(f, m.w, m.h) * this.frames.length, board = app.reg.boards.get(app.model.design.board), D = app.model.design.display;
		const warn = [board?.flash && bytes > board.flash * 1024 * 0.5 ? `This picture alone takes ${size(bytes)} of the board's ${size(board.flash * 1024)} flash. Make it smaller or pick a smaller format.` : '', o.what === 'design' && (m.w > D.w || m.h > D.h) ? `The picture is bigger than the ${D.w} × ${D.h} screen. Use Size → Fit this screen.` : ''].filter(Boolean);
		this.add(`<p class="ied-bytes"><b>${size(bytes)}</b> in flash${this.frames.length > 1 ? ` (${this.frames.length} frames)` : ''}</p>${warn.map((w) => `<div class="shape-warn">⚠ ${esc(w)}</div>`).join('')}`);
		if (o.what === 'design') this.row([[this.id ? 'Update in the design' : 'Put on the screen', () => this.saveDesign(), 'primary']]);
		else { const text = () => F.cHeader({ name: this.name, id, w: m.w, h: m.h, lib: o.lib, swap: !!o.swap && id === 'rgb565', frames: this.frames.map((x) => ({ ms: x.ms, data: F.toPixels(x.img, id, this.options()).data })) }), n = fileName(this.name); this.row([['Download .h', () => { download(text(), n + '.h', 'text/plain'); this.dirty = false; }, 'primary'], ['Copy code', async () => { try { await navigator.clipboard.writeText(text()); app.toast('C code copied'); } catch { app.toast('The browser did not allow copying. Use Download.', true); } }], ['Raw .bin', () => { const p = this.frames.map((x) => F.toPixels(x.img, id, this.options()).data); download(new Blob(p), `${n}-${m.w}x${m.h}-${id}.bin`); }]]); }
		live();
	}
	done() { this.settle(); this.drop(); if (this.isIcon) return this.saveIcon(); if (this.tool !== 'save' || this.out.what !== 'design') { this.out.what = 'design'; this.setTool('save'); return; } this.saveDesign(); }
	saveDesign() {
		const app = this.app, mono = app.toolkit().mono, m = this.frame, fmt = mono ? 'mono_page' : this.out.designFmt || this.best();
		this.settle(); this.drop();
		if (mono && (m.w > 128 || m.h > 64)) return app.toast('An OLED takes pictures up to 128 × 64. Use Size → Fit this screen.', true);
		try { const id = app.images.store(this.id, this.name, fmt, this.frames, this.options()); this.dirty = false; this.close(true); this.onDone?.(id); }
		catch (e) { app.toast('Not saved: ' + e.message, true); }
	}
	saveIcon() { this.settle(); this.drop(); try { const id = this.app.images.storeIcon(this.name, this.frame); this.dirty = false; this.close(true); this.app.toast(`Icon "${id}" is in Icons → Yours`); } catch (e) { this.app.toast('Icon not saved: ' + e.message, true); } }

	saveFile() {
		const o = this.out, m = this.frame, many = this.frames.length > 1, kinds = [['png', 'PNG (exact, see-through)'], ['jpg', 'JPG (small, photos)'], ['webp', 'WebP (smallest)'], ['gif', many ? 'GIF (animated)' : 'GIF'], ['bmp', 'BMP'], ['qoi', 'QOI'], ['ico', 'ICO (web page icon)'], ['tga', 'TGA'], ['ppm', 'PPM'], ['pgm', 'PGM (gray)'], ['pbm', 'PBM (black and white)'], ['xbm', 'XBM (black and white, C code)']];
		o.file ||= many ? 'gif' : 'png';
		this.choice('File type', kinds, o.file, (v) => { o.file = v; this.setTool('save', true); });
		const k = o.file, lossy = k === 'jpg' || k === 'webp', info = el('p', 'ied-bytes', '…');
		if (lossy) { this.slider('Quality', 1, 100, o.q ?? 80, (v) => { o.q = v; soon(); }).classList.add('q'); const d = this.add('<div class="f"><span>Not bigger than (KB)</span><input type="number" min="1" placeholder="any"></div>'), i = d.querySelector('input'); i.value = o.max || ''; i.onchange = () => { o.max = Number(i.value) || 0; soon(); }; }
		if (k === 'bmp') this.choice('Colours', [['24', '24 bit'], ['32', '32 bit, see-through'], ['16', '16 bit (RGB565)'], ['8', '256 colours'], ['4', '16 colours'], ['1', 'Black and white']], o.bits || '24', (v) => { o.bits = v; soon(); });
		if (['gif', 'bmp', 'pbm', 'xbm'].includes(k)) this.choice('Dithering', Object.entries(F.DITHER), o.dither || 'none', (v) => { o.dither = v; soon(); });
		if (['pbm', 'xbm'].includes(k) || (k === 'bmp' && o.bits === '1')) this.slider('Light / dark', 0, 255, o.level ?? 128, (v) => { o.level = v; soon(); });
		if (!['png', 'webp', 'gif', 'qoi', 'ico', 'tga'].includes(k) && O.hasAlpha(m)) this.colourBox('Behind see-through', o.bg || '#ffffff', (v) => { o.bg = v; soon(); });
		this.panel.append(info);
		if (many && k !== 'gif') this.add('<p class="hint">Only the frame you see is saved. Pick GIF for the animation.</p>');
		const job = { n: 0 }, make = async () => {
			const op = { ...this.options(), bg: o.bg || '#ffffff' }, u = (x, t) => new Blob([x], { type: t });
			if (k === 'png') return browserFile(m, 'image/png');
			if (lossy) {
				const src = k === 'jpg' ? O.background(m, op.bg) : m, type = k === 'jpg' ? 'image/jpeg' : 'image/webp'; let q = (o.q ?? 80) / 100, b = await browserFile(src, type, q);
				if (o.max && b.size > o.max * 1024) { let lo = 0.01, hi = q; for (let i = 0; i < 7; i++) { q = (lo + hi) / 2; const c = await browserFile(src, type, q); if (c.size > o.max * 1024) hi = q; else { lo = q; b = c; } } if (b.size > o.max * 1024) b = await browserFile(src, type, 0.01); }
				return b;
			}
			if (k === 'gif') return u(F.encodeGIF(this.frames, op), 'image/gif'); if (k === 'bmp') return u(F.encodeBMP(m, Number(o.bits || 24), op), 'image/bmp'); if (k === 'qoi') return u(F.encodeQOI(m)); if (k === 'tga') return u(F.encodeTGA(m));
			if (k === 'xbm') return u(F.encodeXBM(m, this.name, op), 'text/plain');
			if (k === 'ico') { const l = []; for (const n of [16, 32, 48, 256]) { const i = O.resizeTo(m, n, n, 'fit', m.w <= 64 ? 'pixel' : 'smooth'); l.push({ w: n, h: n, png: new Uint8Array(await (await browserFile(i, 'image/png')).arrayBuffer()) }); } return u(F.encodeICO(l), 'image/x-icon'); }
			return u(F.encodePNM(m, k, op));
		};
		const run = async () => {
			const n = ++job.n;
			try { const b = await make(); if (n !== job.n || !this.root) return; job.blob = b; info.innerHTML = `<b>${size(b.size)}</b>, ${m.w} × ${m.h}`; if (lossy && o.max && b.size > o.max * 1024) info.innerHTML += '. It does not get smaller than this: make the picture smaller under Size.'; if (!['qoi', 'ico', 'tga', 'gif'].includes(k)) { const r = await openFile(new File([b], 'x.' + k, { type: b.type })); if (n === job.n && this.root) { this.view = r.frames[0].img; this.draw(); } } }
			catch (e) { job.blob = null; info.textContent = e.message; }
		};
		const soon = () => { clearTimeout(job.t); job.t = setTimeout(run, 150); };
		this.row([['Download', async () => { await run(); if (job.blob) { download(job.blob, `${fileName(this.name)}.${k}`); this.dirty = false; } }, 'primary']]);
		run();
	}
}

/* what the design has, as an editor document */
export const editDoc = (design, id) => { const r = findImage(design, id); return r && { id, name: r.name, frames: imageFrames(r).map((img, i) => ({ img, ms: r.ms[i] || 100 })) }; };
export { packImage };
