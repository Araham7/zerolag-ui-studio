/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Save, open and autosave. Designs stay on the device: in the browser's
 * local storage while you work (a big one, with videos, in its IndexedDB), and as .json files you download. */

import { migrate, validate, normalize } from './core/model.js';

const KEY = 'zls.autosave.v1', BIG = 'big';   /* BIG in local storage: the design is in IndexedDB */

/* one text in IndexedDB; f(store) gives the request */
const db = (mode, f) => new Promise((ok, no) => {
	const o = indexedDB.open('zls', 1);
	o.onupgradeneeded = () => o.result.createObjectStore('autosave');
	o.onerror = () => no(o.error);
	o.onsuccess = () => { const t = o.result.transaction('autosave', mode), r = f(t.objectStore('autosave')); t.oncomplete = () => { o.result.close(); ok(r.result); }; t.onerror = t.onabort = () => { o.result.close(); no(t.error); }; };
});

export class Storage {
	constructor(app) {
		this.app = app;
		this.timer = 0;
		app.bus.on('design:changed', () => this.soon());
		app.bus.on('design:loaded', () => this.soon());
		addEventListener('pagehide', () => this.now());
	}

	soon() {
		clearTimeout(this.timer);
		this.timer = setTimeout(() => this.now(), 400);
	}

	now() {
		const d = this.app.model.root;
		if (!d) return;
		const s = JSON.stringify(d);
		if (s.length < 4e6) try { return localStorage.setItem(KEY, s); } catch { /* full */ }
		db('readwrite', (t) => t.put(s, KEY)).then(() => localStorage.setItem(KEY, BIG)).catch((e) => {
			console.warn('autosave failed', e);
			if (!this.warned) this.app.toast('This design is too big for the browser\'s autosave. Use Save to keep it as a file.', true);
			this.warned = true;
		});
	}

	async restore() {
		try {
			let s = localStorage.getItem(KEY);
			if (s === BIG) s = await db('readonly', (t) => t.get(KEY));
			return s ? parse(s) : null;
		} catch (e) {
			console.warn('autosave could not be read, starting fresh', e);
			return null;
		}
	}

	download() {
		const d = this.app.model.root;
		const name = (d.meta.name || 'design').trim().replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-').toLowerCase() || 'design';
		const blob = new Blob([JSON.stringify(d, null, 2) + '\n'], { type: 'application/json' });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = name + '.design.json';
		document.body.append(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(a.href), 2000);
		return a.download;
	}

	async openFile(file) { return parse(await file.text()); }
}

/* text -> checked, up to date design (throws with a readable message) */
export function parse(text) {
	let obj;
	try { obj = JSON.parse(text); }
	catch { throw new Error('The file is not valid JSON.'); }
	const d = normalize(migrate(obj));
	const errors = validate(d);
	if (errors.length) throw new Error(errors.slice(0, 4).join(' '));
	return d;
}
