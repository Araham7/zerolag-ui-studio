/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Studio's own controls, the same in every browser: dropdown lists, colour
 * fields (colorwheel.js), sliders and tooltips. Panels keep writing plain
 * <select>, <input type="color"> and <input type="range">; this module sees
 * them come and puts its own button in front. The plain element stays as the
 * hidden holder of the value: .value, onchange and oninput work as before. */

import { openWheel } from './colorwheel.js';
import { parseColor, toHex } from '../core/color.js';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; if (tag === 'button') e.type = 'button'; return e; };
const DOWN = '<svg class="dd-v" viewBox="0 0 12 12" aria-hidden="true"><path d="m2.5 4.5 3.5 3.5 3.5-3.5"/></svg>';
const proto = { SELECT: Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value'), INPUT: Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value') };
const nameOf = (e) => e.getAttribute('aria-label') || e.closest('.f, label')?.querySelector('span')?.textContent || e.name || '';
const fire = (e, t) => e.dispatchEvent(new Event(t, { bubbles: true }));

/* ------------------------------------------------------------- popups
 * One at a time, inside the open dialog (or the page), next to its button. */

let pop = null;
export function openPop(anchor, box, { key, done, width } = {}) {
	closePop();
	const host = anchor.closest('dialog') || document.body, r = anchor.getBoundingClientRect(), W = innerWidth, H = innerHeight, gap = 4;
	box.classList.add('pop'); if (width !== 'auto') box.style.minWidth = r.width + 'px';
	host.append(box);
	const place = () => {
		box.style.maxHeight = 'none';
		const w = Math.min(box.offsetWidth, W - 16), below = H - r.bottom - gap - 8, above = r.top - gap - 8, h = box.scrollHeight + 2, up = h > below && above > below, max = Math.max(120, up ? above : below);
		box.style.maxHeight = max + 'px'; box.style.left = Math.max(8, Math.min(W - w - 8, r.left)) + 'px';
		/* too high for both sides (the wheel on a phone): use the whole window */
		if (h > max && box.dataset.whole) { box.style.maxHeight = H - 16 + 'px'; box.style.top = Math.max(8, H - 8 - h) + 'px'; } else box.style.top = (up ? r.top - gap - Math.min(h, max) : r.bottom + gap) + 'px';
	};
	place(); box.addEventListener('grow', place);   /* a part of it was opened */
	anchor.setAttribute('aria-expanded', 'true');
	pop = { anchor, box, key, done, top: r.top };
}
export function closePop(focus) { if (!pop) return; const p = pop; pop = null; p.box.remove(); p.anchor.setAttribute('aria-expanded', 'false'); p.done?.(); if (focus && p.anchor.isConnected) p.anchor.focus({ preventScroll: true }); }

addEventListener('pointerdown', (e) => { if (pop && !pop.box.contains(e.target) && !e.target.classList?.contains('sb')) { const own = pop.anchor.contains(e.target); closePop(); if (own) skip = true; } }, true);
let skip = false;   /* the press that closed a list must not open it again */
addEventListener('click', (e) => { if (skip) { skip = false; if (e.target.closest?.('.dd, .cc')) { e.preventDefault(); e.stopPropagation(); } } }, true);
addEventListener('resize', () => { if (pop && !pop.box.contains(document.activeElement)) closePop(); });
/* the panel under it moved: close (the last bit of an earlier scroll does not count) */
addEventListener('scroll', () => { if (pop && !pop.box.contains(document.activeElement?.closest('.cw-code')) && Math.abs(pop.anchor.getBoundingClientRect().top - pop.top) > 24) closePop(); }, true);
/* before every other key handler (the image editor has its own) */
addEventListener('keydown', (e) => {
	if (pop) { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); return closePop(true); } if (e.key === 'Tab' && !pop.box.contains(document.activeElement)) return closePop(); pop.key?.(e); e.stopImmediatePropagation(); return; }
	const b = e.target.closest?.('.dd, .cc'); if (b && (e.key === 'Enter' || e.key === ' ' || (b.classList.contains('dd') && /^Arrow(Up|Down)$/.test(e.key)))) { e.preventDefault(); e.stopImmediatePropagation(); b.click(); }
}, true);

/* ---------------------------------------------------------- dropdown */

