/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The Look part of the properties panel: background, shadow, outline, border, corners,
 * text and opacity of one widget, for each state. Shows live; one undo step per change. */
import { icon } from './icons.js';
import { STATES, FILLS, SIDES, LOOK, lookCode, lookOf } from '../core/look.js';
import { styleCommand, newStyleId, putStyle, usersOf } from '../core/styles.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const opt = (v, label, cur) => `<option value="${esc(v)}"${v === (cur ?? '') ? ' selected' : ''}>${esc(label)}</option>`;
const ui = { open: false, state: 'normal' };

/* ready looks: a start that can be changed */
const READY = {
	sunset: ['Sunset', { ms: 150, normal: { fill: 'linear', colors: ['#ff5f6d', '#ffc371'], angle: 20, text: '#3a0d10' }, pressed: { fill: 'linear', colors: ['#e84a5a', '#f5a94e'], angle: 20 } }],
	ocean: ['Ocean', { ms: 150, normal: { fill: 'linear', colors: ['#4facfe', '#c471f5'], angle: 45, text: '#ffffff', shadow: 12, shadow_color: '#7b6cf6', shadow_opa: 50, shadow_y: 4 }, pressed: { fill: 'linear', colors: ['#3a8ee0', '#a457d6'], angle: 45, shadow: 4 } }],
	neon: ['Neon', { ms: 200, normal: { fill: 'color', colors: ['#0b1220'], text: '#22d3ee', border: 2, border_color: '#22d3ee', shadow: 14, shadow_color: '#22d3ee', shadow_opa: 70, shadow_y: 0 }, pressed: { fill: 'color', colors: ['#22d3ee'], text: '#06202a' } }],
	metal: ['Metal', { normal: { fill: 'linear', colors: ['#f5f7fa', '#c3cbd6', '#8f9bab', '#d8dee6'], at: [0, 45, 55, 100], angle: 90, text: '#1b2230', border: 1, border_color: '#7c8796' }, pressed: { fill: 'linear', colors: ['#b4bdc9', '#d8dee6'], angle: 90 } }],
	block: ['Block', { normal: { fill: 'color', colors: ['#facc15'], text: '#101010', radius: 0, border: 2, border_color: '#101010', shadow: 1, shadow_color: '#101010', shadow_opa: 100, shadow_x: 5, shadow_y: 5 }, pressed: { shadow: 1, shadow_x: 0, shadow_y: 0, shadow_opa: 0 } }],
	ring: ['Ring', { ms: 150, normal: { outline: 2, outline_color: '#5b93ff', outline_gap: 3, radius: 255 }, pressed: { outline: 2, outline_color: '#5b93ff', outline_gap: 0 } }],
};
const GROUPS = { shadow: ['Shadow', ['shadow', 'shadow_color', 'shadow_opa', 'shadow_x', 'shadow_y'], ['Size', 'Colour', 'Strength (%)', 'Right (px)', 'Down (px)']],
	outline: ['Outline', ['outline', 'outline_color', 'outline_gap'], ['Width', 'Colour', 'Gap']], border: ['Border', ['border', 'border_color'], ['Width', 'Colour']],
	radius: ['Corners', ['radius'], ['Radius (255 = round)']], text: ['Text colour', ['text'], ['Colour']], opacity: ['See-through', ['opacity'], ['Opacity (%)']] };

/* one look for many widgets */
function styleRow(app, w, own) {
	const d = app.model.design, L = d.styles || [], s = L.find((x) => x.id === w.style), n = s ? usersOf(d, s.id).length : 0;
	return `<div class="act-row"><span>Style</span><select data-l-style aria-label="Style">${opt('', '(none)', w.style)}${L.map((x) => opt(x.id, x.name, w.style)).join('')}</select></div>
		<div class="row-btns">${own ? `<button class="btn" type="button" data-l-new>Save as new style</button>${s ? `<button class="btn" type="button" data-l-upd title="What this widget has of its own goes into the style">Change ${esc(s.name)} for all ${n}</button>` : ''}` : ''}${s ? `<button class="btn" type="button" data-l-del>Delete style</button>` : ''}</div>
		${s ? `<p class="hint">${n} widget${n === 1 ? '' : 's'} with this style. What you change below is only for this one, until you press <b>Change ${esc(s.name)} for all</b>.</p>` : own ? '<p class="hint">Save this look as a style, then choose the style for other widgets.</p>' : ''}`;
}

