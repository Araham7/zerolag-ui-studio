/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Runs the program of an extension in a closed box: a Web Worker inside an <iframe sandbox> with an address of
 * its own. It has no way to Studio's page, its storage or your files; it can only ask (postMessage), and every
 * question is checked here against what you allowed. An endless loop stops only that extension. */
import { PERMISSIONS } from '../core/ext.js';

/* what an extension sees: written as text because it runs over there */
const RUNTIME = `(() => {
	let port, n = 0; const wait = new Map(), on = new Map(), panels = new Map(); let pn = 0;
	const ask = (m, ...a) => new Promise((ok, no) => { wait.set(++n, [ok, no]); port.postMessage({ id: n, ask: m, a }); });
	const give = (kind, key, fn) => { const k = kind + ':' + key + ':' + (++pn); on.set(k, fn); ask('offer', kind, key, k); return { dispose() { on.delete(k); ask('take', k); } }; };
	const event = (name) => (fn) => give('event', name, fn);
	globalThis.studio = Object.freeze({
		commands: { register: (id, fn) => give('command', id, fn), run: (id, ...a) => ask('command', id, a) },
		editor: { text: () => ask('text'), setText: (s) => ask('setText', String(s)), selection: () => ask('selection'), insert: (s) => ask('insert', String(s)), file: () => ask('file'), open: (f, line) => ask('open', f, line), onChange: event('change'), onSave: event('save'), onOpen: event('open') },
		files: { list: () => ask('files'), read: (f) => ask('read', f), write: (f, s) => ask('write', f, String(s)) },
		languages: { completion: (l, fn) => give('completion', l, fn), hover: (l, fn) => give('hover', l, fn), diagnostics: (l, fn) => give('diagnostics', l, fn), formatter: (l, fn) => give('formatter', l, fn) },
		design: { run: (name, args) => ask('design', name, args || {}), onChange: event('design') },
		ui: {
			message: (s, bad) => ask('message', String(s), !!bad), input: (o) => ask('input', typeof o === 'string' ? { title: o } : o), pick: (items, title) => ask('pick', items, title), confirm: (s) => ask('confirm', String(s)),
			status: (s, command) => ask('status', String(s ?? ''), command), button: (o) => ask('button', o),
			panel: async (o) => { const id = ++pn; panels.set(id, () => {}); await ask('panel', id, String(o.title || ''), String(o.html || '')); return { post: (m) => ask('panelPost', id, m), setHtml: (h) => ask('panel', id, String(o.title || ''), String(h)), onMessage: (fn) => panels.set(id, fn), close: () => ask('panelClose', id) }; },
		},
		storage: { get: (k) => ask('get', String(k)), set: (k, v) => ask('set', String(k), v) },
	});
	const say = (kind) => (...a) => { try { port.postMessage({ log: kind, text: a.map((x) => (x instanceof Error ? x.stack || x.message : typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' ') }); } catch {} };
	console.log = say('log'); console.info = say('log'); console.warn = say('warn'); console.error = say('error');
	addEventListener('unhandledrejection', (e) => say('error')(e.reason)); addEventListener('error', (e) => say('error')(e.message + ' (line ' + e.lineno + ')'));
	addEventListener('message', (e) => {
		if (port || !e.data?.start) return; port = e.ports[0]; const files = e.data.files, made = {};
		port.onmessage = async ({ data: m }) => {
			if (m.re) { const w = wait.get(m.re); wait.delete(m.re); if (w) m.error ? w[1](new Error(m.error)) : w[0](m.v); return; }
			if (m.panel) return panels.get(m.panel)?.(m.data);
			try { port.postMessage({ done: m.call, v: await on.get(m.key)?.(...m.a) }); } catch (x) { port.postMessage({ done: m.call, error: x?.message || String(x) }); }
		};
		/* require('./other.js') and require('./data.json') of the extension */
		const req = (dir) => (p) => {
			if (p === 'studio' || p === 'zerolag-ui-studio') return studio; const o = dir ? dir.split('/') : []; for (const x of p.split('/')) x === '..' ? o.pop() : x && x !== '.' && o.push(x);
			const f = [o.join('/'), o.join('/') + '.js', o.join('/') + '.json', o.join('/') + '/index.js'].find((x) => files[x] !== undefined); if (!f) throw new Error('require: there is no file ' + p); if (made[f]) return made[f].exports;
			const mod = made[f] = { exports: {} }; if (f.endsWith('.json')) mod.exports = JSON.parse(files[f]); else new Function('require', 'module', 'exports', files[f] + '\\n//# sourceURL=' + f)(req(f.split('/').slice(0, -1).join('/')), mod, mod.exports); return mod.exports;
		};
		(async () => { try { const x = req('')('./' + e.data.main); await x?.activate?.(studio); port.postMessage({ ready: true }); } catch (x) { port.postMessage({ ready: true, error: x?.stack || String(x) }); } })();
	});
})();`;
const page = (network) => `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; style-src 'unsafe-inline'; connect-src ${network ? 'https:' : "'none'"}"><script>
const w = new Worker(URL.createObjectURL(new Blob([${JSON.stringify(RUNTIME).replace(/</g, '\\u003c')}], { type: 'text/javascript' })));
w.onerror = (e) => parent.postMessage({ failed: e.message || 'the program did not start' }, '*');
addEventListener('message', (e) => { if (e.source === parent && e.data && e.data.start) w.postMessage(e.data, e.ports); });
parent.postMessage({ loaded: true }, '*');
</script>`;

