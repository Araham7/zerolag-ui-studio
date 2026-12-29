/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The user's own code, kept in the design: design.code = { files: { 'ui_user.c': '...', 'sensor.c': '...' }, extensions: [] }.
 * And a light check of C without a compiler: brackets, a forgotten ;, names and number of arguments of zerolag-ui's functions.
 * No page needed: the editor, the export and the Command API use it. */

export const CODE_NAME = /^(?!ui\d*_gen\.|ui_displays\.|ui_port|main\.c$|startup\.c$|syscalls\.c$|CMakeLists\.txt$|README\.md$|THIRD_PARTY_NOTICES\.md$|design\.json$)[A-Za-z_][\w-]{0,60}\.(c|h|cpp|hpp|txt|md|json|csv|ini|py)$/;
export const CODE_MAX = 1e6;                 /* letters of all files together */
export const isC = (n) => /\.(c|h|cpp|hpp|ino)$/.test(n);
export const codeFiles = (design) => design?.code?.files || {};

export function codeProblems(d) {
	const c = d.code; if (c === undefined) return [];
	if (!c || typeof c !== 'object' || Array.isArray(c)) return ['code must be an object with files.'];
	const f = c.files || {}, err = Object.entries(f).filter(([k, v]) => !CODE_NAME.test(k) || typeof v !== 'string').map(([k]) => `code.files: "${k}" is not a possible file name, or it has no text.`);
	if (Object.values(f).reduce((a, v) => a + String(v).length, 0) > CODE_MAX) err.push(`code.files: more than ${CODE_MAX / 1e6} MB of text.`);
	if (c.extensions !== undefined && !Array.isArray(c.extensions)) err.push('code.extensions must be a list.');
	return err;
}
/* the generated files with the user's own in them */
export const withOwnCode = (ui, design) => ({ ...ui, ...codeFiles(design) });

/* change one file (text undefined: remove it); not in the design when it is what Studio writes anyway */
export function setCode(root, name, text, skeleton, label = 'Edit ' + name) {
	const before = root.code, files = { ...codeFiles(root) };
	if (text === undefined || (name === 'ui_user.c' && text === skeleton)) delete files[name]; else files[name] = text;
	return codeCommand(root, before, { ...(before || {}), files }, label);
}
export function codeCommand(root, before, after, label) {
	if (!Object.keys(after.files || {}).length) delete (after = { ...after }).files;
	if (!after.extensions?.length) delete (after = { ...after }).extensions;
	if (!Object.keys(after).length) after = undefined;
	const put = (v) => { if (v === undefined) delete root.code; else root.code = v; };
	return { label, code: true, do: () => put(after), undo: () => put(before) };
}

/* ------------------------------------------------ C, in pieces */
/* [{ t: 'id' | 'num' | 'str' | 'op' | 'pre', v, i, line }], and what is not closed */
export function tokens(s) {
	const o = [], bad = []; let i = 0, line = 0, start = true;
	const nl = (a, b) => { for (let k = a; k < b; k++) if (s[k] === '\n') line++; };
	while (i < s.length) {
		const c = s[i], at = i, l = line;
		if (c === '\n') { line++; i++; start = true; continue; }
		if (/\s/.test(c)) { i++; continue; }
		if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
		if (c === '/' && s[i + 1] === '*') { const e = s.indexOf('*/', i + 2); if (e < 0) { bad.push({ i: at, n: 2, line: l, message: 'This comment is never closed: */ is missing.' }); break; } nl(i, e); i = e + 2; continue; }
		if (c === '#' && start) { let e = i; do { e = s.indexOf('\n', e + 1); if (e < 0) e = s.length; } while (s[e - 1] === '\\' && e < s.length); o.push({ t: 'pre', v: s.slice(i, e), i, line }); nl(i, e); i = e; continue; }
		start = false;
		if (c === '"' || c === "'") {
			let e = i + 1; while (e < s.length && s[e] !== c && s[e] !== '\n') e += s[e] === '\\' ? 2 : 1;
			if (s[e] !== c) bad.push({ i: at, n: Math.min(e, s.length) - at, line: l, message: `This text is never closed: ${c} is missing.` }); else e++;
			o.push({ t: 'str', v: s.slice(i, e), i, line }); nl(i, e); i = e; continue;
		}
		let m = /[A-Za-z_]\w*|\.?\d(?:[\w.]|[eEpP][+-])*|->|\+\+|--|<<=?|>>=?|[-+*/%&|^=!<>]=|&&|\|\||::|\.\.\.|[^\s]/y; m.lastIndex = i; m = m.exec(s);
		const v = m[0]; o.push({ t: /[A-Za-z_]/.test(v[0]) ? 'id' : /\d/.test(v[0]) || (v[0] === '.' && v.length > 1 && /\d/.test(v[1])) ? 'num' : 'op', v, i, line }); i += v.length;
	}
	return { list: o, bad };
}

