/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Screens and layers. The list shows the widgets of the current screen,
 * the top one first (it is drawn last). Select, hide, and move up / down. */

import { icon } from './icons.js';
import { moveInOrder, updateWidgets } from '../core/commands.js';
import { parentOf, childrenOf, pagesOf, pageOf } from '../core/nest.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export class Layers {
	constructor(app) {
		this.app = app;
		this.el = document.getElementById('layers');
		for (const ev of ['design:loaded', 'design:changed', 'screen:changed', 'selection:changed']) app.bus.on(ev, () => this.render());
	}

	render() {
		const app = this.app, d = app.model.design, s = app.screen(), sel = app.state.sel;
		if (!d) return;
		const opts = d.screens.map((x) => `<option value="${esc(x.id)}"${x.id === s.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
		/* the top one first; what is in a container comes under it */
		const items = [], depth = new Map();
		const put = (w, n) => { if (depth.has(w.id)) return; depth.set(w.id, n); items.push(w); if (n < 32) childrenOf(s, w.id).reverse().sort((a, b) => pageOf(w, a) - pageOf(w, b)).forEach((c) => put(c, n + 1)); };
		[...s.widgets].reverse().forEach((w) => { if (!parentOf(s, w)) put(w, 0); });
		this.el.innerHTML = `
			<div class="screen-row">
				<select class="pick" id="ly-screen" aria-label="Screen">${opts}</select>
				<button class="mini" id="ly-add" title="Add screen">${icon('plus')}</button>
				<button class="mini" id="ly-dup" title="Copy screen">${icon('copy')}</button>
				<button class="mini" id="ly-del" title="Delete screen"${d.screens.length < 2 ? ' disabled' : ''}>${icon('trash')}</button>
			</div>
			${items.length ? '<ul class="tree" id="ly-tree"></ul>' : '<div class="tree-empty">No widgets on this screen yet.</div>'}
			<div class="row-btns">
				<button class="btn" id="ly-up"${sel.length === 1 ? '' : ' disabled'}>${icon('up')} Up</button>
				<button class="btn" id="ly-down"${sel.length === 1 ? '' : ' disabled'}>${icon('down')} Down</button>
			</div>`;
		const ul = this.el.querySelector('#ly-tree');
		for (const w of items) {
			const known = !!app.def(w.type);
			const li = document.createElement('li');
			li.className = (sel.includes(w.id) ? 'on' : '') + (w.hidden ? ' off' : '');
			const out = app.canvas.outside?.get(w.id), up = parentOf(s, w), page = up && pagesOf(up)[pageOf(up, w)], deep = depth.get(w.id);
			if (deep) li.style.paddingLeft = 6 + 14 * Math.min(deep, 8) + 'px';
			if (up) li.title = 'Inside ' + up.id + (page ? ', ' + page : '');
			li.innerHTML = `<span class="name">${esc(w.id)}${out ? `<span class="out-tag" title="${out === 'out' ? 'Outside' : 'Partly outside'} the display shape">${icon('warn')}</span>` : ''}</span><span class="type">${page ? `<em>${esc(page)}</em> ` : ''}${known ? esc(app.def(w.type).name) : '<span class="warn" title="Not in ' + esc(app.toolkit().name) + '">! ' + esc(w.type) + '</span>'}</span>
				<button class="mini" title="${w.hidden ? 'Show' : 'Hide'}">${icon(w.hidden ? 'eyeoff' : 'eye')}</button>`;
			li.onclick = (e) => {
				if (e.target.closest('button')) return;
				if (e.shiftKey || e.ctrlKey || e.metaKey || app.canvas.multi) app.select(sel.includes(w.id) ? sel.filter((x) => x !== w.id) : [...sel, w.id]);
				else app.select([w.id]);
			};
			li.querySelector('button').onclick = () => app.run(updateWidgets(s.id, [{ id: w.id, before: { hidden: w.hidden }, after: { hidden: !w.hidden } }], w.hidden ? 'Show' : 'Hide'));
			ul.append(li);
		}
		this.el.querySelector('#ly-screen').onchange = (e) => app.setScreen(e.target.value);
		this.el.querySelector('#ly-add').onclick = () => app.addScreen();
		this.el.querySelector('#ly-dup').onclick = () => app.addScreen(s);
		this.el.querySelector('#ly-del').onclick = () => app.deleteScreen(s.id);
		const step = (k) => {
			/* past the next one in the same container */
			const w = app.widget(sel[0]), up = parentOf(s, w), same = s.widgets.filter((q) => parentOf(s, q) === up && (!up || pageOf(up, q) === pageOf(up, w))), to = s.widgets.indexOf(same[same.indexOf(w) + k]);
			if (to >= 0) app.run(moveInOrder(s.id, sel[0], to));
		};
		this.el.querySelector('#ly-up').onclick = () => step(1);
		this.el.querySelector('#ly-down').onclick = () => step(-1);
	}
}
