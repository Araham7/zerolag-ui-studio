/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Widgets inside widgets. A widget has parent: 'tabs' (id of a container on the same screen)
 * and, for containers with pages, page: 0, 1... Its x and y stay places on the screen, so
 * nothing moves when it goes in or out; the engine and the C code turn them into places in
 * the container. In a container with the layout row or column the container puts its
 * widgets itself, in their order. No DOM here. */

const lines = (s) => String(s ?? '').split('\n');
const prop = (w, k, d) => w.props?.[k] ?? d;
/* type -> names of its pages (one page: null) */
export const HOLDS = {
	container: null, card: null, window: null, accordion: null,
	tabview: (w) => lines(prop(w, 'tabs', 'Home\nStats\nSetup')),
	tileview: (w) => Array.from({ length: Math.max(1, Math.min(9, prop(w, 'tiles', 3))) }, (_, i) => 'Tile ' + (i + 1)),
	menu: (w) => lines(prop(w, 'items', 'Network\nDisplay\nAbout')).map((l) => l.replace(/^:[a-z0-9_]+: */, '')),
};
const ALONE = new Set(['shade', 'msgbox', 'toast', 'tooltip']);          /* always over the whole screen */
export const holds = (type) => type in HOLDS;
export const canBeInside = (type) => !ALONE.has(type);
export const pagesOf = (w) => HOLDS[w.type]?.(w) || [];
export const flows = (w) => w?.type === 'container' && ['row', 'column'].includes(w.props?.layout);

/* tabs can be taken away: what was on them is on the last one */
export const pageOf = (p, w) => (HOLDS[p.type] ? Math.max(0, Math.min(pagesOf(p).length - 1, w.page || 0)) : 0);
export const parentOf = (screen, w) => (w.parent ? screen.widgets.find((x) => x.id === w.parent && holds(x.type)) : undefined);
export const childrenOf = (screen, id, page) => screen.widgets.filter((w) => w.parent === id && (page === undefined || (w.page || 0) === page));
/* ids and everything inside them, in the order of the screen */
export function family(screen, ids) {
	const all = new Set(ids);
	for (let n = -1; n !== all.size;) { n = all.size; for (const w of screen.widgets) if (w.parent && all.has(w.parent)) all.add(w.id); }
	return screen.widgets.filter((w) => all.has(w.id));
}
export const isInside = (screen, w, id) => { for (let p = parentOf(screen, w), n = 0; p && n < 32; p = parentOf(screen, p), n++) if (p.id === id) return true; return false; };

/* the order they are made in: a container before what is in it */
export function buildOrder(screen) {
	const out = [], done = new Set();
	const put = (w, n) => { if (done.has(w.id) || n > 32) return; const p = parentOf(screen, w); if (p) put(p, n + 1); if (!done.has(w.id)) { done.add(w.id); out.push(w); } };
	for (const w of screen.widgets) put(w, 0);
	return out;
}

/* the page that is seen: pages = { id: number } from the editor, else the design's */
export const shownPage = (w, pages) => pages?.[w.id] ?? (w.type === 'tabview' ? Math.max(0, Math.min(pagesOf(w).length - 1, Number(prop(w, 'selected', 0)) || 0)) : w.type === 'menu' ? -1 : 0);
/* is the place of this widget seen now? (its containers are shown, open and on its page) */
export function isSeen(screen, w, pages) {
	for (let c = w, n = 0; c && n < 32; n++) {
		if (c.hidden) return false;
		const p = parentOf(screen, c);
		if (!p) return true;
		if (HOLDS[p.type] && shownPage(p, pages) !== pageOf(p, c)) return false;
		if (p.type === 'accordion' && prop(p, 'open', true) === false && pages?.[p.id] === undefined) return false;
		c = p;
	}
	return false;
}
/* pages that must be open so that w is seen: { id: page } */
export function pagesFor(screen, w) {
	const o = {};
	for (let c = w, n = 0; c && n < 32; n++) { const p = parentOf(screen, c); if (p && (HOLDS[p.type] || p.type === 'accordion')) o[p.id] = pageOf(p, c); c = p; }
	return o;
}

/* height of the part on top (tabs, title) that is not for widgets, about; m: the toolkit's metrics */
export function headOf(w, m) {
	const touch = { 6: 28, 12: 40, 16: 48 }[m.pad] || 40;
	return { tabview: touch + 8, window: touch + m.pad, menu: touch + m.pad / 2, accordion: touch }[w.type] || 0;
}
/* the container under a place on the screen, the innermost one: { parent, page } or null */
export function containerAt(screen, x, y, { pages, metrics, not = new Set() }) {
	const order = buildOrder(screen);
	for (let i = order.length - 1; i >= 0; i--) {
		const w = order[i];
		if (!holds(w.type) || not.has(w.id) || !isSeen(screen, w, pages)) continue;
		if (x < w.x || x >= w.x + w.w || y < w.y + headOf(w, metrics) || y >= w.y + w.h) continue;
		const page = HOLDS[w.type] ? shownPage(w, pages) : 0;
		if (page < 0) continue;                       /* the first page of a menu has its links */
		return { parent: w.id, page };
	}
	return null;
}