function own(input, button, show) {
	const P = proto[input.tagName];
	button.disabled = input.disabled; button.setAttribute('aria-label', nameOf(input)); button.setAttribute('aria-expanded', 'false');
	if (input.dataset.key) button.dataset.key = input.dataset.key;
	const had = document.activeElement === input;
	input.classList.add('held'); input.tabIndex = -1; input.before(button);
	input.focus = (o) => button.focus(o);
	if (input.tagName === 'SELECT') Object.defineProperty(input, 'value', { configurable: true, get: () => P.get.call(input), set: (v) => { P.set.call(input, v); show(); } });
	input.addEventListener('change', show); show();
	if (had) button.focus();
}
function dropdown(s) {
	const b = el('button', 'dd ' + s.className); b.setAttribute('role', 'combobox'); b.setAttribute('aria-haspopup', 'listbox');
	const show = () => { b.innerHTML = '<span></span>' + DOWN; b.firstChild.textContent = s.selectedOptions[0]?.textContent || ''; b.disabled = s.disabled; };
	own(s, b, show);
	new MutationObserver(show).observe(s, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'selected'] });
	b.onclick = () => {
		if (pop?.anchor === b) return closePop();
		const list = el('div', 'dd-list'), opts = [...s.options]; list.setAttribute('role', 'listbox'); let on = Math.max(0, s.selectedIndex), typed = '', at = 0;
		const mark = (i, move) => { list.children[on]?.classList.remove('at'); on = i; const o = list.children[i]; o?.classList.add('at'); if (move) o?.scrollIntoView({ block: 'nearest' }); };
		const take = (i) => { const old = s.selectedIndex; closePop(true); if (i === old || opts[i].disabled) return; s.selectedIndex = i; show(); fire(s, 'input'); fire(s, 'change'); };
		opts.forEach((o, i) => { const d = el('div', 'dd-o'); d.setAttribute('role', 'option'); d.setAttribute('aria-selected', i === s.selectedIndex); d.textContent = o.textContent; d.onclick = () => take(i); d.onpointermove = (e) => { if (e.pointerType === 'mouse' && on !== i) mark(i); }; list.append(d); });
		openPop(b, list, { key(e) {
			const k = e.key, n = opts.length;
			if (/^(Arrow|Home|End|Page|Enter| |Tab)/.test(k)) e.preventDefault();
			if (k === 'ArrowDown') mark(Math.min(n - 1, on + 1), true); else if (k === 'ArrowUp') mark(Math.max(0, on - 1), true); else if (k === 'Home') mark(0, true); else if (k === 'End') mark(n - 1, true); else if (k === 'PageDown') mark(Math.min(n - 1, on + 8), true); else if (k === 'PageUp') mark(Math.max(0, on - 8), true);
			else if (k === 'Enter' || k === ' ' || k === 'Tab') take(on);
			else if (k.length === 1) { typed = e.timeStamp - at < 700 ? typed + k.toLowerCase() : k.toLowerCase(); at = e.timeStamp; const i = opts.findIndex((o) => o.textContent.toLowerCase().startsWith(typed)); if (i >= 0) mark(i, true); }
		} });
		mark(on, true);
	};
}

/* ------------------------------------------------------------ colour */

let boardFormat = () => 'rgb565';
export const setBoardFormat = (f) => { boardFormat = f; };
function colour(i) {
	const alpha = 'alpha' in i.dataset, b = el('button', 'cc', '<i></i><span></span>'), first = i.getAttribute('value') || '#000000';
	let v = toHex(parseColor(first) || { r: 0, g: 0, b: 0, a: 1 });
	const show = () => { b.firstChild.style.setProperty('--c', v); b.lastChild.textContent = v; };
	/* the browser's own colour field knows #rrggbb only, so the value is kept here */
	Object.defineProperty(i, 'value', { configurable: true, get: () => v, set: (x) => { const c = parseColor(x); if (c) { v = toHex(alpha ? c : { ...c, a: 1 }); show(); } } });
	b.setAttribute('aria-haspopup', 'dialog'); own(i, b, show);
	b.onclick = () => {
		if (pop?.anchor === b) return closePop();
		const w = openWheel(v, { alpha, format: boardFormat(), input: (x) => { i.value = x; fire(i, 'input'); }, close: () => closePop(true) });
		openPop(b, w.box, { key: w.key, width: 'auto', done: () => { w.done(); fire(i, 'change'); } });
		w.start();
	};
}

/* ------------------------------------------------------------ slider */

function slider(r) {
	const show = () => { const a = Number(r.min || 0), z = Number(r.max || 100); r.style.setProperty('--p', `${z > a ? ((Number(proto.INPUT.get.call(r)) - a) / (z - a)) * 100 : 0}%`); };
	Object.defineProperty(r, 'value', { configurable: true, get: () => proto.INPUT.get.call(r), set: (v) => { proto.INPUT.set.call(r, v); show(); } });
	r.classList.add('sl'); r.addEventListener('input', show); show();
}

const KINDS = 'select, input[type="color"], input[type="range"]', seen = new WeakSet();
function upgrade(root) {
	for (const e of [...(root.matches?.(KINDS) ? [root] : []), ...root.querySelectorAll(KINDS)]) {
		if (seen.has(e)) continue; seen.add(e);
		if (e.tagName === 'SELECT') dropdown(e); else if (e.type === 'color') colour(e); else slider(e);
	}
}

