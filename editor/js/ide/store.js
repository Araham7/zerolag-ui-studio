/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Installed extensions and what they keep, in this browser (IndexedDB). */
const run = (store, mode, f) => new Promise((ok, no) => {
	const o = indexedDB.open('zls-ide', 1);
	o.onupgradeneeded = () => { o.result.createObjectStore('ext', { keyPath: 'id' }); o.result.createObjectStore('kv'); };
	o.onerror = () => no(o.error);
	o.onsuccess = () => { const t = o.result.transaction(store, mode), r = f(t.objectStore(store)); t.oncomplete = () => { o.result.close(); ok(r.result); }; t.onerror = t.onabort = () => { o.result.close(); no(t.error); }; };
});
/* { id, files, on, own, from, mark } */
export const installed = () => run('ext', 'readonly', (s) => s.getAll()).catch(() => []);
export const keep = (x) => run('ext', 'readwrite', (s) => s.put(x));
export const drop = (id) => run('ext', 'readwrite', (s) => s.delete(id));
export const getValue = (id, k) => run('kv', 'readonly', (s) => s.get(id + '|' + k));
export const setValue = (id, k, v) => run('kv', 'readwrite', (s) => (v === undefined ? s.delete(id + '|' + k) : s.put(v, id + '|' + k)));
