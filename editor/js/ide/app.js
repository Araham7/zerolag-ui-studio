/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The code window: your files (they live in the design), the files Studio makes, search, problems, extensions.
 * Loaded the first time you open it. */
import { icon } from '../ui/icons.js';
import { esc } from './html.js';
import { CM, DARK, LIGHT, languageOf, grammarFor, extensionsFor, showProblems } from './edit.js';
import { ExtensionHost, panelFrame } from './host.js';
import * as store from './store.js';
import { StudioAPI } from '../api/commands.js';
import { codeState, GUIDE } from '../api/code.js';
import { studioCore } from '../ui/export.js';
import { generate } from '../gen/generate.js';
import { CODE_NAME, isC, codeFiles, codeProblems, setCode, codeCommand, checkFiles, missingFunctions } from '../core/code.js';
import { readExtension, extensionAdds, extensionFiles, extensionMark, readTheme, readSnippets, newExtension, TEMPLATES, PERMISSIONS, EXT_MAX } from '../core/ext.js';
import { zlib } from '../image/codecs.js';
import { download } from '../image/editor.js';
import { makeZip } from '../gen/zip.js';

const SETTINGS = { size: 14, tab: 4, wrap: false, theme: 'auto', side: 'files', bottom: false };
const phone = () => matchMedia('(max-width: 760px)').matches;
const allowed = () => { try { return JSON.parse(localStorage.getItem('zls.extAllowed')) || []; } catch { return []; } };
const SYMBOLS = ['{', '}', '(', ')', ';', '"', '->', '&', '*', '=', '_', '<', '>', '/', '[', ']'];
const keyName = (e) => [e.ctrlKey || e.metaKey ? 'ctrl' : '', e.altKey ? 'alt' : '', e.shiftKey ? 'shift' : '', e.key.toLowerCase()].filter(Boolean).join('+');

export class Ide {
	constructor(app) {
		this.app = app; this.api = new StudioAPI(studioCore(app)); this.tabs = []; this.at = -1; this.ext = []; this.hosts = new Map(); this.buttons = new Map(); this.notes = new Map(); this.output = []; this.extra = new Map(); this.syntax = new Map();
		try { this.set = { ...SETTINGS, ...JSON.parse(localStorage.getItem('zls.ide')) }; } catch { this.set = { ...SETTINGS }; }
		app.bus.on('design:changed', () => this.designChanged()); app.bus.on('design:loaded', () => { this.tabs = this.tabs.filter((t) => t.kind === 'ext'); this.at = this.tabs.length - 1; if (this.root) this.refresh(true); });
	}
	keepSettings() { try { localStorage.setItem('zls.ide', JSON.stringify(this.set)); } catch { /* private window */ } }

