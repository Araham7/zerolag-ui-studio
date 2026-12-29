/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Commands of the code editor: the user's own files, zerolag-ui's functions, the check, extensions. */
import { generate } from '../gen/generate.js';
import { CODE_NAME, CODE_MAX, isC, codeFiles, codeProblems, setCode, codeCommand, knownNames, checkFiles, missingFunctions, functionsOf } from '../core/code.js';
import { readExtension, extensionAdds, newExtension, TEMPLATES, PERMISSIONS, EXT_MAX } from '../core/ext.js';

const obj = (props, required = []) => ({ type: 'object', properties: props, required, additionalProperties: false });

let API = null;
/* names of zerolag-ui (editor/data/api.json, made by tools/make-api-data.mjs) */
export async function libraryNames(lite) {
	if (!API) {
		const url = new URL('../../data/api.json', import.meta.url);
		if (url.protocol === 'file:') { const { readFile } = await import('node:fs/promises'); API = JSON.parse(await readFile(url, 'utf8')); } else API = await (await fetch(url)).json();
		const kind = { f: 'function', c: 'constant', t: 'type', v: 'variable' };
		for (const k of ['full', 'lite']) API[k] = API[k].map(([name, t, sig, doc, args]) => ({ name, kind: kind[t], sig, ...(doc ? { doc } : {}), ...(args === null ? {} : { args }) }));
	}
	return API[lite ? 'lite' : 'full'];
}
/* all about the code of a design: { files, skeleton, headers, known }; an error of the generator is given on */
export async function codeState(root, reg) {
	const { code, ...bare } = root, g = generate(bare, reg, 'c').files, headers = Object.entries(g).filter(([n]) => n.endsWith('.h')).map(([, t]) => t);
	return { made: g, skeleton: g['ui_user.c'], files: { 'ui_user.c': g['ui_user.c'], ...codeFiles(root) }, known: knownNames(await libraryNames(reg.toolkits.get(root.toolkit)?.mono), headers) };
}

