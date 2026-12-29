/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The design as a running app: zerolag-ui (WebAssembly) reacts to touches and
 * keys, and the actions of the design are done as the exported code does them.
 * Used by the Play mode of the editor and by the "play" command. No DOM here. */
import { buildScene } from './scene.js';
import { sendAssets } from './wasm.js';
import { themeOf } from '../core/theme.js';
import { rtlLangs, findVar, languages, translate, fillVars, varsIn, textKey, holds } from '../core/data.js';
import { fontPlan, expandIcons } from '../core/text.js';
import { FULL_VARS } from '../gen/emit-full.js';
import { steps, curves } from '../core/films.js';
import { WHEN, DO, TO_TYPES, LOG_KINDS, ALARM_LEVELS, pushes, seriesOf, liveActions, animNumber, setKind, TWO } from '../core/actions.js';

const NAME = Object.fromEntries(Object.entries(WHEN).map(([k, v]) => [v[2], k]));
const OP = { show: 0, hide: 1, toggle: 2, set: 3, add: 4, text: 5, select: 8, copy: 9, cut: 10, paste: 11 };
/* names of keys for playSteps, zerolag-ui's ZL_UI_KEY_* */
export const KEYS = { next: 9, prev: 0x0b, enter: 10, esc: 27, backspace: 8, delete: 0x7f, up: 0x11, down: 0x12, right: 0x13, left: 0x14, home: 2, end: 3 };

export class Player {
	/* x: an engine of its own (its state is the running app); onEvent({ widget, when, value }) and onScreen(id) are optional */
	constructor(x, design, tk, { onEvent, onScreen, onPicture } = {}) { Object.assign(this, { x, design, tk, onEvent, onScreen, onPicture }); this.shots = 0; this.monitor = !!design.monitor; this.history = []; this.timers = []; this.kept = {}; this.theme = design.theme; this.now = 0; this.next = null; }

	put(text) {
		const x = this.x, { written, read } = new TextEncoder().encodeInto(text, new Uint8Array(x.memory.buffer, x.zs_scene_buf(), x.zs_scene_max()));
		if (read < text.length) throw new Error('This screen is too big for the preview.');
		new Uint8Array(x.memory.buffer, x.zs_scene_buf(), written + 1)[written] = 0;
		return written;
	}
	scene(id) {
		this.screen = this.design.screens.find((s) => s.id === id);
		this.x.zs_play_rtl(rtlLangs(this.design).includes(this.design.languages?.show || 0) ? 1 : 0);
		return this.put(buildScene(this.design, this.screen, this.tk, themeOf(this.design, this.tk), true));
	}

	start(id = this.design.screens[0].id) {
		const { w, h, color } = this.design.display;
		sendAssets(this.x, this.design, fontPlan(this.design, this.tk));
		const r = this.x.zs_play_start(this.scene(id), w, h, color === 'xrgb8888' ? 2 : 0);
		if (r) throw new Error('The preview engine could not start this design (' + r + ').');
		curves(this.design).forEach((c, i) => this.x.zs_play_curve(i, ...c));
		if (this.monitor) this.x.zs_play_mon(1);
		this.opened();
	}
	opened() {
		this.timers = [];
		this.films = (this.screen.films || []).map((f) => {
			const L = steps(this.design, this.screen, f);
			this.x.zs_play_film(f.repeat ? 1 : 0);
			for (const q of L) this.x.zs_play_film_step(q.i, q.what, q.from, q.to, q.at, q.ms, q.ease);
			return f.id;
		});
		for (const a of liveActions(this.design, this.screen, null)) if (a.when === 'open' && a.do === 'film') this.x.zs_play_film_do(this.films.indexOf(a.to), 0);
		for (const a of liveActions(this.design, this.screen, null)) if (a.when === 'open' || a.when === 'every') this.timers.push({ at: this.now + (a.after || 0), a });
		this.onScreen?.(this.screen.id);
	}

