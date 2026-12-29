/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Variables and languages in the properties panel: the lists in the design's form, what a
 * widget follows, and the table of translations. Every change is one undo step. */
import { icon } from './icons.js';
import { isCName } from '../core/model.js';
import { updateDesign } from '../core/commands.js';
import { setKind, canText, TWO } from '../core/actions.js';
import { isRtl, OPS, languages, designTexts, printVar } from '../core/data.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const opt = (v, label, cur) => `<option value="${esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${esc(label)}</option>`;
const open = { vars: false, langs: false };
const OPN = { '=': 'is', '!=': 'is not', '<': 'is less than', '>': 'is more than', '<=': 'is at most', '>=': 'is at least' };
const COMMON = ['Hindi', 'Urdu', 'Bangla', 'Tamil', 'Telugu', 'Marathi', 'Gujarati', 'Punjabi', 'Arabic', 'Spanish', 'French', 'German', 'Portuguese', 'Russian', 'Chinese', 'Japanese', 'Korean'];

export function dataForm(app) {
	const d = app.model.design; if (app.toolkit().mono) return '';
	const V = d.variables || [], L = languages(d), show = d.languages?.show || 0;
	const missing = L.length > 1 ? designTexts(d, app.toolkit()).filter((t) => L.some((_, i) => i && !d.languages.texts?.[t.text]?.[i])).length : 0;
	return `<h3>Data</h3><details class="parts" data-fd="vars"${open.vars ? ' open' : ''}><summary>Variables${V.length ? ` <small>${V.length}</small>` : ''}</summary>
		<p class="hint">One value for many widgets: a slider moves it, a gauge and a text show it. Write <code>{name}</code> in a text to show it there.</p>
		${V.map((v, i) => `<div class="act" data-v="${i}"><div class="act-row"><span>Name</span><input type="text" data-k="id" value="${esc(v.id)}" spellcheck="false" aria-label="Name"><button class="mini" type="button" data-v-del title="Delete this variable">${icon('trash')}</button></div>
			<div class="act-row"><span>Holds</span><select data-k="type" aria-label="Holds">${opt('number', 'A number', v.type)}${opt('text', 'A text', v.type)}</select></div>
			<div class="act-row"><span>Start value</span><input type="${v.type === 'text' ? 'text' : 'number'}" data-k="value" value="${esc(v.value)}" aria-label="Start value"></div>
			${v.type === 'number' ? `<div class="act-row"><span>Decimals</span><input type="number" data-k="dec" min="0" max="6" value="${v.dec || 0}" aria-label="Decimals"></div>${v.dec ? `<p class="hint">Shown as ${esc(printVar(v))}</p>` : ''}` : ''}</div>`).join('')}
		<div class="row-btns"><button class="btn" type="button" data-v-add>${icon('plus')} Add variable</button></div></details>
	<details class="parts" data-fd="langs"${open.langs ? ' open' : ''}><summary>Languages${L.length > 1 ? ` <small>${L.length}</small>` : ''}</summary>
		${L.length > 1 ? `<div class="act-row"><span>Shown</span><select data-l-show aria-label="Shown language">${L.map((l, i) => opt(i, l, show)).join('')}</select></div>
			<p class="hint">The app starts in this language. An event "Change the language" switches it.</p>
			${L.some(isRtl) ? `<div class="f"><span>Mirror for ${esc(L.filter(isRtl).join(', '))}</span><input type="checkbox" data-l-mirror${d.languages.mirror === false ? '' : ' checked'}></div><p class="hint">The app shows everything from right to left in these languages. See it with Play; here the places stay.</p>` : ''}
			${L.map((l, i) => `<div class="act-row"><span>${i ? 'Language ' + (i + 1) : 'Your texts'}</span><input type="text" data-l-name="${i}" value="${esc(l)}" aria-label="Language ${i + 1}">${i ? `<button class="mini" type="button" data-l-rm="${i}" title="Delete this language">${icon('trash')}</button>` : ''}</div>`).join('')}
			<div class="row-btns"><button class="btn" type="button" data-l-texts>${icon('edit')} Texts${missing ? ` (${missing} missing)` : ''}</button></div>` : '<p class="hint">Give the app a second language: every text gets a translation, and a button can switch it while the app runs.</p>'}
		<div class="act-row"><span>Add</span><select data-l-add aria-label="Add a language">${opt('', 'Choose…', '')}${COMMON.filter((x) => !L.includes(x)).map((x) => opt(x, x)).join('')}${opt('?', 'Another one…')}</select></div></details>`;
}

