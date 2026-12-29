/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* zerolag-ui Studio: start-up and the app object that the panels share.
 * Core (model, command bus, event bus, plugin loader) + built-in plugins
 * + renderer + the four panels (widget list, canvas, layers, properties). */

import { EventBus } from './core/events.js';
import { Model, createDesign, STUDIO_VERSION } from './core/model.js';
import { CommandBus, addWidgets, removeWidgets, updateWidgets, moveInOrder, addScreen, removeScreen, updateDesign } from './core/commands.js';
import { PluginRegistry, API_VERSION } from './core/plugins.js';
import { gridStep, snapTo } from './core/grid.js';
import { CanvasRenderer } from './render/renderer.js';
import { WasmRenderer, loadEngine, ENGINES } from './render/wasm.js';
import { Storage, parse } from './storage.js';
import { CanvasView } from './ui/canvas.js';
import { Palette } from './ui/palette.js';
import { IconsPanel, FontsPanel } from './ui/assets.js';
import { ImagesPanel } from './image/panel.js';
import { bringInside } from './core/shape.js';
import { Layers } from './ui/layers.js';
import { Props } from './ui/props.js';
import { PlayMode } from './ui/play.js';
import { icon } from './ui/icons.js';
import { newTeam, teamChanges } from './core/team.js';
import { canBeInside, containerAt, childrenOf, pagesOf, shownPage, parentOf, isSeen, pagesFor, openChosen, pops, isBox, roomOf, family, roots, moveChanges, pointTo, edgeBox } from './core/nest.js';
import { startControls, setBoardFormat } from './ui/controls.js';
import { exportDialog, liveDialog } from './ui/export.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const clone = (o) => JSON.parse(JSON.stringify(o));

class App {
	constructor() {
		this.bus = new EventBus();
		this.model = new Model(this.bus);
		this.cmds = new CommandBus(this.model, this.bus);
		this.reg = new PluginRegistry(this.bus);
		this.renderer = new CanvasRenderer(this.reg);
		this.state = { screen: 'main', sel: [] };
		this.clip = null;
	}

	async start() {
		await this.reg.loadAll(new URL('../plugins/index.json', import.meta.url));
		if (!this.reg.toolkits.size) throw new Error('No toolkit plugin could be loaded.');
		startControls(); setBoardFormat(() => this.model.design?.display.color);
		await this.startEngine();
		this.storage = new Storage(this);
		this.canvas = new CanvasView(this);
		this.play = new PlayMode(this);
		this.palette = new Palette(this);
		this.panels = { icons: new IconsPanel(this), images: (this.images = new ImagesPanel(this)), fonts: new FontsPanel(this) };
		$('out-fix').onclick = () => this.bringInside();
		this.layers = new Layers(this);
		this.props = new Props(this);
		this.toolbar();
		this.layout();
		this.keys();

		this.bus.on('design:changed', ({ cmd, how }) => {
			if (cmd.screen && how !== 'undo' && this.model.screen(cmd.screen)) this.state.screen = cmd.screen;
			if (!this.model.screen(this.state.screen)) this.state.screen = this.model.design.screens[0].id;
			const want = how === 'undo' ? cmd.undoSelect : cmd.select;
			this.select(want || this.state.sel, true);
			const d = this.model.design;
			$('design-name').value = d.meta.name;
			/* undo / redo can change the toolkit or theme too */
			if (d.toolkit !== this.last.toolkit) this.bus.emit('toolkit:changed');
			else if (d.theme !== this.last.theme || JSON.stringify(d.colors) !== this.last.colors) this.bus.emit('theme:changed', d.theme);
			if (d.toolkit !== this.last.toolkit || d.theme !== this.last.theme || d.board !== this.last.board) this.syncPickers();
			this.last = { toolkit: d.toolkit, theme: d.theme, board: d.board, colors: JSON.stringify(d.colors) };
		});
		this.bus.on('display:changed', () => {
			const d = this.model.design;
			this.state = { screen: d.screens[0].id, sel: [], pages: {} };
			this.last = { toolkit: d.toolkit, theme: d.theme, board: d.board, colors: JSON.stringify(d.colors) };
			$('design-name').value = d.meta.name;
			this.syncPickers();
			this.bus.emit('theme:changed', d.theme);
		});
		this.bus.on('history:changed', (h) => {
			$('tb-undo').disabled = !h.canUndo;
			$('tb-redo').disabled = !h.canRedo;
			$('tb-undo').title = 'Undo ' + h.undoLabel + ' (Ctrl Z)';
			$('tb-redo').title = 'Redo ' + h.redoLabel + ' (Ctrl Shift Z)';
		});

		let d = null;
		const params = new URLSearchParams(location.search);
		if (!params.has('fresh')) d = await this.storage.restore();
		/* ?example=<id> opens a design from editor/examples/ (only names
		 * listed in examples/index.json, never another address) */
		const ex = params.get('example');
		if (ex) {
			try { d = await this.openExample(ex); }
			catch (e) { this.toast('Example not opened: ' + e.message, true); }
		}
		this.load(d || starter(this));
		if (this.reg.failed.length) this.toast('Plugin not loaded: ' + this.reg.failed.map((f) => f.folder).join(', '), true);
	}

