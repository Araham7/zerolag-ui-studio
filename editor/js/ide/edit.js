/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The text part of the code editor: CodeMirror with zerolag-ui's words, themes and languages of extensions. */
import * as CM from '../../vendor/codemirror-6/codemirror.js';
import { themeStyle, snippetBody } from '../core/ext.js';
export { CM };
const T = CM.tags;

/* ------------------------------------------------ languages */
const EXT = { c: 'c', h: 'c', cpp: 'cpp', hpp: 'cpp', cc: 'cpp', ino: 'cpp', json: 'json', jsonc: 'json', js: 'javascript', mjs: 'javascript', cjs: 'javascript', ts: 'typescript', py: 'python', md: 'markdown', html: 'html', css: 'css', xml: 'xml', svg: 'xml', tmlanguage: 'xml', cmake: 'cmake', sh: 'shellscript', yml: 'yaml', yaml: 'yaml', ini: 'ini', cfg: 'ini', properties: 'ini', toml: 'toml', rs: 'rust', lua: 'lua', s: 'asm', ld: 'c' };
export function languageOf(name, exts = []) {
	const base = name.split('/').pop(), low = base.toLowerCase();
	for (const x of exts) for (const l of x.languages) if (l.files.includes(base) || l.ext.some((e) => low.endsWith(e) && !(EXT[low.split('.').pop()] && e === '.' + low.split('.').pop() && ['c', 'h', 'json', 'js'].includes(e.slice(1))))) return l.id;
	return base === 'CMakeLists.txt' ? 'cmake' : EXT[low.split('.').pop()] || 'text';
}
const known = (id) => (Object.hasOwn(CM.languages, id) ? CM.languages[id]() : []);

/* ------------------------------------------------ themes: which TextMate name is which kind of word */
const KIND = [[T.comment, 'comment.block'], [T.lineComment, 'comment.line'], [T.keyword, 'keyword.other'], [T.controlKeyword, 'keyword.control'], [T.definitionKeyword, 'storage.type'], [T.modifier, 'storage.modifier'], [T.operatorKeyword, 'keyword.operator'], [T.self, 'variable.language'], [T.moduleKeyword, 'keyword.control'],
	[T.string, 'string.quoted.double'], [T.special(T.string), 'string.other'], [T.character, 'string.quoted.single'], [T.escape, 'constant.character.escape'], [T.regexp, 'string.regexp'], [T.number, 'constant.numeric'], [T.bool, 'constant.language'], [T.null, 'constant.language'], [T.atom, 'constant.language'],
	[T.typeName, 'entity.name.type'], [T.standard(T.typeName), 'storage.type.built-in'], [T.className, 'entity.name.type.class'], [T.namespace, 'entity.name.namespace'], [T.macroName, 'entity.name.function.preprocessor'], [T.processingInstruction, 'keyword.control.directive'], [T.meta, 'meta.preprocessor'],
	[T.function(T.variableName), 'entity.name.function'], [T.function(T.definition(T.variableName)), 'entity.name.function'], [T.function(T.propertyName), 'entity.name.function.member'], [T.variableName, 'variable.other'], [T.definition(T.variableName), 'variable.other'], [T.special(T.variableName), 'variable.other'], [T.constant(T.variableName), 'variable.other.constant'], [T.propertyName, 'variable.other.member'], [T.labelName, 'entity.name.label'],
	[T.operator, 'keyword.operator'], [T.punctuation, 'punctuation'], [T.bracket, 'punctuation'], [T.tagName, 'entity.name.tag'], [T.attributeName, 'entity.other.attribute-name'], [T.attributeValue, 'string.quoted.double'], [T.heading, 'markup.heading'], [T.strong, 'markup.bold'], [T.emphasis, 'markup.italic'], [T.link, 'markup.underline.link'], [T.url, 'markup.underline.link'], [T.monospace, 'markup.inline.raw'], [T.inserted, 'markup.inserted'], [T.deleted, 'markup.deleted'], [T.invalid, 'invalid']];