/* ---------------------------------------------------------- tooltips */

let tip = null, wait = 0;
function hide() { clearTimeout(wait); if (tip) { if (tip.t.isConnected && !tip.t.title) tip.t.title = tip.text; tip.box?.remove(); tip = null; } }
function tooltips() {
	addEventListener('pointerover', (e) => {
		const t = e.target.closest?.('[title]'); if (tip && tip.t.contains(e.target)) return; hide();
		if (!t || e.pointerType !== 'mouse' || !t.title) return;
		tip = { t, text: t.title }; if (!t.getAttribute('aria-label') && !t.textContent.trim()) t.setAttribute('aria-label', t.title); t.title = '';   /* so the browser does not show its own */
		wait = setTimeout(() => {
			if (!tip?.t.isConnected) return hide();
			const b = tip.box = el('div', 'tip'); b.textContent = tip.text; (t.closest('dialog') || document.body).append(b);
			const r = t.getBoundingClientRect(); b.style.left = Math.max(6, Math.min(innerWidth - b.offsetWidth - 6, r.left + r.width / 2 - b.offsetWidth / 2)) + 'px'; b.style.top = (r.bottom + b.offsetHeight + 12 < innerHeight ? r.bottom + 7 : r.top - b.offsetHeight - 7) + 'px';
		}, 450);
	}, true);
	for (const k of ['pointerdown', 'keydown', 'wheel']) addEventListener(k, hide, { capture: true, passive: true });
	document.addEventListener('pointerleave', hide);
}

/* -------------------------------------------------------- scrollbars
 * The browser's own ones are hidden (each system has another width). One thin
 * bar per direction lies over the part that is scrolled or under the mouse. */

function scrollbars() {
	const bars = ['y', 'x'].map((ax) => { const b = el('div', 'sb'); b.setAttribute('aria-hidden', 'true'); return { ax, b, box: null, off: 0, drag: null }; });
	const N = { y: ['scrollHeight', 'clientHeight', 'scrollTop', 'top', 'height', 'clientY', 'overflowY'], x: ['scrollWidth', 'clientWidth', 'scrollLeft', 'left', 'width', 'clientX', 'overflowX'] };
	const can = (e, ax) => e[N[ax][0]] > e[N[ax][1]] + 1 && /auto|scroll/.test(getComputedStyle(e)[N[ax][6]]);
	const place = (B) => {
		const e = B.box, [full, view, at, , size] = N[B.ax]; if (!e?.isConnected || !can(e, B.ax)) { B.box = null; return B.b.remove(); }
		const r = e.getBoundingClientRect(), V = e[view] - 6, L = Math.max(28, (V * e[view]) / e[full]), p = 3 + ((V - L) * e[at]) / (e[full] - e[view]), host = e.closest('dialog') || document.body; if (B.b.parentNode !== host) host.append(B.b);
		B.step = (e[full] - e[view]) / Math.max(1, V - L);
		B.b.style.cssText = B.ax === 'y' ? `top:${r.top + e.clientTop + p}px;left:${r.left + e.clientLeft + e.clientWidth - 9}px;width:7px;${size}:${L}px` : `left:${r.left + e.clientLeft + p}px;top:${r.top + e.clientTop + e.clientHeight - 9}px;height:7px;${size}:${L}px`;
	};
	const show = (from, ms) => { for (const B of bars) { if (B.drag) continue; let e = from; while (e && e.nodeType === 1 && !can(e, B.ax)) e = e.parentElement; B.box = e?.nodeType === 1 && e !== document.documentElement ? e : null; place(B); clearTimeout(B.off); if (B.box && ms) B.off = setTimeout(() => { B.box = null; B.b.remove(); }, ms); } };
	addEventListener('scroll', (e) => { if (e.target.nodeType === 1) show(e.target, 1200); }, { capture: true, passive: true });
	addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons && !e.target.classList?.contains('sb')) show(e.target); }, { passive: true });
	for (const B of bars) {
		B.b.onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); B.b.setPointerCapture(e.pointerId); clearTimeout(B.off); B.drag = { p: e[N[B.ax][5]], s: B.box[N[B.ax][2]] }; };
		B.b.onpointermove = (e) => { if (B.drag && B.box) { B.box[N[B.ax][2]] = B.drag.s + (e[N[B.ax][5]] - B.drag.p) * B.step; place(B); } };
		B.b.onpointerup = B.b.onpointercancel = () => { B.drag = null; };
	}
}

export function startControls() {
	upgrade(document.body); tooltips(); scrollbars();
	new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1) upgrade(n); }).observe(document.body, { childList: true, subtree: true });
}