	/* ------------------------------------------------------------ window */
	async open(file, line) {
		if (!this.root) {
			this.build(); await this.loadExtensions(); await this.refresh(); if (!this.root) return;
			for (const x of this.active()) this.run(x); const ask = this.ext.filter((x) => !x.ok && !x.error); if (ask.length) this.app.toast(`This design brings a program: ${ask.map((x) => x.x.name).join(', ')}. Look at Extensions to allow it.`);
		}
		if (file) await this.openFile(file, line); else if (this.at < 0) await this.openFile('ui_user.c'); else this.showTab(this.at);
	}
	build() {
		const r = this.root = document.createElement('div'); r.className = 'ide'; r.setAttribute('role', 'dialog'); r.setAttribute('aria-label', 'Code');
		const b = (a, ic, t, l = '') => `<button class="ib" type="button" data-a="${a}" title="${t}" aria-label="${t}">${icon(ic)}${l ? `<span>${l}</span>` : ''}</button>`;
		r.innerHTML = `<header class="ide-top">${b('close', 'close', 'Close')}<b>Code</b><span class="grow"></span><span class="ide-ext-btns"></span>${b('undo', 'undo', 'Undo (Ctrl Z)')}${b('redo', 'redo', 'Redo (Ctrl Y)')}${b('add', 'plus', 'Add the function of a widget', 'Widget function')}${b('palette', 'more', 'All commands (Ctrl Shift P, or F1)')}</header>
			<nav class="ide-act" aria-label="Parts">${[['files', 'files', 'Files'], ['search', 'search', 'Search in all files (Ctrl Shift F)'], ['ext', 'ext', 'Extensions (Ctrl Shift X)']].map(([k, i, t]) => `<button type="button" data-side="${k}" title="${t}" aria-label="${t}">${icon(i)}</button>`).join('')}</nav>
			<aside class="ide-side"></aside><div class="ide-main"><div class="ide-tabs" role="tablist"></div><div class="ide-bar" hidden></div><div class="ide-edit"></div><div class="ide-keys" aria-label="Signs">${[['Tab', '\t'], ...SYMBOLS.map((s) => [s, s])].map(([l, s]) => `<button type="button" data-k="${esc(s)}">${esc(l)}</button>`).join('')}</div><section class="ide-low" hidden><div class="ide-low-h"><button type="button" data-low="problems">Problems</button><button type="button" data-low="output">Output</button><span class="grow"></span>${b('low', 'down', 'Close')}</div><div class="ide-low-b"></div></section></div>
			<footer class="ide-foot"><button type="button" data-a="problems" class="f-prob"></button><span class="f-ext"></span><span class="grow"></span><button type="button" data-a="goto" class="f-pos"></button><button type="button" data-a="theme" class="f-theme"></button><span class="f-lang"></span><span class="f-save"></span></footer>`;
		document.body.append(r); this.$ = (q) => r.querySelector(q);
		const act = { close: () => this.close(), undo: () => this.view && CM.undo(this.view), redo: () => this.view && CM.redo(this.view), add: () => this.addFunction(), palette: () => this.palette(), low: () => this.low(null), problems: () => this.low(this.set.bottom === 'problems' ? null : 'problems'), goto: () => this.view && CM.gotoLine(this.view), theme: () => this.pickTheme() };
		r.addEventListener('click', (e) => {
			const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
			if (d.a) act[d.a]?.(); else if (d.side) this.side(this.set.side === d.side ? null : d.side); else if (d.low) this.low(d.low);
			else if (d.k !== undefined && this.view) { const v = this.view; if (!v.state.readOnly) { const s = v.state.selection.main; v.dispatch({ changes: { from: s.from, to: s.to, insert: d.k }, selection: { anchor: s.from + d.k.length }, userEvent: 'input.type', scrollIntoView: true }); } v.focus(); }
		});
		this.$('.ide-keys').addEventListener('pointerdown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
		this.onkey = (e) => this.key(e); addEventListener('keydown', this.onkey, true);
		if (phone()) this.set.side = null; this.side(this.set.side); this.low(this.set.bottom || null); this.look();
		this.themeWatch = new MutationObserver(() => this.set.theme === 'auto' && this.restyle()); this.themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
	}
	close() {
		if (!this.root) return; this.flush(); this.rememberState(); removeEventListener('keydown', this.onkey, true); this.themeWatch.disconnect(); this.pal?.remove(); this.pal = null;
		for (const t of this.tabs) if (t.kind === 'panel') t.frame.gone(); this.tabs = this.tabs.filter((t) => t.kind !== 'panel'); this.at = Math.min(this.at, this.tabs.length - 1);
		this.view?.destroy(); this.view = null; this.root.remove(); this.root = null; for (const h of [...this.hosts.values()]) if (![...h.x.commands].some((c) => c.menu)) h.stop();
	}
	key(e) {
		if (!this.root || document.getElementById('dlg').open) return; const k = keyName(e);
		if (this.pal) { return; }
		const f = { 'ctrl+shift+p': () => this.palette(), f1: () => this.palette(), 'ctrl+p': () => this.palette('file'), 'ctrl+shift+f': () => this.side('search'), 'ctrl+shift+x': () => this.side('ext'), 'ctrl+shift+e': () => this.side('files'), 'ctrl+s': () => this.save(), 'ctrl+shift+m': () => this.low('problems'), 'ctrl+b': () => this.side(this.set.side ? null : 'files'), 'alt+w': () => this.closeTab(this.at), 'shift+alt+f': () => this.format(), 'alt+shift+f': () => this.format(), 'ctrl+alt+n': () => this.newFile() }[k];
		if (f) { e.preventDefault(); e.stopPropagation(); f(); return; }
		for (const x of this.active()) for (const q of x.x.keys) if (q.key.replace(/cmd|meta/, 'ctrl') === k) { e.preventDefault(); e.stopPropagation(); return this.command(q.command); }
		if (!this.root.contains(e.target) && !/^(input|textarea|select)$/i.test(e.target.tagName)) e.stopPropagation();
	}

	/* ------------------------------------------------------------ files */
	/* what is in the design now; force: the design was changed from outside */
	async refresh(force) {
		try { this.now = await codeState(this.app.model.root, this.app.reg); this.trouble = ''; } catch (e) { this.trouble = e.message; if (!this.now) this.now = { made: {}, skeleton: '', files: { 'ui_user.c': '', ...codeFiles(this.app.model.root) }, known: new Map() }; else this.now.files = { 'ui_user.c': this.now.skeleton, ...codeFiles(this.app.model.root) }; }
		if (!this.root) return;
		const ex = this.app.model.root.code?.extensions || null; if (this.exSeen !== undefined && this.exSeen !== ex) { this.exSeen = ex; await this.loadExtensions(); for (const x of this.active()) this.run(x); } this.exSeen = ex;
		for (const [i, t] of this.tabs.entries()) {
			const s = t.kind === 'code' ? this.now.files[t.name] : t.kind === 'made' ? this.now.made[t.name] : undefined; if (t.kind !== 'code' && t.kind !== 'made') continue;
			if (s === undefined) { t.gone = true; continue; } if (s !== t.text) { t.text = s; if (i === this.at && this.view) { const v = this.view, p = v.state.selection.main.head; this.quiet = true; v.dispatch({ changes: diff(v.state.doc.toString(), s), selection: undefined }); this.quiet = false; void p; } else t.state = null; }
		}
		if (this.tabs.some((t) => t.gone)) { const cur = this.tabs[this.at]; this.tabs = this.tabs.filter((t) => !t.gone); this.at = Math.max(this.tabs.indexOf(cur), this.tabs.length ? 0 : -1); if (this.at >= 0) this.showTab(this.at); else if (force) await this.openFile('ui_user.c'); }
		else if (force && !this.tabs.length) await this.openFile('ui_user.c');
		this.drawTabs(); this.drawSide(); this.check();
	}
	designChanged() {
		if (this.self) return; clearTimeout(this.later); this.later = setTimeout(() => { if (this.root) this.refresh(); for (const h of this.hosts.values()) for (const o of h.of('event', 'design')) h.call(o, 0); }, this.root ? 250 : 1000);
	}
	tab() { return this.tabs[this.at]; }
	/* name: a file of yours or of Studio; ext: files of an extension */
	async openFile(name, line, ext) {
		const kind = ext ? 'ext' : this.now.files[name] !== undefined ? 'code' : this.now.made[name] !== undefined ? 'made' : this.project?.[name] !== undefined ? 'project' : null; if (!kind) { this.app.toast(`There is no file ${name}`, true); return false; }
		let i = this.tabs.findIndex((t) => t.name === name && (t.ext || '') === (ext || '') && t.kind !== 'panel');
		if (i < 0) { const text = ext ? this.ext.find((x) => x.x.id === ext).files[name] : kind === 'project' ? this.project[name] : (kind === 'code' ? this.now.files : this.now.made)[name]; this.tabs.push({ name, kind, ext, text, readOnly: kind === 'made' || kind === 'project' || (ext && !this.ext.find((x) => x.x.id === ext).own) }); i = this.tabs.length - 1; }
		if (phone()) this.side(null); await this.showTab(i); if (line) this.goto(line); return true;
	}
	goto(line, col = 1) { const v = this.view; if (!v) return; const l = v.state.doc.line(Math.max(1, Math.min(v.state.doc.lines, line))), p = l.from + Math.min(l.length, col - 1); v.dispatch({ selection: { anchor: p }, effects: CM.EditorView.scrollIntoView(p, { y: 'center' }) }); v.focus(); }
	rememberState() { const t = this.shown; if (t && this.view && this.tabs.includes(t)) { t.state = this.view.state; t.top = this.view.scrollDOM.scrollTop; } }
	async showTab(i) {
		this.flush(); this.rememberState(); this.at = i; const t = this.tabs[i]; this.shown = null; this.drawTabs(); const box = this.$('.ide-edit'); if (!t) { this.view?.destroy(); this.view = null; box.innerHTML = '<p class="hint" style="padding:20px">Choose a file.</p>'; return; }
		for (const q of this.tabs) if (q.kind === 'panel') q.frame.hidden = q !== t;
		if (t.kind === 'panel') { this.view?.destroy(); this.view = null; for (const c of [...box.children]) if (c.className !== 'ide-frame') c.remove(); this.bar(t); this.status(); return; }
		const lang = t.language || languageOf(t.name, this.active().map((x) => x.x)), sx = await this.syntaxOf(lang); if (this.tabs[this.at] !== t || !this.root) return;
		const st = t.state && t.style === this.styleNo ? t.state : CM.EditorState.create({ doc: t.state ? t.state.doc : t.text, selection: t.state?.selection, extensions: extensionsFor(this.options(t, lang, sx)) }); t.style = this.styleNo; t.lang = lang;
		this.view?.destroy(); for (const c of [...box.children]) if (c.className !== 'ide-frame') c.remove();
		this.view = new CM.EditorView({ state: st, parent: box }); this.shown = t; if (t.top) requestAnimationFrame(() => { if (this.shown === t && this.view) this.view.scrollDOM.scrollTop = t.top; });
		this.bar(t); this.status(); this.check(); if (!phone() && !this.pal) this.view.focus(); this.tell('open', { name: t.name, language: lang });
	}
	async syntaxOf(lang) { if (!this.syntax.has(lang)) { let g = null; try { g = await grammarFor(lang, this.active()); } catch (e) { this.app.toast('The colours of this language could not be read: ' + e.message, true); } this.syntax.set(lang, g); } return this.syntax.get(lang); }
	options(t, language, grammar) {
		return { theme: this.theme, dark: this.dark, readOnly: t.readOnly, language, grammar, wrap: this.set.wrap || phone(), tab: this.set.tab, names: () => this.now.known, functions: () => (t.name === 'ui_user.c' ? missingFunctions(this.view.state.doc.toString(), this.now.skeleton) : []), vars: () => ({ TM_FILENAME: t.name, TM_FILENAME_BASE: t.name.replace(/\.\w+$/, ''), CURRENT_YEAR: String(new Date().getFullYear()) }),
			snippets: (l) => this.active().flatMap((x) => x.snip ??= x.x.snippets.flatMap((s) => { try { return readSnippets(x.files[s.path], s.language).map((q) => ({ ...q, language: s.language })); } catch { return []; } })).filter((s) => (s.scope ? s.scope.includes(l) : !s.language || s.language === l || (l === 'c' && s.language === 'cpp') || (l === 'cpp' && s.language === 'c'))),
			more: async (q) => (await this.askAll('completion', language, 1500, { ...q, name: t.name })).flat().filter((x) => x?.label).slice(0, 300).map((x) => ({ label: String(x.label), detail: x.detail && String(x.detail), info: x.info ? String(x.info) : undefined, apply: x.insert === undefined ? undefined : String(x.insert), type: x.kind || 'text', boost: 3 })),
			hover: async (q) => (await this.askAll('hover', language, 1500, { ...q, name: t.name })).filter(Boolean).map(String),
			onChange: (u) => { t.text = u.state.doc.toString(); if (this.quiet) return; this.$('.f-save').textContent = '…'; clearTimeout(this.saver); this.dirty = t; this.saver = setTimeout(() => this.flush(), 350); },
			onCursor: () => this.status() };
	}
	/* what was typed goes into the design (or the extension) */
	flush() {
		clearTimeout(this.saver); const t = this.dirty; this.dirty = null; if (!t) return;
		if (t.kind === 'code') {
			const root = this.app.model.root, last = this.app.cmds.undoList.at(-1), cmd = setCode(root, t.name, t.text, this.now.skeleton);
			const before = root.code; cmd.do(); const bad = codeProblems(root); cmd.undo(); if (before === undefined) delete root.code; if (bad.length) { this.app.toast(bad[0], true); return; }
			this.self = true;
			/* writing on in one file is one step of Studio's undo */
			if (last?.typing === t.name && last.code && Date.now() - last.when < 20000) { const n = cmd; last.do = n.do; last.when = Date.now(); n.do(); this.app.cmds.changed(last, 'do'); } else { cmd.typing = t.name; cmd.when = Date.now(); this.app.cmds.run(cmd); }
			this.self = false; this.now.files[t.name] = t.text; this.$('.f-save').textContent = 'Saved in the design';
		} else if (t.kind === 'ext') { const x = this.ext.find((q) => q.x.id === t.ext); if (x) { x.files = { ...x.files, [t.name]: t.text }; x.snip = null; x.stale = true; this.keepExt(x); this.$('.f-save').textContent = 'Saved'; this.bar(t); } }
		this.check(); this.tell('change', { name: t.name });
	}
	save() { this.flush(); this.$('.f-save').textContent = 'Saved in the design'; const t = this.tab(); if (t) this.tell('save', { name: t.name }); if (t?.kind === 'ext' && !t.readOnly) this.reloadExt(t.ext); }
	closeTab(i) {
		const t = this.tabs[i]; if (!t) return; this.flush(); if (t.kind === 'panel') { t.frame.gone(); t.host.port?.postMessage({ panel: t.id, data: { closed: true } }); } const cur = this.tab(); if (i === this.at) { this.view?.destroy(); this.view = null; this.shown = null; }
		this.tabs.splice(i, 1); if (t !== cur) { this.at = this.tabs.indexOf(cur); this.drawTabs(); } else this.showTab(Math.min(i, this.tabs.length - 1));
	}
	drawTabs() {
		const el = this.$('.ide-tabs'), same = (t) => this.tabs.filter((q) => q.name === t.name).length > 1 && t.ext;
		el.innerHTML = this.tabs.map((t, i) => `<div class="ide-tab${i === this.at ? ' on' : ''}" role="tab" aria-selected="${i === this.at}" data-i="${i}" tabindex="0" title="${esc(t.ext ? t.ext + ' / ' : '')}${esc(t.name)}">${t.kind === 'made' || t.kind === 'project' ? icon('eye') : t.kind === 'panel' ? icon('screen') : ''}<span>${esc(t.name)}${same(t) ? ` <small>${esc(t.ext)}</small>` : ''}</span><button type="button" data-x="${i}" title="Close (Alt W)" aria-label="Close ${esc(t.name)}">${icon('close')}</button></div>`).join('');
		for (const d of el.children) { d.onclick = (e) => { const x = e.target.closest('[data-x]'); if (x) { e.stopPropagation(); this.closeTab(+x.dataset.x); } else if (+d.dataset.i !== this.at) this.showTab(+d.dataset.i); }; d.onauxclick = (e) => { if (e.button === 1) this.closeTab(+d.dataset.i); }; d.onkeydown = (e) => { if (e.key === 'Enter') this.showTab(+d.dataset.i); }; }
		el.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
	}
	/* a line over the text: what this file is, and what can be done */
	bar(t) {
		const b = this.$('.ide-bar'); let h = '';
		if (t.kind === 'made') h = 'Studio writes this file from your design. Your own code goes in <button type="button" data-b="user">ui_user.c</button>'; else if (t.kind === 'project') h = 'A file of the exported project, only to read.';
		else if (t.kind === 'code' && this.trouble) h = `<b>${esc(this.trouble)}</b>`;
		else if (t.kind === 'ext') { const x = this.ext.find((q) => q.x.id === t.ext); h = t.readOnly ? `From “${esc(x?.x.name)}”. <button type="button" data-b="copy">Make a copy to change</button>` : `${x?.error ? `<b>${esc(x.error)}</b> ` : x?.stale ? 'Changed. ' : ''}<button type="button" data-b="run">${icon('play')} Use it now (Ctrl S)</button>`; }
		b.hidden = !h; b.innerHTML = h; for (const q of b.querySelectorAll('[data-b]')) q.onclick = () => ({ user: () => this.openFile('ui_user.c'), run: () => { this.flush(); this.reloadExt(t.ext, true); }, copy: () => this.copyExt(t.ext) }[q.dataset.b])();
	}
	status() {
		if (!this.root) return; const t = this.tab(), v = this.view; this.$('.f-lang').textContent = v ? langName(t.lang, this.active()) : '';
		if (v) { const s = v.state.selection, m = s.main, l = v.state.doc.lineAt(m.head); this.$('.f-pos').textContent = `Line ${l.number}, ${m.head - l.from + 1}${m.empty ? '' : ` (${s.ranges.reduce((a, r) => a + r.to - r.from, 0)} chosen)`}`; } else this.$('.f-pos').textContent = '';
	}

	/* ------------------------------------------------------------ problems, output */
	check() { clearTimeout(this.checker); this.checker = setTimeout(() => this.checkNow(), 300); }
	async checkNow() {
		if (!this.root) return; const t = this.tab(), files = { ...this.now.files }; for (const q of this.tabs) if (q.kind === 'code') files[q.name] = q.text;
		let L = checkFiles(files, this.now.known); if (this.trouble) L.unshift({ file: 'ui_user.c', line: 1, col: 1, severity: 'error', message: this.trouble });
		if (t?.kind === 'ext' && /\.json$/.test(t.name)) { try { t.name === 'package.json' ? readExtension({ ...this.ext.find((x) => x.x.id === t.ext).files, 'package.json': t.text }).notes.forEach((m) => L.push({ file: t.name, ext: t.ext, line: 1, col: 1, severity: 'warning', message: m })) : JSON.parse(t.text); } catch (e) { const at = /line (\d+)/.exec(e.message); L.push({ file: t.name, ext: t.ext, line: at ? +at[1] : 1, col: 1, severity: 'error', message: e.message }); } }
		if (t?.kind === 'ext' && /\.js$/.test(t.name)) { try { new Function('require', 'module', 'exports', t.text); } catch (e) { L.push({ file: t.name, ext: t.ext, line: 1, col: 1, severity: 'error', message: e.message }); } }
		if (t && this.view) { const text = t.text, more = (await this.askAll('diagnostics', t.lang, 3000, { name: t.name, text })).flat().filter((p) => p && p.line); if (!this.root || this.tab() !== t || t.text !== text) return; L = L.concat(more.slice(0, 500).map((p) => ({ file: t.name, ext: t.ext, line: +p.line, col: +p.col || 1, end: +p.end || undefined, severity: p.severity, message: String(p.message), by: p.by }))); }
		this.problems = L; if (this.view && t) showProblems(this.view, L.filter((p) => p.file === t.name && (p.ext || '') === (t.ext || '')));
		const n = (s) => L.filter((p) => p.severity === s).length; this.$('.f-prob').innerHTML = `${icon('warn')} ${n('error')} error${n('error') === 1 ? '' : 's'}, ${L.length - n('error')} other`; this.$('.f-prob').classList.toggle('bad', n('error') > 0);
		if (this.set.bottom === 'problems') this.drawLow();
	}
	low(k) { this.set.bottom = k || false; this.keepSettings(); this.$('.ide-low').hidden = !k; if (k) this.drawLow(); }
	drawLow() {
		const b = this.$('.ide-low-b'); for (const q of this.root.querySelectorAll('[data-low]')) q.classList.toggle('on', q.dataset.low === this.set.bottom);
		if (this.set.bottom === 'output') { b.innerHTML = this.output.length ? this.output.map((o) => `<pre class="${o.kind}"><b>${esc(o.from)}</b> ${esc(o.text)}</pre>`).join('') : '<p class="hint">What extensions write with console.log shows here.</p>'; b.scrollTop = b.scrollHeight; return; }
		const L = this.problems || []; b.innerHTML = L.length ? L.slice(0, 300).map((p, i) => `<button type="button" class="ide-p ${p.severity}" data-p="${i}">${icon(p.severity === 'info' ? 'info' : 'warn')}<span>${esc(p.message)}</span><small>${esc(p.file)}:${p.line}</small></button>`).join('') : '<p class="hint">No problems found. This is a quick look, not a compiler.</p>';
		for (const q of b.querySelectorAll('[data-p]')) q.onclick = async () => { const p = L[+q.dataset.p]; await this.openFile(p.file, undefined, p.ext); this.goto(p.line, p.col); };
	}
	logged(h, kind, text) { this.output.push({ from: h.x.name, kind, text }); if (this.output.length > 500) this.output.shift(); if (kind === 'error' && (!this.root || this.set.bottom !== 'output')) this.app.toast(`${h.x.name}: ${text.split('\n')[0].slice(0, 160)}`, true); if (this.root && this.set.bottom === 'output') this.drawLow(); }

	/* ------------------------------------------------------------ left side */
	side(k) { this.set.side = k; if (!phone()) this.keepSettings(); this.root.classList.toggle('no-side', !k); for (const b of this.root.querySelectorAll('[data-side]')) b.classList.toggle('on', b.dataset.side === k); this.drawSide(); }
	drawSide() { const k = this.set.side, el = this.root && this.$('.ide-side'); if (!el || !k) return; ({ files: () => this.sideFiles(el), search: () => this.sideSearch(el), ext: () => this.sideExt(el) })[k](); }
	sideFiles(el) {
		if (!this.now) return; const mine = codeFiles(this.app.model.root), cur = this.tab(), row = (n, acts = '', ext = '') => `<li class="${cur?.name === n && (cur.ext || '') === ext && cur.kind !== 'panel' ? 'on' : ''}"><button type="button" class="ide-f" data-f="${esc(n)}"${ext ? ` data-e="${esc(ext)}"` : ''}>${esc(n)}</button>${acts}</li>`;
		const dels = (n) => (n === 'ui_user.c' ? (mine[n] !== undefined ? `<button type="button" class="mini" data-del="${n}" title="Back to the empty functions">${icon('undo')}</button>` : '') : `<button type="button" class="mini" data-ren="${esc(n)}" title="Rename">${icon('edit')}</button><button type="button" class="mini" data-del="${esc(n)}" title="Remove">${icon('trash')}</button>`);
		const own = this.ext.filter((x) => x.own);
		el.innerHTML = `<h3>Your code <button type="button" class="mini" data-new title="New file (Ctrl Alt N)">${icon('plus')}</button><button type="button" class="mini" data-imp title="Take files from this computer">${icon('open')}</button></h3><ul>${Object.keys(this.now.files).map((n) => row(n, dels(n))).join('')}</ul>
			${own.map((x) => `<h3>${esc(x.x.name)} <button type="button" class="mini" data-newx="${esc(x.x.id)}" title="New file in this extension">${icon('plus')}</button></h3><ul>${Object.keys(x.files).sort().map((n) => row(n, n === 'package.json' ? '' : `<button type="button" class="mini" data-delx="${esc(x.x.id)}" data-n="${esc(n)}" title="Remove">${icon('trash')}</button>`, x.x.id)).join('')}</ul>`).join('')}
			<h3>Made by Studio</h3><ul>${Object.keys(this.now.made).filter((n) => this.now.files[n] === undefined).map((n) => row(n)).join('')}</ul>
			<h3>Whole project</h3>${this.project ? `<ul>${Object.keys(this.project).filter((n) => typeof this.project[n] === 'string' && this.now.made[n] === undefined && this.now.files[n] === undefined).map((n) => row(n)).join('')}</ul>` : '<button type="button" class="btn" data-proj>Show all files of the export</button>'}`;
		el.onclick = async (e) => {
			const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
			if (d.f) this.openFile(d.f, undefined, d.e); else if ('new' in d) this.newFile(); else if ('imp' in d) this.importFiles(); else if (d.ren) this.renameFile(d.ren); else if (d.newx) this.newExtFile(d.newx);
			else if (d.del) { if (await this.app.confirm(d.del === 'ui_user.c' ? 'Back to the empty functions?' : `Remove ${d.del}?`, d.del === 'ui_user.c' ? 'What you wrote in ui_user.c goes away. Undo brings it back.' : 'Undo brings it back.', d.del === 'ui_user.c' ? 'Go back' : 'Remove')) this.app.cmds.run(setCode(this.app.model.root, d.del, undefined, this.now.skeleton, 'Remove ' + d.del)); }
			else if (d.delx) { const x = this.ext.find((q) => q.x.id === d.delx), { [d.n]: _, ...rest } = x.files; x.files = rest; const i = this.tabs.findIndex((q) => q.ext === d.delx && q.name === d.n); if (i >= 0) this.closeTab(i); await this.keepExt(x); this.reloadExt(d.delx); }
			else if ('proj' in d) this.showProject();
		};
	}
	showProject() {
		const tk = this.app.reg.toolkits.get(this.app.model.root.toolkit), T = [...this.app.reg.exporters.values()].filter((e) => !e.editions || e.editions.includes(tk.edition)), id = T.find((x) => x.id === localStorage.getItem('zls.exportTarget'))?.id || T[0]?.id;
		try { this.project = generate(this.app.model.root, this.app.reg, id).files; this.drawSide(); } catch (e) { this.app.toast(e.message, true); }
	}
	async askName(title, value = '', hint = 'For example sensor.c. Your .c files are compiled with the project.') {
		const r = await this.app.dialog(title, `<div class="f"><span>Name</span><input name="n" value="${esc(value)}" spellcheck="false" autocomplete="off" required></div><p class="hint">${hint}</p>`, [['cancel', 'Cancel'], ['ok', 'OK', 'primary']]); return r.button === 'ok' ? r.data.n.trim() : '';
	}
	nameOk(n) { if (!CODE_NAME.test(n)) { this.app.toast('Use letters, digits, _ and - and one of .c .h .cpp .hpp .txt .md .json .csv .ini .py. Names of Studio (ui_gen, main.c...) are taken.', true); return false; } if (this.now.files[n] !== undefined) { this.app.toast(`There is a file ${n} already.`, true); return false; } return true; }
	write(n, text, label) { this.app.cmds.run(setCode(this.app.model.root, n, text, this.now.skeleton, label)); return this.refresh(); }
	async newFile() {
		const n = await this.askName('New file'); if (!n || !this.nameOk(n)) return; const G = n.toUpperCase().replace(/\W/g, '_'), base = n.replace(/\.\w+$/, '');
		await this.write(n, /\.(h|hpp)$/.test(n) ? `#ifndef ${G}\n#define ${G}\n\n#endif\n` : isC(n) ? `#include "ui_gen.h"\n${this.now.files[base + '.h'] !== undefined ? `#include "${base}.h"\n` : ''}\n` : '', 'New file ' + n); this.openFile(n);
	}
	importFiles() { const f = document.createElement('input'); f.type = 'file'; f.multiple = true; f.onchange = async () => { let last; for (const x of f.files) { const n = x.name.replace(/[^\w.-]/g, '_'); if (!CODE_NAME.test(n)) { this.app.toast(`${n}: only .c .h .cpp .hpp .txt .md .json .csv .ini .py files, and no names of Studio.`, true); continue; } await this.write(n, await x.text(), 'Add ' + n); last = n; } if (last) this.openFile(last); }; f.click(); }
	async renameFile(o) {
		const n = await this.askName('Rename ' + o, o); if (!n || n === o || !this.nameOk(n)) return; this.flush(); const root = this.app.model.root, files = Object.fromEntries(Object.entries(codeFiles(root)).map(([k, v]) => [k === o ? n : k, v]));
		for (const t of this.tabs) if (t.kind === 'code' && t.name === o) { t.name = n; t.style = -1; } this.app.cmds.run(codeCommand(root, root.code, { ...root.code, files }, `Rename ${o}`)); await this.refresh(); this.showTab(this.at);
	}
	sideSearch(el) {
		if (el.querySelector('[data-q]') && el.dataset.k === 'search') { el.querySelector('[data-q]').focus(); return; } el.dataset.k = 'search';
		el.innerHTML = `<h3>Search in all files</h3><div class="ide-sr"><input data-q type="search" placeholder="Search" spellcheck="false" aria-label="Search"><input data-r placeholder="Replace with" spellcheck="false" aria-label="Replace with"><label><input type="checkbox" data-case> Aa</label><label><input type="checkbox" data-re> .*</label><button type="button" class="btn" data-all>Replace all</button></div><div class="ide-hits"></div>`;
		const $ = (q) => el.querySelector(q), re = (g) => { try { return $('[data-q]').value && new RegExp($('[data-re]').checked ? $('[data-q]').value : $('[data-q]').value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), g + ($('[data-case]').checked ? '' : 'i')); } catch { return null; } };
		const go = () => { const r = re('g'), o = []; let n = 0; if (r) for (const [f, s] of [...Object.entries(this.now.files), ...Object.entries(this.now.made).filter(([f]) => this.now.files[f] === undefined)]) { const hits = []; s.split('\n').forEach((l, i) => { r.lastIndex = 0; const m = r.exec(l); if (m && m[0]) { n++; if (hits.length < 50) hits.push(`<button type="button" data-f="${esc(f)}" data-l="${i + 1}" data-c="${m.index + 1}"><small>${i + 1}</small> ${esc(l.slice(Math.max(0, m.index - 20), m.index))}<mark>${esc(m[0].slice(0, 80))}</mark>${esc(l.slice(m.index + m[0].length, m.index + 90))}</button>`); } }); if (hits.length) o.push(`<h4>${esc(f)}</h4>${hits.join('')}`); }
			$('.ide-hits').innerHTML = r ? `<p class="hint">${n} line${n === 1 ? '' : 's'}</p>${o.join('')}` : ''; };
		for (const i of el.querySelectorAll('input')) i.oninput = go; $('[data-q]').onkeydown = (e) => { if (e.key === 'Enter') go(); };
		el.onclick = async (e) => { const t = e.target.closest('button'); if (!t) return; if (t.dataset.f) { await this.openFile(t.dataset.f); this.goto(+t.dataset.l, +t.dataset.c); } else if ('all' in t.dataset) { const r = re('g'); if (!r) return; this.flush(); let n = 0; const plain = !$('[data-re]').checked, w = $('[data-r]').value, root = this.app.model.root, files = { ...codeFiles(root) }; for (const [f, s] of Object.entries(this.now.files)) { const k = (s.match(r) || []).length; if (k) { n += k; files[f] = s.replace(r, plain ? () => w : w); } } if (n) { this.app.cmds.run(codeCommand(root, root.code, { ...(root.code || {}), files }, 'Replace in all files')); await this.refresh(); go(); } this.app.toast(`${n} replaced`); } };
		$('[data-q]').focus();
	}

	/* ------------------------------------------------------------ extensions */
	active() { return this.ext.filter((x) => x.on && !x.error && x.ok); }
	/* those of this browser, and those that came with the design */
	async loadExtensions() {
		const had = this.ext, L = [], ok = allowed(); const add = async (r, design) => {
			let x; try { x = readExtension(r.files); } catch (e) { L.push({ x: { id: r.id, name: r.id, version: '', about: '', by: '', themes: [], snippets: [], languages: [], grammars: [], commands: [], keys: [], permissions: [], notes: [], main: null }, files: r.files, own: r.own, on: false, error: e.message, design }); return; }
			const mark = await extensionMark(r.files), old = had.find((q) => q.x.id === x.id && q.mark === mark); if (L.some((q) => q.x.id === x.id)) return;
			L.push(old ? Object.assign(old, { design: old.design || design }) : { x, files: r.files, mark, own: r.own, from: r.from, on: r.on !== false, design, ok: !x.main || r.own || ok.includes(mark) });
		};
		for (const r of await store.installed()) await add(r, false); for (const r of this.app.model.root.code?.extensions || []) await add(r, true);
		this.ext = L; this.restyle();
	}
	async keepExt(x) { x.mark = await extensionMark(x.files); if (!x.design || x.own) await store.keep({ id: x.x.id, files: x.files, on: x.on, own: x.own, from: x.from }); }
	/* read it again after a change of its files */
	async reloadExt(id, say) {
		const x = this.ext.find((q) => q.x.id === id); if (!x) return; this.hosts.get(id)?.stop(); x.stale = false; x.snip = null;
		try { const n = readExtension(x.files); if (n.id !== id) { await store.drop(id); for (const t of this.tabs) if (t.ext === id) t.ext = n.id; } x.x = n; x.error = ''; x.on = true; } catch (e) { x.error = e.message; }
		await this.keepExt(x); this.restyle(); if (!x.error) await this.run(x); this.drawSide(); this.drawTabs(); if (this.tab()?.kind === 'ext') this.bar(this.tab()); if (say) this.app.toast(x.error || `${x.x.name} is running`, !!x.error);
		if (say && !x.error && x.x.themes.length && !x.x.main) this.useTheme(`${x.x.id}|${x.x.themes[0].label}`);
	}
	async run(x) {
		if (!x.x.main || this.hosts.has(x.x.id) || !x.on || !x.ok) return; const h = new ExtensionHost(x.x, x.files, this); this.hosts.set(x.x.id, h); const ok = await h.start(); if (!ok && this.hosts.get(x.x.id) === h) h.stop(); return ok;
	}
	gone(h) { if (this.hosts.get(h.x.id) === h) this.hosts.delete(h.x.id); this.buttons.delete(h.x.id); this.notes.delete(h.x.id); if (!this.root) return; for (const t of this.tabs.filter((q) => q.kind === 'panel' && q.host === h)) this.closeTab(this.tabs.indexOf(t)); this.drawButtons(); }
	offered(h, kind) { if (this.root && kind === 'diagnostics') this.check(); }
	async askAll(kind, language, ms, ...a) { const o = []; for (const h of this.hosts.values()) for (const q of h.of(kind, language)) o.push(h.call(q, ms, ...a).then((v) => (kind === 'diagnostics' && Array.isArray(v) ? v.map((p) => ({ ...p, by: h.x.name })) : v))); return (await Promise.all(o)).filter((v) => v !== undefined && v !== null); }
	tell(name, data) { for (const h of this.hosts.values()) for (const o of h.of('event', name)) h.call(o, 0, data); }
	async command(id, args = []) {
		const x = this.ext.find((q) => q.x.commands.some((c) => c.id === id)); if (x && !this.hosts.has(x.x.id)) await this.run(x);
		for (const h of this.hosts.values()) { const o = h.of('command', id)[0]; if (o) return h.call(o, 0, ...args); } this.app.toast(`The command ${id} is not there. Is its extension running?`, true);
	}
	/* a new extension: shows what it adds and what its program may do */
	async install(files, from) {
		let x; try { x = readExtension(files); } catch (e) { this.app.toast('This is not an extension: ' + e.message, true); return; }
		if (!x.themes.length && !x.snippets.length && !x.languages.length && !x.main) { this.app.toast(`${x.name} has nothing that works here (themes, snippets, languages or a program for Studio).`, true); return; }
		const r = await this.app.dialog('Install this extension?', `<p><b>${esc(x.name)}</b> ${esc(x.version)}${x.by ? ' by ' + esc(x.by) : ''}</p><p>${esc(x.about)}</p><p>It adds: ${esc(extensionAdds(x).join(', '))}.${x.license ? ` License: ${esc(x.license)}.` : ''}</p>${x.main ? `<p>Its program runs in a closed box. ${x.permissions.length ? `It may <b>${x.permissions.map((p) => PERMISSIONS[p]).join(', ')}</b>, and read the file that is open.` : 'It may read and change the file that is open, nothing else.'}</p>` : ''}${x.notes.map((n) => `<p class="hint">${esc(n)}</p>`).join('')}`, [['cancel', 'Cancel'], ['ok', 'Install', 'primary']]);
		if (r.button !== 'ok') return; this.hosts.get(x.id)?.stop(); await store.keep({ id: x.id, files, on: true, own: false, from }); this.allow(await extensionMark(files)); await this.loadExtensions(); const n = this.ext.find((q) => q.x.id === x.id); await this.run(n); this.drawSide(); this.app.toast(x.name + ' is installed'); if (x.themes.length === 1) this.useTheme(`${x.id}|${x.themes[0].label}`); else if (x.themes.length) this.pickTheme(x.id);
	}
	allow(mark) { try { localStorage.setItem('zls.extAllowed', JSON.stringify([...new Set([...allowed(), mark])].slice(-200))); } catch { /* full */ } for (const x of this.ext) if (x.mark === mark) x.ok = true; }
	async fromFile(f) {
		try { if (/\.json$/i.test(f.name)) { const t = await f.text(), j = JSON.parse(t.replace(/^\uFEFF/, '')); if (j.contributes) throw new Error('give the whole folder as a .zip, not only package.json'); if (j.colors || j.tokenColors) return this.install({ 'package.json': JSON.stringify({ name: f.name.replace(/\W+/g, '-').replace(/^-+|-+$|-json$/g, '').toLowerCase() || 'theme', displayName: j.name || f.name, version: '1.0.0', engines: { 'zerolag-ui-studio': '1' }, contributes: { themes: [{ label: j.name || f.name, uiTheme: j.type === 'light' ? 'vs' : 'vs-dark', path: 'theme.json' }] } }), 'theme.json': t }, f.name); throw new Error('this .json is not a theme'); }
			const z = await zlib(); await this.install(extensionFiles(z.unzipSync(new Uint8Array(await f.arrayBuffer()))), f.name); } catch (e) { this.app.toast(`${f.name}: ${e.message}`, true); }
	}
	async fromLink(url) {
		try {
			const g = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/tree\/([^/]+)\/?(.*))?\/?$/.exec(url);
			if (!g) { const r = await fetch(url); if (!r.ok) throw new Error('the server answered ' + r.status); return await this.fromFile(new File([await r.arrayBuffer()], url.split('/').pop().split('?')[0] || 'extension.zip')); }
			/* GitHub gives single files to a web page, not the .zip: package.json says which */
			const base = `https://raw.githubusercontent.com/${g[1]}/${g[2]}/${g[3] || 'HEAD'}/${g[4] ? g[4] + '/' : ''}`, files = {}, get = async (p, must) => { p = p.replace(/^\.\//, ''); if (files[p] !== undefined) return; const r = await fetch(base + p); if (r.ok) files[p] = await r.text(); else if (must) throw new Error(`${p} is not in this repository`); };
			await get('package.json', true); const p = JSON.parse(files['package.json']), c = p.contributes || {}; for (const x of [p.engines?.vscode && !p.engines?.['zerolag-ui-studio'] ? null : p.main, ...(p.files || []).filter((q) => /\.\w+$/.test(q)), ...[c.themes, c.snippets, c.grammars].flatMap((l) => (l || []).map((q) => q.path)), ...(c.languages || []).map((l) => l.configuration), 'package.nls.json', 'LICENSE']) if (x) await get(x);
			for (const [n, t] of Object.entries(files)) if (/\.js$/.test(n)) for (const m of t.matchAll(/require\(\s*['"](\.[^'"]+)['"]\s*\)/g)) { const q = new URL(m[1], 'http://x/' + n).pathname.slice(1); await get(/\.\w+$/.test(q) ? q : q + '.js'); }
			await this.install(files, url);
		} catch (e) { this.app.toast('Not installed: ' + (e instanceof TypeError ? 'this address does not let a web page read it. Download the file and use From a file.' : e.message), true); }
	}
	async newExt() {
		const r = await this.app.dialog('New extension', `<div class="f"><span>Kind</span><select name="k">${Object.entries(TEMPLATES).map(([k, [n, t]]) => `<option value="${k}">${n}: ${t.toLowerCase()}</option>`).join('')}</select></div><div class="f"><span>Name</span><input name="n" value="my-extension" pattern="[a-z0-9][a-z0-9\\-]*" spellcheck="false" required></div><p class="hint">You get a small example that works. Change it, and Ctrl S uses it at once.</p>`, [['cancel', 'Cancel'], ['ok', 'Make it', 'primary']]); if (r.button !== 'ok') return;
		if (this.ext.some((x) => x.x.id === r.data.n)) return this.app.toast('There is an extension with this name.', true); await this.addOwn(newExtension(r.data.k, r.data.n));
	}
	async addOwn(files) { const x = readExtension(files); await store.keep({ id: x.id, files, on: true, own: true, from: 'you' }); await this.loadExtensions(); const n = this.ext.find((q) => q.x.id === x.id); await this.run(n); if (this.set.side !== 'files' && !phone()) this.side('files'); else this.drawSide(); await this.openFile(files['extension.js'] ? 'extension.js' : Object.keys(files).find((f) => f !== 'package.json') || 'package.json', undefined, x.id); if (x.themes.length) this.useTheme(`${x.id}|${x.themes[0].label}`); }
	async copyExt(id) { const x = this.ext.find((q) => q.x.id === id), p = JSON.parse(x.files['package.json'].replace(/^\uFEFF/, '')); let n = p.name + '-copy', i = 2; while (this.ext.some((q) => q.x.id === n)) n = `${p.name}-copy${i++}`; delete p.publisher; await this.addOwn({ ...x.files, 'package.json': JSON.stringify({ ...p, name: n, displayName: x.x.name + ' (copy)' }, null, 2) + '\n' }); }
	async newExtFile(id) { const n = await this.askName('New file in this extension', '', 'For example data.json or helper.js; folders with /.'); if (!n) return; if (!/^[\w.-]+(\/[\w.-]+)*$/.test(n) || n.includes('..')) return this.app.toast('Use letters, digits, _ . - and / for folders.', true); const x = this.ext.find((q) => q.x.id === id); if (x.files[n] !== undefined) return this.app.toast('It is there already.', true); x.files = { ...x.files, [n]: '' }; await this.keepExt(x); this.drawSide(); this.openFile(n, undefined, id); }
	sideExt(el) {
		el.dataset.k = 'ext'; const q0 = el.querySelector('[data-find]')?.value || '';
		const card = (x) => { const S = x.x, run = this.hosts.has(S.id); return `<div class="ide-x${x.on && x.ok && !x.error ? '' : ' off'}"><b>${esc(S.name)}</b> <small>${esc(S.version)}${S.by ? ', ' + esc(S.by) : ''}${x.design ? ', in this design' : ''}</small>${S.about && S.about !== S.name ? `<p>${esc(S.about)}</p>` : ''}<p class="hint">${esc(x.error || extensionAdds(S).join(', '))}${run ? ', running' : ''}</p>${S.notes.map((n) => `<p class="hint">${esc(n)}</p>`).join('')}<div class="acts">
			${S.main && !x.ok && !x.error ? `<p class="warn">Its program came with the design. It may ${S.permissions.length ? S.permissions.map((p) => PERMISSIONS[p]).join(', ') : 'only change the open file'}.</p><button type="button" class="btn primary" data-x="allow" data-id="${esc(S.id)}">Allow</button>` : `<button type="button" class="btn" data-x="onoff" data-id="${esc(S.id)}">${x.on ? 'Turn off' : 'Turn on'}</button>`}
			<button type="button" class="btn" data-x="files" data-id="${esc(S.id)}">${x.own ? 'Change' : 'Look inside'}</button><button type="button" class="mini" data-x="zip" data-id="${esc(S.id)}" title="Download as .zip, to give it to others">${icon('save')}</button><button type="button" class="mini" data-x="design" data-id="${esc(S.id)}" title="${x.design ? 'Do not keep it with the design' : 'Keep it with the design: whoever opens the design gets it'}">${icon(x.design ? 'minus' : 'layers')}</button><button type="button" class="mini" data-x="del" data-id="${esc(S.id)}" title="Remove">${icon('trash')}</button></div></div>`; };
		el.innerHTML = `<h3>Extensions</h3><div class="row-btns"><button type="button" class="btn primary" data-x="new">${icon('plus')} New extension</button><button type="button" class="btn" data-x="file">From a file</button><button type="button" class="btn" data-x="link">From a link</button></div>
			${this.ext.length ? this.ext.map(card).join('') : '<p class="hint">None yet. Make one, or look for one below.</p>'}
			<h3>Find on Open VSX</h3><div class="ide-sr"><input type="search" data-find placeholder="Theme, snippets, language" value="${esc(q0)}" aria-label="Find extensions" spellcheck="false"></div><p class="hint">Extensions for VS Code. Their themes, snippets and languages work here, their programs do not.</p><div class="ide-found">${this.found || ''}</div>`;
		const f = el.querySelector('[data-find]'); f.onkeydown = (e) => { if (e.key === 'Enter') this.find(f.value); }; f.onsearch = () => { if (!f.value) { this.found = ''; el.querySelector('.ide-found').innerHTML = ''; } };
		el.onclick = async (e) => {
			const t = e.target.closest('[data-x]'); if (!t) return; const x = this.ext.find((q) => q.x.id === t.dataset.id), id = t.dataset.id;
			if (t.dataset.x === 'new') this.newExt(); else if (t.dataset.x === 'file') { const i = document.createElement('input'); i.type = 'file'; i.accept = '.zip,.vsix,.json'; i.onchange = () => i.files[0] && this.fromFile(i.files[0]); i.click(); }
			else if (t.dataset.x === 'link') { const u = await this.askName('Extension from a link', 'https://', 'A repository on GitHub, or the address of a .zip or .vsix file.'); if (/^https:\/\/\S+\.\S+/.test(u)) this.fromLink(u); }
			else if (t.dataset.x === 'get') { t.disabled = true; await this.fromLink(t.dataset.url); t.disabled = false; }
			else if (t.dataset.x === 'allow') { this.allow(x.mark); this.syntax.clear(); await this.run(x); this.restyle(); this.drawSide(); }
			else if (t.dataset.x === 'onoff') { x.on = !x.on; if (!x.on) this.hosts.get(id)?.stop(); if (!x.design || x.own) await this.keepExt(x); if (x.on) await this.run(x); this.restyle(); this.drawSide(); }
			else if (t.dataset.x === 'files') { await this.openFile(x.x.main || Object.keys(x.files)[0], undefined, id); if (!phone() && x.own) this.side('files'); }
			else if (t.dataset.x === 'zip') download(makeZip(x.files), id + '.zip', 'application/zip');
			else if (t.dataset.x === 'design') { const root = this.app.model.root, L = (root.code?.extensions || []).filter((q) => { try { return readExtension(q.files).id !== id; } catch { return true; } }); if (!x.design && !x.own) await store.keep({ id, files: x.files, on: x.on, own: x.own, from: x.from }); if (x.design && x.ok) await store.keep({ id, files: x.files, on: x.on, own: x.own, from: 'the design' }); this.app.cmds.run(codeCommand(root, root.code, { ...(root.code || {}), extensions: x.design ? L : [...L, { files: x.files }] }, 'Extension ' + x.x.name)); x.design = !x.design; this.drawSide(); }
			else if (t.dataset.x === 'del' && await this.app.confirm(`Remove ${x.x.name}?`, x.own ? 'You made this one. Download it first if you want to keep it.' : 'You can install it again.', 'Remove')) {
				this.hosts.get(id)?.stop(); await store.drop(id); for (const q of this.tabs.filter((z) => z.ext === id)) this.closeTab(this.tabs.indexOf(q)); const root = this.app.model.root, L = (root.code?.extensions || []).filter((q) => { try { return readExtension(q.files).id !== id; } catch { return false; } }); if (x.design) this.app.cmds.run(codeCommand(root, root.code, { ...root.code, extensions: L }, 'Remove extension')); await this.loadExtensions(); this.drawSide();
			}
		};
	}
	async find(q) {
		const b = this.$('.ide-found'); if (!q.trim()) return; b.innerHTML = '<p class="hint">Looking...</p>';
		try { const r = await (await fetch('https://open-vsx.org/api/-/search?size=30&query=' + encodeURIComponent(q.trim()))).json();
			this.found = (r.extensions || []).map((x) => `<div class="ide-x"><b>${esc(x.displayName || x.name)}</b> <small>${esc(x.version)}, ${esc(x.namespace)}, ${Number(x.downloadCount || 0).toLocaleString('en')} downloads</small><p>${esc((x.description || '').slice(0, 160))}</p>${/^https:\/\//.test(x.files?.download || '') ? `<button type="button" class="btn" data-x="get" data-url="${esc(x.files.download)}">Install</button>` : ''}</div>`).join('') || '<p class="hint">Nothing found.</p>'; } catch { this.found = '<p class="hint">Open VSX could not be reached. Is the internet on?</p>'; }
		if (this.$('.ide-found')) this.$('.ide-found').innerHTML = this.found;
	}

	/* ------------------------------------------------------------ looks */
	themes() { return [['auto', 'As Studio (light or dark)'], ['dark', 'Studio dark'], ['light', 'Studio light'], ...this.ext.filter((x) => x.on && !x.error).flatMap((x) => x.x.themes.map((t) => [`${x.x.id}|${t.label}`, t.label, x, t]))]; }
	useTheme(k) { this.set.theme = k; this.keepSettings(); this.restyle(); }
	/* themes, snippets or languages changed: every open text gets them */
	restyle() {
		const t = this.themes().find(([k]) => k === this.set.theme), sys = document.documentElement.dataset.theme === 'dark'; let th = null;
		if (t?.[2]) { try { th = readTheme(t[2].files, t[3].path); this.dark = t[3].dark; } catch (e) { this.app.toast(`Theme ${t[1]}: ${e.message}`, true); } } if (!th) { this.dark = this.set.theme === 'dark' || (this.set.theme !== 'light' && sys); th = this.dark ? DARK : LIGHT; }
		this.theme = { ...th, colors: { ...(this.dark ? DARK : LIGHT).colors, ...th.colors } }; for (const k of Object.keys(DARK.colors)) if (t?.[2] && !th.colors[k] && /^(sideBar|tab|statusBar)/.test(k)) this.theme.colors[k] = th.colors[/statusBar.fore/.test(k) ? 'editor.foreground' : 'editor.background'] || this.theme.colors[k];
		this.styleNo = (this.styleNo || 0) + 1; this.syntax.clear(); if (this.root) { this.look(); if (this.at >= 0) this.showTab(this.at); }
	}
	look() {
		const c = this.theme?.colors || DARK.colors, s = this.root.style, V = { bg: 'editor.background', fg: 'editor.foreground', num: 'editorLineNumber.foreground', num2: 'editorLineNumber.activeForeground', sel: 'editor.selectionBackground', line: 'editor.lineHighlightBackground', cur: 'editorCursor.foreground', side: 'sideBar.background', tab: 'tab.activeBackground', tab2: 'tab.inactiveBackground', foot: 'statusBar.background', footfg: 'statusBar.foreground' };
		for (const [k, v] of Object.entries(V)) s.setProperty('--e-' + k, c[v]); s.setProperty('--e-size', this.set.size + 'px'); this.root.classList.toggle('dark', !!this.dark); this.$('.f-theme').textContent = this.themes().find(([k]) => k === this.set.theme)?.[1].replace(/ \(.*/, '') || 'Theme';
	}
	pickTheme(id) { const was = this.set.theme; this.choose(this.themes().filter((t) => !id || t[2]?.x.id === id).map(([k, l]) => ({ label: l, run: () => this.useTheme(k), show: () => this.useTheme(k) })), 'Colour theme', () => this.useTheme(was)); }
	drawButtons() { const el = this.$('.ide-ext-btns'); el.replaceChildren(...[...this.buttons.values()].flat().map((o) => { const b = document.createElement('button'); b.className = 'btn'; b.type = 'button'; b.textContent = o.text; b.onclick = () => this.command(o.command); return b; })); const s = this.$('.f-ext'); s.replaceChildren(...[...this.notes.values()].filter((o) => o.text).map((o) => { const b = document.createElement(o.command ? 'button' : 'span'); b.textContent = o.text; if (o.command) b.onclick = () => this.command(o.command); return b; })); }

	/* ------------------------------------------------------------ commands */
	commands() {
		const v = (f) => () => { if (this.view) { f(this.view); this.view.focus(); } }, t = this.tab();
		return [
			['Open a file...', 'Ctrl P', () => this.palette('file')], ['New file', 'Ctrl Alt N', () => this.newFile()], ['Add the function of a widget', '', () => this.addFunction()], ['Search and replace in this file', 'Ctrl F', v(CM.openSearchPanel)], ['Search in all files', 'Ctrl Shift F', () => this.side('search')], ['Go to a line', 'Alt G', v(CM.gotoLine)], ['Go to the next problem', 'F8', v(CM.nextDiagnostic)],
			['Tidy this file', 'Shift Alt F', () => this.format()], ['Comment on or off', 'Ctrl /', v(CM.toggleComment)], ['Choose the next same word too', 'Ctrl D', v(CM.selectNextOccurrence)], ['Fold all', '', v(CM.foldAll)], ['Unfold all', '', v(CM.unfoldAll)],
			['Colour theme', '', () => this.pickTheme()], ['Bigger letters', '', () => this.sizeBy(1)], ['Smaller letters', '', () => this.sizeBy(-1)], [this.set.wrap ? 'Long lines: do not break' : 'Long lines: break', '', () => { this.set.wrap = !this.set.wrap; this.keepSettings(); this.restyle(); }], [`Tab as wide as ${this.set.tab === 4 ? 2 : this.set.tab === 2 ? 8 : 4} letters`, '', () => { this.set.tab = this.set.tab === 4 ? 2 : this.set.tab === 2 ? 8 : 4; this.keepSettings(); this.restyle(); }],
			['Problems', 'Ctrl Shift M', () => this.low('problems')], ['Output of extensions', '', () => this.low('output')], ['Extensions', 'Ctrl Shift X', () => this.side('ext')], ['New extension', '', () => this.newExt()], ['How to write an extension', '', () => this.guide()], ['Export code', '', () => this.app.exportDialog()], ['Download this file', '', () => t?.text !== undefined && download(new TextEncoder().encode(t.text), t.name.split('/').pop(), 'text/plain')], ['Close the code window', '', () => this.close()],
		].map(([label, key, run]) => ({ label, key, run })).concat(this.active().flatMap((x) => x.x.commands.map((c) => ({ label: c.title, key: x.x.keys.find((k) => k.command === c.id)?.key || x.x.name, run: () => this.command(c.id) }))));
	}
	palette(kind) {
		if (kind === 'file') return this.choose([...Object.keys(this.now.files).map((n) => ({ label: n, key: 'yours', run: () => this.openFile(n) })), ...Object.keys(this.now.made).filter((n) => this.now.files[n] === undefined).map((n) => ({ label: n, key: 'Studio', run: () => this.openFile(n) })), ...this.ext.filter((x) => x.own).flatMap((x) => Object.keys(x.files).map((n) => ({ label: n, key: x.x.name, run: () => this.openFile(n, undefined, x.x.id) })))], 'Open a file');
		this.choose(this.commands(), 'What do you want to do?');
	}
	/* a list to type in; show(): while it is the chosen one */
	choose(items, title, back) {
		return new Promise((done) => {
			this.pal?.remove(); const p = this.pal = document.createElement('div'); p.className = 'ide-pal'; p.innerHTML = `<div role="dialog" aria-label="${esc(title)}"><input placeholder="${esc(title)}" aria-label="${esc(title)}" spellcheck="false" autocomplete="off"><ul role="listbox"></ul></div>`; this.root.append(p);
			const i = p.querySelector('input'), ul = p.querySelector('ul'); let L = items, at = 0; const end = (x) => { p.remove(); if (this.pal === p) this.pal = null; if (!x) { back?.(); this.view?.focus(); } done(x?.value ?? x?.label); x?.run?.(); };
			const fit = (q, s) => { let k = 0; for (const ch of s) if (ch === q[k]) k++; return k === q.length; }, draw = () => { ul.innerHTML = L.slice(0, 200).map((x, k) => `<li role="option" class="${k === at ? 'on' : ''}" data-k="${k}"><span>${esc(x.label)}</span><small>${esc(x.key || '')}</small></li>`).join('') || '<li class="hint">Nothing found</li>'; ul.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); };
			i.oninput = () => { const q = i.value.toLowerCase().trim(); L = q ? [...items.filter((x) => x.label.toLowerCase().includes(q)), ...items.filter((x) => !x.label.toLowerCase().includes(q) && fit(q.replace(/\s/g, ''), x.label.toLowerCase()))] : items; at = 0; draw(); L[at]?.show?.(); };
			i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); end(); } else if (e.key === 'Enter') { e.preventDefault(); if (L[at]) end(L[at]); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + L.length) % Math.max(1, L.length); draw(); L[at]?.show?.(); } };
			ul.onclick = (e) => { const li = e.target.closest('[data-k]'); if (li) end(L[+li.dataset.k]); }; p.onpointerdown = (e) => { if (e.target === p) { e.preventDefault(); end(); } }; draw(); i.focus();
		});
	}
	sizeBy(n) { this.set.size = Math.max(9, Math.min(28, this.set.size + n)); this.keepSettings(); this.look(); this.view?.requestMeasure(); }
	async addFunction() {
		await this.openFile('ui_user.c'); const t = this.tab(), L = missingFunctions(t.text, this.now.skeleton);
		if (!L.length) return this.app.toast('Every function that Studio calls is in ui_user.c already.');
		this.choose([...(L.length > 1 ? [{ label: `All ${L.length}`, run: () => this.append(L.map(([, x]) => x).join('\n')) }] : []), ...L.map(([n, x]) => ({ label: n, key: 'function', run: () => this.append(x) }))], 'Which one?');
	}
	append(text) { const v = this.view, d = v.state.doc, s = d.toString(), at = s.replace(/\n*$/, '').length, ins = '\n\n' + text; v.dispatch({ changes: { from: at, to: d.length, insert: ins }, selection: { anchor: at + ins.indexOf('{') + 2 }, scrollIntoView: true, userEvent: 'input' }); v.focus(); }
	async format() {
		const v = this.view, t = this.tab(); if (!v || t.readOnly) return; const was = v.state.doc.toString(); let n = (await this.askAll('formatter', t.lang, 5000, { name: t.name, text: was })).find((x) => typeof x === 'string');
		if (n === undefined && t.lang === 'json') { try { n = JSON.stringify(JSON.parse(was), null, 2) + '\n'; } catch { /* as it is */ } }
		if (n !== undefined) { v.dispatch({ changes: diff(was, n), userEvent: 'format' }); return; }
		const p = v.state.selection; CM.selectAll(v); CM.indentSelection(v); const s = v.state.doc.toString(), c = s.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').replace(/\n*$/, '\n'); v.dispatch({ changes: diff(s, c), userEvent: 'format' }); const max = v.state.doc.length; v.dispatch({ selection: { anchor: Math.min(p.main.anchor, max), head: Math.min(p.main.head, max) }, scrollIntoView: true });
	}
	guide() { this.project = { ...(this.project || {}), 'extensions.txt': GUIDE }; this.openFile('extensions.txt'); }

	/* ------------------------------------------------------------ what extensions ask (host.js has looked at the permissions) */
	need() { if (!this.view) throw new Error('No file is open in the code window.'); return this.view; }
	can() { const v = this.need(); if (v.state.readOnly) throw new Error('This file is only to read.'); return v; }
	ask_command(h, id, a) { return this.command(String(id), Array.isArray(a) ? a : []); }
	ask_text() { return this.need().state.doc.toString(); }
	ask_setText(h, s) { const v = this.can(); v.dispatch({ changes: diff(v.state.doc.toString(), s), userEvent: 'input' }); }
	ask_selection() { const s = this.need().state, m = s.selection.main, at = (p) => { const l = s.doc.lineAt(p); return { line: l.number, col: p - l.from + 1 }; }; return { text: s.sliceDoc(m.from, m.to), from: at(m.from), to: at(m.to) }; }
	ask_insert(h, s) { const v = this.can(); v.dispatch(v.state.replaceSelection(s), { userEvent: 'input', scrollIntoView: true }); }
	ask_file() { const t = this.tab(); return t && t.kind !== 'panel' ? { name: t.name, language: t.lang, readOnly: !!t.readOnly } : null; }
	async ask_open(h, f, line) { if (!this.root) await this.open(); if (this.now.files[f] === undefined && this.now.made[f] === undefined) throw new Error(`There is no file "${f}".`); await this.open(String(f), +line || undefined); }
	async ready() { if (!this.now) await this.refresh(); }
	async ask_files() { await this.ready(); return Object.keys(this.now.files); }
	async ask_read(h, f) { await this.ready(); const s = this.tabs.find((t) => t.kind === 'code' && t.name === f)?.text ?? this.now.files[f] ?? this.now.made[f]; if (s === undefined) throw new Error(`There is no file "${f}".`); return s; }
	async ask_write(h, f, s) { await this.ready(); if (!CODE_NAME.test(f)) throw new Error(`"${f}" can not be the name of a file.`); this.flush(); await this.write(f, s, `${h.x.name}: ${f}`); }
	async ask_design(h, name, args) { if (/^(newDesign|loadDesign|addExtension|removeExtension)$/.test(name)) throw new Error(`An extension may not use ${name}.`); const r = JSON.parse(JSON.stringify(await this.api.call(name, args) ?? null)); if (name === 'getDesign' && !h.may('files')) delete r.code; return r; }
	ask_message(h, s, bad) { this.app.toast(s.slice(0, 300), bad); }
	async ask_input(h, o) { return (await this.app.dialog(h.x.name, `<div class="f stack"><span>${esc(o?.title || '')}</span><input name="v" value="${esc(o?.value ?? '')}" spellcheck="false"></div>`, [['cancel', 'Cancel'], ['ok', 'OK', 'primary']]).then((r) => (r.button === 'ok' ? r.data.v : null))); }
	async ask_pick(h, items, title) { if (!Array.isArray(items)) throw new Error('pick needs a list.'); if (!this.root) await this.open(); return (await this.choose(items.slice(0, 2000).map((x) => ({ label: String(x?.label ?? x), key: x?.detail ? String(x.detail) : '' })), `${h.x.name}: ${title || 'choose'}`)) ?? null; }
	ask_confirm(h, s) { return this.app.confirm(h.x.name, s, 'OK'); }
	ask_status(h, text, command) { this.notes.set(h.x.id, { text: text.slice(0, 60), command }); if (this.root) this.drawButtons(); }
	ask_button(h, o) { this.buttons.set(h.x.id, [...(this.buttons.get(h.x.id) || []).filter((q) => q.command !== o.command), { text: String(o.text).slice(0, 24), command: String(o.command) }].slice(-4)); if (this.root) this.drawButtons(); }
	async ask_panel(h, id, title, html) {
		if (!this.root) await this.open(); let t = this.tabs.find((q) => q.kind === 'panel' && q.host === h && q.id === id); const had = t; if (had) had.frame.gone(); else { t = { kind: 'panel', name: title.slice(0, 40) || h.x.name, host: h, id, readOnly: true }; this.tabs.push(t); }
		const c = getComputedStyle(document.documentElement); t.frame = panelFrame(t.name, html, ['bg', 'pane', 'pane2', 'line', 'text', 'muted', 'accent'].map((k) => `--${k}:${c.getPropertyValue('--' + k)}`).join(';'), h.may('network'), (data) => h.port?.postMessage({ panel: id, data })); this.$('.ide-edit').append(t.frame);
		await new Promise((ok) => { t.frame.onload = ok; setTimeout(ok, 3000); }); if (had) t.frame.hidden = this.tab() !== t; else this.showTab(this.tabs.indexOf(t));
	}
	ask_panelPost(h, id, data) { this.tabs.find((q) => q.kind === 'panel' && q.host === h && q.id === id)?.frame.contentWindow?.postMessage(data, '*'); }
	ask_panelClose(h, id) { const i = this.tabs.findIndex((q) => q.kind === 'panel' && q.host === h && q.id === id); if (i >= 0) this.closeTab(i); }
	async ask_get(h, k) { return (await store.getValue(h.x.id, k)) ?? null; }
	async ask_set(h, k, v) { if (JSON.stringify(v ?? null).length > EXT_MAX) throw new Error('Too big to keep.'); await store.setValue(h.x.id, k, v ?? undefined); }
}

/* only the part that is different, so that the cursor stays */
function diff(a, b) { let i = 0, x = a.length, y = b.length; while (i < x && i < y && a[i] === b[i]) i++; while (x > i && y > i && a[x - 1] === b[y - 1]) { x--; y--; } return { from: i, to: x, insert: b.slice(i, y) }; }
const NAMES = { c: 'C', cpp: 'C++', json: 'JSON', javascript: 'JavaScript', typescript: 'TypeScript', python: 'Python', markdown: 'Markdown', html: 'HTML', css: 'CSS', xml: 'XML', cmake: 'CMake', shellscript: 'Shell', yaml: 'YAML', ini: 'INI', toml: 'TOML', rust: 'Rust', lua: 'Lua', asm: 'Assembler', text: 'Text' };
const langName = (id, exts) => exts.flatMap((x) => x.x.languages).find((l) => l.id === id && l.name !== id)?.name || NAMES[id] || id;