export function codeCommands({ fail }) {
	const state = async (c) => { try { return await codeState(c.model.root, c.reg); } catch (e) { fail(e.message); } };
	const have = (s, f) => { if (s.files[f] === undefined) fail(`There is no file "${f}". Files: ${Object.keys(s.files).join(', ')}.`); return s.files[f]; };
	const problems = (s) => { const L = checkFiles(s.files, s.known); return L.length > 60 ? [...L.slice(0, 60), { message: `and ${L.length - 60} more` }] : L; };
	const put = (c, root, name, text, sk, label) => {
		const cmd = setCode(root, name, text, sk, label), was = root.code; cmd.do(); const bad = codeProblems(root); cmd.undo(); if (bad.length) { if (was === undefined) delete root.code; fail(bad.join(' ')); }
		c.cmds.run(cmd);
	};
	return {
		listCode: {
			description: 'The user\'s own code files of the design: ui_user.c (what happens when a button is pressed, a slider moves...) and any others (sensor.c, sensor.h...). They are saved with the design and go into every export; .c files are compiled with it. Also: which functions Studio would call that are not in the code yet, and the problems that checkCode finds.',
			input: obj({}), async run(c) {
				const s = await state(c), mine = codeFiles(c.model.root);
				return { files: Object.entries(s.files).map(([name, t]) => ({ name, lines: t.split('\n').length, letters: t.length, changed: mine[name] !== undefined })), functionsToAdd: missingFunctions(s.files['ui_user.c'], s.skeleton).map(([n]) => n), problems: problems(s) };
			},
		},
		readCode: {
			description: 'The text of one code file (listCode shows them; also ui_gen.h and ui_gen.c, which Studio makes and nobody edits). from, to: only these lines, from 1.',
			input: obj({ file: { type: 'string' }, from: { type: 'integer', minimum: 1 }, to: { type: 'integer', minimum: 1 } }, ['file']),
			async run(c, a) { const s = await state(c), t = s.files[a.file] ?? s.made[a.file] ?? have(s, a.file), L = t.split('\n'); return { file: a.file, lines: L.length, text: a.from || a.to ? L.slice((a.from || 1) - 1, a.to).join('\n') : t }; },
		},
		writeCode: {
			description: `Write code. Give text (the whole file; makes it when it is new), or edits: [{ find, put }] (find must be there exactly once), or functions: ["ui_on_start"] to add the empty functions that Studio calls. Names: letters, digits, _ and -, ending in .c .h .cpp .hpp .txt .md .json .csv .ini .py; ui_gen.* is Studio's. Returns what checkCode finds. Undo works.`,
			input: obj({ file: { type: 'string' }, text: { type: 'string' }, edits: { type: 'array', items: obj({ find: { type: 'string', minLength: 1 }, put: { type: 'string' } }, ['find', 'put']) }, functions: { type: 'array', items: { type: 'string' } } }, ['file']),
			async run(c, a) {
				if ([a.text, a.edits, a.functions].filter((x) => x !== undefined).length !== 1) fail('Give one of text, edits or functions.');
				if (!CODE_NAME.test(a.file)) fail(`"${a.file}" can not be the name of your file. ${/^ui\d*_gen/.test(a.file) ? 'Studio writes it new each time: put your code in ui_user.c.' : 'For example sensor.c or sensor.h.'}`);
				const s = await state(c); let t = a.text;
				if (a.edits) { t = have(s, a.file); a.edits.forEach((e, i) => { const n = t.split(e.find).length - 1; if (n !== 1) fail(`edits[${i}]: find is in the file ${n} times; it must be there once.`); t = t.replace(e.find, () => e.put); }); }
				if (a.functions) { t = have(s, a.file); const all = functionsOf(s.skeleton), miss = new Map(missingFunctions(t, s.skeleton)); for (const f of a.functions) { if (!all.has(f)) fail(`Studio does not call ${f}. It calls: ${[...all.keys()].join(', ')}.`); if (!miss.has(f)) fail(`${f} is in ${a.file} already.`); t = t.replace(/\n*$/, '\n\n') + miss.get(f); } }
				put(c, c.model.root, a.file, t, s.skeleton);
				return { file: a.file, lines: t.split('\n').length, problems: problems(await state(c)) };
			},
		},
		removeCode: {
			description: 'Remove one of your code files. ui_user.c goes back to what Studio writes (empty functions).',
			input: obj({ file: { type: 'string' } }, ['file']),
			async run(c, a) { if (codeFiles(c.model.root)[a.file] === undefined) fail(`"${a.file}" is not a file of yours.`); const s = await state(c); put(c, c.model.root, a.file, undefined, s.skeleton, 'Remove ' + a.file); return { files: Object.keys((await state(c)).files) }; },
		},
		checkCode: {
			description: 'Look for mistakes in the code without a compiler: brackets, a forgotten ;, names that are not in zerolag-ui or in the design (with the right one), a wrong number of arguments, ui_on_... functions of widgets that are gone. Not a compiler: types and your own names are not checked. text: check this instead of the saved files.',
			input: obj({ text: { type: 'string' } }), async run(c, a) { const s = await state(c); if (a.text !== undefined) s.files = { 'text.c': a.text }; const p = problems(s); return { ok: !p.some((x) => x.severity === 'error'), problems: p }; },
		},
		findApi: {
			description: 'Find functions, types and constants of zerolag-ui by words, for example "chart push" or "timer". Returns each with how to call it and what it does, and names of the design (ui_...).',
			input: obj({ query: { type: 'string', minLength: 1 }, limit: { type: 'integer', minimum: 1, maximum: 100 } }, ['query']),
			async run(c, a) {
				const s = await state(c), W = a.query.toLowerCase().split(/[\s_]+/).filter(Boolean);
				const L = [...s.known.values()].map((x) => { const n = x.name.toLowerCase(), d = (x.sig + ' ' + (x.doc || '')).toLowerCase(); let q = 0; for (const w of W) { if (n.split('_').includes(w)) q += 5; else if (n.includes(w)) q += 3; else if (d.includes(w)) q += 1; else return null; } return [q - n.length / 100 + (x.kind === 'function' ? 1 : 0), x]; }).filter(Boolean).sort((x, y) => y[0] - x[0]);
				return { found: L.length, names: L.slice(0, a.limit || 25).map(([, x]) => ({ name: x.name, kind: x.kind, use: x.sig, ...(x.doc ? { about: x.doc } : {}) })) };
			},
		},
		listExtensions: {
			description: 'Extensions of the code editor that are kept with this design. Each has package.json (the same "contributes" words as VS Code: themes, snippets, languages, grammars, commands, keybindings) and, for commands, panels, checks and completion, extension.js. The user must allow a program in Studio before it runs.',
			input: obj({}), run: (c) => ({ extensions: (c.model.root.code?.extensions || []).map(({ files }) => { const x = readExtension(files); return { id: x.id, name: x.name, version: x.version, about: x.about, adds: extensionAdds(x), permissions: x.permissions, files: Object.keys(files), ...(x.notes.length ? { notes: x.notes } : {}) }; }) }),
		},
		addExtension: {
			description: `Make or change an extension of the code editor and keep it with the design. Give files: { "package.json": "...", "extension.js": "..." } (texts), or kind (${Object.entries(TEMPLATES).map(([k, [n]]) => `${k}: ${n.toLowerCase()}`).join(', ')}) and name for a working example to start from (it returns the files). The same id replaces the old one. extensionGuide explains what a program can do. Studio asks the user before a program runs.`,
			input: obj({ files: { type: 'object', additionalProperties: { type: 'string' } }, kind: { type: 'string', enum: Object.keys(TEMPLATES) }, name: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]*$' } }),
			run(c, a) {
				if (!a.files === !a.kind) fail('Give files, or kind and name.'); if (a.kind && !a.name) fail('Give a name, for example my-theme.');
				let x, files = a.files || newExtension(a.kind, a.name); try { x = readExtension(files); } catch (e) { fail(`The extension is not right: ${e.message}.`); }
				if (JSON.stringify(files).length > EXT_MAX) fail('The extension is bigger than 4 MB.');
				if (x.main) for (const [n, t] of Object.entries(files)) if (/\.js$/.test(n)) { try { new Function('require', 'module', 'exports', t); } catch (e) { if (e instanceof SyntaxError) fail(`${n}: ${e.message}. (Programs are plain scripts: use require("./other.js") and module.exports, not import / export.)`); } }
				const root = c.model.root, L = (root.code?.extensions || []).filter((e) => readExtension(e.files).id !== x.id);
				c.cmds.run(codeCommand(root, root.code, { ...(root.code || {}), extensions: [...L, { files }] }, 'Extension ' + x.name));
				return { id: x.id, name: x.name, adds: extensionAdds(x), permissions: x.permissions, ...(x.notes.length ? { notes: x.notes } : {}), ...(a.kind ? { files } : {}), ...(x.main ? { next: 'In Studio the user opens Code > Extensions and allows it.' } : {}) };
			},
		},
		removeExtension: {
			description: 'Remove an extension from the design.', input: obj({ id: { type: 'string' } }, ['id']),
			run(c, a) { const root = c.model.root, L = root.code?.extensions || [], n = L.filter((e) => readExtension(e.files).id !== a.id); if (n.length === L.length) fail(`There is no extension "${a.id}" in this design.`); c.cmds.run(codeCommand(root, root.code, { ...root.code, extensions: n }, 'Remove extension')); return { extensions: n.map((e) => readExtension(e.files).id) }; },
		},
		extensionGuide: { description: 'How to write an extension of the code editor: package.json, permissions, everything that the object studio can do, with an example.', input: obj({}), run: () => ({ guide: GUIDE }) },
	};
}

export const GUIDE = `An extension is a folder of texts.

package.json: name, displayName, version, description, engines: { "zerolag-ui-studio": "1" }, main: "extension.js" (only with a program), permissions, contributes.
contributes, as in VS Code: themes [{ label, uiTheme: "vs-dark" or "vs", path }], snippets [{ language, path }], languages [{ id, aliases, extensions, configuration }], grammars [{ language, scopeName, path }] (TextMate, .json), commands [{ command, title, menu: "studio" to show it in Studio's menu too }], keybindings [{ command, key: "ctrl+alt+h" }].
permissions: ${Object.entries(PERMISSIONS).map(([k, t]) => `"${k}" (${t})`).join(', ')}. The user sees them before the program runs.

extension.js is a plain script that runs in a closed worker: no page, no document. require("./other.js") works. It has the object studio; every call gives a promise:
studio.commands.register(id, fn), studio.commands.run(id, ...values)
studio.editor.text(), setText(text), selection() -> { text, from: { line, col }, to }, insert(text) (in place of the selection), file() -> { name, language, readOnly }, open(name, line), onChange(fn), onSave(fn), onOpen(fn)
studio.languages.completion(language, ({ text, line, col, word }) => [{ label, insert, detail, info, kind }]), hover(language, ({ word, text, line, col }) => "text"), diagnostics(language, ({ name, text }) => [{ line, col, end, message, severity: "error" | "warning" | "info" }]), formatter(language, ({ text }) => newText). language: "c", "json", ... or "*". Lines and columns count from 1.
studio.files.list(), read(name), write(name, text)                    needs "files"
studio.design.run(command, arguments), onChange(fn)                   every command of the Command API (docs/api.md); those about code need "files", the others need "design.read", or "design.write" to change something
studio.ui.message(text, isError), input({ title, value }), pick([items], title), confirm(text), status(text, command), button({ text, command })
const panel = await studio.ui.panel({ title, html }); panel.post(data), panel.onMessage(fn), panel.setHtml(html), panel.close(). In its html: studio.post(data) and studio.onmessage = (data) => {}
studio.storage.get(key), set(key, value)                              kept in this browser
fetch("https://...")                                                  needs "network"
console.log shows in Output.

Example:
${TEMPLATES.command[2]('my-command')['extension.js']}`;
