/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Properties panel. With one widget selected: its C name, position, size
 * and its own settings. With several: align them. With none: the screen
 * and the design (board, screen size, theme, grid). Typing shows live on
 * the canvas; the change becomes one undo step when the field is left. */

import { kbLangs } from '../core/text.js';
import { KB_LANGS } from '../core/kb-langs.js';
import { THEME_COLOURS, COLOUR_NAMES, themeOf } from '../core/theme.js';
import { icon } from './icons.js';
import { updateWidgets, updateScreen, updateDesign } from '../core/commands.js';
import { isCName } from '../core/model.js';
import { UNITS, GRID_DEFAULTS, clampSpacing, convertSpacing, dpiOf, gridStep } from '../core/grid.js';
import { outlineOf, place, isRect, withDefaults, simplifyClosed, toFraction, shapeCenter, arrangeOnCircle, arrangeInGrid } from '../core/shape.js';
import { fontsForm, bindFonts, pickIcon, iconPicture } from './fonts.js';
import { lookForm, bindLook } from './look.js';
import { mediaField, bindMedia, fxForm, bindFx } from './media.js';
import { styleCommand } from '../core/styles.js';
import { dataForm, bindData, followForm, bindFollow } from './data.js';
import { spaceForm, bindSpace, filmsForm, bindFilms, runForm, bindRun, ttfForm, bindTtf } from './more.js';
import { actionsForm, bindActions } from './actions.js';
import { nestForm, bindNest } from './nest.js';
import { canLink, linkProblem } from '../core/links.js';
import { moveChanges, family } from '../core/nest.js';
import { svgToPoints } from './svg-import.js';

/* spacing in pixels before the 1 px floor */
const toPxRaw = (g, d, b) => (g.unit === 'px' ? g.spacing : g.spacing * dpiOf(d, b) / (g.unit === 'mm' ? 25.4 : 1));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/* which foldable parts of the panel are open (kept while you go from widget to widget) */
const fold = { parts: false, theme: false };

export class Props {
	constructor(app) {
		this.app = app;
		this.el = document.getElementById('props');
		for (const ev of ['design:loaded', 'design:changed', 'screen:changed', 'selection:changed', 'shape:edit']) app.bus.on(ev, () => this.render());
		/* during a drag only the numbers change: update them, do not rebuild */
		app.bus.on('widget:live', () => this.liveNumbers());
		app.bus.on('props:focus', (key) => {
			const f = this.el.querySelector(`[data-key="props.${key}"]`) || this.el.querySelector('[data-key="props.title"]');
			if (f) { this.app.openPanel?.('props'); f.focus(); f.select?.(); }
		});
	}

	render() {
		const app = this.app;
		if (!app.model.design) return;
		const focused = document.activeElement?.closest?.('#props') ? document.activeElement.dataset.key : null;
		const sel = app.selected();
		if (sel.length === 1) this.widgetForm(sel[0]);
		else if (sel.length > 1) this.multiForm(sel);
		else this.designForm();
		if (focused) this.el.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus();
	}

	liveNumbers() {
		const sel = this.app.selected();
		if (sel.length !== 1) return;
		for (const k of ['x', 'y', 'w', 'h']) {
			const f = this.el.querySelector(`[data-key="${k}"]`);
			if (f && document.activeElement !== f) f.value = sel[0][k];
		}
		const box = this.el.querySelector('#shape-warn');
		if (box) box.outerHTML = this.shapeWarning(sel[0]);
	}

	/* red note when a widget goes outside a round / polygon display */
	shapeWarning(w) {
		const d = this.app.model.design;
		if (w.hidden) return '<div id="shape-warn" hidden></div>';
		const c = place(d.display, this.app.reg.shapes)(w), rect = isRect(d.display);
		if (c === 'in') return '<div id="shape-warn" hidden></div>';
		const name = (this.app.reg.shapes.get(d.display.shape?.type)?.name || 'shaped').split(' (')[0].toLowerCase();
		return `<div class="shape-warn" id="shape-warn">${icon('warn')} ${c === 'out' ? 'This widget is fully outside' : 'Part of this widget is outside'} the ${rect ? '' : esc(name) + ' '}screen. ${c === 'out' ? 'It will not show on the board.' : 'The cut part will not show on the board.'} Move it in or make it smaller.</div>`;
	}

	/* ------------------------------------------------------- one widget */

