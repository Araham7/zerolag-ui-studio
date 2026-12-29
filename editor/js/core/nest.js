/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Widgets inside widgets. A widget has parent: 'tabs' (id of a container on the same screen)
 * and, for containers with pages, page: 0, 1... Its x and y stay places on the screen, so
 * nothing moves when it goes in or out; the engine and the C code turn them into places in
 * the container. In a container with the layout row or column the container puts its
 * widgets itself, in their order. No DOM here. */

const lines = (s) => String(s ?? '').split('\n');
const prop = (w, k, d) => w.props?.[k] ?? d, bare = (l) => l.replace(/^:[a-z0-9_]+: */, '');
/* type -> names of its pages (one page: null) */
export const HOLDS = {
	container: null, card: null, window: null, accordion: null,
	tabview: (w) => lines(prop(w, 'tabs', 'Home\nStats\nSetup')),
	tileview: (w) => Array.from({ length: Math.max(1, Math.min(9, prop(w, 'tiles', 3))) }, (_, i) => 'Tile ' + (i + 1)),
	menu: (w) => lines(prop(w, 'items', 'Network\nDisplay\nAbout')).map(bare),
	groupbox: null, gridbox: null, drawer: null, popup: null,
	splitview: (w) => (prop(w, 'split', 'left_right') === 'top_bottom' ? ['Top', 'Bottom'] : ['Left', 'Right']),
	carousel: (w) => Array.from({ length: Math.max(1, Math.min(8, prop(w, 'pages', 3))) }, (_, i) => 'Page ' + (i + 1)),
	wizard: (w) => lines(prop(w, 'steps', 'Wi-Fi\nName\nReady')).slice(0, 8),
	sidetabs: (w) => lines(prop(w, 'tabs', ':home: Home\n:gauge: Motor\n:gear: Setup')).slice(0, 8).map((l) => bare(l) || l),
	/* these show something of their own; a button or a text can stand on them */
	...Object.fromEntries('chart scope gauge tank pie heatmap progress_ring clock compass sparkline image canvas'.split(' ').map((t) => [t, null])),
};
const PLAIN = new Set('chart scope gauge tank pie heatmap progress_ring clock compass sparkline image canvas'.split(' '));
/* made to hold other widgets (the rest of HOLDS can also do it) */
export const isBox = (type) => type in HOLDS && !PLAIN.has(type);
/* the library's own holders: zl_ui_hold_page(), zl_ui_hold_room() */
const ROOMS = new Set(['groupbox', 'splitview', 'drawer', 'popup', 'carousel', 'wizard', 'sidetabs']);
export const hasRooms = (type) => ROOMS.has(type);
/* over the screen, open or not */
export const pops = (type) => type === 'drawer' || type === 'popup';
const both = (type) => type === 'splitview';                              /* all its pages are seen at once */
const ALONE = new Set(['shade', 'msgbox', 'toast', 'tooltip']);          /* always over the whole screen */
export const holds = (type) => type in HOLDS;
export const canBeInside = (type) => !ALONE.has(type);
export const pagesOf = (w) => HOLDS[w.type]?.(w) || [];
export const flows = (w) => w?.type === 'gridbox' || (w?.type === 'container' && ['row', 'column'].includes(w.props?.layout));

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

/* the order they are made in: a container before what is in it. pages (editor): open popups are on top */
export function buildOrder(screen, pages) {
	const out = [], done = new Set();
	const put = (w, n) => { if (done.has(w.id) || n > 32) return; const p = parentOf(screen, w); if (p) put(p, n + 1); if (!done.has(w.id)) { done.add(w.id); out.push(w); } };
	for (const w of screen.widgets) put(w, 0);
	const top = pages ? family(screen, out.filter((w) => pops(w.type) && isOpen(w, pages)).map((w) => w.id)) : [];
	return top.length ? [...out.filter((w) => !top.includes(w)), ...out.filter((w) => top.includes(w))] : out;
}