export function bindData(app, el) {
	const d = app.model.design, V = d.variables || [], q = (s) => el.querySelectorAll(s);
	for (const x of q('[data-fd] > summary')) x.addEventListener('click', () => { open[x.parentElement.dataset.fd] = !x.parentElement.open; });
	const vars = (after) => app.run(updateDesign({ variables: V }, { variables: after }, 'Variables'));
	const add = el.querySelector('[data-v-add]'); if (!add) return;
	add.onclick = () => { let i = 1; while (V.some((v) => v.id === 'value_' + i)) i++; vars([...V, { id: 'value_' + i, type: 'number', value: 0 }]); };
	for (const box of q('[data-v]')) {
		const i = +box.dataset.v, v = V[i], set = (n) => vars(V.map((x, k) => (k === i ? n : x)));
		box.querySelector('[data-v-del]').onclick = () => vars(V.filter((_, k) => k !== i));
		for (const f of box.querySelectorAll('[data-k]')) f.onchange = () => {
			const k = f.dataset.k;
			if (k === 'id') {
				const id = f.value.trim();
				if (id === v.id) return;
				if (!isCName(id) || V.some((x) => x.id === id)) { f.classList.add('bad'); return app.toast(isCName(id) ? 'This name is already used' : 'Use letters, digits and _, not starting with a digit', true); }
				/* everything that follows it follows the new name */
				const scr = JSON.parse(JSON.stringify(d.screens).replaceAll(`{${v.id}}`, `{${id}}`)), T = d.languages && JSON.parse(JSON.stringify(d.languages).replaceAll(`{${v.id}}`, `{${id}}`));
				for (const s of scr) for (const o of [s, ...s.widgets]) { for (const a of o.actions || []) if (['setvar', 'addvar'].includes(a.do) && a.to === v.id) a.to = id; const b = o.bind; if (b) { if (b.value === v.id) b.value = id; if (b.value2 === v.id) b.value2 = id; for (const c of [b.show, b.enable]) if (c?.var === v.id) c.var = id; } }
				return app.run(updateDesign({ variables: V, screens: d.screens, languages: d.languages }, { variables: V.map((x, n) => (n === i ? { ...v, id } : x)), screens: scr, languages: T }, 'Rename variable'));
			}
			if (k === 'type') return set({ id: v.id, type: f.value, value: f.value === 'text' ? String(v.value) : Math.round(Number(v.value) || 0) });
			if (k === 'dec') { const n = { ...v, dec: Math.max(0, Math.min(6, Math.round(+f.value || 0))) }; if (!n.dec) delete n.dec; return set(n); }
			set({ ...v, value: v.type === 'text' ? f.value : Math.round(+f.value || 0) });
		};
	}
	const was = d.languages, lang = (after) => app.run(updateDesign({ languages: was }, { languages: after }, 'Languages')), L = languages(d);
	const sel = el.querySelector('[data-l-add]');
	sel.onchange = async () => {
		let n = sel.value; if (!n) return;
		if (n === '?') { const r = await app.dialog('Add a language', '<div class="f"><span>Name</span><input type="text" name="name" required maxlength="40"></div>', [['cancel', 'Cancel'], ['ok', 'Add', 'primary']]); n = r.button === 'ok' ? r.data.name.trim() : ''; }
		if (!n || L.includes(n)) return app.props.render();
		open.langs = true; lang({ ...was, show: was?.show || 0, texts: was?.texts || {}, list: [...(L.length ? L : ['English']), n] });
	};
	const sh = el.querySelector('[data-l-show]'); if (!sh) return;
	sh.onchange = () => lang({ ...was, show: +sh.value });
	const mi = el.querySelector('[data-l-mirror]'); if (mi) mi.onchange = () => { const n = { ...was }; if (mi.checked) delete n.mirror; else n.mirror = false; lang(n); };
	for (const f of q('[data-l-name]')) f.onchange = () => { const n = f.value.trim(), i = +f.dataset.lName; if (!n || L.some((x, k) => x === n && k !== i)) return app.props.render();
		const scr = JSON.parse(JSON.stringify(d.screens)); for (const s of scr) for (const o of [s, ...s.widgets]) for (const a of o.actions || []) if (a.do === 'language' && a.to === L[i]) a.to = n;
		app.run(updateDesign({ languages: was, screens: d.screens }, { languages: { ...was, list: L.map((x, k) => (k === i ? n : x)) }, screens: scr }, 'Languages')); };
	for (const b of q('[data-l-rm]')) b.onclick = () => { const i = +b.dataset.lRm, list = L.filter((_, k) => k !== i); lang(list.length < 2 ? undefined : { ...was, list, show: was.show === i ? 0 : was.show > i ? was.show - 1 : was.show, texts: Object.fromEntries(Object.entries(was.texts).map(([k, v]) => [k, v.filter((_, n) => n !== i)])) }); };
	el.querySelector('[data-l-texts]').onclick = async () => {
		const T = designTexts(d, app.toolkit());
		const r = await app.dialog('Texts in every language', `<p class="hint">Keep <code>{name}</code> and <code>:icon:</code> as they are. Lines stay lines. Empty = your own text is shown.</p><div class="tr-list">${T.map(({ text }, i) => `<div class="act"><b>${esc(text).replace(/\n/g, '<br>')}</b>${L.slice(1).map((l, k) => `<label>${esc(l)}<textarea name="t_${i}_${k + 1}" rows="${Math.min(5, text.split('\n').length)}" dir="auto">${esc(was.texts[text]?.[k + 1] || '')}</textarea></label>`).join('')}</div>`).join('')}</div>`, [['cancel', 'Cancel'], ['ok', 'Save', 'primary']]);
		if (r.button !== 'ok') return;
		const texts = { ...was.texts };
		T.forEach(({ text }, i) => { const row = L.map((_, k) => (k && r.data[`t_${i}_${k}`]?.replace(/\r/g, '').trim() ? r.data[`t_${i}_${k}`].replace(/\r/g, '') : null)); if (row.some(Boolean)) texts[text] = row; else delete texts[text]; });
		lang({ ...was, texts });
	};
}

