/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The Events part of the properties panel: "when this happens, do that", for a
 * widget or a screen. Every change is one undo step. */
import { icon } from './icons.js';
import { WHEN, SCREEN_WHEN, DO, ANIMS, canTarget, actionProblem, setKind } from '../core/actions.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const opt = (v, label, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(label)}</option>`;
const all = (map, cur) => Object.entries(map).map(([k, v]) => opt(k, Array.isArray(v) ? v[0] : v, cur)).join('');

function targets(app, s, a) {
	const kind = DO[a.do][1], d = app.model.design;
	if (kind === 'screen') return d.screens.map((x) => [x.id, x.name]);
	if (kind === 'theme') return app.toolkit().themes.map((t) => [t.key, t.name]);
	if (kind === 'variable') return (d.variables || []).filter((v) => a.do !== 'addvar' || v.type === 'number').map((v) => [v.id, v.id]);
	if (kind === 'language') return (d.languages?.list || []).map((l) => [l, l]);
	if (kind === 'film') return (s.films || []).map((f) => [f.id, f.id]);
	if (kind === 'picture') return [['', 'The whole screen'], ...s.widgets.map((w) => [w.id, w.id])];
	if (kind === 'group') return [];
	return s.widgets.filter((w) => canTarget(a.do, w.type)).map((w) => [w.id, w.id]);
}
/* another "do": keep what still fits, fill the rest */
function fit(app, s, a) {
	const t = DO[a.do][1] && a.do !== 'keys' ? targets(app, s, a).map(([k]) => k) : [], o = { when: a.when, do: a.do };
	if (t.length) o.to = t.includes(a.to) ? a.to : a.do === 'screen' ? t.find((k) => k !== s.id) || t[0] : t[0];
	if (a.do === 'screen' || a.do === 'back') { o.anim = a.anim || (a.do === 'back' ? 'move_right' : 'move_left'); o.ms = a.ms ?? 250; }
	if (a.do === 'snapshot') { if (!o.to) delete o.to; o.value = typeof a.value === 'string' && a.do === 'snapshot' && a.value.includes('.bmp') ? a.value : '/sdcard/shot{n}.bmp'; }
	if (a.do === 'keys') o.value = Number.isInteger(a.value) && a.value >= 0 && a.value <= 9 ? a.value : 1;
	if (a.do === 'set') o.value = Number.isFinite(a.value) ? a.value : 0;
	if (a.do === 'add') o.value = Number.isFinite(a.value) && a.value ? a.value : 1;
	if (a.do === 'text') o.value = typeof a.value === 'string' ? a.value : 'Hello';
	if (a.do === 'setvar' || a.do === 'addvar') { const text = app.model.design.variables?.find((v) => v.id === o.to)?.type === 'text'; o.value = text ? (typeof a.value === 'string' ? a.value : 'Hello') : Number.isFinite(a.value) ? a.value : a.do === 'addvar' ? 1 : 0; }
	if (a.when === 'open') o.after = a.after ?? 0;
	return o;
}