/* the page that is seen: pages = { id: number } from the editor, else the design's */
export const shownPage = (w, pages) => pages?.[w.id] ?? (w.type === 'tabview' ? Math.max(0, Math.min(pagesOf(w).length - 1, Number(prop(w, 'selected', 0)) || 0)) : w.type === 'menu' ? -1 : ['carousel', 'wizard', 'sidetabs'].includes(w.type) ? Math.max(0, Math.min(pagesOf(w).length - 1, Number(prop(w, 'value', 0)) || 0)) : 0);
export const isOpen = (w, pages) => prop(w, 'open', false) !== false || pages?.[w.id] !== undefined;
/* is the place of this widget seen now? (its containers are shown, open and on its page) */
export function isSeen(screen, w, pages) {
	for (let c = w, n = 0; c && n < 32; n++) {
		if (c.hidden || (pops(c.type) && !isOpen(c, pages))) return false;
		const p = parentOf(screen, c);
		if (!p) return true;
		if (HOLDS[p.type] && !both(p.type) && shownPage(p, pages) !== pageOf(p, c)) return false;
		if (p.type === 'accordion' && prop(p, 'open', true) === false && pages?.[p.id] === undefined) return false;
		c = p;
	}
	return false;
}
/* pages that must be open so that w is seen: { id: page } */
export function pagesFor(screen, w) {
	const o = {};
	if (pops(w.type)) o[w.id] = 0;
	for (let c = w, n = 0; c && n < 32; n++) { const p = parentOf(screen, c); if (p && ((HOLDS[p.type] && !both(p.type)) || p.type === 'accordion' || pops(p.type))) o[p.id] = pageOf(p, c); c = p; }
	return o;
}
/* the editor: a drawer or popup is open while it, or something in it, is chosen. true: something changed */
export function openChosen(screen, ids, pages) {
	const want = new Set();
	for (const id of ids) for (let c = screen.widgets.find((w) => w.id === id), n = 0; c && n < 32; c = parentOf(screen, c), n++) if (pops(c.type)) want.add(c.id);
	let any = false;
	for (const w of screen.widgets) if (pops(w.type) && want.has(w.id) !== (pages[w.id] !== undefined)) { if (want.has(w.id)) pages[w.id] = 0; else delete pages[w.id]; any = true; }
	return any;
}

/* height of the part on top (tabs, title) that is not for widgets, about; m: the toolkit's metrics */
export function headOf(w, m) {
	const touch = touchOf(m);
	return ROOMS.has(w.type) ? roomOf(w, m, 0)[1] : { tabview: touch + 8, window: touch + m.pad, menu: touch + m.pad / 2, accordion: touch }[w.type] || 0;
}
const touchOf = (m) => ({ 6: 28, 12: 40, 16: 48 })[m.pad] || 40;
/* where the room of a page is, from the container's corner: x0, y0, x1, y1 (about, as zl_ui_hold_room) */
export function roomOf(w, m, page = 0) {
	const t = touchOf(m), W = w.w, H = w.h, lh = (f) => Math.round(f * 1.25);
	switch (w.type) {
	case 'groupbox': return [2, prop(w, 'title', 'Group') ? lh(m.font.normal) : 2, W - 2, H - 2];
	case 'splitview': {
		const d = Math.max(6, t >> 2), top = prop(w, 'split', 'left_right') === 'top_bottom', len = (top ? H : W) - d, at = Math.floor(len * Math.max(10, Math.min(90, prop(w, 'value', 50))) / 100);
		return top ? (page ? [0, at + d, W, H] : [0, 0, W, at]) : page ? [at + d, 0, W, H] : [0, 0, at, H];
	}
	case 'drawer': { const e = prop(w, 'edge', 'left'), g = m.pad + 4; return [0, e === 'bottom' ? g : 0, W, e === 'top' ? H - g : H]; }
	case 'popup': return [0, t, W, H];
	case 'carousel': return [0, 0, W, H - 2 * m.pad];
	case 'wizard': return [0, lh(m.font.small) + lh(m.font.large) + m.pad, W, H - t - m.pad];
	case 'sidetabs': return [t * 3 >> 1, 0, W, H];
	default: return [0, headOf(w, m), W, H];
	}
}
/* the container under a place on the screen, the innermost one: { parent, page } or null.
 * size: [w, h] of what is dropped there: on a chart or gauge it goes only when it is all on it */
