/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The Icons panel and the Fonts panel.
 * Icons: zerolag-ui's own, React Icons by name (or any word, through
 * Iconify), and your SVG files. A tap puts the icon on the screen, or into the
 * selected widget when that takes an icon.
 * Fonts: every Google Font, shown in its own letters. A tap on a weight makes
 * it the app's font, or the font of the selected text.
 * Only the word or the font names you look at go to Iconify / Google. */

import { dragOut } from './dragout.js';
import { ICONS, LITE8, LITE16 } from '../core/icon-names.js';
import { reactIconsIn } from '../core/react-icons.js';
import { updateDesign, updateWidgets } from '../core/commands.js';
import { iconPicture, GROUPS, addSvgIcon, addOnlineIcon, addGoogleFont, fontFile } from './fonts.js';
import { findOnline, googleFonts } from '../core/online.js';
import { FONTS_DEFAULT } from '../core/text.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const own = (d) => ({ fonts: d.assets?.fonts || [], icons: d.assets?.icons || [], images: d.assets?.images || [] });

/* the setting of a selected widget that takes this icon, or null. An icon
 * widget does not count: a tap on another icon then adds one more. */
function iconTarget(app, set) {
	const sel = app.selected(), w = sel.length === 1 && sel[0], def = w && app.def(w.type);
	if (!def || w.type === 'icon' || w.type === 'icon_big') return null;
	const p = def.props.find((x) => (x.kind === 'icon' && (x.set || '') === set) || (set && x.icons === set));
	return p ? { w, p } : null;
}

function useIcon(app, name, set, at = null) {
	const t = at ? null : iconTarget(app, set);
	if (!t) {
		const lite = app.toolkit().mono;
		return app.addWidget('icon', at, { symbol: name, ...(lite ? { px: set === 'lite8' ? '8' : '16' } : {}) }, set === 'lite8' ? 8 : 0);
	}
	const { w, p } = t, old = w.props[p.key] ?? p.default, v = p.kind === 'icon' ? name : old ? old + '\n' + name : name;
	app.run(updateWidgets(app.state.screen, [{ id: w.id, before: { ['props.' + p.key]: old }, after: { ['props.' + p.key]: v } }], 'Icon'));
	app.toast(`Icon "${name}" is now in ${w.id}`);
}

/* ------------------------------------------------------------------ icons */

export class IconsPanel {
	constructor(app) {
		this.app = app;
		this.el = $('icons');
		this.tab = 'zl';
		this.q = '';
		this.word = '';
		this.found = null;
		for (const e of ['design:loaded', 'toolkit:changed']) app.bus.on(e, () => this.build());
		app.bus.on('design:changed', () => { if (this.assets !== app.model.design.assets) this.build(); });
		app.bus.on('selection:changed', () => this.hint());
	}

	/* pictures are drawn when the panel is first seen */
	shown() { if (this.stale) this.build(true); }