const NEEDS = { files: 'files', read: 'files', write: 'files' };
const READS = /^(get|list|find|render|export|play|read|check|extensionGuide)/;

export class ExtensionHost {
	/* x: readExtension(); ide: answers the questions (ide/app.js: its method ask_<name>) */
	constructor(x, files, ide) { this.x = x; this.files = files; this.ide = ide; this.offers = new Map(); this.calls = new Map(); this.n = 0; this.slow = 0; this.log = []; }
	may(p) { return this.x.permissions.includes(p); }
	start() {
		const f = this.frame = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.style.display = 'none'; f.title = 'Extension ' + this.x.name; f.srcdoc = page(this.may('network'));
		const { port1, port2 } = new MessageChannel(); this.port = port1;
		return this.ready = new Promise((ok) => {
			this.ok = ok; const t = setTimeout(() => { this.note('error', 'It did not start in 8 seconds.'); ok(false); }, 8000);
			this.hear = (e) => { if (e.source !== f.contentWindow) return; if (e.data?.loaded) f.contentWindow.postMessage({ start: true, files: this.files, main: this.x.main }, '*', [port2]); else if (e.data?.failed) { clearTimeout(t); this.note('error', e.data.failed); ok(false); } };
			addEventListener('message', this.hear);
			port1.onmessage = ({ data: m }) => { if (m.ready) { clearTimeout(t); if (m.error) this.note('error', m.error); ok(!m.error); } else this.on(m); };
			document.body.append(f);
		});
	}
	stop() { removeEventListener('message', this.hear); this.port?.close(); this.frame?.remove(); this.frame = null; for (const [, c] of this.calls) c(undefined); this.calls.clear(); this.offers.clear(); this.ide.gone(this); }
	note(kind, text) { this.log.push({ kind, text: String(text).slice(0, 2000) }); if (this.log.length > 200) this.log.shift(); this.ide.logged(this, kind, text); }
	async on(m) {
		if (m.log) return this.note(m.log, m.text);
		if (m.done) { const c = this.calls.get(m.done); this.calls.delete(m.done); if (m.error) this.note('error', m.error); c?.(m.error ? undefined : m.v); return; }
		if (!m.ask) return;
		try { this.port?.postMessage({ re: m.id, v: await this.answer(m.ask, m.a) }); } catch (e) { this.port?.postMessage({ re: m.id, error: e.message }); }
	}
	async answer(q, a) {
		const need = q === 'design' ? (/Code$/.test(a[0]) ? 'files' : READS.test(a[0]) ? 'design.read' : 'design.write') : NEEDS[q];
		if (need && !this.may(need) && !(need === 'design.read' && this.may('design.write'))) throw new Error(`${this.x.name} may not ${PERMISSIONS[need]}: put "${need}" in the permissions of package.json.`);
		if (q === 'offer') { const [kind, key, k] = a; this.offers.set(k, { kind, key: String(key), k }); this.ide.offered(this, kind); return; }
		if (q === 'take') { this.offers.delete(a[0]); return; }
		const f = this.ide['ask_' + q]; if (!Object.hasOwn(Object.getPrototypeOf(this.ide), 'ask_' + q)) throw new Error('There is no such call: ' + q);
		return f.call(this.ide, this, ...a);
	}
	of(kind, key) { return [...this.offers.values()].filter((o) => o.kind === kind && (key === undefined || o.key === '*' || o.key.split(',').includes(key))); }
	/* asks the program; undefined when it does not answer in time */
	call(o, ms, ...a) {
		return new Promise((ok) => {
			const id = ++this.n, t = ms && setTimeout(() => { this.calls.delete(id); ok(undefined); if (++this.slow === 3) { this.note('error', 'It did not answer three times, so it was stopped.'); this.stop(); } }, ms);
			this.calls.set(id, (v) => { clearTimeout(t); this.slow = 0; ok(v); }); this.port.postMessage({ call: id, key: o.k, a });
		});
	}
}

/* a page of an extension (studio.ui.panel): closed in the same way */
export function panelFrame(title, html, colours, network, onMessage) {
	const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts allow-forms'); f.title = title; f.className = 'ide-frame';
	f.srcdoc = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:${network ? ' https:' : ''}; font-src data:; connect-src ${network ? 'https:' : "'none'"}"><style>:root{${colours}}body{margin:0;padding:12px;font:14px system-ui,sans-serif;background:var(--pane);color:var(--text)}button,input,select,textarea{font:inherit;color:inherit;background:var(--pane2);border:1px solid var(--line);border-radius:7px;padding:6px 10px}button{cursor:pointer}</style>
<script>window.studio = { post: (m) => parent.postMessage({ panel: m }, '*'), onmessage: null }; addEventListener('message', (e) => { if (e.source === parent) studio.onmessage && studio.onmessage(e.data); });</script>${html}`;
	const hear = (e) => { if (e.source === f.contentWindow && e.data && 'panel' in e.data) onMessage(e.data.panel); };
	addEventListener('message', hear); f.gone = () => { removeEventListener('message', hear); f.remove(); };
	return f;
}
