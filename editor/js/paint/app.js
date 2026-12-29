/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The Paint window: brushes, shapes, text, selection, layers, colours. The pixels are made by
 * core.js; this file is the ribbon, the sheet and the fingers. What is drawn as a shape, a text or
 * a piece that was cut out stays loose (this.obj): it can be moved, sized and turned until the next step. */

import { icon } from '../ui/icons.js';
import { BRUSHES, SHAPES, PaintStroke, rgbaOf, shapePoints, drawShape, layer, flatten, flattenBox, newDoc, whole, layerStep, fillAt, freeSel, cutOut, wipe, inSel, clampN } from './core.js';
import { image, resize, rotate, paste, trim, hasAlpha } from '../image/ops.js';
import * as F from '../image/formats.js';
import { openFile, toCanvas, pictureFile, ACCEPT } from '../image/open.js';
import { drawText } from '../image/codecs.js';
import { download } from '../image/editor.js';
import { b64, unb64 } from '../core/text.js';
import { toHex, parseColor } from '../core/color.js';
import { imageFrames, findImage } from '../image/store.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const PALETTE = ['#000000', '#7f7f7f', '#880015', '#ed1c24', '#ff7f27', '#fff200', '#22b14c', '#00a2e8', '#3f48cc', '#a349a4', '#ffffff', '#c3c3c3', '#b97a57', '#ffaec9', '#ffc90e', '#efe4b0', '#b5e61d', '#99d9ea', '#7092be', '#c8bfe7'];
const TOOLS = [['select', 'Select a box', 'select'], ['free', 'Select freely', 'lasso'], ['fill', 'Fill (G)', 'bucket'], ['text', 'Text (T)', 'text'], ['eraser', 'Eraser (E)', 'eraser'], ['pick', 'Pick a colour (I)', 'dropper'], ['hand', 'Move the sheet (H, or Space)', 'hand']];
const LINES = [['line', 'Line'], ['curve', 'Curve: draw a line, then pull its two bends'], ['polygon', 'Polygon: tap the corners, tap the first one to close']];
let clip = null;

export class Paint {
	constructor(app) { this.app = app; this.tool = 'brush'; this.sizes = { pencil: 1, eraser: 14 }; this.size0 = 8; this.shape = 'rect'; this.c1 = '#000000'; this.c2 = '#ffffff'; this.outline = true; this.solid = false; this.opa = 100; this.smooth = true; this.recent = []; }
	get size() { return this.sizes[this.tool] ?? this.size0; } set size(v) { v = clampN(Math.round(v), 1, 200); if (this.tool in this.sizes) this.sizes[this.tool] = v; else this.size0 = v; }
	get L() { return this.doc.layers[this.doc.at]; }

	/* o: { id, name, img } or { w, h, colour } */
	open(o = {}) {
		if (this.root) return;
		const D = this.app.model.design.display;
		this.id = o.id || null; this.name = o.name || 'drawing'; this.onDone = o.onDone; this.hist = []; this.redos = []; this.dirty = false; this.obj = null; this.sel = null; this.stroke = null; this.poly = null; this.moved = false;
		this.doc = o.doc || (o.img ? { w: o.img.w, h: o.img.h, layers: [{ name: 'Background', img: o.img, on: true, opa: 100 }], at: 0 } : newDoc(o.w || D.w, o.h || D.h, o.colour === undefined ? '#ffffff' : o.colour));
		this.clear = hasAlpha(this.doc.layers[0].img);
		this.build(); this.fresh(); this.fit(); this.setTool(this.tool);
	}
	openImage(id, onDone) { const r = findImage(this.app.model.design, id); if (r) this.open({ id, name: r.name, img: imageFrames(r)[0], onDone }); }
	async close(force) {
		if (!force && this.dirty && !(await this.app.confirm('Close without saving?', 'Your drawing is not in the design yet.', 'Close'))) return;
		removeEventListener('keydown', this.onkey, true); removeEventListener('keyup', this.onup, true); removeEventListener('paste', this.onpaste, true); this.ro.disconnect(); this.root.remove(); this.root = null;
	}