const css = (s) => ({ ...(s.fg ? { color: s.fg } : {}), ...(s.bold ? { fontWeight: '600' } : {}), ...(s.italic ? { fontStyle: 'italic' } : {}), ...(s.underline || s.strike ? { textDecoration: [s.underline && 'underline', s.strike && 'line-through'].filter(Boolean).join(' ') } : {}) });
export const highlight = (theme) => CM.syntaxHighlighting(CM.HighlightStyle.define(KIND.map(([tag, scope]) => { const s = css(themeStyle(theme, ['source.c', scope])); return { tag, ...s }; })));

/* Studio's own two, written like any other theme */
const rule = (scope, foreground, fontStyle) => ({ scopes: scope.split(',').map((s) => s.trim().split(' ')), fg: foreground, style: fontStyle });
export const DARK = { colors: { 'editor.background': '#0f1520', 'editor.foreground': '#dbe4f3', 'editorLineNumber.foreground': '#4d5b74', 'editorLineNumber.activeForeground': '#aebbd2', 'editor.selectionBackground': '#264a7f', 'editor.lineHighlightBackground': '#161e2c', 'editorCursor.foreground': '#ffb454', 'sideBar.background': '#121927', 'tab.activeBackground': '#0f1520', 'tab.inactiveBackground': '#161e2c', 'statusBar.background': '#1b2740', 'statusBar.foreground': '#c9d6ec' },
	rules: [rule('comment', '#6f8199', 'italic'), rule('keyword.control, keyword.other, storage.modifier', '#ff8f70'), rule('storage.type, entity.name.type', '#56cfe1'), rule('string', '#a9d876'), rule('constant.character.escape', '#ffd479'), rule('constant.numeric, constant.language', '#ffc15e'), rule('entity.name.function', '#7eb6ff'), rule('keyword.control.directive, meta.preprocessor, entity.name.function.preprocessor', '#cf9dff'), rule('variable.other.member, support.type.property-name, entity.other.attribute-name', '#9fdcd0'), rule('keyword.operator, punctuation', '#a3b2cb'), rule('entity.name.tag', '#ff8f70'), rule('markup.heading', '#7eb6ff', 'bold'), rule('markup.bold', undefined, 'bold'), rule('markup.italic', undefined, 'italic'), rule('markup.underline.link', '#56cfe1', 'underline'), rule('invalid', '#ff6b6b')] };
export const LIGHT = { colors: { 'editor.background': '#ffffff', 'editor.foreground': '#1c2536', 'editorLineNumber.foreground': '#a5afc0', 'editorLineNumber.activeForeground': '#4a5670', 'editor.selectionBackground': '#c4dafb', 'editor.lineHighlightBackground': '#f3f6fb', 'editorCursor.foreground': '#d4380d', 'sideBar.background': '#f4f6fa', 'tab.activeBackground': '#ffffff', 'tab.inactiveBackground': '#eaeef5', 'statusBar.background': '#dfe8f7', 'statusBar.foreground': '#2b3a55' },
	rules: [rule('comment', '#74808f', 'italic'), rule('keyword.control, keyword.other, storage.modifier', '#c2410c'), rule('storage.type, entity.name.type', '#0b7285'), rule('string', '#3f7d14'), rule('constant.character.escape', '#a35c00'), rule('constant.numeric, constant.language', '#a35c00'), rule('entity.name.function', '#1d5fd1'), rule('keyword.control.directive, meta.preprocessor, entity.name.function.preprocessor', '#7c3aed'), rule('variable.other.member, support.type.property-name, entity.other.attribute-name', '#0f766e'), rule('keyword.operator, punctuation', '#55627a'), rule('entity.name.tag', '#c2410c'), rule('markup.heading', '#1d5fd1', 'bold'), rule('markup.bold', undefined, 'bold'), rule('markup.italic', undefined, 'italic'), rule('markup.underline.link', '#0b7285', 'underline'), rule('invalid', '#d93a3a')] };