	/* The real zerolag-ui (WebAssembly) draws the canvas. If the .wasm file
	 * can't load, the JS canvas renderer stays. ?renderer=js or the menu picks JS. */
	async startEngine() {
		this.jsRenderer = this.renderer;
		this.wasmRenderer = null;
		try {
			const x = await loadEngine(new URL('../wasm/zerolag-ui.wasm', import.meta.url));
			this.wasmRenderer = new WasmRenderer(this.jsRenderer, x,
				(level) => loadEngine(new URL(`../wasm/${ENGINES[level]}.wasm`, import.meta.url)),
				() => { this.canvas?.render(); this.palette?.thumbs(); });
		} catch (e) { console.warn('zerolag-ui WebAssembly engine not loaded, using the JS renderer', e); }
		const want = new URLSearchParams(location.search).get('renderer') || localStorage.getItem('zls.preview') || 'wasm';
		this.renderer = want === 'js' || !this.wasmRenderer ? this.jsRenderer : this.wasmRenderer;
	}

	togglePreview() {
		if (!this.wasmRenderer) { this.toast('The WebAssembly engine did not load, so the JS preview is used', true); return; }
		this.renderer = this.renderer === this.wasmRenderer ? this.jsRenderer : this.wasmRenderer;
		localStorage.setItem('zls.preview', this.renderer === this.wasmRenderer ? 'wasm' : 'js');
		this.canvas.render();
		this.palette.build();
		this.previewLabel();
		this.toast('Preview: ' + this.renderer.name);
	}

	previewLabel() {
		const el = $('m-preview');
		if (el) el.textContent = this.renderer === this.wasmRenderer ? 'Preview: board pixels (WebAssembly)' : 'Preview: quick JS drawing';
	}

	async openExample(id) {
		const base = new URL('../examples/', import.meta.url);
		const list = await (await fetch(new URL('index.json', base))).json();
		const item = list.examples.find((x) => x.id === id);
		if (!item) throw new Error('no example "' + id + '"');
		return parse(await (await fetch(new URL(item.file, base))).text());
	}

	/* --------------------------------------------------------- state */

	load(d) {
		if (!this.reg.toolkits.has(d.toolkit)) d.toolkit = [...this.reg.toolkits.keys()][0];
		this.state = { screen: d.screens[0].id, sel: [], pages: {} };
		this.last = { toolkit: d.toolkit, theme: d.theme, board: d.board, colors: JSON.stringify(d.colors) };
		this.model.set(d);
		this.cmds.clear();
		$('design-name').value = d.meta.name;
		this.syncPickers();
		this.bus.emit('selection:changed', []);
	}

	toolkit() { return this.reg.toolkits.get(this.model.design.toolkit) || [...this.reg.toolkits.values()][0]; }
	def(type) { return this.toolkit().widgets.find((w) => w.type === type); }
	board() { return this.reg.boards.get(this.model.design.board); }

	/* grid step in screen pixels (spacing converted from px / mm / inch) */
	gridStep() { return gridStep(this.model.design, this.board()); }
	screen() { return this.model.screen(this.state.screen) || this.model.design.screens[0]; }
	widget(id) { return this.screen().widgets.find((w) => w.id === id); }
	selected() { return this.screen().widgets.filter((w) => this.state.sel.includes(w.id)); }

	select(ids, quiet) {
		const have = new Set(this.screen().widgets.map((w) => w.id));
		const next = ids.filter((id) => have.has(id));
		const same = next.length === this.state.sel.length && next.every((x, i) => x === this.state.sel[i]);
		this.state.sel = next;
		/* the tab, tile or menu page it is on comes to the front */
		const w = next.length === 1 && this.widget(next[0]), open = w && w.parent && !isSeen(this.screen(), { ...w, hidden: false }, this.state.pages) && pagesFor(this.screen(), w);
		if (open) { Object.assign(this.state.pages, open); this.canvas.render(); }
		if (openChosen(this.screen(), next, this.state.pages)) this.canvas.render();
		if (!same || !quiet) this.bus.emit('selection:changed', next);
	}

	setScreen(id) {
		if (!this.model.screen(id)) return;
		this.state.screen = id;
		this.state.sel = [];
		this.bus.emit('screen:changed', id);
		this.bus.emit('selection:changed', []);
	}

	run(cmd) { this.cmds.run(cmd); }

	/* --------------------------------------------------------- actions */

