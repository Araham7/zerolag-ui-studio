/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Widget list. Tap or click a widget to add it in the middle of the
 * screen, or drag it onto the canvas. On touch, press a moment and then
 * drag (a quick swipe scrolls the list). Each item shows a small picture
 * drawn by the same renderer as the canvas. */

const $ = (id) => document.getElementById(id);

/* a box with nothing in it is an empty picture: show some widgets in it */
function sample(d) {
	const put = (n, x, y, w, h, more) => ({ id: 't' + n, type: 'button', x, y, w, h, props: { text: '' }, parent: 't', ...more });
	const { w, h } = d;
	if (d.type === 'container') return [put(1, 10, 12, w - 50, 22), put(2, 10, 44, w - 20, 22)];
	if (d.type === 'gridbox') return [0, 1, 2, 3, 4, 5].map((i) => put(i, 0, 0, 40, 34));
	if (d.type === 'tileview' || d.type === 'carousel') return [put(1, 30, 24, w - 60, h - 70)];
	if (d.type === 'splitview') return [put(1, 14, 20, w / 2 - 34, 40), put(2, w / 2 + 18, 20, w / 2 - 34, 90, { page: 1 })];
	if (d.type === 'drawer') return [put(1, 14, 30, w - 28, 50), put(2, 14, 100, w - 28, 50)];
	return [];
}

export class Palette {
	constructor(app) {
		this.app = app;
		this.el = $('palette');
		this.query = '';
		this.open = new Set(['Hold other widgets', 'Basic', 'Values', 'Text and basics', 'Choices']);
		app.bus.on('design:loaded', () => this.build());
		app.bus.on('toolkit:changed', () => this.build());
		app.bus.on('theme:changed', () => this.thumbs());
	}

	build() {
		const tk = this.app.toolkit();
		$('palette-count').textContent = tk.widgets.length + ' in ' + tk.name;
		this.el.innerHTML = `<input class="search" type="search" placeholder="Search ${tk.widgets.length} widgets" aria-label="Search widgets" value="${this.query.replace(/"/g, '&quot;')}">`;
		const search = this.el.firstChild;
		search.oninput = () => { this.query = search.value; this.filter(); };
		for (const g of tk.groups) {
			const list = tk.widgets.filter((w) => w.group === g);
			if (!list.length) continue;
			const det = document.createElement('details');
			det.className = 'group';
			det.open = this.open.has(g);
			det.ontoggle = () => (det.open ? this.open.add(g) : this.open.delete(g));
			det.innerHTML = `<summary>${g} <small>${list.length}</small></summary><div class="items"></div>`;
			const box = det.querySelector('.items');
			for (const w of list) {
				const b = document.createElement('button');
				b.className = 'item';
				b.dataset.type = w.type;
				b.title = w.name + ' (' + w.c + ')';
				b.innerHTML = `<canvas width="176" height="88"></canvas><span>${w.name}</span>`;
				this.bindItem(b, w);
				box.append(b);
			}
			this.el.append(det);
		}
		this.thumbs();
		this.filter();
	}

	filter() {
		const q = this.query.trim().toLowerCase();
		for (const det of this.el.querySelectorAll('.group')) {
			let n = 0;
			for (const b of det.querySelectorAll('.item')) {
				const w = this.app.def(b.dataset.type);
				const ok = !q || (w.name + ' ' + w.type + ' ' + w.c).toLowerCase().includes(q);
				b.hidden = !ok;
				n += ok;
			}
			det.hidden = !n;
			if (q && n) det.open = true;
		}
	}

