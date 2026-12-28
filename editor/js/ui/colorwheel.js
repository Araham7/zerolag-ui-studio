/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The colour wheel: turn the ring for the colour, drag in the square for
 * lighter, darker and paler. Every colour code of HTML and CSS can be typed
 * or pasted, and copied in another notation. Drawn by Studio, so it is the
 * same in every browser. controls.js opens it for every colour field. */

import { parseColor, colorCodes, toHSV, fromHSV, toHex, onDisplay, COLOR_NAMES, nearestName } from '../core/color.js';
import { copyText } from './clipboard.js';

const CODES = [['hex', 'HEX'], ['rgb', 'RGB'], ['hsl', 'HSL'], ['hwb', 'HWB'], ['lab', 'LAB'], ['lch', 'LCH'], ['oklab', 'OKLAB'], ['oklch', 'OKLCH'], ['rgb565', 'RGB565'], ['rgb888', '0xRRGGBB']];
const FIRST = ['#ffffff', '#000000', '#ef4444', '#f59e0b', '#22c55e', '#38bdf8', '#3b82f6', '#a855f7'];
const recent = () => { try { const l = JSON.parse(localStorage.getItem('zls.colours')); return Array.isArray(l) ? l.filter((x) => parseColor(x)) : []; } catch { return []; } };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let code = 'hex', names = false;   /* how it was left */