	/* set: settings other than the defaults, size: other than the default size */
	newSize(def, set = {}) {
		const { w: W, h: H } = this.model.design.display, k = def.scales ? this.toolkit().metrics(W, H).scale : 1;
		if (def.atEdge) return edgeBox(set.edge || 'left', W, H).slice(2);
		return [def.fullWidth || def.fullScreen ? W : Math.min(Math.round(def.w * k), W), def.fullScreen ? H : Math.min(Math.round(def.h * k), H)];
	}
	addWidget(type, at, set = {}, size = 0) {
		const def = this.def(type);
		if (!def) return;
		const d = this.model.design, { w: W, h: H } = d.display, g = d.grid.snap ? this.gridStep() : 1;
		let [w, h] = this.newSize(def, set);
		if (size) { w = size.w || size; h = size.h || size; }
		let c = at || this.canvas.visibleCenter();
		if (!at) {
			/* tap-to-add: do not stack new widgets exactly on top of each other */
			const n = this.screen().widgets.length % 6;
			c = { x: c.x + n * g * 2 - g * 5, y: c.y + n * g * 2 - g * 5 };
		}
		const snap = (v) => snapTo(v, g), S = this.screen();
		/* dropped on a container, or tapped while one is chosen: it goes inside */
		let into = null;
		if (!this.toolkit().mono && canBeInside(type) && !def.fullScreen && !pops(type)) {
			const s1 = this.state.sel.length === 1 ? this.widget(this.state.sel[0]) : null, box = s1 && (isBox(s1.type) ? s1 : parentOf(S, s1));
			if (at) into = containerAt(S, at.x, at.y, { pages: this.state.pages, metrics: this.toolkit().metrics(W, H), size: [w, h] });
			else if (box && isSeen(S, box, this.state.pages)) { const page = pagesOf(box).length ? shownPage(box, this.state.pages) : 0; if (page >= 0) into = { parent: box.id, page }; }
		}
		let X0 = 0, Y0 = 0, X1 = W, Y1 = H;
		if (into) {
			const p = this.widget(into.parent), m = this.toolkit().metrics(W, H), n = childrenOf(S, p.id, into.page).length % 4;
			const r = roomOf(p, m, into.page || 0);
			X0 = p.x + r[0] + 4; Y0 = p.y + r[1] + 4; X1 = p.x + r[2] - 4; Y1 = p.y + r[3] - 4;
			w = Math.max(8, Math.min(w, X1 - X0)); h = Math.max(8, Math.min(h, Y1 - Y0));
			if (!at) c = { x: X0 + w / 2 + n * g * 2, y: Y0 + h / 2 + n * g * 3 };
		}
		const x = Math.max(X0, Math.min(X1 - w, snap(c.x - w / 2)));
		const y = Math.max(Y0, Math.min(Y1 - h, snap(c.y - h / 2)));
		const props = {};
		for (const p of def.props || []) props[p.key] = p.default;
		Object.assign(props, set);
		const [ex, ey] = def.atEdge ? edgeBox(props.edge, W, H) : [x, y];
		const widget = { id: this.model.uniqueId(type), type, x: ex, y: ey, w, h, props, hidden: false, disabled: false, ...(into ? { parent: into.parent, ...(into.page ? { page: into.page } : {}) } : {}) };
		this.run(addWidgets(this.state.screen, [widget]));
		/* on a phone, close the sheet so the new widget is seen at full size */
		this.sheetOpen?.(this.active.sheet, false);
		this.toast('Added ' + def.name + (into ? ' inside ' + this.placeName(into) : ''));
	}

	/* "tabview_1, Home" */
	placeName({ parent, page = 0 }) { const p = this.widget(parent), n = p && pagesOf(p)[page]; return parent + (n ? ', ' + n : ''); }

	deleteSelected() {
		const ids = family(this.screen(), this.state.sel).map((w) => w.id);
		if (ids.length) this.run(removeWidgets(this.state.screen, ids));
	}

	duplicate(list = this.selected(), offset = true) {
		if (!list.length) return;
		if (list.every((w) => this.widget(w.id))) list = family(this.screen(), list.map((w) => w.id));
		const taken = this.model.allIds(), d = this.model.design, g = Math.max(1, Math.round(this.gridStep()));
		const ids = new Map(), copies = list.map((w) => {
			const id = this.model.uniqueId(w.id.replace(/_\d+$/, ''), taken);
			taken.add(id); ids.set(w.id, id);
			const c = clone(w);
			c.id = id;
			if (offset) { c.x = Math.min(d.display.w - c.w, c.x + g); c.y = Math.min(d.display.h - c.h, c.y + g); }
			return c;
		});
		pointTo(copies, ids);
		const teams = new Map();                      /* copies are a group of their own */
		for (const c of copies) if (c.team) { if (!teams.has(c.team)) teams.set(c.team, newTeam({ widgets: [...this.screen().widgets, ...[...teams.values()].map((team) => ({ team }))] })); c.team = teams.get(c.team); }
		const have = new Set([...this.screen().widgets.map((w) => w.id), ...ids.values()]);
		for (const c of copies) if (c.parent && !have.has(c.parent)) { delete c.parent; delete c.page; }
		this.run(addWidgets(this.state.screen, copies));
	}

	/* on: the chosen widgets are one group from now on; off: they are not any more */
	setTeam(on) {
		const s = this.screen(), ids = this.state.sel;
		if (on && ids.length < 2) return this.toast('Choose two or more widgets first: hold the right mouse button and draw a box around them');
		const ch = teamChanges(s, ids, on ? newTeam(s) : undefined);
		if (!ch.length) return;
		this.run(updateWidgets(s.id, ch, on ? 'Group' : 'Ungroup'));
		this.toast(on ? `${ids.length} widgets are a group now: one click chooses all of them` : 'They are single widgets again');
	}

	toFront() {
		const s = this.screen(), id = this.state.sel[0];
		if (id && s.widgets.at(-1).id !== id) this.run(moveInOrder(s.id, id, s.widgets.length - 1));
	}

	nudge(dx, dy) {
		const d = this.model.design, list = this.selected();
		if (!list.length) return;
		const by = new Map(roots(this.screen(), list.map((w) => w.id)).map((id) => {
			const w = this.widget(id), x = Math.max(0, Math.min(d.display.w - w.w, w.x + dx)), y = Math.max(0, w.parent ? w.y + dy : Math.min(d.display.h - w.h, w.y + dy));
			return [id, [x - w.x, y - w.y]];
		})), changes = moveChanges(this.screen(), by);
		if (changes.length) this.run(updateWidgets(this.state.screen, changes, 'Move'));
	}

