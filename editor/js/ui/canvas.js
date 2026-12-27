/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The canvas: shows the screen through the renderer and handles select,
 * move, resize, rubber-band select, pan and pinch zoom with one set of
 * pointer events, so mouse, touch and pen all work the same. */

import { icon } from './icons.js';
import { updateWidgets } from '../core/commands.js';
import { gridBackground, snapTo } from '../core/grid.js';

const $ = (id) => document.getElementById(id);
const DIRS = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

export class CanvasView {
	constructor(app) {
		this.app = app;
		this.vp = $('viewport');
		this.device = $('device');
		this.frame = $('frame');
		this.cv = $('screen');
		this.ctx = this.cv.getContext('2d');
		this.ov = $('overlay');
		this.bar = $('stage-bar');
		this.zoom = 1;
		this.fit = true;
		this.drag = null;
		this.touches = new Map();
		this.buildBar();
		this.bind();

		const bus = app.bus;
		bus.on('design:loaded', () => { this.fit = true; this.render(); });
		bus.on('design:changed', () => this.render());
		bus.on('screen:changed', () => this.render());
		bus.on('selection:changed', () => this.drawSel());
		let raf = 0;
		new ResizeObserver(() => {
			if (!this.fit) return;
			cancelAnimationFrame(raf);
			raf = requestAnimationFrame(() => this.render());
		}).observe(this.vp);
	}

	get d() { return this.app.model.design; }
	get s() { return this.app.screen(); }

	/* ------------------------------------------------------------ bar */

	buildBar() {
		this.bar.innerHTML = `
			<div class="screens" id="screen-tabs" role="tablist" aria-label="Screens"></div>
			<button class="mini" id="add-screen" title="Add screen">${icon('plus')}</button>
			<span class="sep"></span>
			<button class="mini" id="zoom-out" title="Zoom out (Ctrl -)">${icon('minus')}</button>
			<span class="zoomv" id="zoomv">100%</span>
			<button class="mini" id="zoom-in" title="Zoom in (Ctrl +)">${icon('plus')}</button>
			<button class="mini" id="zoom-fit" title="Fit to view (Ctrl 0)">${icon('fit')}</button>
			<span class="sep"></span>
			<button class="mini" id="tg-grid" title="Show grid (G)">${icon('grid')}</button>
			<button class="mini" id="tg-snap" title="Snap to grid (S). Hold Alt while dragging for free move.">${icon('snap')}</button>
			<span class="info" id="stage-info"></span>`;
		$('zoom-in').onclick = () => this.setZoom(this.zoom * 1.25);
		$('zoom-out').onclick = () => this.setZoom(this.zoom / 1.25);
		$('zoom-fit').onclick = () => { this.fit = true; this.render(); };
		$('tg-grid').onclick = () => this.app.toggleGrid('show');
		$('tg-snap').onclick = () => this.app.toggleGrid('snap');
		$('add-screen').onclick = () => this.app.addScreen();
	}

	updateBar() {
		const d = this.d, tabs = $('screen-tabs');
		tabs.innerHTML = '';
		for (const s of d.screens) {
			const b = document.createElement('button');
			b.textContent = s.name;
			b.setAttribute('role', 'tab');
			b.setAttribute('aria-selected', s.id === this.app.state.screen);
			b.onclick = () => this.app.setScreen(s.id);
			tabs.append(b);
		}
		$('zoomv').textContent = Math.round(this.zoom * 100) + '%';
		$('tg-grid').setAttribute('aria-pressed', !!d.grid.show);
		$('tg-snap').setAttribute('aria-pressed', !!d.grid.snap);
		const b = this.app.board();
		$('stage-info').textContent = d.display.w + ' × ' + d.display.h + (b ? ' · ' + b.name : '') + ' · ' + this.s.widgets.length + ' widgets';
	}

	/* ------------------------------------------------------------ zoom */

	fitZoom() {
		const { w, h } = this.d.display;
		const pad = (innerWidth < 768 || innerHeight <= 520 ? 36 : 56) + 28;
		const aw = Math.max(60, this.vp.clientWidth - pad), ah = Math.max(60, this.vp.clientHeight - pad);
		let z = Math.min(aw / w, ah / h);
		z = Math.min(z, this.app.toolkit().mono ? 6 : 3);
		return Math.max(0.1, z);
	}

	setZoom(z) {
		this.fit = false;
		this.zoom = Math.max(0.1, Math.min(12, z));
		this.render();
	}

	/* ---------------------------------------------------------- render */