/* what one widget follows */
export function followForm(app, w) {
	const V = (app.model.design.variables || []).filter((v) => v.type === 'number'), b = w.bind || {};
	if (app.toolkit().mono || !(app.model.design.variables || []).length) return '';
	const cond = (k, label) => `<div class="act-row"><span>${label}</span><select data-b="${k}.var" aria-label="${label}">${opt('', 'Always', b[k]?.var)}${V.map((v) => opt(v.id, v.id, b[k]?.var)).join('')}</select></div>${b[k] ? `<div class="act-row"><span></span><select data-b="${k}.op" aria-label="${label}: how">${Object.keys(OPS).map((o) => opt(o, OPN[o], b[k].op)).join('')}</select><input type="number" data-b="${k}.value" value="${b[k].value}" aria-label="${label}: value"></div>` : ''}`;
	const two = (TWO[w.type] || []).map((n, i) => { const k = i ? 'value2' : 'value'; return `<div class="act-row"><span>${n}</span><select data-b="${k}" aria-label="${n}">${opt('', '(no variable)', b[k])}${V.map((v) => opt(v.id, v.id, b[k])).join('')}</select></div>`; }).join('');
	return `<h3>Variables</h3>${two}${setKind(w.type) ? `<div class="act-row"><span>Its value</span><select data-b="value" aria-label="Its value">${opt('', 'Its own', b.value)}${V.map((v) => opt(v.id, v.id, b.value)).join('')}</select></div>` : ''}
		${canText(w.type) ? `<p class="hint">Show one in the text: ${(app.model.design.variables || []).map((v) => `<code>{${esc(v.id)}}</code>`).join(' ')}</p>` : ''}${cond('show', 'Shown')}${cond('enable', 'Enabled')}`;
}
export function bindFollow(app, el, w, put) {
	for (const f of el.querySelectorAll('[data-b]')) f.onchange = () => {
		const [k, s] = f.dataset.b.split('.'), b = JSON.parse(JSON.stringify(w.bind || {}));
		if (!s) { if (f.value) b[k] = f.value; else delete b[k]; }
		else if (s === 'var') { if (f.value) b[k] = { op: '>', value: 0, ...b[k], var: f.value }; else delete b[k]; }
		else b[k][s] = s === 'value' ? Math.round(+f.value || 0) : f.value;
		put({ bind: w.bind }, { bind: Object.keys(b).length ? b : undefined });
	};
}