	/* every widget that is off the display comes back in, one undo step */
	bringInside() {
		const changes = bringInside(this.model.design.display, this.screen(), this.reg.shapes);
		if (!changes.length) return;
		this.run(updateWidgets(this.state.screen, changes, 'Bring inside'));
		this.toast(changes.length === 1 ? 'The widget is inside now' : 'All widgets are inside now. Move the ones that lie on each other.');
	}

	align(how) {
		const list = this.selected();
		if (list.length < 2) return;
		const x0 = Math.min(...list.map((w) => w.x)), x1 = Math.max(...list.map((w) => w.x + w.w));
		const y0 = Math.min(...list.map((w) => w.y)), y1 = Math.max(...list.map((w) => w.y + w.h));
		const changes = list.map((w) => {
			const a = { x: w.x, y: w.y };
			if (how === 'l') a.x = x0;
			if (how === 'r') a.x = x1 - w.w;
			if (how === 'c') a.x = Math.round((x0 + x1) / 2 - w.w / 2);
			if (how === 't') a.y = y0;
			if (how === 'b') a.y = y1 - w.h;
			if (how === 'm') a.y = Math.round((y0 + y1) / 2 - w.h / 2);
			return [w.id, [a.x - w.x, a.y - w.y]];
		});
		const ch = moveChanges(this.screen(), new Map(changes)); if (ch.length) this.run(updateWidgets(this.state.screen, ch, 'Align'));
	}

	addScreen(copyOf) {
		const d = this.model.design;
		const id = this.model.uniqueId(copyOf ? copyOf.id : 'screen');
		const s = copyOf ? clone(copyOf) : { widgets: [] };
		s.id = id;
		s.name = copyOf ? copyOf.name + ' copy' : 'Screen ' + (d.screens.length + 1);
		if (copyOf) {
			const taken = this.model.allIds();
			taken.add(id);
			const ids = new Map();
			for (const w of s.widgets) { const old = w.id; w.id = this.model.uniqueId(w.id.replace(/_\d+$/, ''), taken); taken.add(w.id); ids.set(old, w.id); }
			pointTo(s.widgets, ids, s);
			const films = new Map();
			for (const f of s.films || []) { const old = f.id; let n = 2; while (d.screens.some((q) => q.films?.some((z) => z.id === old + '_' + n))) n++; f.id = old + '_' + n; films.set(old, f.id); for (const q of f.steps) q.widget = ids.get(q.widget) ?? q.widget; }
			for (const o of [s, ...s.widgets]) for (const a of o.actions || []) if (/^film/.test(a.do)) a.to = films.get(a.to) ?? a.to;
		}
		this.run(addScreen(s));
		this.setScreen(id);
	}

	async deleteScreen(id) {
		const d = this.model.design;
		if (d.screens.length < 2) return;
		const s = this.model.screen(id);
		if (s.widgets.length && !(await this.confirm('Delete screen "' + s.name + '"?', 'It has ' + s.widgets.length + ' widgets. You can undo this.', 'Delete'))) return;
		this.run(removeScreen(id));
		this.setScreen(d.screens[0].id);
	}

	toggleGrid(key) {
		const g = this.model.design.grid;
		this.run(updateDesign({ ['grid.' + key]: g[key] }, { ['grid.' + key]: !g[key] }, (g[key] ? 'Hide ' : 'Show ') + key));
	}

	changeTheme(key) {
		const d = this.model.design;
		if (key === d.theme) return;
		this.run(updateDesign({ theme: d.theme }, { theme: key }, 'Theme'));
	}

	async changeBoard(id) {
		const d = this.model.design, b = this.reg.boards.get(id);
		if (!b || id === d.board) return;
		const tk = this.reg.toolkits.get(b.toolkit);
		if (tk?.mono && this.model.root.displays?.length) { this.syncPickers(); this.props.render(); return this.toast('This design has several displays: they all need a color screen (zerolag-ui)', true); }
		const before = { board: d.board, toolkit: d.toolkit, display: clone(d.display), theme: d.theme };
		const after = {
			board: id,
			toolkit: tk ? tk.id : d.toolkit,
			/* a board brings its own display shape (round panel...); Custom
			 * screen keeps the shape you made */
			display: b.custom ? clone(d.display) : { w: b.w, h: b.h, color: b.color, dpi: null, shape: clone(b.shape || { type: 'rect' }) },
			theme: tk && tk.id !== d.toolkit ? tk.defaultTheme : d.theme,
		};
		if (after.toolkit !== d.toolkit) {
			const missing = new Set();
			for (const s of d.screens) for (const w of s.widgets) if (!tk.widgets.some((x) => x.type === w.type)) missing.add(w.type);
			const msg = b.name + ' uses ' + tk.name + ' (' + tk.widgets.length + ' widgets).' +
				(missing.size ? ' These widget types are not in it and will show as "?" until you change or delete them: ' + [...missing].join(', ') + '.' : '');
			if (!(await this.confirm('Switch to ' + tk.name + '?', msg, 'Switch'))) { this.syncPickers(); return; }
		}
		const big = [];
		for (const s of d.screens) for (const w of s.widgets) if (w.x + w.w > after.display.w || w.y + w.h > after.display.h) big.push(w.id);
		this.canvas.fit = true;
		this.run(updateDesign(before, after, 'Board'));
		this.canvas.render();
		if (big.length) this.toast(big.length + ' widgets are outside the new screen. Tap "Bring inside".');
		else if (this.canvas.outside?.size) this.toast(this.canvas.outside.size + ' widgets are outside the display shape. Tap "Bring inside".');
	}