	render() {
		const d = this.d;
		if (!d) return;
		if (this.fit) this.zoom = this.fitZoom();
		const { w: W, h: H } = d.display, z = this.zoom, mono = this.app.toolkit().mono;
		this.frame.style.width = W * z + 'px';
		this.frame.style.height = H * z + 'px';
		this.device.classList.toggle('mono', mono);
		this.cv.classList.toggle('px', mono);
		let k = 1;
		if (!mono) {
			k = Math.min(z * (devicePixelRatio || 1), 4);
			while (W * k * H * k > 16e6) k *= 0.8;
		}
		const cw = Math.max(1, Math.round(W * k)), ch = Math.max(1, Math.round(H * k));
		if (this.cv.width !== cw || this.cv.height !== ch) { this.cv.width = cw; this.cv.height = ch; }
		this.ctx.setTransform(k, 0, 0, k, 0, 0);
		this.app.renderer.draw(this.ctx, d, this.s);
		this.drawGrid();
		this.drawSel();
		this.updateBar();
	}

	/* The grid is a CSS background on the overlay (an SVG tile from the
	 * grid style plugin). It is redrawn only when its look or the zoom
	 * changes. preview = settings not saved yet (colour / opacity while
	 * the slider moves). */
	drawGrid(preview) {
		const g = preview ? { ...this.d.grid, ...preview } : this.d.grid, ov = this.ov;
		ov.classList.toggle('grid', !!g.show);
		if (!g.show) { ov.style.backgroundImage = ''; this.gridKey = ''; return; }
		const step = this.app.gridStep();
		const key = [g.style, g.color, g.opacity, g.majorEvery, step, this.zoom].join('|');
		if (key === this.gridKey) return;
		this.gridKey = key;
		const bg = gridBackground(g, step, this.zoom, this.app.reg.gridStyles.get(g.style));
		ov.style.backgroundImage = bg.image;
		ov.style.backgroundSize = bg.size;
	}

	drawSel() {
		const d = this.d;
		if (!d) return;
		const z = this.zoom, sel = this.app.state.sel, one = sel.length === 1;
		const dragging = this.drag && (this.drag.mode === 'move' || this.drag.mode === 'resize');
		const lastSel = this.s.widgets.filter((w) => sel.includes(w.id)).pop()?.id;
		let html = '';
		for (const w of this.s.widgets) {
			if (!sel.includes(w.id)) continue;
			const tagBelow = w.y * z < 22;
			html += `<div class="sel${one ? '' : ' multi'}" style="left:${w.x * z}px;top:${w.y * z}px;width:${w.w * z}px;height:${w.h * z}px">`;
			if (one) {
				html += `<span class="tag${tagBelow ? ' below' : ''}">${w.id}</span>`;
				for (const dir of DIRS) {
					const lx = dir.includes('w') ? 0 : dir.includes('e') ? 100 : 50;
					const ly = dir.includes('n') ? 0 : dir.includes('s') ? 100 : 50;
					html += `<i class="h" data-d="${dir}" data-id="${w.id}" style="left:${lx}%;top:${ly}%"></i>`;
				}
			}
			/* one tap deletes the selection (goes through undo like Delete) */
			if (w.id === lastSel && !dragging) {
				const n = sel.length > 1 ? ' ' + sel.length : '';
				html += `<button class="del${tagBelow ? ' below' : ''}" type="button" title="Delete${n ? n + ' widgets' : ' widget'} (Delete key)" aria-label="Delete">${icon('trash')}${n ? `<b>${sel.length}</b>` : ''}</button>`;
			}
			html += '</div>';
		}
		if (!this.s.widgets.length) {
			const coarse = matchMedia('(pointer: coarse)').matches;
			html += `<div class="empty-hint">${coarse ? 'Tap Widgets below, then tap a widget to add it' : 'Drag a widget here from the list'}</div>`;
		}
		if (this.drag?.mode === 'marquee' && this.drag.box) {
			const b = this.drag.box;
			html += `<div class="marquee" style="left:${b.x * z}px;top:${b.y * z}px;width:${b.w * z}px;height:${b.h * z}px"></div>`;
		}
		this.ov.innerHTML = html;
	}

	/* -------------------------------------------------------- geometry */

	toDesign(cx, cy) {
		const r = this.frame.getBoundingClientRect();
		return { x: (cx - r.left) / this.zoom, y: (cy - r.top) / this.zoom };
	}

	isOverFrame(cx, cy) {
		const r = this.vp.getBoundingClientRect();
		return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom;
	}

	hit(p) {
		const list = this.s.widgets;
		for (let i = list.length - 1; i >= 0; i--) {
			const w = list[i];
			if (w.hidden) continue;
			const pad = Math.max(0, 6 / this.zoom - Math.min(w.w, w.h) / 2);
			if (p.x >= w.x - pad && p.x <= w.x + w.w + pad && p.y >= w.y - pad && p.y <= w.y + w.h + pad) return w.id;
		}
		return null;
	}