export function containerAt(screen, x, y, { pages, metrics, not = new Set(), size = null }) {
	const order = buildOrder(screen, pages || {});
	for (let i = order.length - 1; i >= 0; i--) {
		const w = order[i];
		if (!holds(w.type) || not.has(w.id) || !isSeen(screen, w, pages)) continue;
		if (x < w.x || x >= w.x + w.w || y < w.y + headOf(w, metrics) || y >= w.y + w.h) continue;
		if (PLAIN.has(w.type) && (!size || w.type === 'image' || w.type === 'canvas' || x - size[0] / 2 < w.x || x + size[0] / 2 > w.x + w.w || y - size[1] / 2 < w.y || y + size[1] / 2 > w.y + w.h)) continue;
		const inRoom = (k) => { const r = roomOf(w, metrics, k); return x >= w.x + r[0] && x < w.x + r[2] && y >= w.y + r[1] && y < w.y + r[3]; };
		const page = both(w.type) ? pagesOf(w).findIndex((_, k) => inRoom(k)) : HOLDS[w.type] ? shownPage(w, pages) : 0;
		if (ROOMS.has(w.type) && !both(w.type) && !inRoom(page)) continue;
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
	return { p, page, flow: flows(p), rooms: ROOMS.has(p.type), dx: Math.round(w.x) - Math.round(p.x) - (s.left || 0), dy: Math.round(w.y) - Math.round(p.y) - (s.top || 0), head: ['tabview', 'window', 'menu', 'accordion'].includes(p.type) };
}
/* pages of a container that have widgets: [page, does something reach below it] */
export function usedPages(screen, w) {
	const m = new Map();
	for (const c of childrenOf(screen, w.id)) m.set(pageOf(w, c), !!m.get(pageOf(w, c)) || (!flows(w) && (c.y + c.h > w.y + w.h - ({ carousel: 30, wizard: 70 }[w.type] || 0) || both(w.type))) || (flows(w) && !!prop(w, 'scroll', false)));
	return [...m].sort((a, b) => a[0] - b[0]);
}
/* C expression of a page of container o */
export function pageC(screen, p, page, o) {
	if (p.type === 'tabview') return `zl_ui_child(zl_ui_child(${o}, 1), ${page})`;
	if (ROOMS.has(p.type)) return `zl_ui_hold_page(${o}, ${page})`;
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
		if (parentOf(screen, w).type === 'gridbox') for (const [k, v] of [['w', a[2] - a[0] + (w.space?.left || 0) + (w.space?.right || 0)], ['h', a[3] - a[1] + (w.space?.top || 0) + (w.space?.bottom || 0)]]) if (v > 0 && w[k] !== v) { w[k] = v; any = true; }
		const dx = a[0] - (w.space?.left || 0) - w.x, dy = a[1] - (w.space?.top || 0) - w.y;
		for (const c of moveChanges(screen, new Map([[w.id, [dx, dy]]]))) { Object.assign(screen.widgets.find((x) => x.id === c.id), c.after); any = true; }
	}
	return any;
}
export const areaOf = (x) => (i) => (x.zs_area?.(i, 4) ? [0, 1, 2, 3].map((k) => x.zs_area(i, k)) : null);

/* a drawer's usual place at its edge: x, y, w, h */
export function edgeBox(edge, W, H) {
	const w = Math.round(Math.min(W * 0.75, 320)), h = Math.round(H * 0.45);
	return edge === 'top' ? [0, 0, W, h] : edge === 'bottom' ? [0, H - h, W, h] : [edge === 'right' ? W - w : 0, 0, w, H];
}