	widgetForm(w) {
		const app = this.app, def = app.def(w.type), sid = app.state.screen;
		const val = (p) => (w.props[p.key] !== undefined ? w.props[p.key] : p.default);
		let html = `<div class="ptitle"><b>${esc(def?.name || w.type)}</b><code>${esc(def?.c || 'not in ' + app.toolkit().name)}</code></div>`;
		if (!def) html += `<p class="hint">This widget type is not in ${esc(app.toolkit().name)}. Pick another board or delete it.</p>`;
		html += `<div class="f"><span>C name</span><input type="text" data-key="id" value="${esc(w.id)}" spellcheck="false" autocomplete="off"></div><div class="err" id="id-err" hidden></div>`;
		html += '<div class="xywh">' + ['x', 'y', 'w', 'h'].map((k) => `<label>${k.toUpperCase()}<input type="number" inputmode="numeric" data-key="${k}" value="${w[k]}"></label>`).join('') + '</div>';
		html += this.shapeWarning(w);
		if (def) html += nestForm(app, w);
		if (def?.props?.length) {
			html += '<h3>Settings</h3>';
			for (const p of def.props) if (!p.part) html += this.field(p, val(p));
			const parts = def.props.filter((p) => p.part), own = parts.filter((p) => val(p)).length;
			if (parts.length) html += `<details class="parts" data-fold="parts"${fold.parts ? ' open' : ''}><summary>Colours${own ? ` <small>${own} of your own</small>` : ''}</summary>${parts.map((p) => this.field(p, val(p))).join('')}${own ? '<div class="row-btns"><button class="btn" type="button" data-parts-back>All back to the theme</button></div>' : ''}</details>`;
		}
		if (def) html += lookForm(app, w) + fxForm(app, w) + spaceForm(app, w) + followForm(app, w);
		if (def) html += actionsForm(app, app.screen(), w);
		html += '<h3>State</h3>';
		html += `<div class="f"><span>Hidden</span><input type="checkbox" data-key="hidden"${w.hidden ? ' checked' : ''}></div>`;
		html += `<div class="f"><span>Disabled</span><input type="checkbox" data-key="disabled"${w.disabled ? ' checked' : ''}></div>`;
		html += `<div class="row-btns">
			<button class="btn" data-act="dup">${icon('copy')} Duplicate</button>
			<button class="btn" data-act="front">${icon('front')} To front</button>
			<button class="btn danger" data-act="del">${icon('trash')} Delete</button></div>`;
		this.el.innerHTML = html;

		const commit = (key, before, after, label) => {
			if (JSON.stringify(before) === JSON.stringify(after)) return;
			/* what is in a container goes along (set() has moved it already) */
			const along = key === 'x' || key === 'y' ? family(app.screen(), [w.id]).filter((c) => c.id !== w.id).map((c) => ({ id: c.id, before: { [key]: c[key] - (after - before) }, after: { [key]: c[key] } })) : [];
			app.cmds.push(Object.assign(updateWidgets(sid, [{ id: w.id, before: { [key]: before }, after: { [key]: after } }, ...along], label), { select: [w.id], undoSelect: [w.id] }));
		};
		const set = (key, v) => { if (key.startsWith('props.')) w.props[key.slice(6)] = v; else { if (key === 'x' || key === 'y') { const d = v - w[key]; for (const c of moveChanges(app.screen(), new Map([[w.id, key === 'x' ? [d, 0] : [0, d]]]))) if (c.id !== w.id) Object.assign(app.widget(c.id), c.after); } w[key] = v; } };
		const get = (key) => (key.startsWith('props.') ? w.props[key.slice(6)] : w[key]);

		if (def) this.bindIcons(w, def, (key, before, after) => {
			if (before === after) return;
			w.props[key] = after;
			commit('props.' + key, before, after, 'Change ' + key);
		});

		for (const f of this.el.querySelectorAll('[data-key]')) {
			const key = f.dataset.key;
			if (key === 'id') {
				f.onchange = () => {
					const v = f.value.trim(), err = this.el.querySelector('#id-err');
					const taken = v !== w.id && app.model.allIds().has(v);
					if (!isCName(v) || taken) {
						err.hidden = false;
						err.textContent = taken ? 'This name is already used.' : 'Use letters, digits and _ only, not starting with a digit, and not a C keyword.';
						f.classList.add('bad');
						return;
					}
					if (v === w.id) return;
					app.run(updateWidgets(sid, [{ id: w.id, before: { id: w.id }, after: { id: v } }], 'Rename'));
				};
				continue;
			}
			const kind = f.type === 'checkbox' ? 'bool' : f.dataset.kind || (f.type === 'number' ? 'number' : 'text');
			const read = () => {
				if (kind === 'bool') return f.checked;
				if (kind === 'number') {
					let n = Number(f.value);
					if (!Number.isFinite(n)) n = 0;
					if (f.min !== '') n = Math.max(Number(f.min), n);
					if (f.max !== '') n = Math.min(Number(f.max), n);
					return ['x', 'y', 'w', 'h'].includes(key) ? Math.round(n) : n;
				}
				return f.value;
			};
			if (kind === 'bool' || f.tagName === 'SELECT' || f.type === 'color') {
				let was; const shown = f.value;
				/* the colour wheel is open: show it at once, one undo step when it closes */
				if (f.type === 'color') f.oninput = () => { was ??= get(key) ?? def?.props.find((p) => 'props.' + p.key === key)?.default; set(key, read()); app.canvas.render(); };
				f.onchange = () => {
					const before = was ?? get(key) ?? (def?.props.find((p) => 'props.' + p.key === key)?.default);
					const same = 'optional' in f.dataset && !before && read() === shown, after = same ? before : read(); was = undefined;   /* nothing chosen: stays the theme's */
					set(key, after);
					commit(key, before, after, 'Change ' + key.replace('props.', ''));
				};
				continue;
			}
			let before;
			f.onfocus = () => { before = get(key); };
			f.oninput = () => {
				if (before === undefined) before = get(key);
				if (kind === 'number' && f.value === '') return;
				set(key, read());
				app.canvas.render();
			};
			f.onchange = () => {
				const after = read();
				set(key, after);
				if (kind === 'number') f.value = after;
				const b = before === undefined ? def?.props.find((p) => 'props.' + p.key === key)?.default : before;
				before = after;
				commit(key, b, after, 'Change ' + key.replace('props.', ''));
			};
			f.onkeydown = (e) => { if (e.key === 'Enter' && f.tagName !== 'TEXTAREA') f.blur(); };
		}
		bindLook(app, this.el, w, (before, after) => app.run(updateWidgets(sid, [{ id: w.id, before, after }], 'Look')));
		bindFx(app, this.el, w, (before, after) => app.run(updateWidgets(sid, [{ id: w.id, before, after }], 'Effects')));
		bindMedia(app, this.el, w);
		if (def) bindNest(app, this.el, w);
		if (def) bindSpace(app, this.el, w, (before, after) => app.run(updateWidgets(sid, [{ id: w.id, before, after }], 'Spacing')));
		bindFollow(app, this.el, w, (before, after) => app.run(updateWidgets(sid, [{ id: w.id, before, after }], 'Data')));
		bindActions(app, this.el, app.screen(), w, (before, after) => app.run(updateWidgets(sid, [{ id: w.id, before, after }], 'Events')));
		this.bindFolds();
		const back = this.el.querySelector('[data-parts-back]');
		if (back) back.onclick = () => { const b = {}, a = {}; for (const p of def.props) if (p.part && w.props[p.key]) { b['props.' + p.key] = w.props[p.key]; a['props.' + p.key] = ''; } app.run(updateWidgets(sid, [{ id: w.id, before: b, after: a }], 'Colours of the theme')); };
		for (const b of this.el.querySelectorAll('[data-theme-color]')) b.onclick = () => { const key = b.dataset.themeColor, old = get(key); set(key, ''); commit(key, old, '', 'Colour of the theme'); };
		const la = this.el.querySelector('[data-lang-add]'), langs = (list) => app.run(updateWidgets(sid, [{ id: w.id, before: { 'props.langs': w.props.langs ?? '' }, after: { 'props.langs': list.join(', ') } }], 'Languages')), had = kbLangs(w.props.langs).map((l) => l[0]);
		if (la) la.onchange = () => { if (la.value) langs([...(had.length ? had : la.value === 'en' ? [] : ['en']), la.value]); };
		for (const b of this.el.querySelectorAll('[data-lang-off]')) b.onclick = () => langs(had.filter((x) => x !== b.dataset.langOff));
		for (const b of this.el.querySelectorAll('[data-img]')) b.onclick = () => (b.dataset.img === 'open' ? app.images.pick((id) => app.images.use(id)) : app.images.edit(w.props.src));
		this.el.querySelector('[data-act="dup"]').onclick = () => app.duplicate();
		this.el.querySelector('[data-act="del"]').onclick = () => app.deleteSelected();
		this.el.querySelector('[data-act="front"]').onclick = () => app.toFront();
	}