	/* ------------------------------------------------------------ window */
	build() {
		const r = this.root = document.createElement('div'); r.className = 'pnt'; r.setAttribute('role', 'dialog'); r.setAttribute('aria-label', 'Paint');
		const b = (a, ic, t) => `<button class="pt" type="button" data-a="${a}" title="${t}" aria-label="${t}">${icon(ic)}</button>`, g = (name, html, cls = '') => `<div class="pg ${cls}" role="group" aria-label="${name}"><div class="pgb">${html}</div><small>${name}</small></div>`;
		r.innerHTML = `<header class="pnt-top">${b('close', 'close', 'Close')}<input class="design-name" aria-label="Name" spellcheck="false" value="${esc(this.name)}"><span class="grow"></span>
			<button class="tb" type="button" data-a="menu">File</button>${b('undo', 'undo', 'Undo (Ctrl Z)')}${b('redo', 'redo', 'Redo (Ctrl Y)')}<button class="tb primary" type="button" data-a="done">${this.id ? 'Update' : 'Use in design'}</button></header>
			<div class="pnt-rib">
			${g('Tools', TOOLS.map(([k, t, i]) => `<button class="pt" type="button" data-t="${k}" title="${t}" aria-label="${t}">${icon(i)}</button>`).join(''), 'g-tools')}
			${g('Brushes', Object.entries(BRUSHES).map(([k, [n]]) => `<button class="pt pb" type="button" data-t="${k}" title="${n}" aria-label="${n}"></button>`).join(''), 'g-brush')}
			${g('Shapes', [...LINES, ...Object.entries(SHAPES).map(([k, [n]]) => [k, n])].map(([k, n]) => `<button class="pt ps" type="button" data-s="${k}" title="${esc(n)}" aria-label="${esc(n)}"></button>`).join(''), 'g-shape')}
			${g('Line and fill', '<label class="pc"><input type="checkbox" data-k="outline"> Outline</label><label class="pc"><input type="checkbox" data-k="solid"> Fill</label><label class="pc" title="Off: hard pixels, for small icons"><input type="checkbox" data-k="smooth"> Smooth</label>', 'g-line')}
			${g('Size', '<div class="p-size"><input type="range" data-k="size" min="1" max="80" aria-label="Size"><b></b></div><div class="p-size" title="How strong"><input type="range" data-k="opa" min="1" max="100" aria-label="Strength"><b></b></div>', 'g-size')}
			${g('Colours', `<div class="p-two"><label title="Colour 1: left button, outline"><input type="color" data-k="c1" value="${this.c1}" aria-label="Colour 1"><small>1</small></label><label title="Colour 2: right button, fill"><input type="color" data-k="c2" value="${this.c2}" aria-label="Colour 2"><small>2</small></label>${b('swap', 'swap', 'Change 1 and 2 (X)')}</div><div class="p-pal"></div>`, 'g-col')}
			${g('Picture', b('crop', 'crop', 'Cut the sheet to the selection') + b('resize', 'resize', 'Size of the picture or the sheet') + b('turn', 'rotate', 'Turn to the right') + b('fliph', 'fliph', 'Mirror left and right') + b('flipv', 'flipv', 'Mirror up and down') + b('trash', 'trash', 'Delete the selection, or all'), 'g-pic')}
			${g('Clipboard', b('cut', 'cut', 'Cut (Ctrl X)') + b('copy', 'copy', 'Copy (Ctrl C)') + b('paste', 'paste', 'Paste (Ctrl V)') + b('insert', 'image', 'Put a picture file on the sheet'), 'g-clip')}
			</div>
			<div class="pnt-work"><div class="pnt-stage"><canvas tabindex="0" aria-label="Sheet"></canvas></div><aside class="pnt-layers"></aside></div>
			<footer class="pnt-foot"><span class="p-pos"></span><span class="p-sel"></span><span class="grow"></span><button class="mini" type="button" data-a="layers" title="Layers">${icon('layers')}</button><button class="mini" type="button" data-a="grid" title="Lines between the pixels">${icon('grid')}</button><button class="mini" type="button" data-a="out" title="Smaller">${icon('minus')}</button><b class="p-zoom"></b><button class="mini" type="button" data-a="in" title="Bigger">${icon('plus')}</button><button class="mini" type="button" data-a="fit" title="Fit">${icon('fit')}</button></footer>`;
		document.body.append(r);
		const q = (s) => r.querySelector(s), all = (s) => r.querySelectorAll(s);
		this.cv = q('canvas'); this.stage = q('.pnt-stage'); this.lay = q('.pnt-layers');
		this.showLayers = !matchMedia('(max-width: 900px)').matches; this.lines = true;
		q('.design-name').oninput = (e) => { this.name = e.target.value; };
		const act = { close: () => this.close(), menu: () => this.menu(), undo: () => this.undo(), redo: () => this.redo(), done: () => this.done(), swap: () => this.swap(), crop: () => this.crop(), resize: () => this.resize(), turn: () => this.all('rotate', { angle: 90 }), fliph: () => this.all('flip', {}), flipv: () => this.all('flip', { way: 'vertical' }), trash: () => this.del(), cut: () => this.copy(true), copy: () => this.copy(), paste: () => this.paste(), insert: () => this.file((f) => this.insert(f)), layers: () => { this.showLayers = !this.showLayers; this.layers(); }, grid: () => { this.lines = !this.lines; this.draw(); }, in: () => this.zoomBy(1.5), out: () => this.zoomBy(1 / 1.5), fit: () => this.fit() };
		for (const x of all('[data-a]')) x.onclick = () => act[x.dataset.a]();
		for (const x of all('[data-t]')) x.onclick = () => this.setTool(x.dataset.t);
		for (const x of all('[data-s]')) x.onclick = () => { this.shape = x.dataset.s; this.setTool('shape'); };
		for (const x of all('[data-k]')) x.oninput = () => { const k = x.dataset.k, v = x.type === 'checkbox' ? x.checked : x.type === 'range' ? Number(x.value) : x.value; this[k] = v; if (k === 'outline' && !v && !this.solid) this.solid = true; if (k === 'solid' && !v && !this.outline) this.outline = true; if (k === 'c1' || k === 'c2') this.used(v); this.sync(); this.restyle(); };
		this.pictures(); this.pal(); this.pointer(); this.sync(); this.layers();
		this.ro = new ResizeObserver(() => { if (!this.moved) this.fit(); else this.draw(); }); this.ro.observe(this.stage);
		this.onkey = (e) => this.key(e); this.onup = (e) => { if (e.key === ' ') this.space = false; }; this.onpaste = (e) => { if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) || document.querySelector('dialog[open]')) return; const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/')); e.preventDefault(); e.stopPropagation(); if (f) this.insert(f); else this.paste(); };
		addEventListener('keydown', this.onkey, true); addEventListener('keyup', this.onup, true); addEventListener('paste', this.onpaste, true);
		r.ondragover = (e) => { e.preventDefault(); e.stopPropagation(); }; r.ondrop = (e) => { e.preventDefault(); e.stopPropagation(); const f = e.dataTransfer.files[0]; if (f) this.insert(f); };
	}
	/* the small pictures on the buttons are drawn with the brushes and shapes themselves */
	pictures() {
		const S = 44, ink = getComputedStyle(this.root).color.match(/\d+/g).slice(0, 3).map(Number);
		for (const b of this.root.querySelectorAll('.pb')) { const k = b.dataset.t, s = new PaintStroke(image(S, S), k, k === 'pencil' ? 3 : 13, [...ink, 255]); for (let i = 0; i <= 14; i++) s.add([7 + i * 2.1, 30 - 15 * Math.sin((i / 14) * Math.PI * 1.5 - 0.4) * (1 - i / 40)]); b.append(toCanvas(s.out)); }
		for (const b of this.root.querySelectorAll('.ps')) { const k = b.dataset.s, line = [...ink, 255], m = image(S, S), o = { line, size: 3.2 }; b.append(toCanvas(k === 'line' ? drawShape(m, { ...o, kind: 'line', points: [[9, 9], [35, 35]] }) : k === 'curve' ? drawShape(m, { ...o, kind: 'curve', points: [[8, 32], [14, -4], [30, 48], [36, 12]] }) : k === 'polygon' ? drawShape(m, { ...o, kind: 'polygon', points: [[9, 16], [24, 8], [36, 20], [28, 35], [22, 24], [12, 34]] }) : drawShape(m, { ...o, kind: k, x: 7, y: 8, w: 30, h: 28 }))); }
	}
	pal() {
		const t = this.app.renderer.theme?.(this.app.model.design)?.c || {}, own = [...new Set([t.primary, t.success, t.warning, t.danger, t.bg, t.surface].filter((c) => /^#/.test(c || '')))], box = this.root.querySelector('.p-pal'), row = (list, name) => list.map((c) => `<button type="button" style="background:${c}" data-c="${c}" title="${name} ${c}" aria-label="${name} ${c}"></button>`).join('');
		box.innerHTML = row(PALETTE, 'Colour') + row([...this.recent, ...own].slice(0, 10), 'Own or theme colour');
		for (const b of box.children) { b.onclick = () => this.colour(1, b.dataset.c); b.oncontextmenu = (e) => { e.preventDefault(); this.colour(2, b.dataset.c); }; }
	}
	used(c) { if (PALETTE.includes(c) || this.recent.includes(c)) return; this.recent = [c, ...this.recent].slice(0, 10); clearTimeout(this.palT); this.palT = setTimeout(() => this.root && this.pal(), 600); }
	colour(n, c) { this['c' + n] = c; this.sync(); this.restyle(); }
	swap() { [this.c1, this.c2] = [this.c2, this.c1]; this.sync(); this.restyle(); }
	setTool(t) {
		if (t !== this.tool || t === 'shape') this.commit();
		if (t !== 'select' && t !== 'free' && t !== 'fill' && !BRUSHES[t] && t !== 'eraser' && t !== 'hand') this.sel = null;
		if (t === 'pick' && this.tool !== 'pick') this.before = this.tool;
		this.tool = t; this.sync(); this.draw();
	}
	sync() {
		const r = this.root; if (!r) return;
		for (const b of r.querySelectorAll('[data-t]')) b.setAttribute('aria-pressed', b.dataset.t === this.tool);
		for (const b of r.querySelectorAll('[data-s]')) b.setAttribute('aria-pressed', this.tool === 'shape' && b.dataset.s === this.shape);
		for (const x of r.querySelectorAll('[data-k]')) { const v = this[x.dataset.k]; if (x.type === 'checkbox') x.checked = v; else if (String(x.value) !== String(v)) { x.value = v; if (x.type === 'color') x.dispatchEvent(new Event('change', { bubbles: true })); } }
		const [a, b] = r.querySelectorAll('.p-size b'); a.textContent = this.size + ' px'; b.textContent = this.opa + ' %';
		r.querySelector('[data-a=undo]').disabled = !this.hist.length && !this.obj && !this.poly; r.querySelector('[data-a=redo]').disabled = !this.redos.length;
	}

	/* ------------------------------------------------------------ history: pictures are never changed in place */
	snap() { return { layers: this.doc.layers.map((l) => ({ ...l })), at: this.doc.at, w: this.doc.w, h: this.doc.h }; }
	mark() { this.hist.push(this.snap()); if (this.hist.length > 80) this.hist.shift(); this.redos = []; this.dirty = true; }
	back(s) { this.doc = { ...s, layers: s.layers.map((l) => ({ ...l })) }; this.obj = null; this.sel = null; this.poly = null; this.fresh(); this.sync(); this.layers(); }
	undo() { if (this.poly) { this.poly.pop(); if (!this.poly.length) this.poly = null; return this.draw(); } if (this.obj) { const o = this.obj; this.obj = null; if (o.was) this.back(o.was); else this.fresh(); this.sync(); return; } const h = this.hist.pop(); if (h) { this.redos.push(this.snap()); this.back(h); } }
	redo() { const h = this.redos.pop(); if (h) { this.hist.push(this.snap()); this.back(h); } }

	/* ------------------------------------------------------------ show */
	fresh() { const { w, h } = this.doc; if (!this.comp || this.comp.w !== w || this.comp.h !== h) { this.comp = image(w, h); this.sheet = document.createElement('canvas'); this.sheet.width = w; this.sheet.height = h; } this.part([0, 0, w - 1, h - 1]); }
	/* again: only this box; img: what the layer of now shows instead of its own */
	part(box, img) {
		const L = this.doc.layers, { w, h } = this.doc, b = [clampN(box[0], 0, w - 1), clampN(box[1], 0, h - 1), clampN(box[2], 0, w - 1), clampN(box[3], 0, h - 1)];
		flattenBox(img ? L.map((l, i) => (i === this.doc.at ? { ...l, img } : l)) : L, this.comp, b);
		this.sheet.getContext('2d').putImageData(new ImageData(this.comp.d, w, h), 0, 0, b[0], b[1], b[2] - b[0] + 1, b[3] - b[1] + 1);
		this.draw();
	}
	fit() { const b = this.stage.getBoundingClientRect(); if (!b.width) return; const z = Math.min((b.width - 32) / this.doc.w, (b.height - 32) / this.doc.h); this.z = z > 1 ? Math.max(1, Math.floor(z * 2) / 2) : z; this.px = Math.round((b.width - this.doc.w * this.z) / 2); this.py = Math.round((b.height - this.doc.h * this.z) / 2); this.moved = false; this.draw(); }
	zoomBy(f, x, y) { const b = this.stage.getBoundingClientRect(); x ??= b.width / 2; y ??= b.height / 2; const z = clampN(this.z * f, 0.05, 64); this.px = x - ((x - this.px) * z) / this.z; this.py = y - ((y - this.py) * z) / this.z; this.z = z; this.moved = true; this.draw(); }
	draw() { if (this.frame) return; this.frame = requestAnimationFrame(() => { this.frame = 0; if (this.root) this.paint(); }); }
	paint() {
		const c = this.cv, b = this.stage.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1), g = c.getContext('2d'), { w, h } = this.doc, z = this.z;
		if (c.width !== Math.round(b.width * k) || c.height !== Math.round(b.height * k)) { c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); }
		g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, b.width, b.height);
		this.check ||= (() => { const t = document.createElement('canvas'); t.width = t.height = 16; const q = t.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, 16, 16); q.fillStyle = '#d5d9e2'; q.fillRect(0, 0, 8, 8); q.fillRect(8, 8, 8, 8); return t; })();
		g.save(); g.beginPath(); g.rect(this.px, this.py, w * z, h * z); g.clip(); g.fillStyle = g.createPattern(this.check, 'repeat'); g.fillRect(this.px, this.py, w * z, h * z);
		g.imageSmoothingEnabled = z < 1; g.drawImage(this.sheet, this.px, this.py, w * z, h * z);
		if (this.lines && z >= 8) { g.strokeStyle = 'rgba(120,130,150,.35)'; g.lineWidth = 1; g.beginPath(); for (let x = 1; x < w; x++) { g.moveTo(this.px + x * z + 0.5, this.py); g.lineTo(this.px + x * z + 0.5, this.py + h * z); } for (let y = 1; y < h; y++) { g.moveTo(this.px, this.py + y * z + 0.5); g.lineTo(this.px + w * z, this.py + y * z + 0.5); } g.stroke(); }
		g.restore();
		g.strokeStyle = 'rgba(90,100,120,.6)'; g.strokeRect(this.px - 0.5, this.py - 0.5, w * z + 1, h * z + 1);
		const X = (v) => this.px + v * z, Y = (v) => this.py + v * z, ants = (path) => { g.lineWidth = 1; g.setLineDash([]); g.strokeStyle = '#fff'; path(); g.stroke(); g.setLineDash([4, 4]); g.strokeStyle = '#1463e6'; path(); g.stroke(); g.setLineDash([]); }, dot = (x, y, round) => { g.fillStyle = '#fff'; g.strokeStyle = '#1463e6'; g.lineWidth = 1.5; g.beginPath(); if (round) g.arc(x, y, 5.5, 0, 7); else g.rect(x - 4.5, y - 4.5, 9, 9); g.fill(); g.stroke(); };
		const s = this.sel, o = this.obj;
		if (s && !o) { const pts = s.pts; ants(() => { g.beginPath(); if (pts) pts.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))), g.closePath(); else g.rect(X(s.x) + 0.5, Y(s.y) + 0.5, s.w * z, s.h * z); }); }
		if (this.lasso?.length > 1) ants(() => { g.beginPath(); this.lasso.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); });
		if (this.poly) { for (const p of this.poly) dot(X(p[0]), Y(p[1]), true); }
		if (o?.pts) for (const p of o.pts) dot(X(p[0]), Y(p[1]), true);
		else if (o) { const H = this.handles(o); ants(() => { g.beginPath(); [0, 2, 4, 6].forEach((i, n) => (n ? g.lineTo(...H[i]) : g.moveTo(...H[i]))); g.closePath(); }); H.forEach((p, i) => dot(...p, i === 8)); }
		if (this.hover && (BRUSHES[this.tool] || this.tool === 'eraser') && !this.touch) { const r = (this.size * z) / 2; if (r > 3) { g.lineWidth = 1; g.beginPath(); g.arc(...this.hover, r, 0, 7); g.strokeStyle = '#fff'; g.stroke(); g.beginPath(); g.arc(...this.hover, r + 1, 0, 7); g.strokeStyle = '#222'; g.stroke(); } }
		this.root.querySelector('.p-zoom').textContent = Math.round(z * 100) + ' %';
		this.root.querySelector('.p-sel').textContent = o && !o.pts ? `${Math.round(Math.abs(o.w))} × ${Math.round(Math.abs(o.h))}` : s ? `${s.w} × ${s.h}` : `${w} × ${h} px`;
		c.style.cursor = this.space || this.tool === 'hand' ? 'grab' : this.tool === 'pick' || this.tool === 'fill' ? 'crosshair' : this.tool === 'text' ? 'text' : 'crosshair';
	}
	/* on the screen: 8 around it, the ninth turns it */
	handles(o) { const t = ((o.angle || 0) * Math.PI) / 180, cx = o.x + o.w / 2, cy = o.y + o.h / 2, at = (u, v, out = 0) => { const x = (u - 0.5) * o.w, y = (v - 0.5) * o.h - out / this.z; return [this.px + (cx + x * Math.cos(t) - y * Math.sin(t)) * this.z, this.py + (cy + x * Math.sin(t) + y * Math.cos(t)) * this.z]; }; return [at(0, 0), at(0.5, 0), at(1, 0), at(1, 0.5), at(1, 1), at(0.5, 1), at(0, 1), at(0, 0.5), at(0.5, Math.min(0, Math.sign(o.h) * 0) || 0, 26 * Math.sign(o.h || 1))]; }

	/* ------------------------------------------------------------ the loose thing */
	style() { return { line: this.outline || ['line', 'curve'].includes(this.shape) ? this.c1 : null, fill: this.solid ? (this.outline ? this.c2 : this.c1) : null, size: this.size, smooth: this.smooth, opacity: this.opa / 100, clip: null }; }
	restyle() { if (this.obj?.kind) { Object.assign(this.obj, this.style()); this.show(); } }
	objOn(img) {
		const o = this.obj;
		if (o.pts) return drawShape(img, { ...o, kind: o.kind, points: o.kind === 'curve' && o.pts.length === 2 ? o.pts : o.pts });
		if (o.kind) return drawShape(img, { ...o });
		const w = Math.max(1, Math.round(Math.abs(o.w))), h = Math.max(1, Math.round(Math.abs(o.h)));
		let m = o.img.w === w && o.img.h === h ? o.img : resize(o.img, w, h, o.pixels ? 'pixel' : 'smooth');
		if (o.angle) m = rotate(m, o.angle);
		return paste(img, m, Math.round(o.x + o.w / 2 - m.w / 2), Math.round(o.y + o.h / 2 - m.h / 2));
	}
	show() { this.part([0, 0, this.doc.w - 1, this.doc.h - 1], this.obj ? this.objOn(this.L.img) : null); this.sync(); }
	commit() {
		if (this.poly) { const p = this.poly; this.poly = null; if (p.length > 2) { this.obj = { kind: 'polygon', pts: p, ...this.style() }; } else this.fresh(); }
		const o = this.obj; if (!o) return;
		if (o.was) { this.hist.push(o.was); this.redos = []; this.dirty = true; } else this.mark();
		const img = this.objOn(this.L.img); this.obj = null; this.L.img = img; this.fresh(); this.sync(); this.layers();
	}
	setImg(img, x, y, was) { this.commit(); this.sel = null; this.obj = { img, x, y, w: img.w, h: img.h, angle: 0, was, pixels: !this.smooth }; if (!['select', 'free'].includes(this.tool)) this.tool = 'select'; this.show(); }
	/* the selection comes off the layer */
	lift(copy) { const s = this.sel; if (!s) return; const was = this.snap(), img = cutOut(this.L.img, s); if (!copy) this.L.img = wipe(this.L.img, s, this.under()); this.sel = null; this.obj = { img, x: s.x, y: s.y, w: s.w, h: s.h, angle: 0, was, pixels: true }; }
	/* what the eraser leaves: colour 2 on a full background, nothing on the layers over it */
	under() { return this.doc.at === 0 && !this.clear ? rgbaOf(this.c2) : null; }

	/* ------------------------------------------------------------ fingers and mouse */
	pointer() {
		const c = this.cv, pts = new Map(); let g = null;
		const at = (e) => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }, im = ([x, y]) => [(x - this.px) / this.z, (y - this.py) / this.z];
		c.oncontextmenu = (e) => e.preventDefault();
		c.onpointerdown = (e) => {
			c.focus({ preventScroll: true }); c.setPointerCapture(e.pointerId); pts.set(e.pointerId, at(e)); this.touch = e.pointerType === 'touch';
			if (pts.size === 2) { if (this.stroke) { this.stroke = null; this.fresh(); } if (g?.kind === 'new') { this.obj = null; this.fresh(); } const [a, b] = [...pts.values()]; g = { kind: 'pinch', d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z: this.z, c: im([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]) }; this.lasso = null; return; }
			if (pts.size > 2) return;
			const p = at(e), q = im(p), near = e.pointerType === 'touch' ? 24 : 10, second = e.button === 2;
			if (e.button === 1 || this.space || this.tool === 'hand') { g = { kind: 'pan', p, x: this.px, y: this.py }; return; }
			const o = this.obj;
			if (o) {
				if (o.pts) { const i = o.pts.findIndex((v) => Math.hypot(this.px + v[0] * this.z - p[0], this.py + v[1] * this.z - p[1]) < near); if (i >= 0) { g = { kind: 'point', i }; return; } if (o.kind === 'curve' && o.pts.length < 4 && this.tool === 'shape') { o.pts.splice(o.pts.length - 1, 0, q); g = { kind: 'point', i: o.pts.length - 2 }; this.show(); return; } }
				else { const i = this.handles(o).findIndex((h) => Math.hypot(h[0] - p[0], h[1] - p[1]) < near); if (i >= 0) { g = { kind: 'handle', i, o: { ...o }, q }; return; } const t = (-(o.angle || 0) * Math.PI) / 180, dx = q[0] - o.x - o.w / 2, dy = q[1] - o.y - o.h / 2, u = dx * Math.cos(t) - dy * Math.sin(t), v = dx * Math.sin(t) + dy * Math.cos(t); if (Math.abs(u) <= Math.abs(o.w) / 2 && Math.abs(v) <= Math.abs(o.h) / 2) { if (e.ctrlKey || e.metaKey) { const k = { ...o, was: null }; this.commit(); this.obj = k; } g = { kind: 'move', o: { ...this.obj }, q }; return; } }
				this.commit();
				if (this.tool === 'select' || this.tool === 'free') { this.sel = null; }
			}
			const T = this.tool, c1 = second ? this.c2 : this.c1;
			if (BRUSHES[T] || T === 'eraser') {
				const under = T === 'eraser' && this.under();
				this.stroke = new PaintStroke(this.L.img, T === 'eraser' ? (this.smooth ? 'brush' : 'pencil') : T, this.size, T === 'eraser' ? under || [0, 0, 0, 255] : rgbaOf(c1), { erase: T === 'eraser' && !under, opacity: T === 'eraser' ? 1 : this.opa / 100, clip: this.sel });
				if (e.shiftKey && this.end) this.stroke.add(this.end); this.stroke.add(q); g = { kind: 'draw', q }; this.live(); return;
			}
			if (T === 'fill') { const x = Math.floor(q[0]), y = Math.floor(q[1]); if (x >= 0 && y >= 0 && x < this.doc.w && y < this.doc.h) { const c0 = rgbaOf(c1); c0[3] = Math.round((c0[3] * this.opa) / 100); this.step(() => { this.L.img = fillAt(this.L.img, x, y, c0, 24, this.sel); }); } g = { kind: 'none' }; return; }
			if (T === 'pick') { g = { kind: 'pick', n: second ? 2 : 1 }; this.pickAt(q, g.n); return; }
			if (T === 'text') { g = { kind: 'none' }; this.text(q); return; }
			if (T === 'select' || T === 'free') {
				if (this.sel && inSel(this.sel, Math.floor(q[0]), Math.floor(q[1]))) { this.lift(e.ctrlKey || e.metaKey); g = { kind: 'move', o: { ...this.obj }, q }; this.show(); return; }
				this.sel = null; if (T === 'free') { this.lasso = [q]; g = { kind: 'lasso' }; } else g = { kind: 'box', q }; this.draw(); return;
			}
			if (T === 'shape') {
				if (this.shape === 'polygon') { this.poly ||= []; const f = this.poly[0]; if (f && this.poly.length > 2 && Math.hypot(this.px + f[0] * this.z - p[0], this.py + f[1] * this.z - p[1]) < near) { const P = this.poly; this.poly = null; this.obj = { kind: 'polygon', pts: P, ...this.style() }; this.show(); g = { kind: 'none' }; return; } this.poly.push(q); g = { kind: 'corner' }; this.polyShow(); return; }
				const st = this.style(); if (second) [st.line, st.fill] = [st.line && this.c2, st.fill && this.c1];
				this.obj = this.shape === 'line' || this.shape === 'curve' ? { kind: this.shape, pts: [q, q], ...st } : { kind: this.shape, x: q[0], y: q[1], w: 0, h: 0, angle: 0, ...st }; g = { kind: 'new', q }; return;
			}
		};
		const snap = (a, q) => { const d = Math.hypot(q[0] - a[0], q[1] - a[1]), t = (Math.round((Math.atan2(q[1] - a[1], q[0] - a[0]) * 12) / Math.PI) * Math.PI) / 12; return [a[0] + d * Math.cos(t), a[1] + d * Math.sin(t)]; };
		c.onpointermove = (e) => {
			const p = at(e), q = im(p); this.hover = e.pointerType === 'touch' ? null : p;
			this.root.querySelector('.p-pos').textContent = q[0] >= 0 && q[1] >= 0 && q[0] < this.doc.w && q[1] < this.doc.h ? `${Math.floor(q[0])}, ${Math.floor(q[1])}` : '';
			if (!pts.has(e.pointerId)) { if (BRUSHES[this.tool] || this.tool === 'eraser') this.draw(); return; }
			pts.set(e.pointerId, p); if (!g) return; const o = this.obj;
			if (g.kind === 'pinch') { const [a, b] = [...pts.values()]; if (!b) return; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; this.z = clampN((g.z * Math.hypot(a[0] - b[0], a[1] - b[1])) / g.d, 0.05, 64); this.px = m[0] - g.c[0] * this.z; this.py = m[1] - g.c[1] * this.z; this.moved = true; return this.draw(); }
			if (g.kind === 'pan') { this.px = g.x + p[0] - g.p[0]; this.py = g.y + p[1] - g.p[1]; this.moved = true; return this.draw(); }
			if (g.kind === 'draw') { for (const v of e.getCoalescedEvents?.() || [e]) { let r = im(at(v)); if (e.shiftKey) { if (!g.line) { this.stroke = new PaintStroke(this.stroke.m, BRUSHES[this.tool] ? this.tool : 'brush', this.size, this.stroke.c, { erase: this.stroke.erase, opacity: this.opa / 100, clip: this.sel }); this.fresh(); this.stroke.add(g.q); } r = snap(g.q, r); } this.stroke?.add(r); this.end = r; } return this.live(); }
			if (g.kind === 'pick') return this.pickAt(q, g.n);
			if (g.kind === 'box') { const x0 = clampN(Math.min(g.q[0], q[0]), 0, this.doc.w), y0 = clampN(Math.min(g.q[1], q[1]), 0, this.doc.h), x1 = clampN(Math.max(g.q[0], q[0]), 0, this.doc.w), y1 = clampN(Math.max(g.q[1], q[1]), 0, this.doc.h), s = { x: Math.floor(x0), y: Math.floor(y0) }; s.w = Math.ceil(x1) - s.x; s.h = Math.ceil(y1) - s.y; this.sel = s.w > 1 || s.h > 1 ? (s.w && s.h ? s : null) : null; return this.draw(); }
			if (g.kind === 'lasso') { this.lasso.push([clampN(q[0], 0, this.doc.w), clampN(q[1], 0, this.doc.h)]); return this.draw(); }
			if (g.kind === 'corner') { this.poly[this.poly.length - 1] = q; return this.polyShow(); }
			if (!o) return;
			if (g.kind === 'new') { if (o.pts) o.pts[1] = e.shiftKey ? snap(o.pts[0], q) : q; else { let w = q[0] - g.q[0], h = q[1] - g.q[1]; if (e.shiftKey) { const m = Math.max(Math.abs(w), Math.abs(h)); w = m * (Math.sign(w) || 1); h = m * (Math.sign(h) || 1); } if (!this.smooth) { w = Math.round(w); h = Math.round(h); o.x = Math.round(g.q[0]); o.y = Math.round(g.q[1]); } o.w = w; o.h = h; } }
			else if (g.kind === 'point') o.pts[g.i] = q;
			else if (g.kind === 'move') { o.x = g.o.x + q[0] - g.q[0]; o.y = g.o.y + q[1] - g.q[1]; if (o.img) { o.x = Math.round(o.x); o.y = Math.round(o.y); } }
			else if (g.kind === 'handle') this.pull(g, q, e.shiftKey);
			this.show();
		};
		c.onpointerup = c.onpointercancel = (e) => {
			pts.delete(e.pointerId);
			if (g?.kind === 'draw' && this.stroke) { const s = this.stroke; this.stroke = null; if (e.type === 'pointercancel') this.fresh(); else { this.mark(); this.L.img = s.out; this.sync(); this.layers(true); } }
			if (g?.kind === 'new' && this.obj && !this.obj.pts && (Math.abs(this.obj.w) < 2 || Math.abs(this.obj.h) < 2)) { this.obj = null; this.fresh(); }
			if (g?.kind === 'new' && this.obj?.pts && Math.hypot(this.obj.pts[0][0] - this.obj.pts[1][0], this.obj.pts[0][1] - this.obj.pts[1][1]) < 1) { this.obj = null; this.fresh(); }
			if (g?.kind === 'lasso') { const p = this.lasso; this.lasso = null; this.sel = p.length > 3 ? freeSel(p, this.doc.w, this.doc.h) : null; if (this.sel) this.sel.pts = p; }
			if (g?.kind === 'pick' && this.before) this.setTool(this.before);
			if (!pts.size) g = null; else if (g?.kind === 'pinch') { const p = [...pts.values()][0]; g = { kind: 'pan', p, x: this.px, y: this.py }; }
			this.sync(); this.draw();
		};
		c.onpointerleave = () => { this.hover = null; this.draw(); };
		c.addEventListener('wheel', (e) => { e.preventDefault(); if (e.ctrlKey || e.metaKey) this.zoomBy(Math.exp(-e.deltaY * 0.01), ...at(e)); else { this.px -= e.shiftKey ? e.deltaY : e.deltaX; this.py -= e.shiftKey ? 0 : e.deltaY; this.moved = true; this.draw(); } }, { passive: false });
	}
	live() { const b = this.stroke?.take(); if (b) this.part(b, this.stroke.out); }
	polyShow() { const p = this.poly; this.part([0, 0, this.doc.w - 1, this.doc.h - 1], p.length > 1 ? drawShape(this.L.img, { ...this.style(), kind: 'polygon', points: p, closed: false, line: this.c1, fill: null }) : null); this.sync(); }
	/* a corner or side of the loose thing; the other side stays where it is, also when it is turned */
	pull(g, [x, y], keep) {
		const o = this.obj, s = g.o, t = ((s.angle || 0) * Math.PI) / 180, cx = s.x + s.w / 2, cy = s.y + s.h / 2;
		if (g.i === 8) { let a = (Math.atan2(y - cy, x - cx) * 180) / Math.PI + (s.h < 0 ? -90 : 90); if (keep) a = Math.round(a / 15) * 15; o.angle = Math.round(a * 10) / 10; return; }
		const dx = x - g.q[0], dy = y - g.q[1], u = dx * Math.cos(-t) - dy * Math.sin(-t), v = dx * Math.sin(-t) + dy * Math.cos(-t), W = [-1, 0, 1, 1, 1, 0, -1, -1][g.i], H = [-1, -1, -1, 0, 1, 1, 1, 0][g.i];
		let w = s.w + W * u, h = s.h + H * v; if ((keep || s.img) && W && H && s.w && s.h && !(s.img && keep)) { const k = Math.max(w / s.w, h / s.h); w = s.w * k; h = s.h * k; } if (Math.abs(w) < 1) w = Math.sign(w) || 1; if (Math.abs(h) < 1) h = Math.sign(h) || 1; if (s.img) { w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); }
		const mx = (W * (w - s.w)) / 2, my = (H * (h - s.h)) / 2, nx = cx + mx * Math.cos(t) - my * Math.sin(t), ny = cy + mx * Math.sin(t) + my * Math.cos(t); o.w = w; o.h = h; o.x = nx - w / 2; o.y = ny - h / 2;
	}
	pickAt([x, y], n) { x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= this.doc.w || y >= this.doc.h) return; const d = this.comp.d, i = (y * this.doc.w + x) * 4; if (d[i + 3] > 8) this.colour(n, toHex({ r: d[i], g: d[i + 1], b: d[i + 2], a: 1 })); }

	/* ------------------------------------------------------------ commands */
	step(f) { this.commit(); this.mark(); f(); this.fresh(); this.sync(); this.layers(); }
	all(t, s) { if (this.obj?.img && t !== 'resize') { const o = this.obj; if (t === 'rotate') o.angle = (o.angle + 90) % 360; else { const d = { w: o.img.w, h: o.img.h, layers: [{ img: o.img }] }; whole(d, t, s); o.img = d.layers[0].img; } return this.show(); } this.step(() => whole(this.doc, t, s)); this.sel = null; this.fit(); }
	crop() { const s = this.sel || (this.obj && !this.obj.pts && { x: Math.round(this.obj.x), y: Math.round(this.obj.y), w: Math.round(this.obj.w), h: Math.round(this.obj.h) }); if (!s || s.w < 1 || s.h < 1) return this.app.toast('Select a box first, then press Crop'); this.commit(); const q = { x: s.x, y: s.y, w: s.w, h: s.h }; this.sel = null; this.step(() => whole(this.doc, 'crop', q)); this.fit(); }
	async resize() {
		this.commit(); const { w, h } = this.doc, D = this.app.model.design.display;
		const r = await this.app.dialog('Size', `<div class="f"><span>What</span><select name="k"><option value="resize">The picture gets bigger or smaller</option><option value="canvas">Only the sheet, the drawing stays</option></select></div><div class="f"><span>Width</span><input type="number" name="w" min="1" max="4096" value="${w}"></div><div class="f"><span>Height</span><input type="number" name="h" min="1" max="4096" value="${h}"></div><div class="f"><span>Keep the form</span><input type="checkbox" name="r" checked></div><div class="f"><span>Hard pixels</span><input type="checkbox" name="p"></div><p class="hint">Now ${w} × ${h}. The screen is ${D.w} × ${D.h}.</p>`, [['cancel', 'Cancel'], ['ok', 'OK', 'primary']]);
		if (r.button !== 'ok') return; let W = clampN(Math.round(+r.data.w) || w, 1, 4096), H = clampN(Math.round(+r.data.h) || h, 1, 4096);
		if (r.data.r && r.data.k === 'resize') { if (W !== w) H = clampN(Math.round((h * W) / w), 1, 4096); else if (H !== h) W = clampN(Math.round((w * H) / h), 1, 4096); }
		this.step(() => whole(this.doc, r.data.k, { w: W, h: H, pixels: !!r.data.p, colour: this.clear ? null : this.c2 })); this.fit();
	}
	del() { if (this.obj) { const o = this.obj; this.obj = null; if (o.was) { this.hist.push(o.was); this.redos = []; this.dirty = true; } this.fresh(); this.sync(); return; } const s = this.sel || { x: 0, y: 0, w: this.doc.w, h: this.doc.h }; this.step(() => { this.L.img = wipe(this.L.img, s, this.under()); }); this.sel = null; }
	copy(cut) {
		let m = null;
		if (this.obj?.img) m = this.obj.angle ? rotate(this.obj.img, this.obj.angle) : this.obj.img; else if (this.obj) { this.commit(); m = flatten(this.doc.layers); } else m = this.sel ? cutOut(this.L.img, this.sel) : flatten(this.doc.layers);
		clip = m; if (cut && (this.sel || this.obj)) this.del();
		pictureFile(m, 'png').then((b) => navigator.clipboard?.write?.([new ClipboardItem({ 'image/png': b })])).catch(() => {});
		this.app.toast(cut ? 'Cut out' : 'Copied');
	}
	paste() { if (!clip) return this.app.toast('Nothing is copied yet'); this.setImg(clip, Math.max(0, (this.doc.w - clip.w) >> 1), Math.max(0, (this.doc.h - clip.h) >> 1)); }
	file(done) { const f = document.createElement('input'); f.type = 'file'; f.accept = ACCEPT + ',.zlpaint'; f.onchange = () => f.files[0] && done(f.files[0]); f.click(); }
	async read(f) { const r = await openFile(f); return r.pdf ? this.app.images.pdf(r) : r.frames[0].img; }
	async insert(f) { try { if (/\.zlpaint$/i.test(f.name)) return this.project(await f.text()); let m = await this.read(f); if (!m) return; const k = Math.min(1, this.doc.w / m.w, this.doc.h / m.h); if (k < 1) m = resize(m, Math.max(1, Math.round(m.w * k)), Math.max(1, Math.round(m.h * k))); this.setImg(m, (this.doc.w - m.w) >> 1, (this.doc.h - m.h) >> 1); } catch (e) { this.app.toast('Not opened: ' + e.message, true); } }
	async text([x, y]) {
		const r = await this.app.dialog('Text', `<div class="f stack"><span>Text (any language)</span><textarea name="t" rows="2"></textarea></div><div class="f"><span>Height (px)</span><input type="number" name="s" value="${this.textSize || Math.max(12, Math.round(this.doc.h / 10))}" min="5" max="1000"></div><div class="f"><span>Font</span><select name="f"><option value="sans">Sans</option><option value="serif">Serif</option><option value="mono">Code</option></select></div><div class="f"><span>Bold</span><input type="checkbox" name="b"></div>`, [['cancel', 'Cancel'], ['ok', 'Put on the sheet', 'primary']]);
		if (r.button !== 'ok' || !r.data.t?.trim()) return;
		this.textSize = clampN(Number(r.data.s) || 16, 5, 1000);
		try { const m = trim(await drawText(r.data.t, { size: this.textSize, colour: toHex({ ...parseColor(this.c1), a: 1 }), opacity: this.opa / 100, family: r.data.f, bold: !!r.data.b })); this.setImg(m, Math.round(x), Math.round(y)); } catch (e) { this.app.toast('Text not added: ' + e.message, true); }
	}
	async menu() {
		const D = this.app.model.design.display, item = (k, t, s) => `<button class="btn" value="${k}"><b>${t}</b><small>${s}</small></button>`;
		const r = await this.app.dialog('File', `<div class="p-menu">${item('new', 'New sheet', `white, ${D.w} × ${D.h}`)}${item('clear', 'New see-through sheet', `${D.w} × ${D.h}`)}${item('open', 'Open a file', 'picture, SVG, PDF or .zlpaint')}${item('png', 'Save PNG', 'exact, see-through')}${item('jpg', 'Save JPG', 'small, for photos')}${item('bmp', 'Save BMP', 'for the SD card')}${item('project', 'Save with layers', '.zlpaint, to go on later')}${item('icon', 'Make an icon of it', 'one colour, for texts and buttons')}${item('effects', 'More changes', 'crop, colours, 30 effects, formats')}</div>`, []);
		const k = r.button; if (!k || k === 'cancel') return; this.commit(); const m = flatten(this.doc.layers), nm = (this.name || 'drawing').trim().replace(/[^\p{L}\p{N}_\- .]+/gu, '').replace(/\s+/g, '-') || 'drawing';
		if (k === 'new' || k === 'clear') { if (this.dirty && !(await this.app.confirm('New sheet?', 'The drawing on this one goes away.', 'New sheet'))) return; this.id = null; this.start(newDoc(D.w, D.h, k === 'new' ? '#ffffff' : null), 'drawing'); }
		else if (k === 'open') this.file(async (f) => { try { if (/\.zlpaint$/i.test(f.name)) return this.project(await f.text()); const p = await this.read(f); if (p) { this.id = null; this.start({ w: p.w, h: p.h, layers: [{ name: 'Background', img: p, on: true, opa: 100 }], at: 0 }, f.name.replace(/\.[^.]+$/, '')); } } catch (e) { this.app.toast('Not opened: ' + e.message, true); } });
		else if (k === 'png' || k === 'jpg') download(await pictureFile(k === 'jpg' ? flatten([layer('b', m.w, m.h, '#ffffff'), { img: m, on: true, opa: 100 }]) : m, k, 90), `${nm}.${k}`);
		else if (k === 'bmp') download(F.encodeBMP(m, 24, {}), nm + '.bmp', 'image/bmp');
		else if (k === 'project') download(JSON.stringify({ format: 'zerolag-ui-paint', version: 1, name: this.name, w: this.doc.w, h: this.doc.h, at: this.doc.at, layers: this.doc.layers.map((l) => ({ name: l.name, on: l.on, opa: l.opa, qoi: b64(F.encodeQOI(l.img)) })) }), nm + '.zlpaint', 'application/json');
		else if (k === 'icon') { const n = this.name; this.close(true); this.app.images.drawIcon(m, n); }
		else if (k === 'effects') { const id = this.id, name = this.name, onDone = this.onDone; await this.close(true); this.app.images.editor.open({ id, name, frames: [{ img: m, ms: 100 }], onDone }); }
	}
	project(t) { const j = JSON.parse(t); if (j.format !== 'zerolag-ui-paint' || !Array.isArray(j.layers) || !j.layers.length) throw new Error('this is not a drawing of this Paint'); const L = j.layers.slice(0, 16).map((l) => ({ name: String(l.name).slice(0, 40), on: !!l.on, opa: clampN(+l.opa || 0, 0, 100), img: F.readQOI(unb64(l.qoi)) })); if (L.some((l) => l.img.w !== L[0].img.w || l.img.h !== L[0].img.h)) throw new Error('its layers are not all the same size'); this.start({ w: L[0].img.w, h: L[0].img.h, layers: L, at: clampN(j.at | 0, 0, L.length - 1) }, String(j.name || 'drawing')); }
	start(doc, name) { this.doc = doc; this.name = name; this.root.querySelector('.design-name').value = name; this.root.querySelector('[data-a=done]').textContent = this.id ? 'Update' : 'Use in design'; this.hist = []; this.redos = []; this.dirty = false; this.obj = this.sel = this.poly = null; this.clear = hasAlpha(doc.layers[0].img); this.fresh(); this.fit(); this.sync(); this.layers(); }
	done() {
		this.commit(); const app = this.app, mono = app.toolkit().mono, m = flatten(this.doc.layers), a = hasAlpha(m);
		if (mono && (m.w > 128 || m.h > 64)) return app.toast('An OLED takes pictures up to 128 × 64. Use Size first.', true);
		try { app.images.editor.svg = null; app.images.editor.onDone = this.onDone; const old = this.id && findImage(app.model.design, this.id), fmt = mono ? 'mono_page' : old && !(a && !F.pixelFormat(old.fmt).alpha) ? old.fmt : a ? 'argb8888' : 'rgb565', id = app.images.store(this.id, this.name, fmt, [{ img: m, ms: 100 }], { bg: '#ffffff' }); this.dirty = false; this.close(true); this.onDone?.(id); }
		catch (e) { app.toast('Not saved: ' + e.message, true); }
	}

	/* ------------------------------------------------------------ layers */
	layers(small) {
		const L = this.doc.layers, box = this.lay; box.hidden = !this.showLayers; if (box.hidden) return;
		if (small && box.children.length) { const c = box.querySelector('[aria-current] canvas'); if (c) c.replaceWith(this.thumb(this.L.img)); return; }
		box.innerHTML = `<h3>Layers <button class="mini" type="button" data-l="add" title="New layer">${icon('plus')}</button></h3><ul></ul><div class="p-size" title="How much of this layer shows"><input type="range" min="0" max="100" value="${this.L.opa}" aria-label="Layer opacity"><b>${this.L.opa} %</b></div><div class="row-btns"><button class="btn" type="button" data-l="up" title="Up">${icon('up')}</button><button class="btn" type="button" data-l="down" title="Down">${icon('down')}</button><button class="btn" type="button" data-l="merge" title="Together with the one below"${this.doc.at ? '' : ' disabled'}>Merge</button><button class="btn" type="button" data-l="remove" title="Delete the layer"${L.length > 1 ? '' : ' disabled'}>${icon('trash')}</button></div>`;
		const ul = box.querySelector('ul');
		for (let i = L.length - 1; i >= 0; i--) { const l = L[i], li = document.createElement('li'); if (i === this.doc.at) li.setAttribute('aria-current', 'true'); li.append(this.thumb(l.img)); li.insertAdjacentHTML('beforeend', `<span>${esc(l.name)}</span><button class="mini" type="button" title="${l.on ? 'Hide' : 'Show'}">${icon(l.on ? 'eye' : 'eyeoff')}</button>`); li.onclick = (e) => { if (e.target.closest('button')) this.step(() => { l.on = !l.on; this.doc.layers[i].on = l.on; }); else { this.commit(); this.doc.at = i; this.layers(); } }; li.ondblclick = async () => { const r = await this.app.dialog('Name of the layer', `<div class="f"><span>Name</span><input name="n" value="${esc(l.name)}" maxlength="40"></div>`, [['cancel', 'Cancel'], ['ok', 'OK', 'primary']]); if (r.button === 'ok' && r.data.n.trim()) { this.doc.layers[i].name = r.data.n.trim(); this.layers(); } }; ul.append(li); }
		const act = { add: () => this.step(() => { try { layerStep(this.doc, { add: true }); } catch (e) { this.app.toast(e.message, true); } }), remove: () => this.step(() => layerStep(this.doc, { remove: true })), merge: () => this.step(() => layerStep(this.doc, { merge: true })), up: () => this.shift(1), down: () => this.shift(-1) };
		for (const b of box.querySelectorAll('[data-l]')) b.onclick = () => act[b.dataset.l]();
		const o = box.querySelector('input[type=range]'); let was = null; o.oninput = () => { if (!was) { this.commit(); was = this.snap(); } this.L.opa = Number(o.value); o.nextSibling.textContent = o.value + ' %'; this.fresh(); }; o.onchange = () => { if (was) { this.hist.push(was); this.redos = []; this.dirty = true; was = null; this.sync(); } };
	}
	shift(d) { const i = this.doc.at, j = i + d; if (j < 0 || j >= this.doc.layers.length) return; this.step(() => { const L = this.doc.layers; [L[i], L[j]] = [L[j], L[i]]; this.doc.at = j; }); }
	thumb(m) { const k = Math.min(1, 44 / m.w, 32 / m.h), c = toCanvas(k < 1 ? resize(m, Math.max(1, Math.round(m.w * k)), Math.max(1, Math.round(m.h * k))) : m); return c; }

	key(e) {
		if (document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range') return;
		const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey, eat = (f) => { e.preventDefault(); e.stopPropagation(); f(); };
		if (mod) { const M = { z: () => (e.shiftKey ? this.redo() : this.undo()), y: () => this.redo(), c: () => this.copy(), x: () => this.copy(true), a: () => { this.setTool('select'); this.sel = { x: 0, y: 0, w: this.doc.w, h: this.doc.h }; this.draw(); }, s: () => this.done(), '=': () => this.zoomBy(1.5), '+': () => this.zoomBy(1.5), '-': () => this.zoomBy(1 / 1.5), 0: () => this.fit() }; if (k === 'v') { e.stopPropagation(); return; } if (M[k]) eat(M[k]); else e.stopPropagation(); return; }
		if (k === ' ') return eat(() => { this.space = true; this.draw(); });
		const by = e.shiftKey ? 10 : 1, A = { arrowleft: [-by, 0], arrowright: [by, 0], arrowup: [0, -by], arrowdown: [0, by] }[k];
		if (A && (this.sel || this.obj)) return eat(() => { if (this.sel) this.lift(); const o = this.obj; if (o.pts) o.pts = o.pts.map((p) => [p[0] + A[0], p[1] + A[1]]); else { o.x += A[0]; o.y += A[1]; } this.show(); });
		const S = { b: 'brush', p: 'pencil', e: 'eraser', g: 'fill', f: 'fill', t: 'text', i: 'pick', h: 'hand', s: 'select', l: 'free' };
		if (S[k]) return eat(() => this.setTool(S[k]));
		const O = { r: () => { this.shape = 'rect'; this.setTool('shape'); }, o: () => { this.shape = 'oval'; this.setTool('shape'); }, x: () => this.swap(), '[': () => { this.size -= Math.max(1, this.size * 0.15); this.sync(); this.restyle(); this.draw(); }, ']': () => { this.size += Math.max(1, this.size * 0.15); this.sync(); this.restyle(); this.draw(); }, delete: () => this.del(), backspace: () => this.del(), enter: () => { this.commit(); this.draw(); }, escape: () => { if (this.obj || this.poly) this.undo(); else if (this.sel) { this.sel = null; this.draw(); } } };
		if (O[k]) return eat(O[k]);
		e.stopPropagation();
	}
}