export function actionsForm(app, s, w) {
	if (app.toolkit().mono) return '';
	const list = (w || s).actions || [], W = w ? WHEN : SCREEN_WHEN, d = app.model.design, themes = app.toolkit().themes.map((t) => t.key);
	return `<h3>Events</h3>${list.length ? '' : `<p class="hint">Make ${w ? 'this widget' : 'this screen'} do something without code: go to another screen, show a widget, change a value. Try it with Play.</p>`}` + list.map((a, i) => {
		const bad = actionProblem(d, s, w, a, themes), kind = DO[a.do]?.[1], t = DO[a.do] ? targets(app, s, a) : [];
		return `<div class="act" data-act-i="${i}"><div class="act-row"><span>When</span><select data-a="when" aria-label="When">${all(W, a.when)}</select><button class="mini" type="button" data-a-del title="Delete this event">${icon('trash')}</button></div>
			${a.when === 'open' ? `<div class="act-row"><span>After</span><div class="unit-in"><input type="number" data-a="after" min="0" max="3600000" step="100" value="${a.after || 0}" aria-label="After"><em>ms</em></div></div>` : ''}
			<div class="act-row"><span>Do</span><select data-a="do" aria-label="Do">${Object.entries(DO).filter(([k]) => k === a.do || (DO[k][1] === 'variable' ? d.variables?.length : DO[k][1] === 'language' ? d.languages?.list?.length > 1 : DO[k][1] === 'film' ? s.films?.length : DO[k][1] === 'field' ? s.widgets.some((x) => x.type === 'textarea') : true)).map(([k, v]) => opt(k, v[0], a.do)).join('')}</select></div>
			${a.do === 'keys' ? `<div class="act-row"><span>Group</span><select data-a="value" data-num aria-label="Group">${opt('0', 'All widgets', String(a.value))}${Array.from({ length: 9 }, (_, n) => opt(String(n + 1), 'Knob ' + (n + 1), String(a.value))).join('')}</select></div>` : ''}
			${kind && a.do !== 'keys' ? `<div class="act-row"><span>${kind === 'screen' ? 'Screen' : kind === 'theme' ? 'Theme' : kind === 'variable' ? 'Variable' : kind === 'language' ? 'Language' : kind === 'film' ? 'Animation' : kind === 'picture' ? 'Of' : 'Widget'}</span><select data-a="to" aria-label="Target">${t.some(([k]) => k === (a.to ?? '')) ? '' : opt(a.to, t.length ? '(choose)' : '(none fits)', a.to)}${t.map(([k, n]) => opt(k, n, a.to ?? '')).join('')}</select></div>` : ''}
			${a.do === 'set' && setKind(s.widgets.find((x) => x.id === a.to)?.type) === 'checked' ? `<div class="act-row"><span>Value</span><select data-a="value" data-num aria-label="Value">${opt('1', 'On', String(a.value ? 1 : 0))}${opt('0', 'Off', String(a.value ? 1 : 0))}</select></div>`
				: a.do === 'set' || a.do === 'add' || ((a.do === 'setvar' || a.do === 'addvar') && typeof a.value === 'number') ? `<div class="act-row"><span>${a.do === 'add' || a.do === 'addvar' ? 'Add' : 'Value'}</span><input type="number" data-a="value" data-num step="1" value="${esc(a.value)}" aria-label="Value"></div>`
					: a.do === 'text' || a.do === 'setvar' ? `<div class="act-row"><span>Text</span><input type="text" data-a="value" value="${esc(a.value)}" aria-label="Text"></div>` : ''}
			${a.do === 'snapshot' ? `<div class="act-row"><span>File</span><input type="text" data-a="value" value="${esc(a.value)}" spellcheck="false" maxlength="79" aria-label="File"></div><p class="hint">On the board: a .bmp on the SD card, {n} counts 1, 2, 3... In Play: a download.</p>` : ''}
			${a.do === 'screen' || a.do === 'back' ? `<div class="act-row"><span>Movement</span><select data-a="anim" aria-label="Movement">${all(ANIMS, a.anim || 'none')}</select></div>${a.anim && a.anim !== 'none' ? `<div class="act-row"><span>Time</span><div class="unit-in"><input type="number" data-a="ms" min="0" max="5000" step="50" value="${a.ms ?? 250}" aria-label="Time"><em>ms</em></div></div>` : ''}` : ''}
			${bad ? `<p class="hint bad">This event does nothing: ${esc(bad)}.</p>` : ''}</div>`;
	}).join('') + `<div class="row-btns"><button class="btn" type="button" data-a-add>${icon('plus')} Add event</button>${list.length ? `<button class="btn" type="button" data-a-play>${icon('play')} Play</button>` : ''}</div>`;
}

/* put(before, after): makes the undo step */
export function bindActions(app, el, s, w, put) {
	const o = w || s, list = o.actions || [], save = (next) => put({ actions: o.actions }, { actions: next });
	const add = el.querySelector('[data-a-add]');
	if (!add) return;
	add.onclick = () => {
		const many = app.model.design.screens.length > 1, sw = !w;
		save([...list, fit(app, s, { when: sw ? (list.some((a) => a.when === 'swipe_left') ? 'swipe_right' : 'swipe_left') : 'click', do: many ? 'screen' : sw ? 'theme' : 'toggle' })]);
	};
	const play = el.querySelector('[data-a-play]'); if (play) play.onclick = () => app.play.start();
	for (const box of el.querySelectorAll('[data-act-i]')) {
		const i = Number(box.dataset.actI), set = (v) => save(list.map((a, k) => (k === i ? v : a)));
		box.querySelector('[data-a-del]').onclick = () => save(list.filter((_, k) => k !== i));
		for (const f of box.querySelectorAll('[data-a]')) f.onchange = () => {
			const k = f.dataset.a, num = f.type === 'number' || 'num' in f.dataset;
			let v = num ? Math.round(Number(f.value) || 0) : f.value;
			if (f.type === 'number' && f.min !== '') v = Math.max(Number(f.min), Math.min(Number(f.max), v));
			if (k === 'to' && list[i].do === 'snapshot' && !v) { const n = { ...list[i] }; delete n.to; return set(n); }
			set(k === 'do' || k === 'when' || (k === 'to' && list[i].do === 'setvar') ? fit(app, s, { ...list[i], [k]: v }) : { ...list[i], [k]: v });
		};
	}
}
