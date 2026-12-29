/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Extensions of the code editor, without a page. An extension is a folder:
 *   package.json   name, version, what it adds ("contributes", the same words as in VS Code), permissions
 *   extension.js   its program, when it has one (runs in a closed box: ide/host.js)
 * Themes, snippets, languages and grammars of a VS Code extension (.vsix) work as they are; its program does not. */

/* JSON with comments and commas at the end, as VS Code allows */
export function parseJsonc(s) {
	let o = '', i = 0; s = s.replace(/^\uFEFF/, '');
	while (i < s.length) {
		if (s[i] === '"') { let e = i + 1; while (e < s.length && s[e] !== '"') e += s[e] === '\\' ? 2 : 1; o += s.slice(i, ++e); i = e; }
		else if (s[i] === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; }
		else if (s[i] === '/' && s[i + 1] === '*') { const e = s.indexOf('*/', i + 2); i = e < 0 ? s.length : e + 2; }
		else if (s[i] === ',' && /^(\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*[\]}]/.test(s.slice(i + 1, i + 400))) i++;
		else o += s[i++];
	}
	return JSON.parse(o);
}

export const PERMISSIONS = {
	'design.read': 'read your design', 'design.write': 'change your design', files: 'read and change your code files', network: 'use the internet',
};
export const EXT_MAX = 4e6;
const TEXT = /\.(json|jsonc|code-snippets|js|cjs|mjs|md|txt|html|css|svg|tmlanguage|plist|xml|c|h|py|csv)$|(^|\/)(license|readme|notice|changelog)[^/]*$/i;
const join = (dir, p) => { const o = dir.split('/').filter(Boolean); for (const x of String(p).split('/')) { if (x === '..') o.pop(); else if (x && x !== '.') o.push(x); } return o.join('/'); };
const list = (v) => (Array.isArray(v) ? v : v ? [v] : []);
const str = (v, max = 200) => String(v ?? '').slice(0, max);

/* { path: bytes } of a .zip or .vsix -> { path: text }; only the texts, without the folder around them */
export function extensionFiles(entries) {
	const names = Object.keys(entries).filter((n) => !n.endsWith('/') && !n.startsWith('__MACOSX/')), at = names.filter((n) => /(^|\/)package\.json$/.test(n)).sort((a, b) => a.split('/').length - b.split('/').length)[0];
	if (!at) throw new Error('there is no package.json in it');
	const top = at.slice(0, -'package.json'.length), out = {}; let size = 0;
	for (const n of names) if (n.startsWith(top) && TEXT.test(n) && !/node_modules\//.test(n)) {
		const v = entries[n], s = typeof v === 'string' ? v : new TextDecoder().decode(v);
		if (n !== at && (size + s.length > EXT_MAX)) continue; size += s.length; out[n.slice(top.length)] = s;
	}
	return out;
}