export function lookForm(app, w) {
	if (app.toolkit().mono) return '';
	const look = w.look || {}, l = look[ui.state] || {}, used = Object.keys(STATES).filter((k) => look[k]);
	const v = (k) => l[k] ?? (ui.state !== 'normal' ? look.normal?.[k] : undefined) ?? LOOK[k].at(-1);
	const row = (label, html) => `<div class="act-row"><span>${label}</span>${html}</div>`, num = (k) => `<input type="number" data-l="${k}" min="${LOOK[k][1]}" max="${LOOK[k][2]}" value="${v(k)}" aria-label="${k.replace(/_/g, ' ')}">`;
	const col = (k, val, i = '') => `<div class="own-color"><input type="color" data-l="${k}" data-n="${i}" value="${esc(val)}" aria-label="${k.replace(/_/g, ' ')} ${i === '' ? '' : i + 1}">${k === 'colors' && l.colors.length > 2 ? `<button class="mini" type="button" data-l-less="${i}" title="Take this colour away">${icon('close')}</button>` : ''}</div>`;
	const pics = app.model.design.assets?.images || [];
	const g = Object.entries(GROUPS).map(([k, [name, keys, labels]]) => `<div class="act"><label class="act-on"><input type="checkbox" data-l-on="${k}"${l[k] !== undefined ? ' checked' : ''}> ${name}</label>${l[k] === undefined ? '' : keys.map((q, i) => row(labels[i], LOOK[q][0] === 'color' ? col(q, v(q)) : num(q))).join('') +
		(k === 'border' ? row('Sides', `<div class="sides">${Object.keys(SIDES).map((s) => `<label><input type="checkbox" data-l-side="${s}"${(l.sides?.length ? l.sides : Object.keys(SIDES)).includes(s) ? ' checked' : ''}> ${s}</label>`).join('')}</div>`) : '')}</div>`).join('');
	return `<details class="parts" data-fold-look${ui.open ? ' open' : ''}><summary>Look${used.length ? ` <small>${used.length} state${used.length > 1 ? 's' : ''}</small>` : ''}</summary>
		${styleRow(app, w, used.length)}
		${row('Ready looks', `<select data-l-ready aria-label="Ready looks">${opt('', 'Choose…', '')}${Object.entries(READY).map(([k, [n]]) => opt(k, n, '')).join('')}</select>`)}
		${row('State', `<select data-l-state aria-label="State">${Object.entries(STATES).map(([k, n]) => opt(k, n + (look[k] ? ' •' : ''), ui.state)).join('')}</select>`)}
		${ui.state === 'normal' ? '' : '<p class="hint">Only what is different in this state. The rest stays as in Normal. Try it with Play.</p>'}
		<div class="act">${row('Background', `<select data-l="fill" aria-label="Background">${opt('', ui.state === 'normal' ? 'From the theme' : 'As in Normal', l.fill)}${Object.entries(FILLS).map(([k, n]) => opt(k, n, l.fill)).join('')}</select>`)}
			${l.fill ? (l.colors || []).map((c, i) => row(l.fill === 'color' ? 'Colour' : 'Colour ' + (i + 1), col('colors', c, i))).join('') : ''}
			${l.fill && l.fill !== 'color' && (l.colors || []).length < 4 ? '<button class="btn" type="button" data-l-more>' + icon('plus') + ' Add colour</button>' : ''}
			${l.fill === 'linear' || l.fill === 'conic' ? row('Angle', num('angle')) : ''}
			${pics.length ? row('Picture', `<select data-l="image" aria-label="Picture">${opt('', '(none)', l.image)}${pics.map((p) => opt(p.id, p.id, l.image)).join('')}</select>`) + (l.image ? row('Again and again', `<input type="checkbox" data-l="tile"${l.tile ? ' checked' : ''}>`) : '') : ''}</div>
		${g}${used.length ? row('Soft change', `<div class="unit-in"><input type="number" data-l-ms min="0" max="5000" step="50" value="${look.ms || 0}" aria-label="Soft change"><em>ms</em></div>`) + `<div class="row-btns"><button class="btn" type="button" data-l-clear>All back to the theme</button></div>` : ''}</details>`;
}