export function openWheel(value, { alpha, format, input, close }) {
	const start = parseColor(value) || { r: 0, g: 0, b: 0, a: 1 }; let { h, s, v } = toHSV(start), a = start.a, sent = toHex(start);
	const box = document.createElement('div'); box.className = 'cw'; box.dataset.whole = '1'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Colour');
	box.innerHTML = `<div class="cw-wheel"><div class="cw-ring" role="slider" tabindex="0" aria-label="Colour, degrees" aria-valuemin="0" aria-valuemax="360"></div><b class="cw-k ring"></b><div class="cw-sq" role="slider" tabindex="0" aria-label="Strength and brightness" aria-valuemin="0" aria-valuemax="100"></div><b class="cw-k sq"></b></div>
		${alpha ? '<label class="cw-a"><span>See-through</span><input type="range" min="0" max="100" aria-label="Opacity"><output></output></label>' : ''}
		<div class="cw-now"><button type="button" class="cw-old" data-tip="Back to this colour"><i></i><small>Before</small></button><div class="cw-new"><i></i><small>New</small></div>${format === 'xrgb8888' ? '' : '<div class="cw-dev"><i></i><small>On the display</small></div>'}</div>
		<div class="cw-code"><input type="text" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Colour code or name" placeholder="tomato, #f80, hsl(…)"><button type="button" class="btn" data-w="copy">Copy</button></div>
		<div class="cw-kinds">${CODES.map(([k, t]) => `<button type="button" data-k="${k}">${t}</button>`).join('')}</div>
		<p class="cw-say"></p>
		<div class="cw-sw"></div>
		<button type="button" class="cw-more" aria-expanded="false">All ${COLOR_NAMES.size} HTML colour names</button><div class="cw-names" hidden></div>
		<div class="cw-foot"><button type="button" class="btn" data-w="back">Cancel</button><button type="button" class="btn primary" data-w="ok">Done</button></div>`;
	const q = (x) => box.querySelector(x), wheel = q('.cw-wheel'), ring = q('.cw-ring'), sq = q('.cw-sq'), kr = q('.cw-k.ring'), ks = q('.cw-k.sq'), field = q('.cw-code input'), say = q('.cw-say'), al = q('.cw-a input'), list = q('.cw-names');
	const now = () => fromHSV(h, s, v, a), paint = (e, c) => e?.style.setProperty('--c', toHex(c));
	function show(typing) {
		const c = now(), codes = colorCodes(c), t = ((h - 90) * Math.PI) / 180;
		kr.style.left = 50 + 44 * Math.cos(t) + '%'; kr.style.top = 50 + 44 * Math.sin(t) + '%'; paint(kr, fromHSV(h, 1, 1));
		sq.style.setProperty('--h', toHex(fromHSV(h, 1, 1))); ks.style.left = 22.5 + 55 * s + '%'; ks.style.top = 22.5 + 55 * (1 - v) + '%'; paint(ks, { ...c, a: 1 });
		ring.setAttribute('aria-valuenow', Math.round(h)); sq.setAttribute('aria-valuenow', Math.round(v * 100)); sq.setAttribute('aria-valuetext', `strength ${Math.round(s * 100)}%, brightness ${Math.round(v * 100)}%`);
		if (al) { al.value = Math.round(a * 100); q('.cw-a output').textContent = Math.round(a * 100) + '%'; q('.cw-a').style.setProperty('--c', toHex({ ...c, a: 1 })); }
		paint(q('.cw-new i'), c); paint(q('.cw-dev i'), onDisplay(c, format));
		if (!typing) field.value = codes[code];
		field.classList.remove('bad'); say.textContent = codes.name ? `Name: ${codes.name}` : `Close to ${nearestName(c)}`;
		for (const b of box.querySelectorAll('[data-k]')) b.setAttribute('aria-pressed', b.dataset.k === code);
	}
	const send = () => { const x = toHex(now()); if (x !== sent) { sent = x; input(x); } };
	const set = (c, typing) => { const n = toHSV(c); if (n.s) h = n.h; if (n.v) s = n.s; v = n.v; if (alpha) a = c.a; show(typing); send(); };
	const swatch = (c, t = c) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'cw-c'; b.style.setProperty('--c', c); b.dataset.c = c; b.setAttribute('aria-label', t); return b; };
	const fillNames = (f = '') => { const hits = [...COLOR_NAMES].filter(([n]) => n.includes(f)); list.replaceChildren(...hits.map(([n, c]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.c = c; b.innerHTML = `<i style="--c:${c}"></i>${n}`; return b; })); return hits.length; };
	const openNames = (on, f) => { names = on; list.hidden = !on; q('.cw-more').setAttribute('aria-expanded', on); if (on) fillNames(f); box.dispatchEvent(new Event('grow')); };
	q('.cw-sw').append(...[...new Set([...recent(), ...FIRST])].slice(0, 16).map((c) => swatch(c)));

	/* dragging: the ring by its angle, the square by its place */
	const drag = (e0, move) => { e0.preventDefault(); wheel.setPointerCapture(e0.pointerId); move(e0); wheel.onpointermove = move; wheel.onpointerup = wheel.onpointercancel = () => { wheel.onpointermove = wheel.onpointerup = wheel.onpointercancel = null; }; };
	wheel.onpointerdown = (e) => {
		if (e.button) return;
		const b = wheel.getBoundingClientRect(), at = (x) => [(x.clientX - b.left) / b.width, (x.clientY - b.top) / b.height], [x, y] = at(e);
		if (Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)) < 0.3) { sq.focus({ preventScroll: true }); drag(e, (m) => { const [X, Y] = at(m); s = clamp((X - 0.225) / 0.55, 0, 1); v = 1 - clamp((Y - 0.225) / 0.55, 0, 1); show(); send(); }); }
		else { ring.focus({ preventScroll: true }); drag(e, (m) => { const [X, Y] = at(m); h = ((Math.atan2(Y - 0.5, X - 0.5) * 180) / Math.PI + 450) % 360; if (!s && !v) { s = v = 1; } else if (!s) s = 1; show(); send(); }); }
	};
	if (al) al.oninput = () => { a = Number(al.value) / 100; show(); send(); };
	field.oninput = () => {
		const t = field.value.trim().toLowerCase(), c = parseColor(t);
		if (c) { set(c, true); if (names && !COLOR_NAMES.has(t)) fillNames(); return; }
		/* the start of a name: show the names that fit */
		if (/^[a-z]{2,}$/.test(t) && [...COLOR_NAMES.keys()].some((n) => n.includes(t))) { openNames(true, t); say.textContent = 'Tap a name.'; field.classList.remove('bad'); return; }
		field.classList.toggle('bad', !!t); say.textContent = t ? 'Not a colour code yet. For example: #ff8800, rgb(255 136 0), hsl(32 100% 50%), tomato, 0xFC40' : '';
	};
	field.onfocus = () => field.select();
	box.onclick = (e) => {
		const b = e.target.closest('button'); if (!b) return;
		if (b.dataset.c) return set({ ...parseColor(b.dataset.c), ...(b.dataset.c.length < 9 ? { a: alpha ? a || 1 : 1 } : {}) });
		if (b.dataset.k) { code = b.dataset.k; return show(); }
		if (b.classList.contains('cw-old')) return set(start);
		if (b.classList.contains('cw-more')) return openNames(!names);
		if (b.dataset.w === 'copy') return copyText(field.value).then((ok) => { say.textContent = ok ? `Copied: ${field.value}` : 'Select the code and copy it.'; });
		if (b.dataset.w === 'back') { sent = null; h = toHSV(start).h; ({ s, v } = toHSV(start)); a = start.a; send(); sent = 'cancelled'; return close(); }
		if (b.dataset.w === 'ok') close();
	};
	paint(q('.cw-old i'), start); openNames(names);
	return {
		box, start() { show(); ring.focus({ preventScroll: true }); },
		key(e) {
			const t = document.activeElement, n = e.shiftKey ? 10 : 1, d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
			if (e.key === 'Enter' && (t === field || t === ring || t === sq)) { e.preventDefault(); return close(); }
			if (!d || (t !== ring && t !== sq)) return;
			e.preventDefault();
			if (t === ring) h = (h + (d[0] + d[1]) * n + 360) % 360; else { s = clamp(s + (d[0] * n) / 100, 0, 1); v = clamp(v + (d[1] * n) / 100, 0, 1); }
			show(); send();
		},
		/* closed: the colour goes into the row of used colours */
		done() { if (sent === 'cancelled') return; const x = toHex(now()); if (x !== toHex(start)) try { localStorage.setItem('zls.colours', JSON.stringify([x, ...recent().filter((c) => c !== x)].slice(0, 8))); } catch { /* storage is off */ } },
	};
}