/* files -> what Studio needs to know, or an Error that says what is wrong */
export function readExtension(files) {
	if (typeof files?.['package.json'] !== 'string') throw new Error('there is no package.json in it');
	let p; try { p = parseJsonc(files['package.json']); } catch (e) { throw new Error('package.json is not right JSON: ' + e.message); }
	if (!/^[a-z0-9][\w-]{0,60}$/i.test(p.name || '')) throw new Error('package.json needs a name (letters, digits, - and _)');
	const nls = files['package.nls.json'] ? (() => { try { return parseJsonc(files['package.nls.json']); } catch { return {}; } })() : {}, T = (v, m) => { const k = /^%(.+)%$/.exec(v || ''); const x = k ? nls[k[1]] : v; return str(typeof x === 'object' ? x?.message : x, m); };
	const c = p.contributes || {}, notes = [], file = (x, what) => { const f = join('', x || ''); if (files[f] === undefined) { notes.push(`${what}: ${f || '(no path)'} is not in the extension.`); return null; } return f; };
	const studio = !!(p.engines?.['zerolag-ui-studio'] || !p.engines?.vscode), main = studio ? p.main && file(p.main, 'main') : null;
	if (!studio && (p.main || p.browser)) notes.push('This is a VS Code extension. Its themes, snippets and languages work here, its program does not.');
	const perms = list(p.permissions).filter((x) => { if (PERMISSIONS[x]) return true; notes.push(`permissions: "${x}" is not one of ${Object.keys(PERMISSIONS).join(', ')}.`); return false; });
	const cmd = (x) => ({ id: str(x.command || x.id), title: T(x.category ? `${T(x.category)}: ${T(x.title)}` : x.title, 80) || str(x.command), menu: x.menu === true || x.menu === 'studio' });
	return {
		id: (p.publisher ? str(p.publisher, 60) + '.' : '') + p.name, name: T(p.displayName, 80) || p.name, version: str(p.version || '0.0.0', 30), by: str(typeof p.author === 'object' ? p.author?.name : p.author || p.publisher, 60), about: T(p.description, 300), license: str(p.license, 60),
		vscode: !studio, main, permissions: main ? perms : [], notes,
		themes: list(c.themes).map((t) => ({ label: T(t.label, 80) || str(t.id) || p.name, dark: !/^(vs|hc-light)$/.test(t.uiTheme || 'vs-dark'), path: file(t.path, 'theme') })).filter((t) => t.path),
		snippets: list(c.snippets).map((s) => ({ language: str(s.language, 40), path: file(s.path, 'snippets') })).filter((s) => s.path),
		languages: list(c.languages).map((l) => ({ id: str(l.id, 40), name: T(list(l.aliases)[0], 60) || str(l.id), ext: list(l.extensions).map((e) => str(e, 30).toLowerCase()), files: list(l.filenames).map((e) => str(e, 60)), config: l.configuration && files[join('', l.configuration)] !== undefined ? join('', l.configuration) : null })).filter((l) => l.id),
		grammars: list(c.grammars).map((g) => ({ language: str(g.language, 40), scope: str(g.scopeName, 80), path: file(g.path, 'grammar') })).filter((g) => g.path && g.scope),
		commands: main ? list(c.commands).map(cmd).filter((x) => x.id) : [],
		keys: main ? list(c.keybindings).map((k) => ({ command: str(k.command), key: str(k.key, 40).toLowerCase() })).filter((k) => k.command && k.key) : [],
	};
}
/* what it adds, in words */
export const extensionAdds = (x) => [[x.themes, 'theme'], [x.snippets, 'snippet file'], [x.languages, 'language'], [x.commands, 'command']].filter(([l]) => l.length).map(([l, n]) => `${l.length} ${n}${l.length > 1 ? 's' : ''}`).concat(x.main ? ['a program'] : []);

/* ------------------------------------------------ themes */
/* { colors, rules: [{ scopes: [[...]], fg, style }] } */
export function readTheme(files, path, depth = 0) {
	const t = parseJsonc(files[path]), dir = path.split('/').slice(0, -1).join('/'), inc = t.include && depth < 5 && files[join(dir, t.include)] !== undefined ? readTheme(files, join(dir, t.include), depth + 1) : { colors: {}, rules: [] };
	const rules = list(typeof t.tokenColors === 'string' ? [] : t.tokenColors).filter((r) => r?.settings).map((r) => ({ scopes: list(typeof r.scope === 'string' ? r.scope.split(',') : r.scope).map((s) => String(s).trim()).filter(Boolean).map((s) => s.split(/\s+/).filter((x) => x !== '>')), fg: colour(r.settings.foreground), style: r.settings.fontStyle }));
	return { colors: { ...inc.colors, ...Object.fromEntries(Object.entries(t.colors || {}).map(([k, v]) => [k, colour(v)]).filter(([, v]) => v)) }, rules: [...inc.rules, ...rules] };
}
const colour = (c) => (typeof c === 'string' && /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c.trim()) ? c.trim() : undefined);
/* how a theme writes a piece of text; scopes from the outside in. The most exact rule wins, as in TextMate */
export function themeStyle(theme, scopes) {
	let fg, style, bf = -1, bs = -1;
	for (const r of theme.rules) for (const sel of r.scopes.length ? r.scopes : [[]]) {
		const n = match(sel, scopes); if (n < 0) continue;
		if (r.fg && n >= bf) { fg = r.fg; bf = n; } if (r.style !== undefined && n >= bs) { style = r.style; bs = n; }
	}
	return { fg: fg || theme.colors['editor.foreground'], bold: /bold/.test(style || ''), italic: /italic/.test(style || ''), underline: /underline/.test(style || ''), strike: /strikethrough/.test(style || '') };
}
function match(sel, scopes) {
	if (!sel.length) return 0; const hit = (a, s) => s === a || s.startsWith(a + '.');
	let i = scopes.length - 1; const last = sel.at(-1); while (i >= 0 && !hit(last, scopes[i])) i--; if (i < 0) return -1;
	let n = (i + 1) * 1000 + last.split('.').length * 10, k = sel.length - 2; for (let j = i - 1; j >= 0 && k >= 0; j--) if (hit(sel[k], scopes[j])) { n += sel[k].split('.').length; k--; }
	return k >= 0 ? -1 : n;
}

