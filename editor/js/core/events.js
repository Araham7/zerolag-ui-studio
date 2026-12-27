/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Event bus: the parts of the editor talk through named events, so no part
 * needs to know about another. on() returns a function that removes the
 * listener. */

export class EventBus {
	constructor() { this.map = new Map(); }

	on(name, fn) {
		if (!this.map.has(name)) this.map.set(name, new Set());
		this.map.get(name).add(fn);
		return () => this.map.get(name).delete(fn);
	}

	emit(name, data) {
		const set = this.map.get(name);
		if (!set) return;
		for (const fn of [...set]) {
			try { fn(data); } catch (e) { console.error('[event ' + name + ']', e); }
		}
	}
}