	snap(v, e) {
		if (!this.d.grid.snap || e?.altKey) return Math.round(v);
		return snapTo(v, this.app.gridStep());
	}

	/* centre of what is visible of the screen (for tap-to-add) */
	visibleCenter() {
		const r = this.vp.getBoundingClientRect(), f = this.frame.getBoundingClientRect();
		const x = (Math.max(r.left, f.left) + Math.min(r.right, f.right)) / 2;
		const y = (Math.max(r.top, f.top) + Math.min(r.bottom, f.bottom)) / 2;
		return this.toDesign(x, y);
	}

	/* ---------------------------------------------------------- events */

	bind() {
		const ov = this.ov;
		ov.addEventListener('pointerdown', (e) => this.down(e));
		ov.addEventListener('pointermove', (e) => this.move(e));
		ov.addEventListener('pointerup', (e) => this.up(e));
		ov.addEventListener('pointercancel', (e) => this.up(e, true));
		ov.addEventListener('dblclick', (e) => {
			const id = this.hit(this.toDesign(e.clientX, e.clientY));
			if (id) { this.app.select([id]); this.app.bus.emit('props:focus', 'text'); }
		});
		this.vp.addEventListener('wheel', (e) => {
			if (!(e.ctrlKey || e.metaKey)) return;
			e.preventDefault();
			this.setZoom(this.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
		}, { passive: false });
		/* a tap on the empty stage around the device clears the selection */
		this.vp.addEventListener('pointerdown', (e) => {
			if (e.target === this.vp || e.target.id === 'spacer') this.app.select([]);
		});
	}

	tip(e, text) {
		if (!this.tipEl) { this.tipEl = document.createElement('div'); this.tipEl.className = 'size-tip'; document.body.append(this.tipEl); }
		this.tipEl.hidden = !text;
		if (text) { this.tipEl.textContent = text; this.tipEl.style.left = e.clientX + 'px'; this.tipEl.style.top = e.clientY + 'px'; }
	}

	down(e) {
		if (e.button > 0) return;
		this.ov.focus({ preventScroll: true });
		if (e.pointerType === 'touch') {
			this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
			if (this.touches.size === 2) {
				this.cancelDrag();
				const [a, b] = [...this.touches.values()];
				this.drag = { mode: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), z0: this.zoom };
				return;
			}
		}
		if (e.target.closest('.del')) {
			e.preventDefault(); e.stopPropagation();
			this.app.deleteSelected();
			return;
		}
		const app = this.app, p = this.toDesign(e.clientX, e.clientY);
		const handle = e.target.classList.contains('h') ? e.target : null;
		this.ov.setPointerCapture(e.pointerId);

		if (handle) {
			const w = app.widget(handle.dataset.id);
			this.drag = { mode: 'resize', dir: handle.dataset.d, id: w.id, p0: p, o: { x: w.x, y: w.y, w: w.w, h: w.h }, moved: false };
			e.preventDefault();
			return;
		}

		const id = this.hit(p);
		if (id) {
			let sel = app.state.sel;
			if (e.shiftKey || e.ctrlKey || e.metaKey) {
				sel = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id];
				app.select(sel);
				if (!sel.includes(id)) return;
			} else if (!sel.includes(id)) {
				app.select([id]);
				sel = [id];
			}
			const orig = new Map(this.s.widgets.filter((w) => sel.includes(w.id)).map((w) => [w.id, { x: w.x, y: w.y, w: w.w, h: w.h }]));
			this.drag = { mode: 'move', p0: p, lead: id, orig, moved: false };
			e.preventDefault();
			return;
		}