/* ------------------------------------------------ snippets */
/* [{ prefix, name, about, body }], body in CodeMirror's words; vars: $TM_FILENAME and others */
export function readSnippets(text, language = '') {
	const o = parseJsonc(text), out = [];
	for (const [name, s] of Object.entries(o)) {
		if (!s || s.body === undefined) continue; if (language === '' && s.scope === undefined) continue;
		for (const p of list(s.prefix)) out.push({ prefix: str(p, 80), name, about: list(s.description).join(' ').slice(0, 300), body: list(s.body).join('\n'), scope: s.scope ? String(s.scope).split(',').map((x) => x.trim()) : null });
	}
	return out;
}
export function snippetBody(body, vars = {}) {
	let i = 0;
	const lit = (s) => s.replace(/([\\{}])/g, (m) => (m === '\\' ? '\\\\' : '\\' + m)).replace(/\\\\/g, '\\');
	const one = (stop) => {
		let o = '';
		while (i < body.length && !(stop && body[i] === stop)) {
			if (body[i] === '\\' && i + 1 < body.length && /[$}\\,|]/.test(body[i + 1])) { o += lit(body[i + 1]); i += 2; continue; }
			if (body[i] !== '$') { o += lit(body[i++]); continue; }
			let m = /\$(\d+|[A-Z_]+)/y; m.lastIndex = i; m = m.exec(body);
			if (m) { i += m[0].length; o += /\d/.test(m[1]) ? field(+m[1], '') : lit(vars[m[1]] ?? ''); continue; }
			m = /\$\{(\d+|[A-Z_]+)([:|}\/])/y; m.lastIndex = i; m = m.exec(body); if (!m) { o += '$'; i++; continue; }
			i += m[0].length; const num = /\d/.test(m[1]);
			if (m[2] === '}') o += num ? field(+m[1], '') : lit(vars[m[1]] ?? '');
			else if (m[2] === '|') { const e = body.indexOf('|}', i), a = body.slice(i, e < 0 ? body.length : e).split(',')[0]; i = e < 0 ? body.length : e + 2; o += field(+m[1], a); }
			else if (m[2] === '/') { let d = 1; while (i < body.length && d) { if (body[i] === '{') d++; if (body[i] === '}') d--; i++; } o += num ? field(+m[1], '') : lit(vars[m[1]] ?? ''); }
			else { const inner = one('}'); i++; o += num ? field(+m[1], inner.replace(/\$\{\d*:?([^}]*)\}/g, '$1')) : vars[m[1]] !== undefined ? lit(vars[m[1]]) : inner; }
		}
		return o;
	};
	const had = {};
	const field = (n, d) => (d ? (had[n || 99] ??= d.replace(/[{}]/g, '')) : 0, `\${${n || 99}${d ? ':' + d.replace(/[{}]/g, '') : ''}}`);
	/* a second $1 starts with the same word */
	return one('').replace(/\$\{(\d+)\}/g, (m, n) => (had[n] ? `\${${n}:${had[n]}}` : m));
}