/* ------------------------------------------------ grammars of extensions (TextMate) */
let TM = null;
const textmate = () => (TM ??= (async () => { const m = await import('../../vendor/textmate-9/textmate.js'); await m.loadWASM(await (await fetch(new URL('../../vendor/textmate-9/onig.wasm', import.meta.url))).arrayBuffer()); return m; })());
/* exts: [{ x, files }]; null when no extension knows this language */
export async function grammarFor(language, exts) {
	const all = exts.flatMap(({ x, files }) => x.grammars.map((g) => ({ ...g, text: files[g.path] }))), g = all.find((q) => q.language === language); if (!g) return null;
	const m = await textmate(), reg = new m.Registry({ onigLib: Promise.resolve({ createOnigScanner: (s) => new m.OnigScanner(s), createOnigString: (s) => new m.OnigString(s) }), loadGrammar: async (scope) => { const q = all.find((z) => z.scope === scope); return q ? m.parseRawGrammar(q.text, q.path) : null; } });
	const gr = await reg.loadGrammar(g.scope); return gr && { g: gr, start: m.INITIAL };
}
function tmPlugin({ g, start }, theme) {
	const marks = new Map(), mark = (scopes) => { const k = scopes.join(' '); if (!marks.has(k)) { const s = css(themeStyle(theme, scopes)), t = Object.entries(s).map(([a, b]) => a.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()) + ':' + b).join(';'); marks.set(k, t ? CM.Decoration.mark({ attributes: { style: t } }) : null); } return marks.get(k); };
	return CM.ViewPlugin.fromClass(class {
		constructor(v) { this.state = [start]; this.deco = this.make(v); }
		update(u) { if (u.docChanged) { let first = Infinity; u.changes.iterChanges((a, b, c) => { first = Math.min(first, u.state.doc.lineAt(c).number); }); this.state.length = Math.min(this.state.length, first); } if (u.docChanged || u.viewportChanged) this.deco = this.make(u.view); }
		make(v) {
			const b = new CM.RangeSetBuilder(), d = v.state.doc, last = d.lineAt(v.viewport.to).number, from = d.lineAt(v.viewport.from).number;
			for (let n = Math.min(this.state.length, from); n <= last; n++) {
				const L = d.line(n); if (L.length > 4000) { this.state[n] = this.state[n - 1]; continue; } const r = g.tokenizeLine(L.text, this.state[n - 1]); this.state[n] = r.ruleStack;
				if (n >= from) for (const t of r.tokens) { const m = mark(t.scopes), e = Math.min(t.endIndex, L.length); if (m && e > t.startIndex) b.add(L.from + t.startIndex, L.from + e, m); }
			}
			return b.finish();
		}
	}, { decorations: (p) => p.deco });
}

/* ------------------------------------------------ words */
const TYPE = { function: 'function', constant: 'constant', type: 'type', variable: 'variable' };
/* fn(int a, void (*cb)(int)) -> ['a', 'cb'] */
export function argNames(sig) {
	const s = sig.slice(sig.indexOf('(') + 1, sig.lastIndexOf(')')), o = []; let d = 0, c = ''; for (const ch of s + ',') { if (ch === ',' && !d) { if (c.trim() && c.trim() !== 'void') o.push(/\(\s*\*\s*(\w+)/.exec(c)?.[1] || /(\w+)\s*(\[[^\]]*\])?\s*$/.exec(c)?.[1] || '...'); c = ''; continue; } if (ch === '(') d++; if (ch === ')') d--; c += ch; } return o;
}
const box = (html, cls) => { const d = document.createElement('div'); d.className = cls; d.append(...html); return d; };
const el = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
const BASIC = { c: [['if', 'if (${1:condition}) {\n\t${2}\n}'], ['ifelse', 'if (${1:condition}) {\n\t${2}\n} else {\n\t${3}\n}'], ['for', 'for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n\t${3}\n}'], ['while', 'while (${1:condition}) {\n\t${2}\n}'], ['switch', 'switch (${1:value}) {\ncase ${2:0}:\n\t${3}\n\tbreak;\ndefault:\n\tbreak;\n}'], ['static', 'static ${1:void} ${2:name}(${3:void})\n{\n\t${4}\n}'], ['include', '#include "${1:sensor.h}"']] };
BASIC.cpp = BASIC.c;
const WORDS = 'auto break case char const continue default do double else enum extern float for goto if inline int long register return short signed sizeof static struct switch typedef union unsigned void volatile while bool true false NULL int8_t int16_t int32_t int64_t uint8_t uint16_t uint32_t uint64_t size_t uintptr_t'.split(' ').map((label) => ({ label, type: 'keyword', boost: -2 }));