		if (e.pointerType === 'mouse') {
			if (!e.shiftKey) app.select([]);
			this.drag = { mode: 'marquee', p0: p, base: e.shiftKey ? [...app.state.sel] : [], box: null };
		} else {
			this.drag = { mode: 'pan', c0: { x: e.clientX, y: e.clientY }, s0: { x: this.vp.scrollLeft, y: this.vp.scrollTop }, moved: false };
		}
	}

	move(e) {
		if (e.pointerType === 'touch' && this.touches.has(e.pointerId)) this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
		const dr = this.drag;
		if (!dr) return;
		const p = this.toDesign(e.clientX, e.clientY);
		const { w: W, h: H } = this.d.display;

		if (dr.mode === 'pinch') {
			if (this.touches.size < 2) return;
			const [a, b] = [...this.touches.values()];
			this.setZoom(dr.z0 * Math.hypot(a.x - b.x, a.y - b.y) / (dr.d0 || 1));
			return;
		}

		if (dr.mode === 'pan') {
			const dx = e.clientX - dr.c0.x, dy = e.clientY - dr.c0.y;
			if (Math.hypot(dx, dy) > 6) dr.moved = true;
			this.vp.scrollLeft = dr.s0.x - dx;
			this.vp.scrollTop = dr.s0.y - dy;
			return;
		}

		if (dr.mode === 'marquee') {
			const x = Math.min(dr.p0.x, p.x), y = Math.min(dr.p0.y, p.y);
			dr.box = { x, y, w: Math.abs(p.x - dr.p0.x), h: Math.abs(p.y - dr.p0.y) };
			const hits = this.s.widgets.filter((w) => !w.hidden && w.x < x + dr.box.w && w.x + w.w > x && w.y < y + dr.box.h && w.y + w.h > y).map((w) => w.id);
			this.app.select([...new Set([...dr.base, ...hits])], true);
			this.drawSel();
			return;
		}

		const dx = p.x - dr.p0.x, dy = p.y - dr.p0.y;
		if (!dr.moved && Math.hypot(dx, dy) * this.zoom < 3) return;
		dr.moved = true;

		if (dr.mode === 'move') {
			const lead = dr.orig.get(dr.lead);
			let mx = this.snap(lead.x + dx, e) - lead.x, my = this.snap(lead.y + dy, e) - lead.y;
			/* keep the whole group on the screen */
			let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
			for (const o of dr.orig.values()) { x0 = Math.min(x0, o.x); y0 = Math.min(y0, o.y); x1 = Math.max(x1, o.x + o.w); y1 = Math.max(y1, o.y + o.h); }
			mx = Math.max(-x0, Math.min(W - x1, mx)); if (x1 - x0 > W) mx = -x0;
			my = Math.max(-y0, Math.min(H - y1, my)); if (y1 - y0 > H) my = -y0;
			for (const w of this.s.widgets) {
				const o = dr.orig.get(w.id);
				if (o) { w.x = o.x + mx; w.y = o.y + my; }
			}
			const lw = this.app.widget(dr.lead);
			this.tip(e, 'x ' + lw.x + '  y ' + lw.y);
		} else if (dr.mode === 'resize') {
			const w = this.app.widget(dr.id), o = dr.o, min = this.app.toolkit().mono ? 1 : 4;
			let x = o.x, y = o.y, r = o.x + o.w, b = o.y + o.h;
			if (dr.dir.includes('e')) r = Math.min(W, Math.max(x + min, this.snap(r + dx, e)));
			if (dr.dir.includes('s')) b = Math.min(H, Math.max(y + min, this.snap(b + dy, e)));
			if (dr.dir.includes('w')) x = Math.max(0, Math.min(r - min, this.snap(x + dx, e)));
			if (dr.dir.includes('n')) y = Math.max(0, Math.min(b - min, this.snap(y + dy, e)));
			Object.assign(w, { x, y, w: r - x, h: b - y });
			this.tip(e, w.w + ' × ' + w.h);
		}
		this.app.renderer.draw(this.ctx, this.d, this.s);
		this.drawSel();
		this.app.bus.emit('widget:live', dr.mode);
	}

	up(e, cancel) {
		this.touches.delete(e.pointerId);
		const dr = this.drag;
		if (!dr) return;
		if (dr.mode === 'pinch') { if (this.touches.size < 2) this.drag = null; return; }
		this.drag = null;
		this.tip(e, '');
		if (dr.mode === 'pan') { if (!dr.moved) this.app.select([]); return; }
		if (dr.mode === 'marquee') { this.drawSel(); this.app.select(this.app.state.sel); return; }
		if (!dr.moved) return;

		const sid = this.app.state.screen;
		const changes = [];
		if (dr.mode === 'move') {
			for (const [id, o] of dr.orig) {
				const w = this.app.widget(id);
				if (w && (w.x !== o.x || w.y !== o.y)) changes.push({ id, before: { x: o.x, y: o.y }, after: { x: w.x, y: w.y } });
			}
		} else {
			const w = this.app.widget(dr.id), o = dr.o;
			if (w.x !== o.x || w.y !== o.y || w.w !== o.w || w.h !== o.h) changes.push({ id: w.id, before: o, after: { x: w.x, y: w.y, w: w.w, h: w.h } });
		}
		if (cancel) {
			/* put everything back, record nothing */
			for (const c of changes) Object.assign(this.app.widget(c.id), c.before);
			this.render();
			return;
		}
		if (changes.length) this.app.cmds.push(updateWidgets(sid, changes, dr.mode === 'move' ? 'Move' : 'Resize'));
	}

	cancelDrag() {
		const dr = this.drag;
		if (!dr) return;
		if (dr.mode === 'move') for (const [id, o] of dr.orig) Object.assign(this.app.widget(id), o);
		if (dr.mode === 'resize') Object.assign(this.app.widget(dr.id), dr.o);
		this.drag = null;
		this.render();
	}
}