/* what is wrong with putting w into parent, or '' */
export function parentProblem(screen, w, parent, page = 0) {
	if (!parent) return '';
	const p = screen.widgets.find((x) => x.id === parent);
	if (!p) return `there is no widget "${parent}" on this screen`;
	if (!holds(p.type)) return `a ${p.type} can not hold widgets; these can: ${Object.keys(HOLDS).join(', ')}`;
	if (!canBeInside(w.type)) return `a ${w.type} is always over the whole screen, it can not be inside another widget`;
	if (p.id === w.id || isInside(screen, p, w.id)) return `"${w.id}" can not be inside itself`;
	const n = pagesOf(p).length;
	if (!Number.isInteger(page) || page < 0 || (n ? page >= n : page !== 0)) return n ? `page must be 0 to ${n - 1} for "${p.id}" (${pagesOf(p).join(', ')})` : `"${p.id}" has no pages`;
	return '';
}

/* the numbers the engine and the C code need */
export function inside(screen, w) {
	const p = parentOf(screen, w);
	if (!p) return null;
	const s = p.space || {}, page = pageOf(p, w);
	return { p, page, flow: flows(p), dx: Math.round(w.x) - Math.round(p.x) - (s.left || 0), dy: Math.round(w.y) - Math.round(p.y) - (s.top || 0), head: ['tabview', 'window', 'menu', 'accordion'].includes(p.type) };
}
/* pages of a container that have widgets: [page, does something reach below it] */
export function usedPages(screen, w) {
	const m = new Map();
	for (const c of childrenOf(screen, w.id)) m.set(pageOf(w, c), !!m.get(pageOf(w, c)) || (!flows(w) && c.y + c.h > w.y + w.h) || (flows(w) && !!prop(w, 'scroll', false)));
	return [...m].sort((a, b) => a[0] - b[0]);
}
/* C expression of a page of container o */
export function pageC(screen, p, page, o) {
	if (p.type === 'tabview') return `zl_ui_child(zl_ui_child(${o}, 1), ${page})`;
	if (p.type === 'tileview') return `zl_ui_child(${o}, ${page})`;
	if (p.type === 'menu') return `zl_ui_child(zl_ui_child(${o}, 1), ${1 + usedPages(screen, p).findIndex(([k]) => k === page)})`;
	return p.type === 'window' ? `zl_ui_window_content(${o})` : p.type === 'accordion' ? `zl_ui_accordion_content(${o})` : o;
}

/* ---- changes for updateWidgets() (core/commands.js) */
/* widgets that move, with everything in them. by: Map id -> [dx, dy] */
export function moveChanges(screen, by) {
	const out = [];
	for (const w of screen.widgets) {
		let d = null;
		for (let c = w, n = 0; c && !d && n < 32; c = parentOf(screen, c), n++) d = by.get(c.id);
		if (d && (d[0] || d[1])) out.push({ id: w.id, before: { x: w.x, y: w.y }, after: { x: w.x + d[0], y: w.y + d[1] } });
	}
	return out;
}
/* ids that are not in another one of the list */
export const roots = (screen, ids) => { const all = new Set(ids); return ids.filter((id) => { const w = screen.widgets.find((x) => x.id === id); for (let p = w && parentOf(screen, w), n = 0; p && n < 32; p = parentOf(screen, p), n++) if (all.has(p.id)) return false; return !!w; }); };
/* new ids for copies: parents, targets and events point to the copies too */
export function pointTo(widgets, ids, screen) {
	const to = (id) => ids.get(id) ?? id;
	for (const w of widgets) { if (w.parent) w.parent = to(w.parent); if (w.props?.target) w.props.target = to(w.props.target); }
	for (const o of screen ? [screen, ...widgets] : widgets) for (const a of o.actions || []) if (a.to && !['screen', 'theme', 'setvar', 'addvar', 'language'].includes(a.do)) a.to = to(a.to);
}
/* Rows and columns put their widgets themselves: x and y of the design follow (they are only
 * numbers for the editor then). area(i) -> [x0, y0, x1, y1] as the engine has it. */
export function followFlow(screen, area, pages) {
	let any = false;
	if (!screen.widgets.some((w) => w.parent)) return false;
	for (const w of buildOrder(screen)) {
		if (!flows(parentOf(screen, w)) || !isSeen(screen, w, pages)) continue;
		const a = area(screen.widgets.indexOf(w)); if (!a) continue;
		const dx = a[0] - (w.space?.left || 0) - w.x, dy = a[1] - (w.space?.top || 0) - w.y;
		for (const c of moveChanges(screen, new Map([[w.id, [dx, dy]]]))) { Object.assign(screen.widgets.find((x) => x.id === c.id), c.after); any = true; }
	}
	return any;
}
export const areaOf = (x) => (i) => (x.zs_area?.(i, 4) ? [0, 1, 2, 3].map((k) => x.zs_area(i, k)) : null);
