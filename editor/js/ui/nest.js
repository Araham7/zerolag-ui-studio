/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Properties: which container a widget is in, and which page of a container is shown. */
import { icon } from './icons.js';
import { holds, canBeInside, pagesOf, shownPage, parentOf, parentProblem, childrenOf, flows, roomOf, pops } from '../core/nest.js';
import { setWidgets } from '../core/commands.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const opt = (v, label, cur) => `<option value="${esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${esc(label)}</option>`;

export function nestForm(app, w) {
	if (app.toolkit().mono) return '';
	const s = app.screen(), p = parentOf(s, w), boxes = canBeInside(w.type) ? s.widgets.filter((x) => holds(x.type) && !parentProblem(s, w, x.id, 0)) : [], pages = pagesOf(w), kids = childrenOf(s, w.id).length;
	let h = '';
	if (boxes.length) {
		const pp = p ? pagesOf(p) : [];
		h += `<div class="f"><span>Inside</span><select data-nest="parent">${opt('', '(the screen)', p?.id || '')}${boxes.map((x) => opt(x.id, x.id, p?.id)).join('')}</select></div>`;
		if (pp.length) h += `<div class="f"><span>On page</span><select data-nest="page">${pp.map((n, i) => opt(i, n || `Page ${i + 1}`, Math.min(w.page || 0, pp.length - 1))).join('')}</select></div>`;
		if (flows(p)) h += `<p class="hint">${esc(p.id)} is a ${p.type === 'gridbox' ? 'grid' : p.props.layout}: it gives this widget its place. Drag it to change the order.</p>`;
	}
	if (holds(w.type)) {
		if (pops(w.type)) h += '<p class="hint">It is shown here while it, or something in it, is chosen (Layers has all of them). On the board it opens with the event "Show a widget" of a button.</p>';
		if (pages.length && w.type !== 'splitview') h += `<div class="f"><span>Show here</span><select data-nest="show">${w.type === 'menu' ? opt(-1, 'The links', shownPage(w, app.state.pages)) : ''}${pages.map((n, i) => opt(i, n || `Page ${i + 1}`, shownPage(w, app.state.pages))).join('')}</select></div>`;
		h += `<p class="hint">${icon('front')} ${kids ? `${kids} widget${kids === 1 ? '' : 's'} inside.` : ''} Drag a widget onto it, or choose it and tap one in Widgets, to put it inside${pages.length && w.type !== 'splitview' ? ' the page that is shown' : ''}.</p>`;
	}
	return h ? '<h3>Container</h3>' + h : '';
}

export function bindNest(app, el, w) {
	const s = app.screen(), g = (k) => el.querySelector(`[data-nest="${k}"]`);
	const put = (parent, page) => {
		const before = s.widgets, list = JSON.parse(JSON.stringify(before)), q = list.find((x) => x.id === w.id), box = list.find((x) => x.id === parent);
		delete q.parent; delete q.page;
		let dx = 0, dy = 0;
		if (box) {
			q.parent = parent; if (page) q.page = page;
			/* it must be seen there: in its corner when it was somewhere else */
			const r = roomOf(box, app.toolkit().metrics(app.model.design.display.w, app.model.design.display.h), page || 0);
			if (q.x < box.x + r[0] || q.x >= box.x + r[2] - 8) dx = box.x + r[0] + 8 - q.x;
			if (q.y < box.y + r[1] || q.y >= box.y + r[3] - 8) dy = box.y + r[1] + 8 - q.y;
		}
		const inIt = new Set([w.id]); for (let n = 0; n !== inIt.size;) { n = inIt.size; for (const x of list) if (x.parent && inIt.has(x.parent)) inIt.add(x.id); }
		for (const x of list) if (inIt.has(x.id)) { x.x += dx; x.y += dy; }
		if (box && pagesOf(box).length) app.state.pages[box.id] = page;
		app.run(setWidgets(s.id, before, list, parent ? 'Move into ' + parent : 'Move out', [w.id]));
	};
	const a = g('parent'), b = g('page'), c = g('show');
	if (a) a.onchange = () => { const p = s.widgets.find((x) => x.id === a.value); put(a.value, p && pagesOf(p).length ? Math.max(0, shownPage(p, app.state.pages)) : 0); };
	if (b) b.onchange = () => put(w.parent, Number(b.value));
	if (c) c.onchange = () => { if (Number(c.value) < 0) delete app.state.pages[w.id]; else app.state.pages[w.id] = Number(c.value); app.canvas.render(); app.bus.emit('selection:changed', app.state.sel); };
}