	/* small pictures: draw each widget in a 2x canvas with the design theme */
	thumbs() {
		const app = this.app, d = app.model.design;
		if (!d) return;
		const t = app.renderer.theme(d), mono = t.mono;
		for (const c of this.el.querySelectorAll('.item canvas')) {
			const def = app.def(c.parentElement.dataset.type);
			const ctx = c.getContext('2d');
			const W = c.width, H = c.height;
			ctx.setTransform(1, 0, 0, 1, 0, 0);
			const s = Math.min((W - 12) / def.w, (H - 12) / def.h, mono ? 3 : 2);
			const fake = { ...d, display: mono ? { w: Math.ceil(W / s), h: Math.ceil(H / s) } : d.display };
			const scr = { widgets: [{ id: 't', type: def.type, x: 0, y: 0, w: def.w, h: def.h, props: def.props?.some((p) => p.key === 'open') ? { open: true } : {} }, ...sample(def)] };
			if (mono) {
				/* draw at real pixels, then scale up without smoothing, like an OLED */
				const off = new OffscreenCanvas(fake.display.w, fake.display.h);
				scr.widgets[0].x = Math.round((fake.display.w - def.w) / 2);
				scr.widgets[0].y = Math.round((fake.display.h - def.h) / 2);
				app.renderer.draw(off.getContext('2d', { willReadFrequently: true }), fake, scr);
				ctx.imageSmoothingEnabled = false;
				ctx.clearRect(0, 0, W, H);
				ctx.drawImage(off, 0, 0, fake.display.w * s, fake.display.h * s);
			} else {
				ctx.clearRect(0, 0, W, H);
				ctx.fillStyle = t.c.bg;
				ctx.fillRect(0, 0, W, H);
				ctx.setTransform(s, 0, 0, s, (W - def.w * s) / 2, (H - def.h * s) / 2);
				/* the renderer fills the background of a screen the size of the widget */
				app.renderer.draw(ctx, { ...fake, display: { w: def.w, h: def.h } }, scr);
				ctx.setTransform(1, 0, 0, 1, 0, 0);
			}
		}
	}

	bindItem(b, def) {
		const app = this.app;
		let st = null;
		const clear = () => { if (st) { clearTimeout(st.timer); st.ghost?.remove(); app.canvas.vp.classList.remove('drop'); } st = null; };

		b.addEventListener('pointerdown', (e) => {
			if (e.button > 0) return;
			clear();
			st = { x: e.clientX, y: e.clientY, id: e.pointerId, touch: e.pointerType !== 'mouse', dragging: false, armed: e.pointerType === 'mouse' };
			if (st.touch) st.timer = setTimeout(() => { if (st) { st.armed = true; navigator.vibrate?.(8); start(e); } }, 280);
		});

		const start = (e) => {
			st.dragging = true;
			try { b.setPointerCapture(st.id); } catch { /* pointer already gone */ }
			st.ghost = document.createElement('div');
			st.ghost.className = 'ghost';
			st.ghost.textContent = def.name;
			document.body.append(st.ghost);
			place(e);
		};
		const place = (e) => {
			st.ghost.style.left = e.clientX + 'px';
			st.ghost.style.top = e.clientY + 'px';
			app.canvas.vp.classList.toggle('drop', app.canvas.isOverFrame(e.clientX, e.clientY));
			app.sheetPeek?.(e.clientY);
		};

		b.addEventListener('pointermove', (e) => {
			if (!st || e.pointerId !== st.id) return;
			const far = Math.hypot(e.clientX - st.x, e.clientY - st.y) > 8;
			if (!st.dragging) {
				if (!far) return;
				if (!st.armed) { clear(); return; } /* touch moved before the press: it is a scroll */
				start(e);
			}
			e.preventDefault();
			place(e);
		});

		b.addEventListener('pointerup', (e) => {
			if (!st || e.pointerId !== st.id) return;
			const s = st;
			clear();
			if (s.dragging) {
				if (app.canvas.isOverFrame(e.clientX, e.clientY)) app.addWidget(def.type, app.canvas.toDesign(e.clientX, e.clientY));
			} else {
				app.addWidget(def.type);
			}
		});
		b.addEventListener('pointercancel', clear);
		/* after the long press, stop the list from scrolling under the finger */
		b.addEventListener('touchmove', (e) => { if (st?.armed) e.preventDefault(); }, { passive: false });
		b.addEventListener('contextmenu', (e) => e.preventDefault());
		b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); app.addWidget(def.type); } });
		b.addEventListener('click', (e) => e.preventDefault());
	}
}
