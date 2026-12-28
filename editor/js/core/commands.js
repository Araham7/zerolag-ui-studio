/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Command bus. Every change to the design is a command with do() and undo().
 * The bus keeps the undo and redo lists, so undo / redo work for every kind
 * of change. A drag is shown live and is pushed as ONE command when it ends
 * (push(cmd) = "already done, just remember it"). */

import { renameTarget } from './actions.js';

const clone = (o) => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));

export class CommandBus {
	constructor(model, bus, limit = 300) {
		this.model = model;
		this.bus = bus;
		this.limit = limit;
		this.undoList = [];
		this.redoList = [];
	}

	run(cmd) {
		cmd.do(this.model.design);
		this.push(cmd);
	}

	push(cmd) {
		cmd.at ??= this.model.at || 0;      /* the display it was made on */
		this.undoList.push(cmd);
		if (this.undoList.length > this.limit) this.undoList.shift();
		this.redoList = [];
		this.changed(cmd, 'do');
	}

	undo() {
		const cmd = this.undoList.pop();
		if (!cmd) return;
		this.model.openDisplay(cmd.at);
		cmd.undo(this.model.design);
		this.redoList.push(cmd);
		this.changed(cmd, 'undo');
	}

	redo() {
		const cmd = this.redoList.pop();
		if (!cmd) return;
		this.model.openDisplay(cmd.at);
		cmd.do(this.model.design);
		this.undoList.push(cmd);
		this.changed(cmd, 'redo');
	}

	clear() {
		this.undoList = [];
		this.redoList = [];
		this.bus.emit('history:changed', this.state());
	}

	state() {
		return {
			canUndo: this.undoList.length > 0,
			canRedo: this.redoList.length > 0,
			undoLabel: this.undoList.at(-1)?.label || '',
			redoLabel: this.redoList.at(-1)?.label || '',
		};
	}

	changed(cmd, how) {
		this.model.touch();
		this.bus.emit('design:changed', { cmd, how });
		this.bus.emit('history:changed', this.state());
	}
}

/* ---------------------------------------------------------------- commands */

const scr = (d, sid) => d.screens.find((s) => s.id === sid);

export function addWidgets(sid, widgets, index) {
	const list = clone(widgets);
	return {
		label: list.length === 1 ? 'Add ' + list[0].type : 'Add ' + list.length + ' widgets',
		select: list.map((w) => w.id),
		undoSelect: [],
		do(d) {
			const s = scr(d, sid);
			const at = index ?? s.widgets.length;
			s.widgets.splice(at, 0, ...clone(list));
		},
		undo(d) {
			const s = scr(d, sid);
			const ids = new Set(list.map((w) => w.id));
			s.widgets = s.widgets.filter((w) => !ids.has(w.id));
		},
	};
}

export function removeWidgets(sid, ids) {
	let saved = [];
	return {
		label: ids.length === 1 ? 'Delete widget' : 'Delete ' + ids.length + ' widgets',
		select: [],
		undoSelect: [...ids],
		do(d) {
			const s = scr(d, sid);
			saved = [];
			s.widgets.forEach((w, i) => { if (ids.includes(w.id)) saved.push({ i, w: clone(w) }); });
			s.widgets = s.widgets.filter((w) => !ids.includes(w.id));
		},
		undo(d) {
			const s = scr(d, sid);
			for (const { i, w } of saved) s.widgets.splice(i, 0, clone(w));
		},
	};
}

/* changes: [{ id, before: {...}, after: {...} }]; keys may be x, y, w, h,
 * id, hidden, disabled, or "props.<name>". */
export function updateWidgets(sid, changes, label = 'Change') {
	const set = (w, vals) => {
		for (const [k, v] of Object.entries(vals)) {
			if (k.startsWith('props.')) {
				if (v === undefined) delete w.props[k.slice(6)];
				else w.props[k.slice(6)] = clone(v);
			} else w[k] = clone(v);
		}
	};
	return {
		label,
		select: changes.map((c) => c.after.id ?? c.id),
		undoSelect: changes.map((c) => c.id),
		do(d) {
			const s = scr(d, sid);
			for (const c of changes) {
				const w = s.widgets.find((x) => x.id === c.id);
				if (w) { set(w, c.after); if (c.after.id && c.after.id !== c.id) renameTarget(d, c.id, c.after.id); }
			}
		},
		undo(d) {
			const s = scr(d, sid);
			for (const c of changes) {
				const w = s.widgets.find((x) => x.id === (c.after.id ?? c.id));
				if (w) { set(w, c.before); if (c.after.id && c.after.id !== c.id) renameTarget(d, c.after.id, c.id); }
			}
		},
	};
}

/* several things at once (move into a container, order): before and after are the whole lists */
export function setWidgets(sid, before, after, label, select = []) {
	const a = clone(before), b = clone(after);
	return { label, select, undoSelect: select, do(d) { scr(d, sid).widgets = clone(b); }, undo(d) { scr(d, sid).widgets = clone(a); } };
}

export function moveInOrder(sid, id, to) {
	let from = -1;
	return {
		label: 'Reorder',
		select: [id],
		do(d) {
			const s = scr(d, sid);
			from = s.widgets.findIndex((w) => w.id === id);
			const [w] = s.widgets.splice(from, 1);
			s.widgets.splice(Math.max(0, Math.min(to, s.widgets.length)), 0, w);
		},
		undo(d) {
			const s = scr(d, sid);
			const i = s.widgets.findIndex((w) => w.id === id);
			const [w] = s.widgets.splice(i, 1);
			s.widgets.splice(from, 0, w);
		},
	};
}

export function addScreen(screen, index) {
	const s0 = clone(screen);
	return {
		label: 'Add screen',
		screen: s0.id,
		do(d) { d.screens.splice(index ?? d.screens.length, 0, clone(s0)); },
		undo(d) { d.screens = d.screens.filter((s) => s.id !== s0.id); },
	};
}

export function removeScreen(sid) {
	let saved = null, at = -1;
	return {
		label: 'Delete screen',
		do(d) {
			at = d.screens.findIndex((s) => s.id === sid);
			saved = clone(d.screens[at]);
			d.screens.splice(at, 1);
		},
		undo(d) { d.screens.splice(at, 0, clone(saved)); },
	};
}

export function updateScreen(sid, before, after, label = 'Change screen') {
	const set = (s, vals) => { for (const [k, v] of Object.entries(vals)) if (v === undefined) delete s[k]; else s[k] = clone(v); };
	return {
		label,
		screen: after.id ?? sid,
		do(d) { set(scr(d, sid) || scr(d, after.id), after); if (after.id && after.id !== sid) renameTarget(d, sid, after.id, true); },
		undo(d) { set(scr(d, after.id ?? sid), before); if (after.id && after.id !== sid) renameTarget(d, after.id, sid, true); },
	};
}

/* More displays: always on the design itself (the caller opens display 1 first). */
export function setDisplays(before, after, label) { return updateDesign({ displays: before }, { displays: after }, label); }

/* Design level settings: board, toolkit, screen size, theme, grid, name. */
export function updateDesign(before, after, label = 'Change design') {
	const put = (d, vals) => {
		for (const [k, v] of Object.entries(vals)) {
			const path = k.split('.');
			let o = d;
			while (path.length > 1) o = o[path.shift()];
			if (v === undefined) delete o[path[0]]; else o[path[0]] = clone(v);
		}
	};
	return { label, do: (d) => put(d, after), undo: (d) => put(d, before) };
}