/* ------------------------------------------------ to start with your own */
const pkg = (name, about, more) => JSON.stringify({ name, displayName: about, version: '0.1.0', description: about, engines: { 'zerolag-ui-studio': '1' }, ...more }, null, 2) + '\n';
export const TEMPLATES = {
	command: ['A command', 'Changes the text or the design when you choose it', (n) => ({
		'package.json': pkg(n, 'My command', { main: 'extension.js', permissions: ['design.read'], contributes: { commands: [{ command: n + '.hello', title: 'Write all widget names', menu: 'studio' }], keybindings: [{ command: n + '.hello', key: 'ctrl+alt+h' }] } }),
		'extension.js': `/* runs when the extension starts */\nstudio.commands.register('${n}.hello', async () => {\n\tawait studio.editor.open('ui_user.c');\n\tconst d = await studio.design.run('getDesign');\n\tconst names = d.screens.flatMap((s) => s.widgets.map((w) => w.id));\n\tawait studio.editor.insert('/* widgets: ' + names.join(', ') + ' */\\n');\n\tstudio.ui.message(names.length + ' names written');\n});\n` })],
	theme: ['A colour theme', 'Colours for the whole code editor', (n) => ({
		'package.json': pkg(n, 'My theme', { contributes: { themes: [{ label: 'My theme', uiTheme: 'vs-dark', path: 'theme.json' }] } }),
		'theme.json': JSON.stringify({ colors: { 'editor.background': '#10201c', 'editor.foreground': '#d7ece4', 'editorLineNumber.foreground': '#4f7a6c', 'editor.selectionBackground': '#24584a', 'editor.lineHighlightBackground': '#162b26', 'editorCursor.foreground': '#ffd166', 'sideBar.background': '#0c1916', 'tab.activeBackground': '#10201c', 'statusBar.background': '#1c6b56', 'statusBar.foreground': '#ffffff' },
			tokenColors: [{ scope: ['comment'], settings: { foreground: '#6d9688', fontStyle: 'italic' } }, { scope: ['keyword', 'storage'], settings: { foreground: '#ff9e64' } }, { scope: ['string'], settings: { foreground: '#ffd166' } }, { scope: ['constant.numeric', 'constant'], settings: { foreground: '#ef8fb0' } }, { scope: ['entity.name.function', 'support.function'], settings: { foreground: '#7fd6ff' } }, { scope: ['entity.name.type', 'storage.type', 'support.type'], settings: { foreground: '#8be0b4' } }, { scope: ['meta.preprocessor', 'keyword.control.directive'], settings: { foreground: '#c8a2ff' } }] }, null, 2) + '\n' })],
	snippets: ['Snippets', 'Short words that become whole pieces of code', (n) => ({
		'package.json': pkg(n, 'My snippets', { contributes: { snippets: [{ language: 'c', path: 'snippets.json' }] } }),
		'snippets.json': JSON.stringify({ 'Timer that runs again and again': { prefix: 'ztimer', description: 'A zerolag-ui timer', body: ['static void ${1:every}(void *user)', '{', '\t(void)user;', '\t$0', '}', '/* in ui_user_init(): zl_ui_timer_add(${2:1000}, $1, NULL); */'] } }, null, 2) + '\n' })],
	panel: ['A side panel', 'Your own page beside the code', (n) => ({
		'package.json': pkg(n, 'My panel', { main: 'extension.js', permissions: ['design.read'], contributes: { commands: [{ command: n + '.open', title: 'Open my panel' }] } }),
		'extension.js': `studio.commands.register('${n}.open', async () => {\n\tconst panel = await studio.ui.panel({\n\t\ttitle: 'My panel',\n\t\thtml: \`<button id="b">How many widgets?</button><p id="p"></p>\n<script>\n\tb.onclick = () => studio.post('count');\n\tstudio.onmessage = (n) => { p.textContent = n + ' widgets'; };\n</script>\`,\n\t});\n\tpanel.onMessage(async (m) => {\n\t\tif (m !== 'count') return;\n\t\tconst d = await studio.design.run('getDesign');\n\t\tpanel.post(d.screens.reduce((a, s) => a + s.widgets.length, 0));\n\t});\n});\n` })],
	checker: ['A checker', 'Marks lines, completes words, explains names', (n) => ({
		'package.json': pkg(n, 'My checker', { main: 'extension.js' }),
		'extension.js': `/* marks every TODO */\nstudio.languages.diagnostics('*', ({ text }) => text.split('\\n').flatMap((s, i) => {\n\tconst at = s.indexOf('TODO');\n\treturn at < 0 ? [] : [{ line: i + 1, col: at + 1, end: at + 5, severity: 'info', message: 'Still to do' }];\n}));\n\n/* offers a word */\nstudio.languages.completion('c', () => [{ label: 'MY_PIN', detail: 'pin of the relay', insert: 'MY_PIN' }]);\n\n/* explains it */\nstudio.languages.hover('c', ({ word }) => (word === 'MY_PIN' ? 'The pin of the relay' : null));\n` })],
	language: ['A language', 'Colours for a new kind of file', (n) => ({
		'package.json': pkg(n, 'My language', { contributes: { languages: [{ id: 'mylang', aliases: ['My language'], extensions: ['.txt'], configuration: 'language.json' }], grammars: [{ language: 'mylang', scopeName: 'source.mylang', path: 'grammar.json' }] } }),
		'language.json': JSON.stringify({ comments: { lineComment: '#' }, brackets: [['{', '}'], ['(', ')']] }, null, 2) + '\n',
		'grammar.json': JSON.stringify({ scopeName: 'source.mylang', patterns: [{ match: '#.*$', name: 'comment.line' }, { match: '\\b(set|show|wait)\\b', name: 'keyword.control' }, { match: '\\b\\d+\\b', name: 'constant.numeric' }, { begin: '"', end: '"', name: 'string.quoted.double' }] }, null, 2) + '\n' })],
};
export const newExtension = (kind, name) => { const t = TEMPLATES[kind]; if (!t) throw new Error(`There is no kind "${kind}". Kinds: ${Object.keys(TEMPLATES).join(', ')}.`); const f = t[2](name); readExtension(f); return f; };

/* the same files give the same mark; used to remember what you allowed */
export async function extensionMark(files) {
	const s = JSON.stringify(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1))), h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
	return [...h.slice(0, 16)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
