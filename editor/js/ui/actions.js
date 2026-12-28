/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The Events part of the properties panel: "when this happens, do that", for a
 * widget or a screen. Every change is one undo step. */
import { icon } from './icons.js';
import { WHEN, SCREEN_WHEN, DO, ANIMS, TO_TYPES, LOG_KINDS, ALARM_LEVELS, seriesOf, canTarget, actionProblem, setKind } from '../core/actions.js';
import { OPS } from '../core/data.js';
const LEVEL = { normal: 'Normal', dim: 'Dim', ok: 'Good (green)', warn: 'Warning (yellow)', error: 'Error (red)', info: 'Info', warning: 'Warning' };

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
	const w = s.widgets.find((x) => x.id === o.to), nums = (app.model.design.variables || []).filter((v) => v.type === 'number');
	if (a.do === 'push') {
		if (Array.isArray(a.from)) o.from = a.from.slice(0, seriesOf(w));
		else if (a.value === undefined && nums.length) o.from = [nums[0].id];
		else { o.value = Number.isFinite(a.value) ? a.value : 50; if (a.series && a.series < seriesOf(w)) o.series = a.series; }
	}
	if (a.do === 'log') { o.value = typeof a.value === 'string' ? a.value : nums.length ? `${nums[0].id} {${nums[0].id}}` : 'Started'; o.level = LOG_KINDS.includes(a.level) ? a.level : 'normal'; }
	if (a.do === 'alarm') { o.value = typeof a.value === 'string' ? a.value : 'Too hot'; o.level = ALARM_LEVELS.includes(a.level) ? a.level : 'error'; }
	if (a.do === 'alarm' || a.do === 'alarm_gone') o.id = a.id ?? 1;
	if (a.do === 'alarm_ack' && a.id) o.id = a.id;
	if (a.do === 'tint') o.value = /^#/.test(a.value) ? a.value : '#22c55e';
	if (a.when === 'every') o.after = a.after >= 20 ? a.after : 1000;
	if (a.when === 'var') { o.var = a.var ?? app.model.design.variables?.[0]?.id; if (a.if && nums.some((v) => v.id === o.var)) o.if = a.if; }
	if (a.when === 'open') o.after = a.after ?? 0;
	return o;
}

/* the lines of a chart: each gets a variable, or one of them a number */
function pushRows(w, a, nums) {
	const n = seriesOf(w), names = w?.type === 'scope' ? String(w.props?.traces ?? 'Temp\nLoad').split('\n').filter(Boolean) : [], own = !Array.isArray(a.from);
	return `<div class="act-row"><span>Value</span><select data-a="from_kind" aria-label="Value">${nums.length || !own ? opt('var', 'Of variables', own ? '' : 'var') : ''}${opt('num', 'A number', own ? 'num' : '')}</select></div>`
		+ (own ? `<div class="act-row"><span>Number</span><input type="number" data-a="value" data-num min="-32767" max="32767" value="${esc(a.value)}" aria-label="Number"></div>${n > 1 ? `<div class="act-row"><span>Line</span><select data-a="series" data-num aria-label="Line">${Array.from({ length: n }, (_, i) => opt(String(i), names[i] || 'Line ' + (i + 1), String(a.series || 0))).join('')}</select></div>` : ''}`
			: Array.from({ length: n }, (_, i) => `<div class="act-row"><span>${esc(names[i] || (n > 1 ? 'Line ' + (i + 1) : 'Variable'))}</span><select data-a="from_${i}" aria-label="Variable of line ${i + 1}">${n > 1 ? opt('', '(none)', a.from[i] || '') : ''}${nums.map((v) => opt(v.id, v.id, a.from[i])).join('')}</select></div>`).join(''));
}