	syncPickers() {
		const d = this.model.design, tk = this.toolkit();
		const bp = $('tb-board'), tp = $('tb-theme');
		if (!bp) return;
		bp.innerHTML = [...this.reg.boards.values()].map((b) => `<option value="${b.id}"${b.id === d.board ? ' selected' : ''}>${esc(b.name)}</option>`).join('');
		tp.innerHTML = tk.themes.map((t) => `<option value="${t.key}"${t.key === d.theme ? ' selected' : ''}>${esc(t.name)}</option>`).join('');
	}

	/* ------------------------------------------------------ file menu */

	async newDesign() {
		const boards = [...this.reg.boards.values()];
		const r = await this.dialog('New design', `
			<div class="f"><span>Name</span><input type="text" name="name" value="My UI" required></div>
			<div class="f"><span>Board</span><select name="board">${boards.map((b) => `<option value="${b.id}"${b.id === this.model.design.board ? ' selected' : ''}>${esc(b.name)} (${b.w} × ${b.h})</option>`).join('')}</select></div>
			<p class="hint">This replaces the design that is open now (undo starts fresh). Save it first if you want to keep it as a file.</p>`,
		[['cancel', 'Cancel'], ['ok', 'Create', 'primary']]);
		if (r?.button !== 'ok') return;
		const b = this.reg.boards.get(r.data.board), tk = this.reg.toolkits.get(b.toolkit);
		const nd = createDesign({ name: r.data.name || 'My UI', board: b.id, toolkit: tk.id, screen: { w: b.w, h: b.h, color: b.color }, theme: tk.defaultTheme, shape: b.shape });
		if (tk.mono) nd.grid.spacing = 2; /* 128 x 64 pixels: a fine grid */
		this.load(nd);
		this.toast('New design: ' + (r.data.name || 'My UI'));
	}

	open() {
		const f = $('file');
		f.value = '';
		f.onchange = async () => {
			if (!f.files[0]) return;
			try {
				const d = await this.storage.openFile(f.files[0]);
				this.load(d);
				this.toast('Opened ' + f.files[0].name);
			} catch (e) { this.toast('Could not open: ' + e.message, true); }
		};
		f.click();
	}

	/* the code window: loaded the first time */
	async loadCode() {
		if (!this.ide) {
			this.ide = import('./ide/app.js').then(async (m) => {
				await new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../css/ide.css', import.meta.url).href; l.onload = l.onerror = ok; document.head.append(l); });
				return (this.code = new m.Ide(this));
			});
			this.ide.catch((e) => { this.ide = null; this.toast('The code window could not be loaded: ' + e.message, true); });
		}
		return this.ide;
	}
	async openCode(file, line) { const ide = await this.loadCode(); await ide.open(file, line); return ide; }
	/* commands that extensions put into the menu */
	async menuCommands() {
		const [{ installed }, { readExtension }] = await Promise.all([import('./ide/store.js'), import('./core/ext.js')]), o = [];
		for (const r of await installed()) if (r.on !== false) try { const x = readExtension(r.files); o.push(...x.commands.filter((c) => c.menu)); } catch { /* shown in the code window */ }
		$('m-ext').innerHTML = o.length ? '<hr>' + o.map((c) => `<button data-x="${esc(c.id)}">${icon('ext')} ${esc(c.title)}</button>`).join('') : '';
	}

	save() { this.toast('Saved ' + this.storage.download()); }

	/* Export dialog and AI live link: editor/js/ui/export.js */
	exportDialog() { return exportDialog(this); }
	liveDialog() { return liveDialog(this); }

	async about() {
		const list = this.reg.manifests.map((m) => `<div class="plug"><b>${esc(m.name)} <small>${esc(m.version)}</small><span class="lic">${esc(m.license)}</span></b>
			<small>${esc(m.kind)} · ${esc(m.description || '')}</small><br><small>${esc(m.credit)}</small></div>`).join('');
		await this.dialog('About zerolag-ui Studio', `
			<p><b>zerolag-ui Studio ${STUDIO_VERSION}</b>: drag-and-drop UI designer for zerolag-ui. Plugin API ${API_VERSION}. Renderer: ${esc(this.renderer.name)}.</p>
			<p class="copyright">© 2026 Araham Abeddin. Licensed under the Apache License 2.0. Anyone who passes Studio on must keep its NOTICE file and the credit to Araham Abeddin.<br>
			<a href="https://github.com/Araham7/zerolag-ui-studio" target="_blank" rel="noopener">github.com/Araham7/zerolag-ui-studio</a></p>
			<h3 style="margin:14px 0 4px;font-size:13px">Plugins and their licenses</h3>${list}
			<div class="plug"><b>Libraries <span class="lic">open source</span></b><small>resvg (MPL-2.0) draws SVG, PDFium (BSD) draws PDF pages, libwebp, libavif, MozJPEG and pdf.js read and write pictures, libheif (LGPL-3.0) reads HEIC, HarfBuzz (MIT) joins letters, woff2 and fflate (MIT) unpack files, CodeMirror, vscode-textmate and vscode-oniguruma (MIT) are the code editor; fonts Inter, JetBrains Mono and Noto (OFL). None of them is part of exports. <a href="https://github.com/Araham7/zerolag-ui-studio/tree/main/editor/vendor" target="_blank" rel="noopener">All licenses</a></small></div>`,
		[['cancel', 'Close', 'primary']]);
	}

	/* ------------------------------------------------------------ UI */

