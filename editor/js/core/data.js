/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Variables and languages of a design.
 *   design.variables = [{ id: 'speed', type: 'number', value: 40, dec: 0 }, { id: 'who', type: 'text', value: 'Fan' }]
 *   widget.bind      = { value: 'speed', show: { var: 'speed', op: '>', value: 80 }, enable: {...} }
 *   a text with {speed} in it shows the variable
 *   design.languages = { list: ['English', 'Hindi'], show: 0, texts: { 'Speed': [null, 'गति'] } }   (0 = the texts of the design)
 * dataProps() puts them into the settings of a widget; the preview, the Play mode and the
 * code generator all use it, so they start the same. */
import { canText, setKind, TWO } from './actions.js';

export const OPS = { '=': 'ZL_UI_IS', '!=': 'ZL_UI_IS_NOT', '<': 'ZL_UI_LESS', '>': 'ZL_UI_MORE', '<=': 'ZL_UI_AT_MOST', '>=': 'ZL_UI_AT_LEAST' };
export const holds = (a, op, b) => ({ '=': a === b, '!=': a !== b, '<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b })[op];
export const findVar = (d, id) => (d.variables || []).find((v) => v.id === id);
/* as zl_ui_var_print() */
export function printVar(v) {
	if (v.type === 'text') return String(v.value ?? '');
	const n = Math.trunc(v.value || 0), p = 10 ** (v.dec || 0), a = Math.abs(n);
	return v.dec ? `${n < 0 ? '-' : ''}${Math.trunc(a / p)}.${String(a % p).padStart(v.dec, '0')}` : String(n);
}
const RE = /\{([A-Za-z_]\w*)\}/g;
/* ids of the variables in a text, each once, in order (at most 4 as in the library) */
export const varsIn = (d, text) => [...new Set([...String(text ?? '').matchAll(RE)].map((m) => m[1]).filter((id) => findVar(d, id)))].slice(0, 4);
export const fillVars = (d, text) => { const ok = varsIn(d, text); return ok.length ? String(text).replace(RE, (m, id) => (ok.includes(id) ? printVar(findVar(d, id)) : m)) : text; };
export const numberVars = (text, ids) => String(text).replace(RE, (m, id) => (ids.includes(id) ? `{${ids.indexOf(id)}}` : m));

export const languages = (d) => d.languages?.list || [];
/* Some widgets take their text in pieces: line by line, "a|b|c", an icon and a text. So a
 * translation of the whole is also one of its pieces: a map of text -> [translation 1, 2...] */
const HEAD = /^:[a-z][a-z0-9_]*: */;
function putPieces(m, k, v) {
	const put = (a, b) => { if (a && !m.has(a) && b.some((x) => x && x !== a)) m.set(a, b); };
	const split = ([a, b], by) => { const L = a.split(by); return L.length < 2 ? [] : L.map((l, q) => [l, b.map((x) => { const y = x?.split(by); return y?.length === L.length ? y[q] : null; })]); };
	const one = ([a, b]) => { put(a, b); if (HEAD.test(a)) put(a.replace(HEAD, ''), b.map((x) => x?.replace(HEAD, '') ?? null)); };
	for (const l of [[k, v], ...split([k, v], '\n')]) { one(l); split(l, '|').forEach(one); }
}
const cache = new WeakMap();
function pieces(d) {
	const T = d.languages.texts || {}, n = languages(d).length;
	let c = cache.get(T);
	if (!c || c.n !== n || c.k !== Object.keys(T).length) { c = { n, k: Object.keys(T).length, m: new Map() }; for (const [k, v] of Object.entries(T)) putPieces(c.m, k, Array.from({ length: n - 1 }, (_, i) => v?.[i + 1] || null)); cache.set(T, c); }
	return c.m;
}
/* languages that are written from right to left: the running app mirrors its screens (numbers in the list) */
export const isRtl = (name) => /urdu|arab|hebrew|persian|farsi|pashto|sindhi|uyghur|اردو|عرب|فارس|עברית/i.test(name);
export const rtlLangs = (d) => (d.languages?.mirror === false ? [] : languages(d).flatMap((l, i) => (isRtl(l) ? [i] : [])));
export function translate(d, text, lang = d.languages?.show || 0) {
	if (!lang || !text || !d.languages) return text;
	const m = pieces(d), get = (t) => m.get(t)?.[lang - 1];
	const bare = (t) => get(t) ?? (HEAD.test(t) ? HEAD.exec(t)[0] + (get(t.replace(HEAD, '')) ?? t.replace(HEAD, '')) : t);
	return get(text) ?? String(text).split('\n').map((l) => get(l) ?? l.split('|').map(bare).join('|')).join('\n');
}
/* all of them for the C code: the whole texts and their pieces, as the preview shows them */
export function translations(d, tk) {
	const m = new Map(), n = languages(d).length;
	if (n > 1) for (const { text } of designTexts(d, tk)) putPieces(m, text, Array.from({ length: n - 1 }, (_, i) => { const t = translate(d, text, i + 1); return t === text ? null : t; }));
	return m;
}

/* the text setting that shows variables */
const TEXTKEY = { appbar: 'title' };
export const textKey = (type) => (canText(type) ? TEXTKEY[type] || 'text' : null);
export const valueKey = (type) => ({ value: type === 'colorpicker' ? 'hue' : 'value', led: 'brightness', checked: 'checked', selected: 'selected' })[setKind(type)];

/* props: the full settings (defaults filled in) -> { props, hidden, disabled } with variables and the language in */
export function dataProps(d, w, def, props) {
	let p = props, hidden = !!w.hidden, disabled = !!w.disabled;
	const put = (k, v) => { if (p === props) p = { ...props }; p[k] = v; };
	const lang = d.languages?.show || 0, tk = d.variables?.length ? textKey(w.type) : null;
	if (lang || tk) for (const q of def?.props || []) if (q.kind === 'text' || q.kind === 'lines') {
		let t = translate(d, p[q.key], lang);
		if (q.key === tk) t = fillVars(d, t);
		if (t !== p[q.key]) put(q.key, t);
	}
	if (w.type === 'pin' && p.code) put('code', String(p.code).replace(/\D/g, '').slice(0, 12));
	const b = w.bind;
	if (b?.value) { const v = findVar(d, b.value), k = valueKey(w.type); if (v && k) put(k, setKind(w.type) === 'checked' ? !!v.value : v.value); }
	const c = (x) => { const v = x && findVar(d, x.var); return v ? holds(v.value, x.op, x.value) : null; };
	const s = c(b?.show), e = c(b?.enable);
	if (s !== null) hidden = !s;
	if (e !== null) disabled = !e;
	return { props: p, hidden, disabled };
}

/* every text of the design that can be translated: { text, where } */
export function designTexts(d, tk) {
	const out = new Map();
	const add = (t, where) => { if (typeof t === 'string' && /\p{L}/u.test(t.replace(/:[a-z0-9_]+:/g, '').replace(RE, '')) && !out.has(t)) out.set(t, where); };
	for (const s of d.screens) for (const o of [s, ...s.widgets]) {
		const def = o !== s && tk.widgets.find((x) => x.type === o.type);
		for (const q of (def && def.props) || []) if ((q.kind === 'text' || q.kind === 'lines') && !['qrcode', 'barcode'].includes(o.type) && !['data', 'merge', 'cell_colors', 'widths', 'marks', 'map', 'file'].includes(q.key)) add(o.props[q.key] ?? q.default, o.id);
		for (const a of o.actions || []) if (['text', 'log', 'alarm'].includes(a.do)) add(a.value, o.id);
	}
	return [...out].map(([text, where]) => ({ text, where }));
}

/* problems of the variables, bindings and languages; '' = fine */
export function dataProblem(d, isCName) {
	const ids = new Set();
	for (const v of d.variables || []) {
		if (!v || !isCName(v.id)) return `variable "${v?.id}": the name must be letters, digits and _, not starting with a digit`;
		if (ids.has(v.id)) return `variable "${v.id}" is there twice`;
		ids.add(v.id);
		if (!['number', 'text'].includes(v.type)) return `variable "${v.id}": type is number or text`;
		if (v.type === 'number' ? !Number.isFinite(v.value) : typeof v.value !== 'string') return `variable "${v.id}": value must be a ${v.type}`;
		if (v.dec !== undefined && !(v.dec >= 0 && v.dec <= 6)) return `variable "${v.id}": dec is 0 to 6`;
	}
	const L = d.languages;
	if (L) {
		if (!Array.isArray(L.list) || L.list.some((x) => typeof x !== 'string' || !x.trim()) || new Set(L.list).size !== L.list.length) return 'languages.list must be different names, first the language of the design';
		if (!(L.show >= 0 && L.show < Math.max(1, L.list.length))) return 'languages.show must be a number of the list, 0 is the first';
		if (typeof L.texts !== 'object') return 'languages.texts must be { text: [null, translation...] }';
	}
	return '';
}
export function bindProblem(d, w, b) {
	for (const k of Object.keys(b)) if (!['value', 'value2', 'show', 'enable'].includes(k)) return `no such binding "${k}": value, value2 (joystick y, range high), show, enable`;
	const v = (id) => findVar(d, id);
	if (b.value) { if (!v(b.value)) return `no variable "${b.value}". Add it with setVariables`; if (v(b.value).type !== 'number') return 'a value needs a number variable'; if (!setKind(w.type) && !TWO[w.type]) return `a ${w.type} has no value; show a variable in a text as {${b.value}}`; }
	if (b.value2) { if (!TWO[w.type]) return `only these have a second value: ${Object.keys(TWO).join(', ')}`; if (v(b.value2)?.type !== 'number') return `value2: no number variable "${b.value2}"`; }
	for (const k of ['show', 'enable']) if (b[k]) { const c = b[k]; if (!v(c.var)) return `${k}: no variable "${c.var}"`; if (v(c.var).type !== 'number') return `${k} needs a number variable`; if (!OPS[c.op]) return `${k}.op is one of ${Object.keys(OPS).join(' ')}`; if (!Number.isFinite(c.value)) return `${k}.value must be a number`; }
	return '';
}