/* ------------------------------------------------ names of a header: [{ name, kind, sig, doc, args }] */
export function parseHeader(text) {
	const out = [], seen = new Set(), clean = (c) => c.replace(/^\/\*+|\*+\/$/g, '').replace(/^\s*\*? ?/gm, '').replace(/-{8,}/g, '').replace(/\s+/g, ' ').trim();
	const add = (name, kind, sig, doc, args) => { if (!seen.has(name)) { seen.add(name); out.push({ name, kind, sig: sig.replace(/\s+/g, ' ').trim(), ...(doc ? { doc } : {}), ...(args === undefined ? {} : { args }) }); } };
	const L = text.split('\n'); let note = '', depth = 0;
	for (let i = 0; i < L.length; i++) {
		let s = L[i];
		if (/^\s*\/\*/.test(s) && !/\*\/\s*\S/.test(s)) { let c = s; while (!/\*\//.test(c) && i + 1 < L.length) c += '\n' + L[++i]; note = clean(c); continue; }
		if (!s.trim()) { note = ''; continue; }
		const d = /^#\s*define\s+(\w+)(\([^)]*\))?\s*(.*)/.exec(s);
		if (d) { if (!/_H$/.test(d[1]) || d[3].trim()) { const [, tail = ''] = /\/\*(.*?)\*\//.exec(d[3]) || [], v = d[3].replace(/\/\*.*/, '').trim(); add(d[1], d[2] ? 'function' : 'constant', d[1] + (d[2] || '') + (v && v.length < 60 ? ' = ' + v : ''), clean(tail) || note, d[2] ? undefined : undefined); } while (/\\$/.test(L[i]) && i + 1 < L.length) i++; continue; }
		if (/^\s*#/.test(s) || /^\s*extern "C"/.test(s)) continue;
		/* enum constants */
		if (/^\s*(typedef\s+)?enum\b/.test(s)) { let c = s; while (!/\}/.test(c.replace(/\/\*.*?\*\//g, '')) && i + 1 < L.length) c += '\n' + L[++i]; const T = /\}\s*(\w+)\s*;/.exec(c)?.[1] || ''; const body = c.slice(c.indexOf('{') + 1);
			for (const ln of body.split('\n')) { const tail = clean(/\/\*(.*?)(\*\/|$)/.exec(ln)?.[1] || ''); for (const m of ln.replace(/\/\*.*?(\*\/|$)/g, '').split('}')[0].matchAll(/(?:^|,)\s*([A-Za-z_]\w*)/g)) add(m[1], 'constant', m[1] + (T ? ' (' + T + ')' : ''), tail || note); } if (T) add(T, 'type', 'enum ' + T, note); note = ''; continue; }
		if (/^\s*typedef\b/.test(s) || /^struct\s+\w+\s*\{/.test(s)) { let c = s; const open = (x) => { const q = x.replace(/\/\*[\s\S]*?\*\//g, ''); return (q.match(/\{/g) || []).length - (q.match(/\}/g) || []).length; }; while ((open(c) > 0 || !/;\s*(\/[*/].*)?$/.test(c.trimEnd())) && i + 1 < L.length) c += '\n' + L[++i];
			const q = c.replace(/\/\*[\s\S]*?\*\//g, ''), n = (!/\{/.test(q) && /\(\s*\*\s*(\w+)\s*\)/.exec(q)?.[1]) || /(\w+)\s*;\s*$/.exec(q.trim())?.[1]; if (n) add(n, 'type', q.length < 160 ? q.trim() : 'struct ' + n, clean(/\/\*(.*?)\*\/\s*$/.exec(c)?.[1] || '') || note); note = ''; continue; }
		if (/^(static |extern |const |[A-Za-z_])/.test(s) && !/^(if|for|while|return|else)\b/.test(s)) {
			let c = s; const start = i; while (!/[;{]/.test(c.replace(/\/\*.*?\*\//g, '')) && i + 1 < L.length && i - start < 12) c += '\n' + L[++i];
			let tail = /\/\*([^*]|\*(?!\/))*$/.exec(c) ? '' : undefined; if (tail === '') while (!/\*\/\s*$/.test(c) && i + 1 < L.length) c += '\n' + L[++i];
			const doc = clean((/\/\*[\s\S]*\*\/\s*$/.exec(c) || /\/\/.*$/.exec(c) || [''])[0].replace(/^\/\/ ?/, '')) || note, q = c.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/\{[\s\S]*$/, ';');
			const f = /^([\w\s*]+?[\s*])(\w+)\s*\(([\s\S]*)\)\s*;/.exec(q.trim());
			if (f && !/=/.test(f[1])) { let n = 0, dep = 0; const a = f[3].trim(); if (a && a !== 'void') { n = 1; for (const ch of a) { if (ch === '(') dep++; else if (ch === ')') dep--; else if (ch === ',' && !dep) n++; } } add(f[2], 'function', q.trim().replace(/^(extern|UI_WEAK)\s+/, '').replace(/;\s*$/, ''), doc, /\.\.\./.test(a) ? -n : n); }
			else if (!f) { const base = q.trim().replace(/^extern\s+/, '').replace(/;.*$/s, '').replace(/=[\s\S]*/, '').replace(/\s+ZLL?_[A-Z]+\s*$/, ''); for (const [k, p] of base.split(',').entries()) { const m = /(\w+)\s*(\[[^\]]*\])*\s*$/.exec(p.trim()); if (m && (k || /\s|\*/.test(p.trim()))) add(m[1], 'variable', k ? base.split(',')[0].replace(/\w+(\s*\[[^\]]*\])*\s*$/, '') + p.trim() : p.trim(), doc); } }
			if (/\{\s*$/.test(c.trimEnd()) || (/\{/.test(c) && !/\}/.test(c))) { depth = 1; while (depth > 0 && i + 1 < L.length) { i++; depth += (L[i].match(/\{/g) || []).length - (L[i].match(/\}/g) || []).length; } }
			note = ''; continue;
		}
	}
	return out;
}

/* ------------------------------------------------ the check */
const CTL = new Set(['if', 'for', 'while', 'switch', 'else', 'do', 'case', 'default', 'struct', 'enum', 'union']);
const near = (a, b) => { if (Math.abs(a.length - b.length) > 3) return 9; let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; } return p[b.length]; };
export const OURS = /^(ui\d*_|UI\d*_|zl_ui_|ZL_UI_|zll_|ZLL_)/;

/* names of one file that it makes itself */
export function ownNames(list) {
	const o = new Set(); let dep = 0;
	list.forEach((t, k) => {
		if (t.t === 'op') dep += /^[([]$/.test(t.v) ? 1 : /^[)\]]$/.test(t.v) ? -1 : 0;
		if (t.t === 'pre') { const m = /^#\s*define\s+(\w+)/.exec(t.v); if (m) o.add(m[1]); return; }
		if (t.t !== 'id') return; const a = list[k - 1], b = list[k + 1];
		if (!dep && (a?.v === ',' || (a?.v === '*' && list[k - 2]?.v === ',')) && b && /^[=;,[]$/.test(b.v)) return o.add(t.v);      /* int a, b; */
		if (a && ((a.t === 'id' && !/^(return|else|case|goto|sizeof|in|do)$/.test(a.v)) || (a.v === '*' && list[k - 2]?.t === 'id' && !/^return$/.test(list[k - 2].v) && (k < 3 || /^[;{}(,]$|^(const|static|extern|struct)$/.test(list[k - 3].v) || list[k - 3].t === 'pre'))) && b && /^[([=;,):]$/.test(b.v)) o.add(t.v);
	});
	return o;
}
/* known: Map name -> { args, kind, sig }; more: names of the user's other files.
 * Returns [{ line, col, end, severity: 'error' | 'warning' | 'info', message, fix? }], line and col from 1. */
export function checkC(text, known, more = new Set(), file = '') {
	const { list, bad } = tokens(text), P = [], lines = [0]; for (let i = 0; i < text.length; i++) if (text[i] === '\n') lines.push(i + 1);
	const put = (i, n, severity, message, fix) => { let a = 0, b = lines.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (lines[m] <= i) a = m; else b = m - 1; } P.push({ line: a + 1, col: i - lines[a] + 1, end: i - lines[a] + 1 + n, severity, message, ...(fix ? { fix } : {}) }); };
	for (const b of bad) put(b.i, b.n, 'error', b.message);
	const own = ownNames(list), T = list.filter((t) => t.t !== 'pre'), st = [], pair = { ')': '(', ']': '[', '}': '{' };
	/* a file with #if ... #else may hold one bracket twice: then only the names are looked at */
	const twice = list.some((t) => t.t === 'pre' && /^#\s*(else|elif)\b/.test(t.v));
	let first = null, ok = true, call = false;     /* call: the last ( ) came after a name, so a { after it is a body */
	for (let k = 0; k < T.length && !twice; k++) {
		const t = T[k], a = T[k - 1];
		if (t.t === 'op' && /^[([{]$/.test(t.v)) { const top = st.at(-1); st.push({ ...t, call: a?.t === 'id' && a.v !== 'return', body: t.v === '{' && (!st.length ? a?.v === ')' && call : top.body && (!a || (a.v === ')' && call) || /^[{};:]$/.test(a.v) || a.v === 'else' || a.v === 'do')), first }); if (t.v === '{') first = null; continue; }
		if (t.t === 'op' && pair[t.v]) {
			const top = st.pop(); if (!top) { put(t.i, 1, 'error', `This ${t.v} closes nothing.`); ok = false; break; }
			if (top.v !== pair[t.v]) { put(top.i, 1, 'error', `This ${top.v} is not closed before the ${t.v} in line ${t.line + 1}.`); ok = false; break; }
			if (t.v === ')') call = top.call;
			if (t.v === '}') { if (top.body && first && a && !/^[;{}:]$/.test(a.v)) put(a.i + a.v.length - 1, 1, 'error', 'A ; is missing here.', ';'); first = null; continue; }
		} else if (t.v === ';' && !(st.at(-1)?.v === '(')) { first = null; continue; }
		else if (t.v === ':' && first && /^(case|default)$/.test(first.v)) { first = null; continue; }
		const top = st.at(-1);
		if (first === null) { first = t; continue; }
		/* a statement goes on in the next line though it looks finished */
		if (top?.body && a && t.line > a.line && !CTL.has(first.v) && !(t.t === 'op') && (a.t !== 'op' || /^[)\]]$/.test(a.v) || a.v === '++' || a.v === '--') && !(a.t === 'str' && t.t === 'str') && !/^[A-Z][A-Z0-9_]*$/.test(first.v)) { put(a.i + a.v.length - 1, 1, 'error', 'A ; is missing here.', ';'); first = t; }
	}
	if (ok && st.length && !twice) { const t = st.at(-1); put(t.i, 1, 'error', `This ${t.v} is never closed.`); }
	/* names */
	const names = [...known.keys()], used = new Set();
	list.forEach((t, k) => {
		if (t.t !== 'id' || !OURS.test(t.v)) return; const a = list[k - 1];
		if (a && (a.v === '.' || a.v === '->')) return;
		const h = known.get(t.v), def = own.has(t.v) || more.has(t.v);
		if (!h && /^ui\d*_on_/.test(t.v) && own.has(t.v) && a?.t === 'id') { if (!used.has(t.v)) put(t.i, t.v.length, 'warning', `Studio never calls ${t.v}: there is no widget "${t.v.replace(/^ui\d*_on_/, '')}" with events in the design.`); used.add(t.v); return; }
		if (!h && !def) { let best = '', d = 4; for (const n of names) { const e = near(t.v, n); if (e < d) { d = e; best = n; } } put(t.i, t.v.length, 'error', `${t.v} is not in ${/^ui|^UI/.test(t.v) ? 'your design' : 'zerolag-ui'}.${best ? ` Did you mean ${best}?` : ''}`, best || undefined); return; }
		if (h?.kind === 'function' && h.args !== undefined && list[k + 1]?.v === '(' && !(a && (a.t === 'id' && !/^(return|else|case|do)$/.test(a.v)))) {
			let dep = 0, n = 0, any = false, e = k + 1; for (; e < list.length; e++) { const v = list[e].v; if (/^[([{]$/.test(v) && list[e].t === 'op') { if (dep++) any = true; } else if (/^[)\]}]$/.test(v) && list[e].t === 'op') { if (!--dep) break; } else { any = true; if (v === ',' && dep === 1) n++; } }
			if (!dep) { const got = any ? n + 1 : 0, want = Math.abs(h.args) - (h.args < 0 ? 1 : 0); if (h.args < 0 ? got < want : got !== want) put(t.i, t.v.length, 'error', `${t.v} takes ${want}${h.args < 0 ? ' or more' : ''} value${want === 1 ? '' : 's'}, here ${got === 1 ? 'is' : 'are'} ${got}. ${h.sig}`); }
		}
	});
	return P.sort((x, y) => x.line - y.line || x.col - y.col);
}

/* the functions of the file that Studio writes: Map name -> text */
export function functionsOf(text) {
	const m = new Map(); for (const x of text.matchAll(/^void (ui\d*_\w+)\([^)]*\)\n\{\n[\s\S]*?^\}\n/gm)) m.set(x[1], x[0]);
	return m;
}
export const missingFunctions = (text, skeleton) => { const own = ownNames(tokens(text).list); return [...functionsOf(skeleton)].filter(([k]) => !own.has(k)); };
/* everything the user's C files can use: the library, and the header of the design */
export function knownNames(api, headers) { const m = new Map(); for (const x of [...api, ...headers.flatMap((h) => parseHeader(h))]) m.set(x.name, x); return m; }
export function checkFiles(files, known) {
	const L = Object.entries(files).filter(([n]) => isC(n)), own = new Map(L.map(([n, s]) => [n, ownNames(tokens(s).list)]));
	return L.flatMap(([n, s]) => checkC(s, known, new Set(L.filter(([q]) => q !== n).flatMap(([q]) => [...own.get(q)])), n).map((p) => ({ file: n, ...p })));
}
