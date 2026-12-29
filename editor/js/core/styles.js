/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Styles: one look for many widgets. design.styles = [{ id, name, look }], widget.style = id.
 * Each function gives one command (one undo step). No DOM. */
import { updateDesign } from './commands.js';
import { toCName } from './model.js';

/* list: the new styles (undefined = as they are); of: Map widget id -> { style?, look? } */
export function styleCommand(design, list, of, label) {
	const b = {}, a = {};
	if (list) { b.styles = design.styles; a.styles = list.length ? list : undefined; }
	design.screens.forEach((s, i) => s.widgets.forEach((w, j) => { const c = of?.get(w.id); if (c) for (const [k, v] of Object.entries(c)) { b[`screens.${i}.widgets.${j}.${k}`] = w[k]; a[`screens.${i}.widgets.${j}.${k}`] = v; } }));
	return updateDesign(b, a, label);
}
export const newStyleId = (design, name) => { const base = toCName(name, 'style').toLowerCase().slice(0, 30) || 'style', have = new Set((design.styles || []).map((s) => s.id)); let id = base, n = 2; while (have.has(id)) id = `${base}_${n++}`; return id; };
export const putStyle = (design, id, name, look) => { const L = design.styles || [], old = L.find((s) => s.id === id); return old ? L.map((s) => (s === old ? { id, name: name || s.name, look } : s)) : [...L, { id, name: name || id, look }]; };
export const usersOf = (design, id) => design.screens.flatMap((s) => s.widgets.filter((w) => w.style === id).map((w) => w.id));