export function actionsForm(app, s, w) {
	if (app.toolkit().mono) return '';
	const list = (w || s).actions || [], W = { ...(w ? WHEN : SCREEN_WHEN) }, d = app.model.design, themes = app.toolkit().themes.map((t) => t.key);
	const fits = (k) => { const q = DO[k][1]; return TO_TYPES[q] ? s.widgets.some((x) => TO_TYPES[q].includes(x.type)) : q === 'variable' ? d.variables?.length : q === 'language' ? d.languages?.list?.length > 1 : q === 'film' ? s.films?.length : q === 'field' ? s.widgets.some((x) => x.type === 'textarea') : true; };
	if (w && !(w.type === 'pin' && /\d/.test(w.props?.code ?? '')) && !list.some((a) => /^pin_/.test(a.when))) { delete W.pin_right; delete W.pin_wrong; }
	if (!w && !d.variables?.length && !list.some((a) => a.when === 'var')) delete W.var;
	const nums = (d.variables || []).filter((v) => v.type === 'number');
	return `<h3>Events</h3>${list.length ? '' : `<p class="hint">Make ${w ? 'this widget' : 'this screen'} do something without code: go to another screen, show a widget, change a value. Try it with Play.</p>`}` + list.map((a, i) => {
		const bad = actionProblem(d, s, w, a, themes), kind = DO[a.do]?.[1], t = DO[a.do] ? targets(app, s, a) : [];
		return `<div class="act" data-act-i="${i}"><div class="act-row"><span>When</span><select data-a="when" aria-label="When">${all(W, a.when)}</select><button class="mini" type="button" data-a-del title="Delete this event">${icon('trash')}</button></div>
			${a.when === 'open' || a.when === 'every' ? `<div class="act-row"><span>${a.when === 'open' ? 'After' : 'Every'}</span><div class="unit-in"><input type="number" data-a="after" min="${a.when === 'open' ? 0 : 20}" max="3600000" step="100" value="${a.after || 0}" aria-label="${a.when === 'open' ? 'After' : 'Every'}"><em>ms</em></div></div>` : ''}
			${a.when === 'var' ? `<div class="act-row"><span>Variable</span><select data-a="var" aria-label="Variable">${(d.variables || []).map((v) => opt(v.id, v.id, a.var)).join('')}</select></div>${nums.some((v) => v.id === a.var) ? `<div class="act-row"><span>Only if</span><div class="act-if"><select data-a="if_op" aria-label="Only if">${opt('', 'always', a.if?.op ?? '')}${Object.keys(OPS).map((k) => opt(k, k, a.if?.op)).join('')}</select>${a.if ? `<input type="number" data-a="if_value" value="${esc(a.if.value)}" aria-label="Value to compare">` : ''}</div></div>` : ''}` : ''}
			<div class="act-row"><span>Do</span><select data-a="do" aria-label="Do">${Object.entries(DO).filter(([k]) => k === a.do || fits(k)).map(([k, v]) => opt(k, v[0], a.do)).join('')}</select></div>
			${a.do === 'keys' ? `<div class="act-row"><span>Group</span><select data-a="value" data-num aria-label="Group">${opt('0', 'All widgets', String(a.value))}${Array.from({ length: 9 }, (_, n) => opt(String(n + 1), 'Knob ' + (n + 1), String(a.value))).join('')}</select></div>` : ''}
			${kind && a.do !== 'keys' ? `<div class="act-row"><span>${kind === 'screen' ? 'Screen' : kind === 'theme' ? 'Theme' : kind === 'variable' ? 'Variable' : kind === 'language' ? 'Language' : kind === 'film' ? 'Animation' : kind === 'picture' ? 'Of' : 'Widget'}</span><select data-a="to" aria-label="Target">${t.some(([k]) => k === (a.to ?? '')) ? '' : opt(a.to, t.length ? '(choose)' : '(none fits)', a.to)}${t.map(([k, n]) => opt(k, n, a.to ?? '')).join('')}</select></div>` : ''}
			${a.do === 'set' && setKind(s.widgets.find((x) => x.id === a.to)?.type) === 'checked' ? `<div class="act-row"><span>Value</span><select data-a="value" data-num aria-label="Value">${opt('1', 'On', String(a.value ? 1 : 0))}${opt('0', 'Off', String(a.value ? 1 : 0))}</select></div>`
				: a.do === 'set' || a.do === 'add' || ((a.do === 'setvar' || a.do === 'addvar') && typeof a.value === 'number') ? `<div class="act-row"><span>${a.do === 'add' || a.do === 'addvar' ? 'Add' : 'Value'}</span><input type="number" data-a="value" data-num step="1" value="${esc(a.value)}" aria-label="Value"></div>`
					: a.do === 'text' || a.do === 'setvar' ? `<div class="act-row"><span>Text</span><input type="text" data-a="value" value="${esc(a.value)}" aria-label="Text"></div>` : ''}
			${a.do === 'push' ? pushRows(s.widgets.find((x) => x.id === a.to), a, nums) : ''}
			${a.do === 'log' || a.do === 'alarm' ? `<div class="act-row"><span>Text</span><input type="text" data-a="value" value="${esc(a.value)}" aria-label="Text"></div><div class="act-row"><span>Kind</span><select data-a="level" aria-label="Kind">${(a.do === 'log' ? LOG_KINDS : ALARM_LEVELS).map((k) => opt(k, LEVEL[k], a.level)).join('')}</select></div>${nums.length ? `<p class="hint">{${esc(nums[0].id)}} in the text shows the variable.</p>` : ''}` : ''}
			${a.do === 'alarm' || a.do === 'alarm_gone' || a.do === 'alarm_ack' ? `<div class="act-row"><span>Number</span><input type="number" data-a="id" min="${a.do === 'alarm_ack' ? 0 : 1}" max="100000" value="${a.id ?? 0}" aria-label="Number of the alarm"></div><p class="hint">${a.do === 'alarm_ack' ? '0 = all alarms.' : 'The same number raises it and ends it.'}</p>` : ''}
			${a.do === 'tint' ? `<div class="act-row"><span>Colour</span><input type="color" data-a="value" value="${esc(a.value)}" aria-label="Colour"></div>` : ''}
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
			const k = f.dataset.a, A = list[i];
			if (k === 'if_op') { const n = { ...A }; if (f.value) n.if = { op: f.value, value: A.if?.value ?? 80 }; else delete n.if; return set(n); }
			if (k === 'if_value') return set({ ...A, if: { ...A.if, value: Math.round(Number(f.value) || 0) } });
			if (k === 'from_kind') { const n = { ...A }; delete n.from; delete n.value; delete n.series; return set(fit(app, s, f.value === 'num' ? { ...n, value: 50 } : n)); }
			if (/^from_\d/.test(k)) { const from = [...A.from]; from[+k.slice(5)] = f.value || null; for (let q = 0; q < from.length; q++) from[q] ??= null; return set({ ...A, from }); }
			if (k === 'id' && A.do === 'alarm_ack' && !(Number(f.value) > 0)) { const n = { ...A }; delete n.id; return set(n); }
			const num = f.type === 'number' || 'num' in f.dataset;
			let v = num ? Math.round(Number(f.value) || 0) : f.value;
			if (f.type === 'number' && f.min !== '') v = Math.max(Number(f.min), Math.min(Number(f.max), v));
			if (k === 'to' && list[i].do === 'snapshot' && !v) { const n = { ...list[i] }; delete n.to; return set(n); }
			set(k === 'do' || k === 'when' || k === 'var' || (k === 'to' && ['setvar', 'push'].includes(list[i].do)) ? fit(app, s, { ...list[i], [k]: v }) : { ...list[i], [k]: v });
		};
	}
}