	toolbar() {
		const t = $('tools');
		t.innerHTML = `
			<button class="tb hide-phone" id="tb-new" title="New design">${icon('new')}<span class="lbl">New</span></button>
			<button class="tb hide-phone" id="tb-open" title="Open design (Ctrl O)">${icon('open')}<span class="lbl">Open</span></button>
			<button class="tb hide-phone" id="tb-save" title="Save design (Ctrl S)">${icon('save')}<span class="lbl">Save</span></button>
			<span class="sep hide-phone"></span>
			<button class="tb" id="tb-undo" title="Undo (Ctrl Z)" disabled>${icon('undo')}</button>
			<button class="tb" id="tb-redo" title="Redo (Ctrl Shift Z)" disabled>${icon('redo')}</button>
			<span class="sep hide-phone"></span>
			<select class="pick hide-phone" id="tb-board" aria-label="Board" title="Board and screen"></select>
			<select class="pick hide-phone" id="tb-theme" aria-label="Theme" title="zerolag-ui theme"></select>
			<button class="tb hide-phone" id="tb-code" title="Code (Ctrl E)">${icon('code')}<span class="lbl">Code</span></button>
			<button class="tb primary hide-phone" id="tb-export" title="Export code">${icon('export')}<span class="lbl">Export</span></button>
			<div class="menu" id="menu">
				<button class="tb" id="tb-more" title="More" aria-haspopup="true" aria-expanded="false">${icon('more')}</button>
				<div class="menu-pop" role="menu">
					<button data-m="new">${icon('new')} New design</button>
					<button data-m="open">${icon('open')} Open design…</button>
					<button data-m="save">${icon('save')} Save design.json</button>
					<button data-m="export">${icon('export')} Export code…</button>
					<button data-m="code">${icon('code')} Code and extensions</button>
					<button data-m="ai">${icon('screen')} AI live link…</button>
					<hr>
					<button data-m="preview">${icon('screen')} <span id="m-preview">Preview</span></button>
					<button data-m="theme">${icon('moon')} <span id="m-theme">Editor theme</span></button>
					<button data-m="about">${icon('info')} About and licenses</button>
					<div id="m-ext"></div>
				</div>
			</div>`;
		$('tb-new').onclick = () => this.newDesign();
		$('tb-open').onclick = () => this.open();
		$('tb-save').onclick = () => this.save();
		$('tb-undo').onclick = () => this.cmds.undo();
		$('tb-redo').onclick = () => this.cmds.redo();
		$('tb-export').onclick = () => this.exportDialog();
		$('tb-code').onclick = () => this.openCode();
		$('tb-board').onchange = (e) => this.changeBoard(e.target.value);
		$('tb-theme').onchange = (e) => this.changeTheme(e.target.value);
		const menu = $('menu');
		$('tb-more').onclick = (e) => { e.stopPropagation(); menu.classList.toggle('open'); $('tb-more').setAttribute('aria-expanded', menu.classList.contains('open')); this.themeLabel(); this.previewLabel(); this.menuCommands(); };
		document.addEventListener('pointerdown', (e) => { if (!menu.contains(e.target)) menu.classList.remove('open'); });
		menu.querySelector('.menu-pop').onclick = (e) => {
			const x = e.target.closest('[data-x]'); if (x) { menu.classList.remove('open'); this.loadCode().then(async (ide) => { if (!ide.root) await ide.loadExtensions(); ide.command(x.dataset.x); }); return; }
			const b = e.target.closest('[data-m]');
			if (!b) return;
			if (b.dataset.m !== 'theme' && b.dataset.m !== 'preview') menu.classList.remove('open');
			({ new: () => this.newDesign(), open: () => this.open(), save: () => this.save(), export: () => this.exportDialog(), code: () => this.openCode(), ai: () => this.liveDialog(), about: () => this.about(), theme: () => this.cycleEditorTheme(), preview: () => this.togglePreview() })[b.dataset.m]();
		};
		const name = $('design-name');
		name.onchange = () => {
			const v = name.value.trim() || 'My UI', old = this.model.design.meta.name;
			if (v !== old) this.run(updateDesign({ 'meta.name': old }, { 'meta.name': v }, 'Rename design'));
		};
		name.onkeydown = (e) => { if (e.key === 'Enter') name.blur(); };
		this.themeLabel();
	}

	cycleEditorTheme() {
		const order = ['auto', 'light', 'dark'];
		const cur = localStorage.getItem('zls.editorTheme') || 'auto';
		const next = order[(order.indexOf(cur) + 1) % 3];
		localStorage.setItem('zls.editorTheme', next);
		document.documentElement.dataset.theme = next === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : next;
		this.themeLabel();
	}

	themeLabel() {
		const cur = localStorage.getItem('zls.editorTheme') || 'auto';
		const el = $('m-theme');
		if (el) el.textContent = 'Editor theme: ' + { auto: 'same as device', light: 'light', dark: 'dark' }[cur];
	}