/* put(before, after): one undo step */
export function bindLook(app, el, w, put) {
	const box = el.querySelector('[data-fold-look]'); if (!box) return;
	box.querySelector('summary').addEventListener('click', () => { ui.open = !box.open; });   /* not "toggle": that comes late, and the panel may be new by then */
	const was = w.look, clean = (look) => { const o = {}; for (const [k, v] of Object.entries(look)) if (k === 'ms' ? v : Object.keys(v).length) o[k] = v; return Object.keys(o).some((k) => k !== 'ms') ? o : undefined; };
	const make = (f) => { const n = JSON.parse(JSON.stringify(was || {})), l = (n[ui.state] ||= {}); f(l, n); return clean(n); };
	const save = (f) => { w.look = was; put({ look: was }, { look: make(f) }); }, q = (s) => box.querySelectorAll(s);
	const val = (f) => (f.type === 'checkbox' ? f.checked : f.type === 'number' ? Math.max(+f.min, Math.min(+f.max, Math.round(+f.value || 0))) : f.value);
	const setKey = (f) => (l) => {
		const k = f.dataset.l, v = val(f);
		if (k === 'colors') { l.colors = [...l.colors]; l.colors[+f.dataset.n] = v; }
		else if (k === 'fill') {
			if (!v) { for (const x of ['fill', 'colors', 'at', 'angle']) delete l[x]; return; }
			const c = l.colors || [app.props.themeColour('primary')]; l.fill = v; delete l.at;
			l.colors = v === 'color' ? c.slice(0, 1) : c.length > 1 ? c : [c[0], app.props.themeColour('success')]; if (v !== 'color') l.angle ??= v === 'linear' ? 90 : 0;
		} else if (v === '' || (k === 'tile' && !v)) { delete l[k]; if (k === 'image') delete l.tile; } else l[k] = v;
	};
	for (const f of q('[data-l]')) {
		if (f.type === 'color') f.oninput = () => { w.look = make(setKey(f)); app.canvas.render(); };
		f.onchange = () => save(setKey(f));
	}
	for (const f of q('[data-l-on]')) f.onchange = () => save((l, n) => { const k = f.dataset.lOn; for (const x of GROUPS[k][1]) { if (f.checked) l[x] = n.normal?.[x] ?? LOOK[x].at(-1); else delete l[x]; } if (!f.checked && k === 'border') delete l.sides; });
	for (const f of q('[data-l-side]')) f.onchange = () => save((l) => { l.sides = [...q('[data-l-side]')].filter((x) => x.checked).map((x) => x.dataset.lSide); if (l.sides.length === 4 || !l.sides.length) delete l.sides; });
	for (const b of q('[data-l-less]')) b.onclick = () => save((l) => { l.colors = l.colors.filter((_, i) => i !== +b.dataset.lLess); delete l.at; });
	const on = (s, f, ev = 'onclick') => { const e = box.querySelector(s); if (e) e[ev] = () => f(e); };
	on('[data-l-more]', () => save((l) => { l.colors = [...l.colors, l.colors.at(-1)]; delete l.at; }));
	on('[data-l-state]', (e) => { ui.state = e.value; app.props.render(); }, 'onchange');
	on('[data-l-ready]', (e) => { if (e.value) { const r = JSON.parse(JSON.stringify(READY[e.value][1])); w.look = was; put({ look: was }, { look: r }); } }, 'onchange');
	on('[data-l-ms]', (e) => save((_, n) => { n.ms = val(e); }), 'onchange');
	const D = app.model.design, done = (list, of, label) => app.run(styleCommand(D, list, new Map(Object.entries(of)), label));
	on('[data-l-style]', (e) => { done(null, { [w.id]: { style: e.value || undefined } }, 'Style'); }, 'onchange');
	on('[data-l-new]', async () => { const r = await app.dialog('New style', `<div class="f"><span>Name</span><input name="n" value="Style ${(D.styles || []).length + 1}" maxlength="30"></div>`, [['cancel', 'Cancel'], ['ok', 'Save', 'primary']]); if (r.button !== 'ok' || !r.data.n.trim()) return; const id = newStyleId(D, r.data.n); done(putStyle(D, id, r.data.n.trim(), lookOf(D, w)), { [w.id]: { style: id, look: undefined } }, 'New style'); });
	on('[data-l-upd]', () => done(putStyle(D, w.style, null, lookOf(D, w)), { [w.id]: { look: undefined } }, 'Change style'));
	on('[data-l-del]', () => done(D.styles.filter((s) => s.id !== w.style), Object.fromEntries(usersOf(D, w.style).map((id) => [id, { style: undefined }])), 'Delete style'));
	on('[data-l-clear]', () => { w.look = was; put({ look: was }, { look: undefined }); });
}
export { READY, lookCode };
