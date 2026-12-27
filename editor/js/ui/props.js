/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Properties panel. With one widget selected: its C name, position, size
 * and its own settings. With several: align them. With none: the screen
 * and the design (board, screen size, theme, grid). Typing shows live on
 * the canvas; the change becomes one undo step when the field is left. */

import { icon } from './icons.js';
import { updateWidgets, updateScreen, updateDesign } from '../core/commands.js';
import { isCName } from '../core/model.js';
import { UNITS, GRID_DEFAULTS, clampSpacing, convertSpacing, dpiOf, gridStep } from '../core/grid.js';

/* spacing in pixels before the 1 px floor */
const toPxRaw = (g, d, b) => (g.unit === 'px' ? g.spacing : g.spacing * dpiOf(d, b) / (g.unit === 'mm' ? 25.4 : 1));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export class Props {
	constructor(app) {
		this.app = app;
		this.el = document.getElementById('props');
		for (const ev of ['design:loaded', 'design:changed', 'screen:changed', 'selection:changed']) app.bus.on(ev, () => this.render());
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
	}

	/* ------------------------------------------------------- one widget */

	widgetForm(w) {
		const app = this.app, def = app.def(w.type), sid = app.state.screen;
		const val = (p) => (w.props[p.key] !== undefined ? w.props[p.key] : p.default);
		let html = `<div class="ptitle"><b>${esc(def?.name || w.type)}</b><code>${esc(def?.c || 'not in ' + app.toolkit().name)}</code></div>`;
		if (!def) html += `<p class="hint">This widget type is not in ${esc(app.toolkit().name)}. Pick another board or delete it.</p>`;
		html += `<div class="f"><span>C name</span><input type="text" data-key="id" value="${esc(w.id)}" spellcheck="false" autocomplete="off"></div><div class="err" id="id-err" hidden></div>`;
		html += '<div class="xywh">' + ['x', 'y', 'w', 'h'].map((k) => `<label>${k.toUpperCase()}<input type="number" inputmode="numeric" data-key="${k}" value="${w[k]}"></label>`).join('') + '</div>';
		if (def?.props?.length) {
			html += '<h3>Settings</h3>';
			for (const p of def.props) html += this.field(p, val(p));
		}
		html += '<h3>State</h3>';
		html += `<div class="f"><span>Hidden</span><input type="checkbox" data-key="hidden"${w.hidden ? ' checked' : ''}></div>`;
		html += `<div class="f"><span>Disabled</span><input type="checkbox" data-key="disabled"${w.disabled ? ' checked' : ''}></div>`;
		html += `<div class="row-btns">
			<button class="btn" data-act="dup">${icon('copy')} Duplicate</button>
			<button class="btn" data-act="front">${icon('front')} To front</button>
			<button class="btn danger" data-act="del">${icon('trash')} Delete</button></div>
			<p class="hint">Variables and events (no-code actions) come in a later step.</p>`;
		this.el.innerHTML = html;

		const commit = (key, before, after, label) => {
			if (JSON.stringify(before) === JSON.stringify(after)) return;
			app.cmds.push(updateWidgets(sid, [{ id: w.id, before: { [key]: before }, after: { [key]: after } }], label));
		};
		const set = (key, v) => { if (key.startsWith('props.')) w.props[key.slice(6)] = v; else w[key] = v; };
		const get = (key) => (key.startsWith('props.') ? w.props[key.slice(6)] : w[key]);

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
				f.onchange = () => {
					const before = get(key) ?? (def?.props.find((p) => 'props.' + p.key === key)?.default);
					const after = read();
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
		this.el.querySelector('[data-act="dup"]').onclick = () => app.duplicate();
		this.el.querySelector('[data-act="del"]').onclick = () => app.deleteSelected();
		this.el.querySelector('[data-act="front"]').onclick = () => app.toFront();
	}

	field(p, v) {
		const k = 'props.' + p.key, lab = `<span>${esc(p.label)}</span>`;
		switch (p.kind) {
		case 'bool': return `<div class="f">${lab}<input type="checkbox" data-key="${k}"${v ? ' checked' : ''}></div>`;
		case 'number': return `<div class="f">${lab}<input type="number" data-key="${k}" data-kind="number" value="${esc(v)}"${p.min !== undefined ? ` min="${p.min}"` : ''}${p.max !== undefined ? ` max="${p.max}"` : ''} step="any"></div>`;
		case 'select': return `<div class="f">${lab}<select data-key="${k}">${p.options.map((o) => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
		case 'color': return `<div class="f">${lab}<input type="color" data-key="${k}" value="${esc(v)}"></div>`;
		case 'lines': return `<div class="f stack">${lab}<textarea data-key="${k}" rows="${Math.min(6, String(v).split('\n').length + 1)}" spellcheck="false">${esc(v)}</textarea></div>`;
		default: return `<div class="f">${lab}<input type="text" data-key="${k}" value="${esc(v)}" spellcheck="false"></div>`;
		}
	}

	/* --------------------------------------------------- many widgets */

	multiForm(list) {
		const app = this.app;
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
				<button class="btn" data-act="dup">${icon('copy')} Duplicate</button>
				<button class="btn danger" data-act="del">${icon('trash')} Delete</button>
			</div>
			<p class="hint">Shift + click (or Ctrl + click) adds or removes a widget. Drag on an empty spot to select with a box.</p>`;
		for (const b of this.el.querySelectorAll('[data-al]')) b.onclick = () => app.align(b.dataset.al);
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
			<h3>Design</h3>
			<div class="f"><span>Board</span><select data-d="board">${boards.map((b) => `<option value="${b.id}"${b.id === d.board ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>
			<div class="f"><span>Toolkit</span><input type="text" value="${esc(tk.name)} (${tk.widgets.length} widgets)" readonly></div>
			<div class="xywh" style="grid-template-columns:1fr 1fr">
				<label>Width (px)<input type="number" data-d="display.w" value="${d.display.w}" min="16" max="4096"${custom ? '' : ' readonly'}></label>
				<label>Height (px)<input type="number" data-d="display.h" value="${d.display.h}" min="8" max="4096"${custom ? '' : ' readonly'}></label>
			</div>
			${custom ? '' : '<p class="hint">Pick "Custom screen" to type your own size.</p>'}
			<div class="f"><span>Theme</span><select data-d="theme">${tk.themes.map((t) => `<option value="${t.key}"${t.key === d.theme ? ' selected' : ''}>${t.id}: ${esc(t.name)}</option>`).join('')}</select></div>
			${this.gridForm()}
			<p class="hint">Select a widget on the screen to edit it.</p>`;
		this.bindGrid();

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
}