	field(p, v) {
		const k = 'props.' + p.key, lab = `<span>${esc(p.label)}</span>`;
		switch (p.kind) {
		case 'bool': return `<div class="f">${lab}<input type="checkbox" data-key="${k}"${v ? ' checked' : ''}></div>`;
		case 'number': return `<div class="f">${lab}<input type="number" data-key="${k}" data-kind="number" value="${esc(v)}"${p.min !== undefined ? ` min="${p.min}"` : ''}${p.max !== undefined ? ` max="${p.max}"` : ''} step="any"></div>`;
		case 'icon': return `<div class="f">${lab}<button class="btn icon-pick" type="button" data-icon="${p.key}" data-set="${p.set && w.props.px === '8' ? 'lite8' : p.set || ''}"><i></i>${esc(v || 'none')}</button></div>`;
		case 'image': {
			const pics = this.app.model.design.assets?.images || [];
			return `<div class="f">${lab}<select data-key="${k}"><option value="">${pics.length ? '(choose)' : '(none yet)'}</option>${pics.map((x) => `<option value="${esc(x.id)}"${x.id === v ? ' selected' : ''}>${esc(x.id)} (${x.w} × ${x.h})</option>`).join('')}</select></div><div class="row-btns"><button class="btn" type="button" data-img="open">${icon('image')} Open a picture</button>${pics.some((x) => x.id === v) ? `<button class="btn" type="button" data-img="edit">${icon('edit')} Edit</button>` : ''}</div>`;
		}
		case 'media': return mediaField(this.app, p, v);
		case 'widget': {
			const s = this.app.screen(), list = s.widgets.filter((x) => canLink(p.from, x.type)), bad = linkProblem(s, this.app.selected()[0] || {});
			return `<div class="f">${lab}<select data-key="${k}"><option value="">(nothing)</option>${p.from === 'keyboard' ? `<option value="*"${v === '*' ? ' selected' : ''}>The text area you tap</option>` : ''}${list.map((x) => `<option value="${esc(x.id)}"${x.id === v ? ' selected' : ''}>${esc(x.id)}</option>`).join('')}</select></div>${list.length ? '' : `<p class="hint">Put a ${p.from === 'keyboard' ? 'text area' : 'list, menu, window or container'} on this screen first.</p>`}${bad ? `<p class="hint bad">${esc(bad)}.</p>` : ''}`;
		}
		case 'font': {
			const own = this.app.model.design.assets?.fonts || [];
			return own.length ? `<div class="f">${lab}<select data-key="${k}"><option value="">(app font)</option>${own.map((f) => `<option value="${esc(f.id)}"${f.id === v ? ' selected' : ''}>${esc(f.name)}</option>`).join('')}</select></div>` : '';
		}
		case 'langs': {
			const have = kbLangs(v);
			return `<div class="f stack">${lab}<div class="lang-chips">${have.map((l) => `<button type="button" class="chip-x" data-lang-off="${l[0]}" title="Take ${esc(l[1])} away">${esc(l[1])} ${icon('close')}</button>`).join('') || '<span class="hint">Only English</span>'}</div><select data-lang-add="${p.key}"><option value="">Add a language…</option>${KB_LANGS.filter((l) => !have.includes(l)).map((l) => `<option value="${l[0]}">${esc(l[1])}</option>`).join('')}</select>${have.length > 1 ? '<p class="hint">A key on the keyboard goes to the next language.</p>' : ''}${have.some((l) => l[0] === 'zh') ? '<p class="hint">Pinyin and the Chinese letters need about 550 KB of flash.</p>' : ''}</div>`;
		}
		case 'select': return `<div class="f">${lab}<select data-key="${k}">${p.options.map((o) => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
		case 'color': if (p.optional) return `<div class="f">${lab}<div class="own-color"><input type="color" data-key="${k}" data-optional value="${esc(v || this.themeColour(p.from || 'text'))}" aria-label="${esc(p.label)}">${v ? `<button class="mini" type="button" data-theme-color="${k}" title="Use the theme's colour again">${icon('close')}</button>` : `<small>${esc(p.none || 'Theme')}</small>`}</div></div>`;
			return `<div class="f">${lab}<input type="color" data-key="${k}" value="${esc(v)}"></div>`;
		case 'lines': return `<div class="f stack">${lab}<textarea data-key="${k}" rows="${Math.min(6, String(v).split('\n').length + 1)}" spellcheck="false">${esc(v)}</textarea>${this.insertBtn(p)}</div>`;
		default: return `<div class="f">${lab}<div class="with-ins"><input type="text" data-key="${k}" value="${esc(v)}" spellcheck="false">${this.insertBtn(p)}</div></div>`;
		}
	}

	themeColour(k) { return k[0] === '#' ? k : themeOf(this.app.model.design, this.app.toolkit()).c[k]; }
	bindFolds() { for (const d of this.el.querySelectorAll('[data-fold]')) d.ontoggle = () => { fold[d.dataset.fold] = d.open; }; }

	/* the design's own theme: any of the 12 colours changed for the whole app */
	themeForm() {
		const d = this.app.model.design, tk = this.app.toolkit(), own = Object.values(d.colors || {}).filter(Boolean).length;
		if (tk.mono) return '';
		return `<details class="parts" data-fold="theme"${fold.theme ? ' open' : ''}><summary>Theme colours${own ? ` <small>${own} of your own</small>` : ''}</summary><p class="hint">Change a colour here and it changes in the whole app.</p>
			${THEME_COLOURS.map((k) => { const v = d.colors?.[k]; return `<div class="f"><span>${COLOUR_NAMES[k]}</span><div class="own-color"><input type="color" data-tc="${k}" value="${esc(v || this.themeColour(k))}" aria-label="${COLOUR_NAMES[k]}">${v ? `<button class="mini" type="button" data-tc-back="${k}" title="Use the theme's colour again">${icon('close')}</button>` : '<small>Theme</small>'}</div></div>`; }).join('')}
			${own ? '<div class="row-btns"><button class="btn" type="button" data-tc-back="">All back to the theme</button></div>' : ''}</details>`;
	}
	bindTheme() {
		const app = this.app, d = app.model.design, put = (after) => app.run(updateDesign({ colors: d.colors || {} }, { colors: after }, 'Theme colours'));
		this.bindFolds();
		for (const f of this.el.querySelectorAll('[data-tc]')) {
			const k = f.dataset.tc, was = d.colors || {}, shown = f.value;
			f.oninput = () => { d.colors = { ...was, [k]: f.value }; app.canvas.render(); };
			f.onchange = () => { d.colors = was; if (f.value !== shown) put({ ...was, [k]: f.value }); else app.canvas.render(); };
		}
		for (const b of this.el.querySelectorAll('[data-tc-back]')) b.onclick = () => { const a = { ...d.colors }; delete a[b.dataset.tcBack]; put(b.dataset.tcBack ? a : {}); };
	}

	/* small button that puts an icon into a text */
	insertBtn(p) {
		if (this.app.toolkit().mono && !p.icons) return '';
		return `<button class="mini ins" type="button" data-ins="${p.key}" data-set="${p.icons || ''}" title="Insert an icon">${icon('smile')}</button>`;
	}

	bindIcons(w, def, put) {
		const app = this.app;
		for (const b of this.el.querySelectorAll('[data-icon]')) {
			const key = b.dataset.icon, p = def.props.find((x) => x.key === key), cur = w.props[key] ?? p.default;
			const c = iconPicture(app, cur, b.dataset.set);
			if (c) b.querySelector('i').replaceWith(c);
			b.onclick = async () => {
				const n = await pickIcon(app, { set: b.dataset.set, none: w.type !== 'icon' && !b.dataset.set, current: cur });
				if (n !== null) put(key, cur, n);
			};
		}
		for (const b of this.el.querySelectorAll('[data-ins]')) b.onclick = async () => {
			const key = b.dataset.ins, f = this.el.querySelector(`[data-key="props.${key}"]`), old = String(w.props[key] ?? def.props.find((x) => x.key === key).default);
			const at = f.selectionStart ?? f.value.length, text = f.value;
			const n = await pickIcon(app, { set: b.dataset.set });
			if (!n) return;
			if (b.dataset.set) return put(key, old, text ? text + '\n' + n : n);
			const pre = text.slice(0, at), post = text.slice(at);
			put(key, old, pre + (pre && !/\s$/.test(pre) ? ' ' : '') + `:${n}:` + (post && !/^\s/.test(post) ? ' ' : '') + post);
		};
	}

	/* --------------------------------------------------- many widgets */

	/* one style for all the selected widgets */
	stylesForm(list) {
		const L = this.app.model.design.styles || []; if (!L.length || this.app.toolkit().mono) return '';
		const same = list.every((w) => (w.style || '') === (list[0].style || '')), cur = same ? list[0].style || '' : '*', o = (v, t) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(t)}</option>`;
		return `<h3>Style</h3><div class="f"><span>One look for all</span><select data-l-many aria-label="Style">${same ? '' : o('*', '(different)')}${o('', '(none)')}${L.map((s) => o(s.id, s.name)).join('')}</select></div>`;
	}
	multiForm(list) {
		const app = this.app;
		const team = list[0].team && list.every((w) => w.team === list[0].team);
		this.el.innerHTML = `<div class="ptitle"><b>${list.length} widgets</b><code>${list.map((w) => esc(w.id)).join(', ')}</code></div>
			<h3>Align</h3>
			<div class="row-btns">
				<button class="btn" data-al="l" title="Align left">${icon('al')}</button>
				<button class="btn" data-al="c" title="Align centers">${icon('ac')}</button>
				<button class="btn" data-al="r" title="Align right">${icon('ar')}</button>
				<button class="btn" data-al="t" title="Align top">${icon('at')}</button>
				<button class="btn" data-al="m" title="Align middles">${icon('am')}</button>
				<button class="btn" data-al="b" title="Align bottom">${icon('ab')}</button>
			</div>
			<div class="row-btns">
				<button class="btn" data-act="team" title="${team ? 'Ctrl + Shift + G' : 'Ctrl + G'}">${icon(team ? 'widgets' : 'front')} ${team ? 'Ungroup' : 'Group'}</button>
				<button class="btn" data-act="dup">${icon('copy')} Duplicate</button>
				<button class="btn danger" data-act="del">${icon('trash')} Delete</button>
			</div>
			${this.stylesForm(list)}
			${this.cellsForm(list)}
			${this.circleForm(list)}
			<p class="hint">Shift + click (or Ctrl + click) adds or removes a widget. Drag on an empty spot to select with a box. On a touch screen, turn on "Select several" in the bar above the screen.</p>`;
		{ const e = this.el.querySelector('[data-l-many]'); if (e) e.onchange = () => { if (e.value !== '*') app.run(styleCommand(app.model.design, null, new Map(list.map((w) => [w.id, { style: e.value || undefined }])), 'Style')); }; }
		this.bindCells(list);
		this.bindCircle(list);
		for (const b of this.el.querySelectorAll('[data-al]')) b.onclick = () => app.align(b.dataset.al);
		this.el.querySelector('[data-act="team"]').onclick = () => app.setTeam(!team);
		this.el.querySelector('[data-act="dup"]').onclick = () => app.duplicate();
		this.el.querySelector('[data-act="del"]').onclick = () => app.deleteSelected();
	}

	/* ------------------------------------------------------------ grid
	 * The grid is only an editor overlay: it is saved in the design but
	 * never drawn into the preview framebuffer or exported code. */

	gridForm() {
		const app = this.app, d = app.model.design, g = d.grid, board = app.board();
		const styles = [...app.reg.gridStyles.values()];
		const style = app.reg.gridStyles.get(g.style);
		const u = UNITS[g.unit] || UNITS.px, step = gridStep(d, board);
		const px = Math.round(step * 100) / 100, pct = Math.round(g.opacity * 100);
		const boardDpi = board?.dpi || dpiOf({}, null);
		const opt = (v, label, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(label)}</option>`;
		return `
			<h3>Grid</h3>
			<div class="f"><span>Show grid</span><input type="checkbox" data-g="show"${g.show ? ' checked' : ''}></div>
			<div class="f"><span>Snap</span><input type="checkbox" data-g="snap"${g.snap ? ' checked' : ''}></div>
			<div class="f"><span>Style</span><select data-g="style">${(styles.length ? styles : [{ id: 'lines', name: 'Lines' }]).map((x) => opt(x.id, x.name, g.style)).join('')}</select></div>
			<div class="f"><span>Unit</span><select data-g="unit">${Object.entries(UNITS).map(([k, x]) => opt(k, x.name, g.unit)).join('')}</select></div>
			<div class="f"><span>Spacing</span><div class="unit-in"><input type="number" data-g="spacing" value="${g.spacing}" min="${u.min}" max="${u.max}" step="${u.step}"><em>${u.short}${g.unit === 'px' ? '' : ' = ' + px + ' px'}</em></div></div>
			${style?.major ? `<div class="f"><span>Major every</span><div class="unit-in"><input type="number" data-g="majorEvery" value="${g.majorEvery}" min="2" max="20" step="1"><em>lines</em></div></div>` : ''}
			<div class="f"><span>Colour</span><div class="color-row"><input type="color" data-g="color" value="${esc(g.color)}" aria-label="Grid colour"><input type="range" data-g="opacity" value="${pct}" min="0" max="100" step="1" aria-label="Grid opacity"><output id="g-op">${pct}%</output></div></div>
			${g.unit === 'px' ? '' : `<div class="f"><span>Pixel density</span><div class="unit-in"><input type="number" data-g="dpi" value="${d.display.dpi ?? ''}" min="20" max="1200" step="1" placeholder="${boardDpi}"><em>dpi</em></div></div>
			<p class="hint">Pixels per inch of your panel, used for mm and inch. Leave it empty to use ${board && !board.custom ? 'the board value' : 'the default'} (${boardDpi} dpi).</p>`}
			${step === 1 && toPxRaw(g, d, board) < 1 ? '<p class="hint">This spacing is smaller than one pixel, so the grid uses 1 px.</p>' : ''}
			<div class="row-btns"><button class="btn" type="button" data-act="grid-reset">Reset grid</button></div>`;
	}

	bindGrid() {
		const app = this.app, d = app.model.design, g = d.grid;
		const put = (key, before, after, label) => {
			if (JSON.stringify(before) !== JSON.stringify(after)) app.run(updateDesign(before, after, label));
		};
		for (const f of this.el.querySelectorAll('[data-g]')) {
			const k = f.dataset.g;
			if (k === 'color' || k === 'opacity') {
				/* while the picker or slider moves, only the overlay changes;
				 * letting go makes one undo step */
				const val = () => (k === 'opacity' ? Number(f.value) / 100 : f.value);
				f.oninput = () => {
					if (k === 'opacity') this.el.querySelector('#g-op').textContent = f.value + '%';
					app.canvas.drawGrid({ [k]: val() });
				};
				f.onchange = () => put(k, { ['grid.' + k]: g[k] }, { ['grid.' + k]: val() }, k === 'color' ? 'Grid colour' : 'Grid opacity');
				continue;
			}
			f.onchange = () => {
				if (f.type === 'checkbox') return put(k, { ['grid.' + k]: g[k] }, { ['grid.' + k]: f.checked }, (f.checked ? 'Show ' : 'Hide ') + k);
				if (k === 'style') return put(k, { 'grid.style': g.style }, { 'grid.style': f.value }, 'Grid style');
				if (k === 'unit') {
					/* keep the same real size in the new unit */
					const sp = convertSpacing(g.spacing, g.unit, f.value, dpiOf(d, app.board()));
					return put(k, { 'grid.unit': g.unit, 'grid.spacing': g.spacing }, { 'grid.unit': f.value, 'grid.spacing': sp }, 'Grid unit');
				}
				if (k === 'spacing') return put(k, { 'grid.spacing': g.spacing }, { 'grid.spacing': clampSpacing(Number(f.value), g.unit) }, 'Grid spacing');
				if (k === 'majorEvery') {
					const v = Math.max(2, Math.min(20, Math.round(Number(f.value) || g.majorEvery)));
					return put(k, { 'grid.majorEvery': g.majorEvery }, { 'grid.majorEvery': v }, 'Major lines');
				}
				if (k === 'dpi') {
					const raw = f.value.trim(), v = raw === '' ? null : Math.max(20, Math.min(1200, Math.round(Number(raw)) || 0)) || null;
					return put(k, { 'display.dpi': d.display.dpi ?? null }, { 'display.dpi': v }, 'Pixel density');
				}
			};
		}
		this.el.querySelector('[data-act="grid-reset"]').onclick = () => {
			const fresh = { ...GRID_DEFAULTS, spacing: app.toolkit().mono ? 2 : GRID_DEFAULTS.spacing };
			put('grid', { grid: g }, { grid: fresh }, 'Reset grid');
		};
	}

	/* ------------------------------------------------ screen + design */

	designForm() {
		const app = this.app, d = app.model.design, s = app.screen(), tk = app.toolkit();
		const boards = [...app.reg.boards.values()];
		const board = app.board();
		const custom = !board || board.custom;
		this.el.innerHTML = `
			<h3>Screen</h3>
			<div class="f"><span>Name</span><input type="text" data-s="name" value="${esc(s.name)}"></div>
			<div class="f"><span>C name</span><input type="text" data-s="id" value="${esc(s.id)}" spellcheck="false"></div>
			<div class="err" id="sid-err" hidden></div>
			${actionsForm(app, s, null)}
			${filmsForm(app, s)}
			${dataForm(app)}
			<h3>Design</h3>
			<div class="f"><span>Board</span><select data-d="board">${boards.map((b) => `<option value="${b.id}"${b.id === d.board ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>
			<div class="f"><span>Toolkit</span><input type="text" value="${esc(tk.name)} (${tk.widgets.length} widgets)" readonly></div>
			<div class="xywh" style="grid-template-columns:1fr 1fr">
				<label>Width (px)<input type="number" data-d="display.w" value="${d.display.w}" min="16" max="4096"${custom ? '' : ' readonly'}></label>
				<label>Height (px)<input type="number" data-d="display.h" value="${d.display.h}" min="8" max="4096"${custom ? '' : ' readonly'}></label>
			</div>
			${custom ? '' : '<p class="hint">Pick "Custom screen" to type your own size.</p>'}
			${this.shapeForm()}
			<div class="f"><span>Theme</span><select data-d="theme">${tk.themes.map((t) => `<option value="${t.key}"${t.key === d.theme ? ' selected' : ''}>${t.id}: ${esc(t.name)}</option>`).join('')}</select></div>
			${this.themeForm()}
			${fontsForm(app)}
			${tk.mono ? '' : ttfForm(app)}
			${runForm(app)}
			${this.gridForm()}
			<p class="hint">Select a widget on the screen to edit it.</p>`;
		bindActions(app, this.el, s, null, (before, after) => app.run(updateScreen(s.id, before, after, 'Events')));
		bindFilms(app, this.el, s, (before, after) => app.run(updateScreen(s.id, before, after, 'Animations')));
		bindData(app, this.el);
		bindRun(app, this.el); bindTtf(app, this.el);
		this.bindTheme();
		this.bindGrid();
		this.bindShape();
		bindFonts(app, this.el);

		for (const f of this.el.querySelectorAll('[data-d]')) {
			const key = f.dataset.d;
			f.onchange = () => {
				if (key === 'board') return app.changeBoard(f.value);
				if (key === 'theme') return app.changeTheme(f.value);
				const path = key.split('.');
				const before = path.reduce((o, k) => o[k], d);
				let after = f.type === 'checkbox' ? f.checked : Number(f.value);
				if (f.type === 'number') {
					if (!Number.isFinite(after)) after = before;
					after = Math.round(Math.max(Number(f.min), Math.min(Number(f.max), after)));
				}
				if (after !== before) app.run(updateDesign({ [key]: before }, { [key]: after }, 'Change ' + key));
			};
		}
		for (const f of this.el.querySelectorAll('[data-s]')) {
			const key = f.dataset.s;
			f.onchange = () => {
				const v = f.value.trim();
				if (key === 'id') {
					const err = this.el.querySelector('#sid-err');
					if (v === s.id) return;
					if (!isCName(v) || app.model.allIds().has(v)) {
						err.hidden = false;
						err.textContent = app.model.allIds().has(v) ? 'This name is already used.' : 'Use letters, digits and _ only, not starting with a digit.';
						f.classList.add('bad');
						return;
					}
					app.run(updateScreen(s.id, { id: s.id }, { id: v }, 'Rename screen'));
					app.setScreen(v);
					return;
				}
				if (v && v !== s.name) app.run(updateScreen(s.id, { name: s.name }, { name: v }, 'Rename screen'));
			};
		}
	}

	/* -------------------------------------------------- display shape
	 * The framebuffer stays W x H; the shape says which pixels the panel
	 * shows (docs/display-shapes.md). Saved in display.shape. */

	shapeForm() {
		const app = this.app, d = app.model.design, sh = d.display.shape || { type: 'rect' };
		const types = [...app.reg.shapes.values()], def = app.reg.shapes.get(sh.type);
		const s = withDefaults(sh, def), editing = app.canvas.shapeEdit, n = (sh.points || []).length;
		const opt = (t) => `<option value="${t.id}"${t.id === sh.type ? ' selected' : ''}>${esc(t.name)}</option>`;
		let html = `<h3>Display shape</h3>
			<div class="f"><span>Shape</span><select data-sh="type">${(types.length ? types : [{ id: 'rect', name: 'Rectangle' }]).map(opt).join('')}</select></div>`;
		for (const p of def?.params || []) {
			html += `<div class="f"><span>${esc(p.label)}</span><div class="unit-in"><input type="number" data-shp="${p.key}" value="${s[p.key]}" min="${p.min}" max="${p.max}" step="${p.step}"><em>${esc(p.unit || '')}</em></div></div>`;
		}
		if (def?.custom) {
			html += `<p class="hint">${n} point${n === 1 ? '' : 's'}${n < 3 ? ': tap at least 3 on the screen' : ''}. Points are kept as parts of the screen size, so the shape stays the same when the size changes.</p>
				<div class="row-btns">
					<button class="btn${editing ? ' primary' : ''}" type="button" data-act="sh-edit">${icon('point')} ${editing ? 'Done' : 'Edit points'}</button>
					<button class="btn" type="button" data-act="sh-svg">${icon('open')} Import SVG</button>
					<button class="btn" type="button" data-act="sh-clear"${n ? '' : ' disabled'}>Clear</button>
				</div>`;
		}
		if (sh.type !== 'rect') {
			const outs = app.canvas.outside?.size || 0;
			html += `<p class="hint">The framebuffer is still ${d.display.w} × ${d.display.h} pixels; the dimmed part is what the panel does not show. The export writes this shape as a table, so zerolag-ui on the board does not draw or send the dimmed part.</p>`;
			if (outs) html += `<div class="shape-warn">${icon('warn')} ${outs} widget${outs === 1 ? ' is' : 's are'} outside the shape on this screen (red box).</div>`;
		} else if (app.canvas.outside?.size) html += `<div class="shape-warn">${icon('warn')} ${app.canvas.outside.size} widget${app.canvas.outside.size === 1 ? ' is' : 's are'} outside the screen (red box). Tap <b>Bring inside</b> above the canvas.</div>`;
		return html;
	}

	bindShape() {
		const app = this.app, d = app.model.design, sh = d.display.shape || { type: 'rect' };
		const put = (after, label) => {
			if (JSON.stringify(sh) === JSON.stringify(after)) return;
			app.run(updateDesign({ 'display.shape': sh }, { 'display.shape': after }, label));
			const n = app.canvas.outside?.size || 0;
			if (n) app.toast(n + ' widget' + (n === 1 ? ' is' : 's are') + ' outside the new shape (red box)');
		};
		const type = this.el.querySelector('[data-sh="type"]');
		if (type) type.onchange = () => {
			const def = app.reg.shapes.get(type.value);
			const after = withDefaults({ type: type.value }, def);
			if (def?.custom) {
				/* start from the outline you see now, so you can change it */
				const { w: W, h: H } = d.display;
				const pts = isRect(d.display) ? [] : simplifyClosed(outlineOf(d.display, app.reg.shapes), Math.max(W, H) / 120, 48);
				after.points = pts.map(([x, y]) => toFraction(x, y, W, H));
			}
			put(after, 'Display shape');
			if (def?.custom && !after.points.length) { app.canvas.setShapeEdit(true); app.sheetOpen?.('props', false); }
		};
		for (const f of this.el.querySelectorAll('[data-shp]')) {
			const k = f.dataset.shp, def = app.reg.shapes.get(sh.type), p = def?.params.find((x) => x.key === k);
			f.onchange = () => {
				let v = Number(f.value);
				if (!Number.isFinite(v)) v = p.default;
				v = Math.max(p.min, Math.min(p.max, p.step >= 1 ? Math.round(v) : v));
				put({ ...withDefaults(sh, def), [k]: v }, 'Shape ' + p.label.toLowerCase());
			};
		}
		const btn = (a) => this.el.querySelector(`[data-act="${a}"]`);
		if (btn('sh-edit')) btn('sh-edit').onclick = () => { app.canvas.setShapeEdit(!app.canvas.shapeEdit); if (app.canvas.shapeEdit) app.sheetOpen?.('props', false); };
		if (btn('sh-clear')) btn('sh-clear').onclick = () => app.canvas.setPoints([], 'Clear shape points');
		if (btn('sh-svg')) btn('sh-svg').onclick = () => this.importSvg(put);
	}

	/* SVG import: paste the SVG code (handy on a phone) or pick a file. */
	async importSvg(put) {
		const app = this.app, d = app.model.design;
		const use = (text, from) => {
			try {
				if (text.length > 2e6) throw new Error('The SVG is bigger than 2 MB.');
				const points = svgToPoints(text, d.display.w, d.display.h);
				put({ type: 'custom', points, source: 'svg' }, 'Import SVG shape');
				app.toast('Shape from ' + from + ': ' + points.length + ' points');
			} catch (e) { app.toast('Could not use the SVG: ' + e.message, true); }
		};
		const r = await app.dialog('Display shape from SVG', `
			<p class="hint">Studio takes the first path, polygon, circle, ellipse or rect and fits it into the ${d.display.w} × ${d.display.h} screen (aspect kept, centred).</p>
			<div class="f stack"><span>Paste SVG code</span><textarea name="svg" rows="6" spellcheck="false" placeholder="&lt;svg ...&gt;&lt;path d=&quot;...&quot;/&gt;&lt;/svg&gt;"></textarea></div>`,
		[['cancel', 'Cancel'], ['file', 'Choose file'], ['ok', 'Use pasted SVG', 'primary']]);
		if (r?.button === 'ok') { if (r.data.svg?.trim()) use(r.data.svg, 'pasted SVG'); return; }
		if (r?.button !== 'file') return;
		const f = document.createElement('input');
		f.type = 'file'; f.accept = '.svg,image/svg+xml';
		f.onchange = async () => { if (f.files[0]) use(await f.files[0].text(), f.files[0].name); };
		f.click();
	}

	/* ---------------------------------------- circular layout helper
	 * Puts the selected widgets on a circle or an arc, centre on the
	 * line, like the numbers of a watch dial. One undo step. */

	cellsForm(list) {
		const d = this.app.model.design.display, o = this.cells || {}, g = o.gap ?? 8, v = this.cellVals = { cols: o.cols ?? Math.ceil(Math.sqrt(list.length)), gap: g, stretch: o.stretch ?? true, x: o.x ?? g, y: o.y ?? Math.max(g, Math.min(...list.map((w) => w.y))), w: o.w ?? d.w - 2 * g, h: o.h };
		v.h ??= Math.max(list.length * 4, d.h - v.y - g);
		const f = (k, label, min, max) => `<label>${label}<input type="number" data-ce="${k}" value="${v[k]}" min="${min}" max="${max}" step="1"></label>`;
		return `<h3>Arrange in a grid</h3>
			<div class="xywh" style="grid-template-columns:1fr 1fr">${f('cols', 'Columns', 1, 24)}${f('gap', 'Space between', 0, 200)}</div>
			<div class="xywh">${f('x', 'X', -4096, 8192)}${f('y', 'Y', -4096, 8192)}${f('w', 'W', 1, 8192)}${f('h', 'H', 1, 8192)}</div>
			<div class="f"><span>Fill the cells</span><input type="checkbox" data-ce="stretch"${v.stretch ? ' checked' : ''}></div>
			<div class="row-btns"><button class="btn primary" type="button" data-act="cells">${icon('grid')} Arrange ${list.length}</button></div>`;
	}
	bindCells(list) {
		const app = this.app;
		for (const f of this.el.querySelectorAll('[data-ce]')) f.onchange = () => { const v = f.type === 'checkbox' ? f.checked : Math.max(+f.min, Math.min(+f.max, Math.round(+f.value || 0))); this.cells = { ...this.cells, [f.dataset.ce]: v }; this.render(); };
		this.el.querySelector('[data-act="cells"]').onclick = () => {
			const order = app.state.sel.map((id) => list.find((w) => w.id === id)).filter(Boolean), K = ['x', 'y', 'w', 'h'], of = (w) => Object.fromEntries(K.map((k) => [k, w[k]]));
			app.run(updateWidgets(app.state.screen, arrangeInGrid(order, this.cellVals).map((p) => ({ id: p.id, before: of(app.widget(p.id)), after: of(p) })), 'Arrange in a grid'));
		};
	}

	circleForm(list) {
		const d = this.app.model.design, c = shapeCenter(d.display);
		const big = Math.max(...list.map((w) => Math.max(w.w, w.h)));
		const r = Math.max(4, Math.round(c.r - big / 2 - 4));
		const o = this.circle || (this.circle = {});
		const v = { cx: o.cx ?? Math.round(c.cx), cy: o.cy ?? Math.round(c.cy), r: o.r ?? r, start: o.start ?? 0, span: o.span ?? 360 };
		this.circleVals = v;
		const f = (k, label, min, max, unit) => `<label>${label}<input type="number" data-ci="${k}" value="${v[k]}" min="${min}" max="${max}" step="1"></label>`;
		return `<h3>Arrange on a circle</h3>
			<div class="xywh">${f('cx', 'Centre X', -4096, 8192)}${f('cy', 'Centre Y', -4096, 8192)}${f('r', 'Radius', 0, 4096)}</div>
			<div class="xywh" style="grid-template-columns:1fr 1fr">${f('start', 'Start angle °', -360, 360)}${f('span', 'Span °', -360, 360)}</div>
			<div class="row-btns">
				<button class="btn primary" type="button" data-act="circle">${icon('ring')} Arrange ${list.length}</button>
				<button class="btn" type="button" data-act="circle-fit">Fit to screen</button>
			</div>
			<p class="hint">0° is the top (12 o'clock), angles go clockwise. Span 360 = a full ring, less = an arc from the start angle; a minus span goes the other way. Widgets go in the order you selected them.</p>`;
	}

	bindCircle(list) {
		const app = this.app;
		for (const f of this.el.querySelectorAll('[data-ci]')) {
			f.onchange = () => { const n = Math.round(Number(f.value)); if (Number.isFinite(n)) { this.circle[f.dataset.ci] = n; this.circleVals[f.dataset.ci] = n; } };
		}
		this.el.querySelector('[data-act="circle-fit"]').onclick = () => { this.circle = {}; this.render(); };
		this.el.querySelector('[data-act="circle"]').onclick = () => {
			const order = app.state.sel.map((id) => list.find((w) => w.id === id)).filter(Boolean);
			const pos = arrangeOnCircle(order, this.circleVals);
			const changes = pos.map((p) => { const w = app.widget(p.id); return { id: p.id, before: { x: w.x, y: w.y }, after: { x: p.x, y: p.y } }; })
				.filter((c) => c.before.x !== c.after.x || c.before.y !== c.after.y);
			if (changes.length) app.run(updateWidgets(app.state.screen, changes, 'Arrange on circle'));
		};
	}
}