	go(id, anim, ms, back) {
		if (!back && this.screen.id !== id) this.history = [...this.history, this.screen.id].slice(-8);
		this.keepValues();
		const r = this.x.zs_play_go(this.scene(id), animNumber(anim), ms ?? 250);
		if (r) throw new Error('The preview engine could not show the screen (' + r + ').');
		this.screen.widgets.forEach((w, i) => { if (w.id in this.kept) this.x.zs_play_act(i, 3, this.kept[w.id]); });
		this.opened();
	}
	/* as the ui_val_... variables of the code: a value stays when you leave the screen */
	keepValues() { this.screen.widgets.forEach((w, i) => { if (!w.bind?.value && FULL_VARS[w.type] && FULL_VARS[w.type] !== 'range' && setKind(w.type)) this.kept[w.id] = this.x.zs_play_get(i); }); }
	run(a) {
		if (a.do === 'screen') { this.next = [a.to, a.anim, a.ms, false]; return; }                 /* on the next tick, as ui_go() does */
		if (a.do === 'back') { if (this.history.length) this.next = [null, a.anim, a.ms, true]; return; }
		if (a.do === 'theme') {   /* the screen is made again in the new theme; values stay */
			if (a.to === this.theme) return;
			this.theme = a.to;
			this.x.zs_play_set_theme(this.tk.themes.find((t) => t.key === a.to).id, a.to === this.design.theme ? 1 : 0);
			this.next = [this.screen.id, 'none', 0, false];
			return;
		}
		if (a.do === 'film' || a.do === 'film_back' || a.do === 'film_stop') return this.x.zs_play_film_do(this.films.indexOf(a.to), { film: 1, film_back: 2, film_stop: 3 }[a.do]);
		if (a.do === 'keys') return this.x.zs_play_group_key(-1 - a.value, 0);
		if (a.do === 'monitor') { this.monitor = !this.monitor; return this.x.zs_play_mon(this.monitor ? 1 : 0); }
		if (a.do === 'snapshot') return this.snapshot(a.to, a.value);
		if (a.do === 'setvar') return this.setVar(a.to, a.value);
		if (a.do === 'addvar') return this.setVar(a.to, findVar(this.design, a.to).value + Math.round(a.value));
		if (a.do === 'language') {
			const i = languages(this.design).indexOf(a.to);
			if (i !== (this.design.languages.show || 0)) { this.design = { ...this.design, languages: { ...this.design.languages, show: i } }; this.next = [this.screen.id, 'none', 0, false]; }
			return;
		}
		if (TO_TYPES[DO[a.do][1]]) return this.data(a);
		if (a.do === 'text') this.put(expandIcons(translate(this.design, String(a.value)), this.design));
		this.x.zs_play_act(this.screen.widgets.findIndex((w) => w.id === a.to), OP[a.do], Math.round(a.value) || 0);
	}
	/* charts, logs, alarms, PIN and the colour of a picture */
	data(a) {
		const i = this.screen.widgets.findIndex((w) => w.id === a.to), w = this.screen.widgets[i], act = (op, v) => this.x.zs_play_act(i, op, v | 0);
		const num = (v) => { if (typeof v !== 'string') return Math.trunc(v); const q = findVar(this.design, v); return Math.trunc(q.value / 10 ** (q.dec || 0)); };
		if (a.do === 'push') {
			for (const [s, v] of pushes(a)) if (s < seriesOf(w)) act(w.type === 'scope' ? 13 : 12, s << 16 | (num(v) & 0xffff));
			return w.type === 'scope' ? act(14, 0) : 0;
		}
		if (a.do === 'log' || a.do === 'alarm') {
			this.put(expandIcons(fillVars(this.design, translate(this.design, a.value)), this.design));
			return a.do === 'log' ? act(15, LOG_KINDS.indexOf(a.level || 'normal')) : act(16, a.id << 2 | ALARM_LEVELS.indexOf(a.level || 'error'));
		}
		if (a.do === 'tint') return act(22, a.value ? parseInt(a.value.slice(1), 16) : -1);
		return act({ alarm_gone: 17, alarm_ack: 18, clear: 19, undo: 23, play: 24, pause: 24, restart: 25, pin_ok: 20, pin_bad: 20, pin_clear: 21 }[a.do], { alarm_gone: a.id, alarm_ack: a.id ?? -1, pin_ok: 1, play: 1 }[a.do] ?? 0);
	}
	/* as ui_take_picture(): a widget or the screen, { w, h, rgba, name } */
	snapshot(id, name) {
		const r = this.x.zs_play_snapshot(id ? this.screen.widgets.findIndex((w) => w.id === id) : -1), w = r >>> 16, h = r & 0xffff;
		const pic = r ? { w, h, rgba: new Uint8Array(this.x.memory.buffer, this.x.zs_pixels(), w * h * 4).slice(), name: String(name || 'picture{n}.bmp').replace('{n}', ++this.shots) } : null;
		this.x.zs_play_snap_done();
		if (pic) this.onPicture?.(pic);
		return pic;
	}
	/* the variable changes, and everything on the screen that follows it (as zl_ui_var_set does) */
	setVar(id, value) {
		const v = findVar(this.design, id), x = this.x;
		if (!v || v.value === value) return;
		this.design = { ...this.design, variables: this.design.variables.map((q) => (q.id === id ? { ...q, value } : q)) };
		this.screen.widgets.forEach((w, i) => {
			const def = this.tk.widgets.find((d) => d.type === w.type), b = w.bind || {}, k = textKey(w.type), c = (q) => q?.var === id && holds(value, q.op, q.value);
			if (b.value === id) x.zs_play_act(i, 3, value | 0);
			const raw = k && (w.props[k] ?? def?.props.find((q) => q.key === k)?.default);
			if (k && varsIn(this.design, raw).includes(id)) { this.put(expandIcons(fillVars(this.design, translate(this.design, raw)), this.design)); x.zs_play_act(i, 5, 0); }
			if (b.show?.var === id) x.zs_play_act(i, c(b.show) ? 0 : 1, 0);
			if (b.enable?.var === id) x.zs_play_act(i, c(b.enable) ? 6 : 7, 0);
		});
		this.onVar?.(id, value);
		if ((this.deep = (this.deep || 0) + 1) <= 4) for (const a of liveActions(this.design, this.screen, null)) if (a.when === 'var' && a.var === id && (!a.if || holds(value, a.if.op, a.if.value))) this.run(a);
		this.deep--;
	}
	events() {
		for (let i; (i = this.x.zs_play_event()) > -2;) {
			const w = i < 0 ? null : this.screen.widgets[i], when = NAME[this.x.zs_play_what()], value = this.x.zs_play_value();
			if (i >= 0 && !w) continue;
			const two = when === 'change' && TWO[w?.type] ? [this.x.zs_play_two(i, 0), this.x.zs_play_two(i, 1)] : null;
			this.onEvent?.({ screen: this.screen.id, widget: w?.id ?? null, when, value: two || value });
			if (two) { [w.bind?.value, w.bind?.value2].forEach((id, k) => id && findVar(this.design, id) && this.setVar(id, two[k])); for (const a of liveActions(this.design, this.screen, w)) if (a.when === when) this.run(a); continue; }
			if (when === 'change' && w?.bind?.value && findVar(this.design, w.bind.value)) this.setVar(w.bind.value, value);
			for (const a of liveActions(this.design, this.screen, w)) if (a.when === when) this.run(a);
		}
	}

