/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The canvas: shows the screen through the renderer and handles select,
 * move, resize, rubber-band select, pan and pinch zoom with one set of
 * pointer events, so mouse, touch and pen all work the same. It also draws
 * the display shape mask (the part a round or polygon panel does not show
 * is dimmed), marks widgets outside the shape in red, and lets you tap the
 * points of a custom shape. */

import { icon } from './icons.js';
import { updateWidgets, updateDesign, setWidgets } from '../core/commands.js';
import { withTeam } from '../core/team.js';
import { buildOrder, isSeen, parentOf, family, roots, containerAt, canBeInside, pops, flows, headOf, pagesOf, childrenOf, moveChanges } from '../core/nest.js';
import { gridBackground, snapTo } from '../core/grid.js';
import { outlineOf, outsideWidgets, isRect, svgPath, toFraction, fromFraction } from '../core/shape.js';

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
		this.mask = $('shape-mask');
		this.shapeEdit = false; /* tapping the points of a custom shape */
		this.multi = false; /* touch: each tap adds to the selection */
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
			<div class="screens displays" id="display-tabs" role="tablist" aria-label="Displays" hidden></div>
			<div class="screens" id="screen-tabs" role="tablist" aria-label="Screens"></div>
			<button class="mini" id="add-screen" title="Add screen">${icon('plus')}</button>
			<button class="mini go" id="tg-play" title="Play: use the design as a running app (P)">${icon('play')} Play</button>
			<span class="sep"></span>
			<button class="mini" id="zoom-out" title="Zoom out (Ctrl -)">${icon('minus')}</button>
			<span class="zoomv" id="zoomv">100%</span>
			<button class="mini" id="zoom-in" title="Zoom in (Ctrl +)">${icon('plus')}</button>
			<button class="mini" id="zoom-fit" title="Fit to view (Ctrl 0)">${icon('fit')}</button>
			<span class="sep"></span>
			<button class="mini" id="tg-grid" title="Show grid (G)">${icon('grid')}</button>
			<button class="mini" id="tg-snap" title="Snap to grid (S). Hold Alt while dragging for free move.">${icon('snap')}</button>
			<button class="mini" id="tg-multi" title="Select several: each tap adds or removes a widget (like Shift + click)">${icon('multi')}</button>
			<span class="info" id="stage-info"></span>`;
		$('tg-play').onclick = () => this.app.play.start();
		$('zoom-in').onclick = () => this.setZoom(this.zoom * 1.25);
		$('zoom-out').onclick = () => this.setZoom(this.zoom / 1.25);
		$('zoom-fit').onclick = () => { this.fit = true; this.render(); };
		$('tg-grid').onclick = () => this.app.toggleGrid('show');
		$('tg-snap').onclick = () => this.app.toggleGrid('snap');
		$('add-screen').onclick = () => this.app.addScreen();
		$('tg-multi').onclick = () => { this.multi = !this.multi; this.updateBar(); this.app.toast(this.multi ? 'Select several: tap widgets to add or remove them' : 'Select one at a time'); };
	}

	updateBar() {
		const d = this.d, tabs = $('screen-tabs'), M = this.app.model, dt = $('display-tabs'), nd = 1 + (M.root.displays?.length || 0);
		dt.hidden = nd < 2; dt.innerHTML = '';
		for (let i = 0; nd > 1 && i < nd; i++) {
			const b = document.createElement('button');
			b.textContent = 'Display ' + (i + 1); b.title = i ? M.root.displays[i - 1].meta.name : M.root.meta.name;
			b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', i === M.at);
			b.onclick = () => M.openDisplay(i);
			dt.append(b);
		}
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
		$('tg-multi').setAttribute('aria-pressed', this.multi);
		const b = this.app.board(), sh = isRect(d.display) ? null : this.app.reg.shapes.get(d.display.shape.type);
		$('stage-info').textContent = d.display.w + ' × ' + d.display.h + (sh ? ' ' + sh.name.split(' (')[0].toLowerCase() : '') + (b ? ' · ' + b.name : '') + ' · ' + this.s.widgets.length + ' widgets';
	}

	/* ------------------------------------------------------------ zoom */

	fitZoom() {
		const { w, h } = this.d.display;
		/* while a custom shape is drawn, leave room for its bar under the screen */
		const pad = (innerWidth < 768 || innerHeight <= 520 ? 36 : 56) + 28 + (this.shapeEdit ? 84 : 0);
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
		if (this.shapeEdit && d.display.shape?.type !== 'custom') { this.shapeEdit = false; this.app.bus.emit('shape:edit', false); }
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
		if (this.app.play?.on) return this.app.play.draw();
		this.drawScreen();
		this.drawGrid();
		this.drawMask();
		this.drawSel();
		this.updateBar();
	}

	drawScreen(still = false) {
		const r = this.app.renderer;
		r.pages = this.app.state.pages; r.still = still;
		r.draw(this.ctx, this.d, this.s);
		r.pages = null; r.still = false;
	}
	get metrics() { const d = this.d.display; return this.app.toolkit().metrics(d.w, d.h); }

	/* The display shape on top of the preview (both renderers): the part
	 * the panel does not show is dimmed, the edge is a dashed line, and
	 * widgets that go outside get a red box (dashed = partly outside,
	 * solid = fully outside). While a custom shape is drawn, its points
	 * show as handles. Nothing of this goes into the preview pixels. */
	drawMask() {
		const d = this.d, z = this.zoom, W = d.display.w * z, H = d.display.h * z, m = this.mask;
		m.setAttribute('width', W); m.setAttribute('height', H);
		m.setAttribute('viewBox', `0 0 ${W} ${H}`);
		const custom = d.display.shape?.type === 'custom';
		const rect = isRect(d.display) && !this.shapeEdit, pts = rect ? [] : outlineOf(d.display, this.app.reg.shapes), shown = pts.length >= 3 && !(custom && (d.display.shape.points || []).length < 3);
		this.outside = outsideWidgets(d.display, this.s, this.app.reg.shapes);
		this.outBar();
		let html = '';
		if (shown) {
			const path = svgPath(pts, z);
			html += `<path class="dim" fill-rule="evenodd" d="M0 0H${W}V${H}H0Z${path}"/><path class="edge" d="${path}"/>`;
		}
		for (const w of this.s.widgets) {
			const c = this.outside.get(w.id);
			if (c) html += `<rect class="out ${c}" x="${w.x * z}" y="${w.y * z}" width="${w.w * z}" height="${w.h * z}"/>`;
		}
		if (this.shapeEdit && custom) {
			const P = (d.display.shape.points || []).map((f) => fromFraction(f, d.display.w, d.display.h));
			if (P.length) html += `<polyline class="pts-line" points="${P.map(([x, y]) => x * z + ',' + y * z).join(' ')}${P.length > 2 ? ' ' + P[0][0] * z + ',' + P[0][1] * z : ''}"/>`;
			P.forEach(([x, y], i) => { html += `<circle class="pt${i === 0 ? ' first' : ''}${this.drag?.mode === 'point' && this.drag.i === i ? ' on' : ''}" cx="${x * z}" cy="${y * z}" r="${matchMedia('(pointer: coarse)').matches ? 8 : 5.5}"/>`; });
		}
		m.innerHTML = html;
	}

	/* the bar over the canvas: how many widgets are off the screen, and a way back */
	outBar() {
		const el = $('out-bar'), n = this.shapeEdit ? 0 : this.outside.size;
		el.hidden = !n;
		if (n) el.querySelector('span').innerHTML = `${icon('warn')} ${n} widget${n === 1 ? ' is' : 's are'} outside the screen`;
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
		const box = (w, cls) => `<div class="${cls}" style="left:${w.x * z}px;top:${w.y * z}px;width:${w.w * z}px;height:${w.h * z}px"></div>`;
		/* what it is in, and where it would go when you let go now */
		const into = this.drag?.moved && this.drag.mode === 'move' ? this.drag.into : undefined, me = one && !this.shapeEdit && this.app.widget(sel[0]), home = me ? parentOf(this.s, me) : null;
		if (this.hint && this.app.widget(this.hint.parent)) html += box(this.app.widget(this.hint.parent), 'nest drop');
		if (into) { const p = this.app.widget(into.parent); if (p) html += box(p, 'nest drop'); } else if (home && into === undefined) html += box(home, 'nest');
		for (const w of this.s.widgets) {
			if (this.shapeEdit || !sel.includes(w.id)) continue;
			const tagBelow = w.y * z < 22;
			const tiny = Math.min(w.w, w.h) * z < (matchMedia('(pointer: coarse)').matches ? 64 : 30);
			html += `<div class="sel${one ? '' : ' multi'}${tiny ? ' tiny' : ''}" style="left:${w.x * z}px;top:${w.y * z}px;width:${w.w * z}px;height:${w.h * z}px">`;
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
		if (this.shapeEdit) {
			const n = (this.d.display.shape.points || []).length;
			html += `<div class="shape-bar" role="toolbar" aria-label="Custom display shape"><span>${n} point${n === 1 ? '' : 's'}${n < 3 ? ' · tap at least 3' : ''} · tap to add · drag to move · double-tap to remove</span>
				<button type="button" class="btn" data-sb="undo"${n ? '' : ' disabled'}>Remove last</button>
				<button type="button" class="btn" data-sb="clear"${n ? '' : ' disabled'}>Clear</button>
				<button type="button" class="btn primary" data-sb="done">Done</button></div>`;
		} else if (!this.s.widgets.length) {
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
		const pages = this.app.state.pages, list = buildOrder(this.s, pages);
		for (let i = list.length - 1; i >= 0; i--) {
			const w = list[i];
			if (!isSeen(this.s, w, pages)) continue;
			let cut = false;                     /* a part that its container cuts off */
			for (let q = parentOf(this.s, w); q && !cut; q = parentOf(this.s, q)) cut = p.x < q.x || p.x > q.x + q.w || p.y < q.y || p.y > q.y + q.h;
			if (cut) continue;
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
		ov.addEventListener('contextmenu', (e) => e.preventDefault());
		ov.addEventListener('pointerdown', (e) => this.down(e));
		ov.addEventListener('pointermove', (e) => this.move(e));
		ov.addEventListener('pointerup', (e) => this.up(e));
		ov.addEventListener('pointercancel', (e) => this.up(e, true));
		ov.addEventListener('dblclick', (e) => {
			if (this.shapeEdit) {
				const i = this.pointAt(this.toDesign(e.clientX, e.clientY));
				if (i >= 0) this.removePoint(i);
				return;
			}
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
		if (this.drag?.carry) {                     /* the group is on the mouse: a click puts it down, the right button takes it back */
			e.preventDefault(); this.placed = true;
			if (e.button > 0) this.cancelDrag(); else { this.move(e); this.drag.carry = false; this.drag.moved = true; this.up(e); }
			return;
		}
		if (e.button > 0 && !(e.button === 2 && !this.shapeEdit)) return;
		this.ov.focus({ preventScroll: true });
		if (e.button === 2) {                       /* the right button draws a box, over widgets too */
			e.preventDefault();
			this.ov.setPointerCapture(e.pointerId);
			this.drag = { mode: 'marquee', right: true, p0: this.toDesign(e.clientX, e.clientY), base: e.shiftKey ? [...this.app.state.sel] : [], box: null };
			return;
		}
		if (e.pointerType === 'touch') {
			this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
			if (this.touches.size === 2) {
				this.cancelDrag();
				const [a, b] = [...this.touches.values()];
				this.drag = { mode: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), z0: this.zoom };
				return;
			}
		}
		if (e.target.closest('.shape-bar')) {
			const b = e.target.closest('[data-sb]');
			if (b && !b.disabled) { e.preventDefault(); e.stopPropagation(); this.shapeAction(b.dataset.sb); }
			return;
		}
		if (this.shapeEdit) { this.downPoint(e); return; }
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
			if (e.shiftKey || e.ctrlKey || e.metaKey || this.multi) {
				const all = e.altKey ? [id] : withTeam(this.s, [id]);
				sel = sel.includes(id) ? sel.filter((x) => !all.includes(x)) : [...new Set([...sel, ...all])];
				app.select(sel);
				if (!sel.includes(id)) return;
			} else if (!sel.includes(id)) {
				sel = e.altKey ? [id] : withTeam(this.s, [id]);
				app.select(sel);
			}
			const orig = new Map(family(this.s, sel).map((w) => [w.id, { x: w.x, y: w.y, w: w.w, h: w.h }]));
			this.drag = { mode: 'move', p0: p, lead: id, orig, moved: false, before: JSON.parse(JSON.stringify(this.s.widgets)), roots: roots(this.s, sel), flow: this.s.widgets.some((w) => w.parent && sel.includes(w.id)), tab: this.tabAt(this.app.widget(id), p), mouse: e.pointerType === 'mouse' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !this.multi && sel.length > 1 };
			e.preventDefault();
			return;
		}

		if (e.pointerType === 'mouse') {
			if (!e.shiftKey) app.select([]);
			this.drag = { mode: 'marquee', p0: p, base: e.shiftKey ? [...app.state.sel] : [], box: null };
		} else {
			const pan = this.drag = { mode: 'pan', c0: { x: e.clientX, y: e.clientY }, s0: { x: this.vp.scrollLeft, y: this.vp.scrollTop }, moved: false };
			/* a finger that stays on an empty place, then moves: a box around widgets */
			setTimeout(() => { if (this.drag === pan && !pan.moved) { navigator.vibrate?.(8); this.app.select([]); this.drag = { mode: 'marquee', p0: p, base: [], box: null }; } }, 350);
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

		if (dr.mode === 'point') {
			const sh = this.d.display.shape, f = this.pointFrom(p, e);
			if (!dr.moved && Math.hypot(p.x - dr.p0.x, p.y - dr.p0.y) * this.zoom < 3) return;
			dr.moved = true;
			sh.points[dr.i] = f;
			this.drawMask();
			this.tip(e, 'x ' + Math.round(f[0] * W) + '  y ' + Math.round(f[1] * H));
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
			if (dr.right && !dr.box.w && !dr.box.h) return;
			const covers = (w) => w.x <= x && w.y <= y && w.x + w.w >= x + dr.box.w && w.y + w.h >= y + dr.box.h;      /* the box is drawn inside a big widget: not that one */
			const hits = this.s.widgets.filter((w) => !covers(w) && isSeen(this.s, w, this.app.state.pages) && w.x < x + dr.box.w && w.x + w.w > x && w.y < y + dr.box.h && w.y + w.h > y).map((w) => w.id);
			this.app.select(withTeam(this.s, [...new Set([...dr.base, ...hits])]), true);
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
			for (const [k, o] of dr.orig) if (dr.roots.includes(k)) { x0 = Math.min(x0, o.x); y0 = Math.min(y0, o.y); x1 = Math.max(x1, o.x + o.w); y1 = Math.max(y1, o.y + o.h); }
			mx = Math.max(-x0, Math.min(W - x1, mx)); if (x1 - x0 > W) mx = -x0;
			my = Math.max(-y0, Math.min(H - y1, my)); if (y1 - y0 > H) my = -y0;
			for (const w of this.s.widgets) {
				const o = dr.orig.get(w.id);
				if (o) { w.x = o.x + mx; w.y = o.y + my; }
			}
			const lw = this.app.widget(dr.lead);
			dr.into = this.dropPlace(dr);
			this.tip(e, 'x ' + lw.x + '  y ' + lw.y + (dr.into ? '  in ' + this.app.placeName(dr.into) : ''));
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
		this.drawScreen(dr.flow);
		this.drawMask();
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
		if (dr.mode === 'point') {
			if (!dr.moved) return this.drawMask();
			const after = JSON.parse(JSON.stringify(this.d.display.shape));
			if (cancel) { this.d.display.shape = dr.before; return this.render(); }
			this.app.cmds.push(updateDesign({ 'display.shape': dr.before }, { 'display.shape': after }, 'Move shape point'));
			return;
		}
		if (dr.mode === 'pan') { if (!dr.moved) this.app.select([]); return; }
		if (dr.mode === 'marquee') {
			const n = dr.box && (dr.box.w > 2 || dr.box.h > 2);
			if (dr.right && !n) { const id = this.hit(dr.p0); this.app.select(id ? withTeam(this.s, [id]) : []); return; }
			this.drawSel(); this.app.select(this.app.state.sel);
			const k = this.app.state.sel.length;
			if (n && k > 1) this.app.toast(matchMedia('(pointer: coarse)').matches ? `${k} widgets chosen: drag one, all go along` : `${k} widgets chosen: click one and they follow the mouse, click again to put them down`);
			return;
		}
		if (!dr.moved && dr.mouse && !cancel && dr.tab < 0) {      /* a click on several chosen ones: they follow the mouse */
			this.drag = { ...dr, carry: true, p0: this.toDesign(e.clientX, e.clientY) };
			this.ov.classList.add('carry');
			return;
		}
		this.ov.classList.remove('carry');
		if (!dr.moved) {
			/* a tap on a tab shows that tab */
			if (dr.mode === 'move' && dr.tab >= 0 && !cancel) { this.app.state.pages[dr.lead] = dr.tab; this.render(); this.app.bus.emit('selection:changed', this.app.state.sel); }
			return;
		}
		if (dr.mode === 'move' && !cancel && this.drop(dr)) return;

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
		if (dr.mode === 'point') this.d.display.shape = dr.before;
		if (dr.mode === 'move') for (const [id, o] of dr.orig) Object.assign(this.app.widget(id), o);
		if (dr.mode === 'resize') Object.assign(this.app.widget(dr.id), dr.o);
		this.drag = null;
		this.ov.classList.remove('carry');
		this.tip(null, '');
		this.render();
	}
	/* a widget from the list is over p: show the container it would go into */
	dropHint(p, size) {
		const into = p && !this.app.toolkit().mono ? containerAt(this.s, p.x, p.y, { pages: this.app.state.pages, metrics: this.metrics, size }) : null;
		if (into?.parent !== this.hint?.parent) { this.hint = into; this.drawSel(); }
	}

	/* ------------------------------------------- into and out of containers */
	/* number of the tab under p, or -1 */
	tabAt(w, p) {
		if (w?.type !== 'tabview' || p.y > w.y + headOf(w, this.metrics)) return -1;
		const n = pagesOf(w).length; return Math.max(0, Math.min(n - 1, Math.floor((p.x - w.x) / w.w * n)));
	}
	/* the container that has the middle of what is dragged: { parent, page } or null */
	dropPlace(dr) {
		if (this.app.toolkit().mono) return null;
		const w = this.app.widget(dr.lead), top = dr.roots.includes(dr.lead) ? w : this.app.widget(dr.roots[0]);
		if (dr.roots.some((id) => { const t = this.app.widget(id).type; return !canBeInside(t) || pops(t); })) return null;
		return containerAt(this.s, top.x + top.w / 2, top.y + top.h / 2, { pages: this.app.state.pages, metrics: this.metrics, not: new Set(dr.orig.keys()), size: [top.w, top.h] });
	}
	/* true: it went into another container, out of one, or to another place in a row */
	drop(dr) {
		const s = this.s, to = dr.into || null, first = this.app.widget(dr.roots[0]), box = to && this.app.widget(to.parent);
		const changed = dr.roots.some((id) => { const w = this.app.widget(id); return (w.parent || null) !== (to?.parent || null) || (to && (w.page || 0) !== to.page); });
		if (!changed && !flows(box)) return false;
		let list = JSON.parse(JSON.stringify(s.widgets));
		const moved = dr.roots.map((id) => list.find((w) => w.id === id));
		for (const w of moved) { delete w.page; delete w.parent; if (to) { w.parent = to.parent; if (to.page) w.page = to.page; } }
		if (flows(box)) {
			/* before the first one whose middle is behind it */
			const k = box.props.layout === 'row' ? ['x', 'w'] : ['y', 'h'], mid = (w) => w[k[0]] + w[k[1]] / 2;
			const behind = (w) => (box.type === 'gridbox' ? w.y > first.y + first.h / 2 || (w.y + w.h > first.y + first.h / 2 && w.x + w.w / 2 > first.x + first.w / 2) : mid(w) > mid(first));
			const next = childrenOf(s, box.id).find((w) => !dr.roots.includes(w.id) && behind(w));
			list = list.filter((w) => !dr.roots.includes(w.id));
			const at = next ? list.findIndex((w) => w.id === next.id) : list.length;
			list.splice(at, 0, ...moved);
		}
		this.app.cmds.push(Object.assign(setWidgets(s.id, dr.before, list, to ? 'Move into ' + to.parent : 'Move out'), { select: this.app.state.sel, undoSelect: this.app.state.sel }));
		s.widgets = list;
		this.render();
		this.app.bus.emit('selection:changed', this.app.state.sel);
		if (changed) this.app.toast(to ? 'Now inside ' + this.app.placeName(to) : 'Now on the screen itself');
		return true;
	}

	/* ------------------------------------------- custom display shape
	 * Points are fractions of the screen (see docs/display-shapes.md).
	 * Each add, move or remove is one undo step. */

	setShapeEdit(on) {
		const sh = this.d?.display.shape;
		on = !!on && sh?.type === 'custom';
		if (on === this.shapeEdit) return;
		this.shapeEdit = on;
		if (on) this.app.select([]);
		this.app.bus.emit('shape:edit', on);
		this.fit = true;
		if (!on && (sh?.points || []).length < 3 && sh?.type === 'custom') this.app.toast('A custom shape needs at least 3 points; until then the whole screen counts', true);
		this.render();
	}

	shapeAction(a) {
		if (a === 'done') return this.setShapeEdit(false);
		if (a === 'undo') return this.removePoint();
		if (a === 'clear') return this.setPoints([], 'Clear shape points');
	}

	setPoints(points, label) {
		const before = JSON.parse(JSON.stringify(this.d.display.shape));
		const after = { ...before, points };
		this.app.run(updateDesign({ 'display.shape': before }, { 'display.shape': after }, label));
	}

	removePoint(i) {
		const pts = [...(this.d.display.shape.points || [])];
		if (!pts.length) return;
		pts.splice(i ?? pts.length - 1, 1);
		this.setPoints(pts, 'Remove shape point');
	}

	/* the snapped point under p as a fraction, kept on the screen */
	pointFrom(p, e) {
		const { w: W, h: H } = this.d.display;
		const x = Math.max(0, Math.min(W, this.snap(p.x, e))), y = Math.max(0, Math.min(H, this.snap(p.y, e)));
		return toFraction(x, y, W, H);
	}

	/* index of the point handle under p, or -1 */
	pointAt(p) {
		const { w: W, h: H } = this.d.display, r = (matchMedia('(pointer: coarse)').matches ? 16 : 9) / this.zoom;
		const pts = (this.d.display.shape.points || []).map((f) => fromFraction(f, W, H));
		let best = -1, bd = r;
		pts.forEach(([x, y], i) => { const dd = Math.hypot(x - p.x, y - p.y); if (dd <= bd) { bd = dd; best = i; } });
		return best;
	}

	downPoint(e) {
		const p = this.toDesign(e.clientX, e.clientY), sh = this.d.display.shape;
		const { w: W, h: H } = this.d.display;
		this.ov.setPointerCapture(e.pointerId);
		e.preventDefault();
		const i = this.pointAt(p);
		if (i >= 0) {
			this.drag = { mode: 'point', i, p0: p, before: JSON.parse(JSON.stringify(sh)), moved: false };
			this.drawMask();
			return;
		}
		/* a tap near an edge puts the new point into that edge, anywhere
		 * else it is added after the last point */
		const pts = (sh.points || []).map((f) => fromFraction(f, W, H));
		let at = pts.length;
		if (pts.length >= 3) {
			let bd = (matchMedia('(pointer: coarse)').matches ? 14 : 8) / this.zoom;
			for (let k = 0; k < pts.length; k++) {
				const [ax, ay] = pts[k], [bx, by] = pts[(k + 1) % pts.length];
				const L = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
				const t = Math.max(0, Math.min(1, ((p.x - ax) * (bx - ax) + (p.y - ay) * (by - ay)) / L));
				const dd = Math.hypot(ax + t * (bx - ax) - p.x, ay + t * (by - ay) - p.y);
				if (dd < bd) { bd = dd; at = k + 1; }
			}
		}
		const next = [...(sh.points || [])];
		next.splice(at, 0, this.pointFrom(p, e));
		this.setPoints(next, 'Add shape point');
	}
}