	/* Puts the three panels where they fit: desktop = left (widgets +
	 * layers) and right (properties); tablet = left (widgets) and right
	 * tabs (properties, layers); phone = bottom sheet with a tab bar. */
	layout() {
		const LEFT = ['palette', 'icons', 'images', 'fonts'];
		const panels = { palette: $('panel-palette'), icons: $('panel-icons'), images: $('panel-images'), fonts: $('panel-fonts'), layers: $('panel-layers'), props: $('panel-props') };
		const left = $('dock-left'), right = $('dock-right'), sheet = $('sheet'), tabbar = $('tabbar');
		const phoneQ = matchMedia('(max-width: 767px), (max-height: 520px)');
		const tabletQ = matchMedia('(max-width: 1180px)');
		let mode = '';
		this.active = this.active || { left: 'palette', right: 'props', sheet: 'palette' };

		const tabs = (dock, names, key) => {
			const bar = dock.querySelector('.dock-tabs');
			bar.innerHTML = '';
			dock.classList.toggle('tabbed', names.length > 1);
			for (const n of names) {
				const b = document.createElement('button');
				b.textContent = panels[n].dataset.title;
				b.setAttribute('role', 'tab');
				b.onclick = () => { this.active[key] = n; show(dock, names, key); };
				bar.append(b);
			}
			show(dock, names, key);
		};
		const show = (dock, names, key) => {
			const cur = names.includes(this.active[key]) ? this.active[key] : names[0];
			names.forEach((n, i) => {
				panels[n].classList.toggle('active', n === cur);
				const b = dock.querySelector('.dock-tabs').children[i];
				if (b) b.setAttribute('aria-selected', n === cur);
			});
			this.panels[cur]?.shown();
		};
		const sheetShow = (n, open) => {
			this.active.sheet = n;
			sheet.classList.toggle('open', open);
			for (const k of Object.keys(panels)) panels[k].classList.toggle('active', k === n);
			for (const b of tabbar.children) b.setAttribute('aria-selected', open && b.dataset.p === n);
			if (open) this.panels[n]?.shown();
		};

		const apply = () => {
			const m = phoneQ.matches ? 'phone' : tabletQ.matches ? 'tablet' : 'desktop';
			if (m === mode) return;
			mode = m;
			document.body.dataset.layout = m;
			if (m === 'desktop') {
				left.append(...LEFT.map((n) => panels[n]), panels.layers);
				right.append(panels.props);
				tabs(left, LEFT, 'left');
				tabs(right, ['props'], 'right');
				panels.layers.classList.add('active');
			} else if (m === 'tablet') {
				left.append(...LEFT.map((n) => panels[n]));
				right.append(panels.props, panels.layers);
				tabs(left, LEFT, 'left');
				tabs(right, ['props', 'layers'], 'right');
			} else {
				sheet.append(...Object.values(panels));
				tabbar.innerHTML = Object.keys(panels).map((n) => `<button data-p="${n}" role="tab">${icon(panels[n].dataset.icon)}<span>${panels[n].dataset.title}</span></button>`).join('');
				for (const b of tabbar.children) b.onclick = () => sheetShow(b.dataset.p, !(sheet.classList.contains('open') && this.active.sheet === b.dataset.p));
				sheetShow(this.active.sheet, false);
			}
			this.canvas.fit = true;
			requestAnimationFrame(() => this.canvas.render());
		};
		$('grab').onclick = () => sheetShow(this.active.sheet, false);
		sheet.addEventListener('transitionend', () => this.canvas.fit && this.canvas.render());
		this.openPanel = (n) => {
			if (mode === 'phone') sheetShow(n, true);
			else if (LEFT.includes(n)) { this.active.left = n; show(left, LEFT, 'left'); }
			else if (mode === 'tablet') { this.active.right = n; show(right, ['props', 'layers'], 'right'); }
		};
		this.sheetOpen = (n, open = true) => mode === 'phone' && sheetShow(n, open);
		/* while something is dragged out of the sheet it goes down, so that the screen is free; y < 0: back */
		this.sheetPeek = (y) => sheet.classList.toggle('peek', mode === 'phone' && y >= 0);
		phoneQ.addEventListener('change', apply);
		tabletQ.addEventListener('change', apply);
		apply();
	}

	keys() {
		addEventListener('keydown', (e) => {
			const typing = e.target.closest?.('input, textarea, select, [contenteditable]');
			const mod = e.ctrlKey || e.metaKey, k = (e.key || '').toLowerCase(); /* autofill on Android sends a keydown with no key */
			if (mod && k === 's') { e.preventDefault(); return this.save(); }
			if (mod && k === 'e') { e.preventDefault(); return this.openCode(); }
			if (mod && k === 'o') { e.preventDefault(); return this.open(); }
			if (typing || $('dlg').open) return;
			if (this.canvas.drag?.carry && !['shift', 'control', 'alt', 'meta'].includes(k)) { this.canvas.cancelDrag(); if (k === 'escape') return; }
			const g = e.shiftKey ? Math.max(1, Math.round(this.gridStep())) : 1;
			if (mod && k === 'z') { e.preventDefault(); return e.shiftKey ? this.cmds.redo() : this.cmds.undo(); }
			if (mod && k === 'y') { e.preventDefault(); return this.cmds.redo(); }
			if (mod && k === 'g') { e.preventDefault(); return this.setTeam(!e.shiftKey); }
			if (mod && k === 'd') { e.preventDefault(); return this.duplicate(); }
			if (mod && k === 'a') { e.preventDefault(); return this.select(this.screen().widgets.map((w) => w.id)); }
			if (mod && k === 'c') { this.clip = clone(family(this.screen(), this.state.sel)); return; }
			if (mod && k === 'x') { this.clip = clone(family(this.screen(), this.state.sel)); return this.deleteSelected(); }
			if (mod && k === 'v') { if (this.clip?.length) this.duplicate(this.clip, true); return; }
			if (mod && (k === '=' || k === '+')) { e.preventDefault(); return this.canvas.setZoom(this.canvas.zoom * 1.25); }
			if (mod && k === '-') { e.preventDefault(); return this.canvas.setZoom(this.canvas.zoom / 1.25); }
			if (mod && k === '0') { e.preventDefault(); this.canvas.fit = true; return this.canvas.render(); }
			if (mod) return;
			if (this.canvas.shapeEdit) {
				/* drawing a custom display shape: Backspace takes the last point away */
				if (k === 'delete' || k === 'backspace') { e.preventDefault(); return this.canvas.removePoint(); }
				if (k === 'escape' || k === 'enter') return this.canvas.setShapeEdit(false);
			}
			if (k === 'delete' || k === 'backspace') { e.preventDefault(); return this.deleteSelected(); }
			if (k === 'escape') return this.select([]);
			if (k === 'p') return this.play.start();
			if (k === 'g') return this.toggleGrid('show');
			if (k === 's') return this.toggleGrid('snap');
			const arrows = { arrowleft: [-g, 0], arrowright: [g, 0], arrowup: [0, -g], arrowdown: [0, g] };
			if (arrows[k] && this.state.sel.length) { e.preventDefault(); this.nudge(...arrows[k]); }
		});
	}