	/* now: ms since start. true = there are new pixels */
	tick(now) {
		this.now = now;
		if (this.next) {
			const [id, anim, ms, back] = this.next; this.next = null;
			const to = back ? this.history.pop() : id;
			if (to) this.go(to, anim, ms, back);
		}
		for (const t of this.timers.filter((q) => q.at <= now)) { if (t.a.when === 'every') t.at = now + t.a.after; else this.timers.splice(this.timers.indexOf(t), 1); this.run(t.a); }
		const n = this.x.zs_play_tick(now | 0);
		this.events();
		return n > 0;
	}
	pointer(px, py, down) { this.x.zs_play_pointer(px | 0, py | 0, down ? 1 : 0); this.events(); }
	hover(px, py) { this.x.zs_play_hover(px | 0, py | 0); this.events(); }
	/* fingers: [[x, y], [x, y]], one, or none */
	touch(f) { const [a = [0, 0], b = [0, 0]] = f; this.x.zs_play_fingers(Math.min(2, f.length), a[0] | 0, a[1] | 0, b[0] | 0, b[1] | 0); this.events(); }
	/* group: which knob (0 = the group an event has chosen, or all widgets) */
	key(code, group = 0) { this.x.zs_play_group_key(group, code); this.events(); }
	/* where widget i is now: [x0, y0, x1, y1] */
	area(i) { return [0, 1, 2, 3].map((k) => this.x.zs_area(i, k)); }
	value(id) { return this.x.zs_play_get(this.screen.widgets.findIndex((w) => w.id === id)); }
	two(id) { const i = this.screen.widgets.findIndex((w) => w.id === id); return [0, 1].map((k) => this.x.zs_play_two(i, k)); }
	moving() { return !!this.x.zs_play_moving(); }
	pixels() { const { w, h } = this.design.display; return new Uint8ClampedArray(this.x.memory.buffer, this.x.zs_pixels(), w * h * 4); }
}