	build(now) {
		const app = this.app, d = app.model.design;
		if (!d) return;
		this.assets = d.assets;
		if (!now && !this.el.offsetParent) { this.stale = true; return; }
		this.stale = false;
		const mono = app.toolkit().mono, mine = own(d).icons;
		const tabs = [['zl', 'Ready', mono ? LITE16.length + LITE8.length : ICONS.length], ['react', 'React icons', ''], ['mine', 'Yours', mine.length]];
		this.el.innerHTML = `<div class="seg" role="tablist">${tabs.map(([k, t, n]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${k === this.tab}">${t}${n !== '' ? ` <small>${n}</small>` : ''}</button>`).join('')}</div><p class="hint" id="icons-hint"></p><div class="as-main"></div>`;
		for (const b of this.el.querySelectorAll('[data-tab]')) b.onclick = () => { this.tab = b.dataset.tab; this.build(true); };
		this.main = this.el.lastChild;
		this[this.tab](mono, mine);
		this.hint();
	}

	hint() {
		const el = $('icons-hint');
		if (!el) return;
		const app = this.app, mono = app.toolkit().mono, t = iconTarget(app, mono ? 'lite16' : '') || (mono && iconTarget(app, 'lite8'));
		el.textContent = t ? `Tap an icon: it goes into "${t.w.id}".` : this.tab === 'react' ? '' : 'Drag an icon onto the screen, or tap it.';
		el.hidden = !el.textContent;
	}

	grid(names, set, mine) {
		const g = document.createElement('div');
		g.className = 'ip-grid';
		for (const n of names) {
			const b = document.createElement('button');
			b.type = 'button'; b.dataset.n = n; b.title = n;
			b.append(iconPicture(this.app, n, set) || document.createElement('i'), Object.assign(document.createElement('small'), { textContent: n.replace(/_/g, ' ') }));
			dragOut(this.app, b, { name: n.replace(/_/g, ' '), tap: () => useIcon(this.app, n, set), drop: (at) => useIcon(this.app, n, set, at), size: () => (this.app.toolkit().mono ? (set === 'lite8' ? [8, 8] : [16, 16]) : this.app.newSize(this.app.def('icon'))),
				picture: () => { const c = b.querySelector('canvas'); if (!c) return null; const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; o.getContext('2d').drawImage(c, 0, 0); return o; } });
			if (mine) {
				const box = document.createElement('div'), x = document.createElement('button');
				box.className = 'mine'; x.type = 'button'; x.className = 'x'; x.title = 'Remove ' + n; x.innerHTML = icon('trash');
				x.onclick = () => this.remove(n);
				const e = document.createElement('button');
				e.type = 'button'; e.className = 'x e'; e.title = 'Edit a copy of ' + n; e.innerHTML = icon('edit');
				e.onclick = () => this.app.images.editIcon(n);
				box.append(b, e, x); g.append(box);
			} else g.append(b);
		}
		return g;
	}

	section(title, node) {
		const s = document.createElement('section');
		s.append(Object.assign(document.createElement('h3'), { textContent: title }), node);
		return s;
	}

	zl(mono) {
		const q = Object.assign(document.createElement('input'), { type: 'search', className: 'search', placeholder: 'Search: pump, wifi, home', value: this.q });
		q.setAttribute('aria-label', 'Search ready icons');
		const box = document.createElement('div');
		box.className = 'as-list';
		if (mono) box.append(this.section('16 × 16 pixels', this.grid(LITE16, 'lite16')), this.section('8 × 8 pixels', this.grid(LITE8, 'lite8')));
		else for (const [g, t] of Object.entries(GROUPS)) box.append(this.section(t, this.grid(ICONS.filter((i) => i[1] === g).map((i) => i[0]), '')));
		const none = document.createElement('p');
		none.className = 'hint';
		const go = () => {
			this.q = q.value;
			const s = q.value.trim().toLowerCase().replace(/ /g, '_');
			let all = 0;
			for (const sec of box.querySelectorAll('section')) {
				let n = 0;
				for (const b of sec.querySelectorAll('button')) { b.hidden = !b.dataset.n.includes(s); n += !b.hidden; }
				sec.hidden = !n; all += n;
			}
			none.hidden = !!all;
			if (!all) {
				none.innerHTML = `No ready icon has this name. <button class="btn" type="button">Look for "${esc(q.value.trim())}" in React icons</button>`;
				none.lastChild.onclick = () => { this.word = q.value.trim(); this.tab = 'react'; this.build(true); this.search(); };
			}
		};
		q.oninput = go;
		this.main.append(q, none, box);
		go();
	}

	mine(mono, mine) {
		const row = document.createElement('div');
		row.className = 'row-btns';
		row.innerHTML = `<button class="btn primary" type="button">${icon('plus')} Add an SVG</button><button class="btn" type="button">${icon('pen')} Draw an icon</button>`;
		row.lastChild.onclick = () => this.app.images.drawIcon();
		row.firstChild.onclick = async () => { const n = await addSvgIcon(this.app); if (n) useIcon(this.app, n, mono ? 'lite16' : ''); };
		this.main.append(row);
		if (mine.length) this.main.append(this.section('In this design', this.grid(mine.map((i) => i.id), mono ? 'lite16' : '', true)));
		this.main.insertAdjacentHTML('beforeend', `<p class="hint">${mine.length ? 'In any text, write the name between colons: <code>:' + esc(mine[0].id) + ':</code>' : 'Icons you draw, or add from React icons or from an SVG file are kept here, inside the design.'}</p>`);
	}

	remove(id) {
		const d = this.app.model.design, A = own(d);
		this.app.run(updateDesign({ assets: A }, { assets: { ...A, icons: A.icons.filter((x) => x.id !== id) } }, 'Remove icon'));
		this.app.toast('Icon removed. Widgets that used it need another one (undo brings it back).');
	}

	react() {
		this.main.innerHTML = `<form class="ip-search"><input class="search" type="search" value="${esc(this.word)}" placeholder="LuHouse, FaGear, or a word" aria-label="React icon name or a word" autocapitalize="off" autocomplete="off" spellcheck="false"><button class="btn primary">Find</button></form>
			<p class="hint">Type a name from <a href="https://react-icons.github.io/react-icons/" target="_blank" rel="noopener">React Icons</a>, for example <b>BiAnchor</b> (the name under the icon there), or just a word like "pump". Then tap the icon.</p>
			<div class="chips">${['LuHouse', 'FaGear', 'MdWifi', 'TbRobot', 'pump', 'battery'].map((x) => `<button type="button">${x}</button>`).join('')}</div>
			<div class="as-list" id="react-out"></div>
			<p class="hint">The icons come from <a href="https://iconify.design" target="_blank" rel="noopener">Iconify</a>; only your word is sent. Each pack has its own license, and the export names it.</p>`;
		const f = this.main.querySelector('form'), q = f.querySelector('input');
		f.onsubmit = (e) => { e.preventDefault(); this.word = q.value.trim(); q.blur(); this.search(); };
		for (const b of this.main.querySelectorAll('.chips button')) b.onclick = () => { q.value = this.word = b.textContent; this.search(); };
		this.results();
	}

	async search() {
		const q = this.word, out = $('react-out');
		if (!q || !out) return;
		const names = reactIconsIn(q);
		/* the sample line of the React Icons page: IconName stands for the icon's own name */
		if (!names.length && /\bIconName\b|react-icons\//.test(q)) { this.found = null; out.innerHTML = '<p class="hint"><b>IconName</b> is only a placeholder. Type the name written under the icon you want, for example <b>BiAnchor</b>.</p>'; return; }
		out.textContent = 'Looking…';
		try { this.found = await findOnline(q, names); }
		catch { this.found = null; out.textContent = 'No answer. Check the internet connection and try again, or add an SVG file under "Yours".'; return; }
		this.results();
	}

	results() {
		const out = $('react-out'), r = this.found;
		if (!out || !r) return;
		out.innerHTML = '';
		if (r.missing.length) out.insertAdjacentHTML('beforeend', `<p class="hint">Not found: ${r.missing.map(esc).join(', ')}. Check the spelling${r.icons.length ? '; icons with a similar name are below' : ''}.</p>`);
		if (!r.icons.length) { if (!r.missing.length) out.textContent = 'Nothing found. Try another English word.'; return; }
		const g = document.createElement('div');
		g.className = 'ip-grid';
		for (const it of r.icons) {
			const b = document.createElement('button');
			b.type = 'button'; b.title = it.id;
			b.innerHTML = `<img src="${esc(it.img)}" width="24" height="24" alt="" loading="lazy"><small>${esc(it.react || it.id)}</small>`;
			b.onclick = async () => {
				b.disabled = true;
				try { useIcon(this.app, await addOnlineIcon(this.app, it, r.info), this.app.toolkit().mono ? 'lite16' : ''); }
				catch (e) { this.app.toast('Icon not added: ' + e.message, true); }
				b.disabled = false;
			};
			g.append(b);
		}
		out.append(g);
	}
}

/* ------------------------------------------------------------------ fonts */

const KINDS = { '': 'All', s: 'Sans', e: 'Serif', d: 'Display', h: 'Handwriting', m: 'Code' };
const POPULAR = ['Poppins', 'Roboto', 'Inter', 'Montserrat', 'Open Sans', 'Bebas Neue', 'Pacifico', 'JetBrains Mono', 'Orbitron', 'Oswald', 'Lato', 'Nunito', 'Raleway', 'Rubik', 'Exo 2', 'Playfair Display', 'Lobster', 'Dancing Script', 'Caveat', 'Barlow Condensed', 'Share Tech Mono', 'Press Start 2P', 'Righteous', 'Teko'];
const WEIGHT = { 100: 'Thin', 200: 'Extra light', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Extra bold', 900: 'Black' };
let LIST = null;

export class FontsPanel {
	constructor(app) {
		this.app = app;
		this.el = $('fonts');
		this.q = ''; this.kind = ''; this.open = '';
		for (const e of ['design:loaded', 'toolkit:changed']) app.bus.on(e, () => this.build());
		app.bus.on('design:changed', () => { const d = app.model.design; if (this.assets !== d.assets || this.fonts !== d.fonts) this.build(); });
		app.bus.on('selection:changed', () => this.now());
	}

	shown() { if (this.stale) this.build(true); }

	/* the selected text widget that can have its own font */
	target() {
		const sel = this.app.selected(), w = sel.length === 1 && sel[0];
		return w && this.app.def(w.type)?.props.some((p) => p.kind === 'font') ? w : null;
	}

	use(id) {
		const app = this.app, d = app.model.design, w = this.target(), f = { ...FONTS_DEFAULT, ...d.fonts };
		const name = own(d).fonts.find((x) => x.id === id)?.name || 'DejaVu Sans';
		if (w) app.run(updateWidgets(app.state.screen, [{ id: w.id, before: { 'props.font': w.props.font ?? '' }, after: { 'props.font': id } }], 'Font'));
		else if (f.app !== id) app.run(updateDesign({ fonts: f }, { fonts: { ...f, app: id } }, 'App font'));
		app.toast(w ? `"${w.id}" is now in ${name}` : `${name} is now the font of the app`);
	}

	async build(now) {
		const app = this.app, d = app.model.design;
		if (!d) return;
		this.assets = d.assets; this.fonts = d.fonts;
		if (!now && !this.el.offsetParent) { this.stale = true; return; }
		this.stale = false;
		if (app.toolkit().mono) {
			this.el.innerHTML = `<div class="as-note"><b>${esc(app.board()?.name || 'This board')} has one small font</b><p>An OLED of 128 × 64 dots with 2 KB of memory draws 5 × 7 dot letters. Google Fonts work on every colour screen: ESP32, STM32, RP2040, Raspberry Pi.</p><button class="btn primary" type="button">Choose another board</button></div>`;
			this.el.querySelector('button').onclick = () => { app.select([]); app.openPanel('props'); $('props').querySelector('[data-d="board"]')?.focus(); };
			return;
		}
		const mine = own(d).fonts;
		this.el.innerHTML = `<p class="hint" id="fonts-now"></p>
			<div class="own-fonts"><button type="button" data-use="">zerolag-ui (DejaVu Sans)</button>${mine.map((x) => `<span><button type="button" data-use="${esc(x.id)}">${esc(x.name)}</button><button class="x" type="button" data-rm="${esc(x.id)}" title="Remove ${esc(x.name)}">${icon('trash')}</button></span>`).join('')}</div>
			<input class="search" type="search" placeholder="Search Google Fonts" aria-label="Search Google Fonts" value="${esc(this.q)}">
			<div class="chips">${Object.entries(KINDS).map(([k, t]) => `<button type="button" data-kind="${k}" aria-pressed="${k === this.kind}">${t}</button>`).join('')}<button type="button" data-file>${icon('open')} Font file</button></div>
			<div class="gf" id="gf"></div>`;
		for (const b of this.el.querySelectorAll('[data-use]')) b.onclick = () => this.use(b.dataset.use);
		for (const b of this.el.querySelectorAll('[data-rm]')) b.onclick = () => this.remove(b.dataset.rm);
		for (const b of this.el.querySelectorAll('[data-kind]')) b.onclick = () => { this.kind = b.dataset.kind; for (const x of this.el.querySelectorAll('[data-kind]')) x.setAttribute('aria-pressed', x === b); this.list(); };
		this.el.querySelector('[data-file]').onclick = async () => { const id = await fontFile(app, true); if (id) this.use(id); };
		const q = this.el.querySelector('.search');
		q.oninput = () => { this.q = q.value; this.list(); };
		this.now();
		this.list();
	}

	now() {
		const el = $('fonts-now');
		if (!el) return;
		const d = this.app.model.design, w = this.target(), id = w ? w.props.font || '' : d.fonts?.app || '';
		el.textContent = w ? `Tap a font: only "${w.id}" gets it.` : 'Tap a font: the whole app gets it. For one text only, select that text first.';
		for (const b of this.el.querySelectorAll('[data-use]')) b.setAttribute('aria-pressed', b.dataset.use === id);
	}

	remove(id) {
		const d = this.app.model.design, A = own(d), f = { ...FONTS_DEFAULT, ...d.fonts };
		this.app.run(updateDesign({ assets: A, fonts: f }, { assets: { ...A, fonts: A.fonts.filter((x) => x.id !== id) }, fonts: { ...f, app: f.app === id ? '' : f.app } }, 'Remove font'));
	}

	async list() {
		const box = $('gf');
		if (!LIST) {
			box.textContent = 'Loading the list…';
			try { LIST = await googleFonts(); }
			catch { box.textContent = 'The list did not load. Check the internet connection and open this panel again.'; return; }
			const rank = new Map(POPULAR.map((n, i) => [n, i]));
			LIST.sort((a, b) => (rank.get(a[0]) ?? 999) - (rank.get(b[0]) ?? 999));
			if (box !== $('gf')) return this.list();
		}
		const q = this.q.trim().toLowerCase();
		const hits = LIST.filter((f) => (!this.kind || f[1] === this.kind) && (!q || f[0].toLowerCase().includes(q)));
		box.innerHTML = hits.length ? '' : 'No Google Font has this name.';
		this.seen?.disconnect();
		this.seen = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { this.seen.unobserve(e.target); if (e.target.dataset.more) more(); else this.preview(e.target); } }, { root: this.el, rootMargin: '150px' });
		let at = 0;
		const more = () => {
			box.querySelector('[data-more]')?.remove();
			for (const f of hits.slice(at, at + 40)) { const r = this.row(f); box.append(r); this.seen.observe(r); }
			at += 40;
			if (at < hits.length) { const m = document.createElement('i'); m.dataset.more = 1; box.append(m); this.seen.observe(m); }
		};
		more();
	}

	row([name, , weights]) {
		const r = document.createElement('div');
		r.className = 'gf-row'; r.dataset.f = name;
		r.innerHTML = `<button type="button" class="gf-name" aria-expanded="false"><span>${esc(name)}</span><small>${esc(name)}</small></button>`;
		r.w0 = weights.includes(400) ? 400 : weights[0];
		r.firstChild.onclick = () => {
			const was = r.querySelector('.gf-w');
			this.el.querySelector('.gf-w')?.parentElement.firstChild.setAttribute('aria-expanded', false);
			this.el.querySelector('.gf-w')?.remove();
			if (was) return;
			r.firstChild.setAttribute('aria-expanded', true);
			const w = document.createElement('div');
			w.className = 'gf-w';
			w.innerHTML = weights.map((x) => `<button class="btn" type="button" data-w="${x}">${WEIGHT[x] || x}</button>`).join('');
			w.onclick = async (e) => {
				const b = e.target.closest('[data-w]');
				if (!b || b.disabled) return;
				b.disabled = true;
				const id = await addGoogleFont(this.app, name, b.dataset.w);
				b.disabled = false;
				if (id) this.use(id);
			};
			r.append(w);
		};
		return r;
	}

	/* the name in its own letters: Google sends only those letters */
	preview(r) {
		const n = r.dataset.f, l = document.createElement('link'), s = r.querySelector('span');
		l.rel = 'stylesheet';
		l.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(n).replace(/%20/g, '+')}:wght@${r.w0}&text=${encodeURIComponent([...new Set(n)].join(''))}&display=block`;
		l.onload = () => { s.style.fontFamily = `"${n}"`; s.style.fontWeight = r.w0; document.fonts.load(`${r.w0} 20px "${n}"`, n).then((f) => f.length && r.classList.add('ok'), () => {}); };
		document.head.append(l);
	}
}