	toast(msg, bad) {
		const t = document.createElement('div');
		t.className = 'toast' + (bad ? ' bad' : '');
		t.textContent = msg;
		$('toasts').append(t);
		setTimeout(() => t.remove(), bad ? 5000 : 1800);
	}

	/* small promise based dialog; returns { button, data } */
	dialog(title, body, buttons) {
		const dlg = $('dlg'), form = $('dlg-form');
		form.innerHTML = `<div class="dlg-head"><h2>${esc(title)}</h2><button class="mini" value="cancel" formnovalidate title="Close">${icon('close')}</button></div>
			<div class="dlg-body">${body}</div>
			<div class="dlg-foot">${buttons.map(([v, l, cls]) => `<button class="btn ${cls || ''}" value="${v}"${v === 'cancel' ? ' formnovalidate' : ''}>${esc(l)}</button>`).join('')}</div>`;
		return new Promise((res) => {
			dlg.onclose = () => res({ button: dlg.returnValue, data: Object.fromEntries(new FormData(form)) });
			dlg.returnValue = 'cancel';
			dlg.showModal();
			/* the first field, or the box itself: browsers disagree about it */
			const f = form.querySelector('input, select'); if (f) f.focus(); else { dlg.tabIndex = -1; dlg.focus(); }
			/* Enter in a field is the main button, not the X (the first button of the form) */
			form.onkeydown = (e) => { const b = form.querySelector('.btn.primary'); if (e.key === 'Enter' && b && e.target.tagName === 'INPUT' && e.target.type !== 'button') { e.preventDefault(); b.click(); } };
		});
	}

	async confirm(title, text, yes) {
		const r = await this.dialog(title, `<p>${esc(text)}</p>`, [['cancel', 'Cancel'], ['ok', yes, 'primary']]);
		return r.button === 'ok';
	}
}

/* First design a new user sees: a small motor panel on an ESP32 screen. */
function starter(app) {
	const b = app.reg.boards.get('esp32-ili9341-240x320') || [...app.reg.boards.values()][0];
	const d = createDesign({ name: 'Motor panel', board: b.id, toolkit: b.toolkit, screen: { w: b.w, h: b.h, color: b.color }, theme: 'dark' });
	const def = (t) => Object.fromEntries((app.reg.toolkits.get(b.toolkit).widgets.find((w) => w.type === t)?.props || []).map((p) => [p.key, p.default]));
	const W = (id, type, x, y, w, h, props = {}) => ({ id, type, x, y, w, h, props: { ...def(type), ...props }, hidden: false, disabled: false });
	d.screens[0].widgets = [
		W('status', 'statusbar', 0, 0, 240, 24, { time: '09:41', wifi: 3, battery: 76 }),
		W('title', 'label', 16, 32, 208, 32, { text: 'Motor 1', size: 'title' }),
		W('speed', 'arc', 56, 72, 128, 128, { value: 65 }),
		W('run_label', 'label', 16, 216, 120, 28, { text: 'Running' }),
		W('run', 'switch', 168, 216, 56, 28, { checked: true }),
		W('power', 'slider', 16, 256, 208, 24, { value: 40 }),
		W('stop', 'button', 16, 288, 96, 28, { text: 'Stop', kind: 'danger' }),
		W('settings', 'button', 128, 288, 96, 28, { text: 'Settings', kind: 'outline' }),
	];
	d.screens.push({ id: 'settings_screen', name: 'Settings', widgets: [
		W('set_title', 'label', 16, 32, 208, 28, { text: 'Settings', size: 'title' }),
		W('mode', 'segmented', 16, 72, 208, 32, { items: 'Auto\nManual\nOff' }),
		W('wifi_on', 'checkbox', 16, 120, 208, 28, { text: 'Wi-Fi', checked: true }),
		W('brightness', 'bar', 16, 164, 208, 14, { value: 70 }),
		W('back', 'button', 16, 280, 208, 32, { text: 'Back' }),
	] });
	return d;
}

const app = new App();
window.zlStudio = app; /* handy in the browser console */
app.start().catch((e) => {
	console.error(e);
	document.body.insertAdjacentHTML('beforeend', `<div class="toasts"><div class="toast bad">Studio could not start: ${esc(e.message)}</div></div>`);
});