/* o: { theme, dark, readOnly, language, grammar, wrap, tab, names() -> Map, snippets(language), more(ctx) -> Promise, hover(q) -> Promise, functions() -> [[name, text]], onChange, onCursor, mobile } */
export function extensionsFor(o) {
	const c = o.language === 'c' || o.language === 'cpp', S = CM;
	const complete = async (ctx) => {
		const w = ctx.matchBefore(/[\w.$:#-]*$/), word = /[\w]*$/.exec(w?.text || '')[0]; if (!word && !ctx.explicit) return null;
		const from = ctx.pos - word.length, out = [], line = ctx.state.doc.lineAt(ctx.pos);
		if (ctx.state.readOnly) return null;
		for (const s of o.snippets(o.language)) out.push(S.snippetCompletion(snippetBody(s.body, o.vars()), { label: s.prefix, detail: s.name, type: 'text', info: s.about || undefined }));
		for (const [label, body] of BASIC[o.language] || []) out.push(S.snippetCompletion(body, { label, type: 'keyword', detail: 'piece of code' }));
		if (c) {
			out.push(...WORDS);
			for (const x of o.names().values()) {
				const it = { label: x.name, type: TYPE[x.kind], detail: x.kind === 'function' ? '(' + argNames(x.sig).join(', ') + ')' : '', info: () => box([el('code', x.sig), ...(x.doc ? [el('p', x.doc)] : [])], 'ide-info'), boost: /^ui_/i.test(x.name) ? 2 : 0 };
				out.push(x.kind === 'function' && x.args !== undefined && ctx.state.sliceDoc(ctx.pos, ctx.pos + 1) !== '(' ? S.snippetCompletion(`${x.name}(${argNames(x.sig).map((a, i) => (a === '...' ? '' : `\${${i + 1}:${a}}`)).join(', ')})`, it) : it);
			}
			if (line.from === from) for (const [n, t] of o.functions()) out.push({ label: n, type: 'function', detail: 'write this function', boost: 5, apply: t });
		}
		out.push(...((await o.more({ text: ctx.state.doc.toString(), line: line.number, col: ctx.pos - line.from + 1, word })) || []));
		if (!c) { const r = await S.completeAnyWord(ctx); const had = new Set(out.map((x) => x.label)); if (r) out.push(...r.options.filter((x) => !had.has(x.label))); }
		else { const had = new Set(out.map((x) => x.label)); for (const m of ctx.state.doc.toString().matchAll(/\b[A-Za-z_]\w{2,}\b/g)) if (!had.has(m[0]) && !(m.index <= ctx.pos && m.index + m[0].length >= ctx.pos)) { had.add(m[0]); out.push({ label: m[0], type: 'text', boost: -1 }); } }
		return { from, options: out, validFor: /^\w*$/ };
	};
	const hover = S.hoverTooltip(async (view, pos) => {
		const L = view.state.doc.lineAt(pos), t = L.text; let a = pos - L.from, b = a; while (a > 0 && /\w/.test(t[a - 1])) a--; while (b < t.length && /\w/.test(t[b])) b++; if (a === b) return null;
		const word = t.slice(a, b), x = c && o.names().get(word), more = await o.hover({ word, text: view.state.doc.toString(), line: L.number, col: a + 1 }); if (!x && !more.length) return null;
		return { pos: L.from + a, end: L.from + b, above: true, create: () => ({ dom: box([...(x ? [el('code', x.sig), ...(x.doc ? [el('p', x.doc)] : [])] : []), ...more.map((m) => el('p', m))], 'ide-info') }) };
	});
	/* zl_ui_x(a, |b): what comes next */
	const sig = (st) => {
		const p = st.selection.main.head, s = st.sliceDoc(Math.max(0, p - 1500), p); let d = 0, n = 0;
		for (let i = s.length - 1; i >= 0; i--) { const ch = s[i]; if (ch === ')' || ch === ']') d++; else if (ch === '(' || ch === '[') { if (d) d--; else { const f = /(\w+)\s*$/.exec(s.slice(0, i))?.[1], x = ch === '(' && f && o.names().get(f); if (!x || x.kind !== 'function' || x.args === undefined) return null; return { pos: p, above: true, create: () => { const at = x.sig.indexOf('('), parts = [x.sig.slice(0, at + 1)], a = splitArgs(x.sig); a.forEach((q, k) => { parts.push(k === Math.min(n, a.length - 1) ? el('b', q) : q, k < a.length - 1 ? ', ' : ')'); }); if (!a.length) parts.push(')'); const code = document.createElement('code'); code.append(...parts); return { dom: box([code], 'ide-info ide-sig') }; } }; } } else if (ch === ',' && !d) n++; else if (ch === ';' || ch === '{' || ch === '}') return null; }
		return null;
	};
	const sigField = S.StateField.define({ create: sig, update: (v, tr) => (tr.docChanged || tr.selection ? sig(tr.state) : v), provide: (f) => S.showTooltip.from(f) });
	return [
		S.lineNumbers(), S.foldGutter(), S.highlightSpecialChars(), S.history(), S.drawSelection(), S.dropCursor(), S.EditorState.allowMultipleSelections.of(true), S.indentOnInput(), S.bracketMatching(), S.closeBrackets(), S.rectangularSelection(), S.crosshairCursor(), S.highlightActiveLine(), S.highlightActiveLineGutter(), S.highlightSelectionMatches(), S.search({ top: true }), S.lintGutter(),
		S.EditorState.tabSize.of(o.tab), S.indentUnit.of('\t'), ...(o.wrap ? [S.EditorView.lineWrapping] : []), S.EditorState.readOnly.of(!!o.readOnly), S.EditorView.theme({}, { dark: o.dark }),
		o.grammar ? [tmPlugin(o.grammar, o.theme), known(o.language)] : [known(o.language), highlight(o.theme)],
		S.autocompletion({ override: [complete], maxRenderedOptions: 80, icons: true }), hover, ...(c && !o.readOnly ? [sigField] : []),
		S.EditorView.contentAttributes.of({ spellcheck: 'false', autocorrect: 'off', autocapitalize: 'off', 'aria-label': 'Code' }),
		S.keymap.of([...S.closeBracketsKeymap, ...S.defaultKeymap, ...S.searchKeymap, ...S.historyKeymap, ...S.foldKeymap, ...S.completionKeymap, ...S.lintKeymap, S.indentWithTab]),
		S.EditorView.updateListener.of((u) => { if (u.docChanged) o.onChange(u); if (u.docChanged || u.selectionSet || u.focusChanged) o.onCursor(u); }),
	];
}
function splitArgs(sig) { const s = sig.slice(sig.indexOf('(') + 1, sig.lastIndexOf(')')), o = []; let d = 0, c = ''; for (const ch of s + ',') { if (ch === ',' && !d) { if (c.trim() && c.trim() !== 'void') o.push(c.trim()); c = ''; continue; } if (ch === '(') d++; if (ch === ')') d--; c += ch; } return o; }

/* [{ line, col, end, severity, message, fix }] -> CodeMirror's marks */
export function showProblems(view, list) {
	const d = view.state.doc, L = [];
	for (const p of list) { if (!(p.line >= 1 && p.line <= d.lines)) continue; const l = d.line(p.line), from = l.from + Math.min(l.length, Math.max(0, (p.col || 1) - 1)), to = Math.max(from, Math.min(l.to, l.from + (p.end || p.col || 1) - 1)); L.push({ from, to, severity: ['error', 'warning', 'info'].includes(p.severity) ? p.severity : 'warning', message: String(p.message), ...(p.fix ? { actions: [{ name: p.fix === ';' ? 'Add ;' : 'Write ' + p.fix, apply: (v, a, b) => v.dispatch({ changes: p.fix === ';' ? { from: b, insert: ';' } : { from: a, to: b, insert: p.fix } }) }] } : {}) }); }
	view.dispatch(CM.setDiagnostics(view.state, L));
}
