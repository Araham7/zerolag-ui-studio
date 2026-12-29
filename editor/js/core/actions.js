/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Events without code: "when this happens, do that". A widget and a screen can
 * have a list of actions: { when, do, to, ... }. The same list is used by the
 * Play mode and the preview (render/player.js), by the C code generator
 * (actionCode) and by the Command API. zerolag-ui (full edition) only. */
import { varsIn, numberVars } from './data.js';
import { pops, hasRooms } from './nest.js';

/* when -> [label, C test, number that the engine sends (engine/play.c)] */
export const WHEN = {
	click: ['Tapped', 'e->code == ZL_UI_EV_CLICKED', 1],
	double: ['Double-tapped', 'e->code == ZL_UI_EV_DOUBLE_CLICKED', 2],
	long: ['Held', 'e->code == ZL_UI_EV_LONG_PRESSED', 3],
	repeat: ['While held (10 times a second)', 'e->code == ZL_UI_EV_LONG_REPEAT', 4],
	change: ['Its value changes', 'e->code == ZL_UI_EV_VALUE_CHANGED', 5],
	ready: ['Input finished (PIN, swipe, Enter)', 'e->code == ZL_UI_EV_READY', 10],
	pin_right: ['The PIN is right', 'e->code == ZL_UI_EV_READY && ui_pin_is_right', 11],
	pin_wrong: ['The PIN is wrong', 'e->code == ZL_UI_EV_READY && !ui_pin_is_right', 12],
	swipe_left: ['Swiped left', 'e->code == ZL_UI_EV_SWIPE && e->param == ZL_UI_SWIPE_LEFT', 6],
	swipe_right: ['Swiped right', 'e->code == ZL_UI_EV_SWIPE && e->param == ZL_UI_SWIPE_RIGHT', 7],
	swipe_up: ['Swiped up', 'e->code == ZL_UI_EV_SWIPE && e->param == ZL_UI_SWIPE_UP', 8],
	swipe_down: ['Swiped down', 'e->code == ZL_UI_EV_SWIPE && e->param == ZL_UI_SWIPE_DOWN', 9],
};
/* every: again and again (after = the time between), var: a variable changes (var, if: { op, value }) */
export const SCREEN_WHEN = { open: ['It opens', '', 0], every: ['Every few ms', '', 0], var: ['Variable changes', '', 0], ...Object.fromEntries(['swipe_left', 'swipe_right', 'swipe_up', 'swipe_down'].map((k) => [k, WHEN[k]])) };
/* do -> [label, what "to" is] */
export const DO = {
	screen: ['Go to a screen', 'screen'], back: ['Go back', ''],
	show: ['Show a widget', 'widget'], hide: ['Hide a widget', 'widget'], toggle: ['Show or hide a widget', 'widget'],
	set: ['Set a value', 'value'], add: ['Add to a value', 'value'], text: ['Set a text', 'text'], theme: ['Change the theme', 'theme'],
	setvar: ['Set a variable', 'variable'], addvar: ['Add to a variable', 'variable'], language: ['Change the language', 'language'],
	film: ['Play an animation', 'film'], film_back: ['Play an animation backwards', 'film'], film_stop: ['Stop an animation', 'film'],
	select: ['Select a text', 'field'], copy: ['Copy a text', 'field'], cut: ['Cut a text', 'field'], paste: ['Paste into a text area', 'field'],
	keys: ['Knob or keys move in a group', 'group'], snapshot: ['Take a picture of the screen', 'picture'], monitor: ['Show or hide the speed monitor', ''],
	push: ['Add a value to a chart', 'chart'], clear: ['Empty a chart, log or drawing', 'clear'], undo: ['Undo in a drawing pad', 'pad'], log: ['Write a line in a log', 'log'],
	alarm: ['Raise an alarm', 'alarms'], alarm_gone: ['An alarm is over', 'alarms'], alarm_ack: ['Alarms are seen', 'alarms'],
	pin_ok: ['Say: the PIN is right', 'pin'], pin_bad: ['Say: the PIN is wrong', 'pin'], pin_clear: ['Empty the PIN', 'pin'],
	tint: ['Colour a picture', 'image'],
	play: ['Play an animation file or video', 'media'], pause: ['Stop an animation file or video', 'media'], restart: ['Play it from its start', 'media'],
};
/* "to" is one of these widgets */
export const TO_TYPES = { chart: ['chart', 'sparkline', 'scope'], clear: ['chart', 'sparkline', 'scope', 'log', 'paint'], pad: ['paint'], log: ['log'], alarms: ['alarms'], pin: ['pin'], image: ['image'], media: ['lottie', 'video'] };
export const LOG_KINDS = ['normal', 'dim', 'ok', 'warn', 'error'], ALARM_LEVELS = ['info', 'warning', 'error'];
/* how many lines a chart has */
export const seriesOf = (w) => (w?.type === 'chart' ? Math.max(1, Math.min(4, w.props?.series ?? 1)) : w?.type === 'scope' ? Math.max(1, Math.min(4, String(w.props?.traces ?? 'Temp\nLoad').split('\n').filter(Boolean).length)) : 1);
/* what an action puts into a chart: [[series, number or variable id]...] */
export const pushes = (a) => (Array.isArray(a.from) ? a.from.flatMap((v, i) => (v ? [[i, v]] : [])) : [[a.series || 0, a.value]]);
/* the order is zerolag-ui's ZL_UI_SCR_* */
export const ANIMS = { none: 'At once', fade: 'Fade', move_left: 'Move left', move_right: 'Move right', move_up: 'Move up', move_down: 'Move down',
	over_left: 'Over it, from the right', over_right: 'Over it, from the left', over_up: 'Over it, from below', over_down: 'Over it, from above',
	away_left: 'Old one leaves left', away_right: 'Old one leaves right', away_up: 'Old one leaves up', away_down: 'Old one leaves down' };
export const animNumber = (a) => Math.max(0, Object.keys(ANIMS).indexOf(a || 'none'));

const VALUE = 'slider bar arc knob progress_ring spinbox rating level gauge thermometer tank bignum bottomnav drive colorpicker splitview drawer popup carousel wizard sidetabs'.split(' ');
const CHECKED = 'checkbox radio switch tile settings_row imgbutton'.split(' '), SELECTED = 'segmented dropdown roller tabview'.split(' ');
/* widgets with two values: their names. They go into two variables: bind.value, bind.value2 */
export const TWO = { joystick: ['X', 'Y'], range: ['Low', 'High'] };
export const setKind = (type) => (VALUE.includes(type) ? 'value' : CHECKED.includes(type) ? 'checked' : SELECTED.includes(type) ? 'selected' : type === 'led' ? 'led' : null);
export const TEXT = { label: 'zl_ui_label_set_text', textarea: 'zl_ui_textarea_set_text', marquee: 'zl_ui_marquee_set_text', segment_display: 'zl_ui_segment_display_set', appbar: 'zl_ui_appbar_set_title', qrcode: 'zl_ui_qrcode_set', arctext: 'zl_ui_arctext_set_text', button: 'button' };
export const canText = (type) => type in TEXT;
/* may this widget be the "to" of that action? */
export const canTarget = (what, type) => (TO_TYPES[DO[what]?.[1]] ? TO_TYPES[DO[what][1]].includes(type) : what === 'text' ? canText(type) : what === 'select' || what === 'copy' || what === 'cut' || what === 'paste' ? type === 'textarea' : what === 'set' || what === 'add' ? !!setKind(type) && !(what === 'add' && setKind(type) === 'checked') : true);

const find = (design, id) => { for (const s of design.screens) { const w = s.widgets.find((x) => x.id === id); if (w) return { s, w }; } return null; };

/* what is wrong with an action, or '' */
export function actionProblem(design, screen, owner, a, themes) {
	const W = owner ? WHEN : SCREEN_WHEN;
	if (!W[a.when]) return `when must be one of ${Object.keys(W).join(', ')}`;
	if (!DO[a.do]) return `do must be one of ${Object.keys(DO).join(', ')}`;
	const isVar = (id, type) => { const v = (design.variables || []).find((q) => q.id === id); return !v ? `there is no variable "${id ?? ''}"` : type && v.type !== type ? `the variable "${id}" is not a ${type}` : ''; };
	if (a.when === 'every' && !(a.after >= 20 && a.after <= 3600000)) return 'after must be 20 to 3600000 ms: the time between';
	if (a.when === 'var') {
		const p = isVar(a.var); if (p) return p;
		if ((a.do === 'setvar' || a.do === 'addvar') && a.to === a.var) return 'a variable can not change itself when it changes';
		if (a.if !== undefined && (!a.if || !['=', '!=', '<', '>', '<=', '>='].includes(a.if.op) || !Number.isFinite(a.if.value) || isVar(a.var, 'number'))) return 'if must be { op: "=" "!=" "<" ">" "<=" ">=", value: number }, for a number variable';
	}
	if ((a.when === 'pin_right' || a.when === 'pin_wrong') && (owner.type !== 'pin' || !/\d/.test(owner.props?.code ?? ''))) return `${a.when} needs a PIN entry with its right PIN (setting code)`;
	const kind = DO[a.do][1];
	if (TO_TYPES[kind]) {
		const w = screen.widgets.find((x) => x.id === a.to);
		if (!w) return `there is no widget "${a.to ?? ''}" on this screen`;
		if (!canTarget(a.do, w.type)) return `a ${w.type} can not do that; to must be a ${TO_TYPES[kind].join(', ')}`;
		if (a.do === 'push') {
			const n = seriesOf(w);
			if (a.from !== undefined) {
				if (!Array.isArray(a.from) || !a.from.some(Boolean) || a.from.length > n) return `from must be a list of 1 to ${n} number variables, one for each line of "${w.id}" (null = none)`;
				for (const v of a.from) if (v) { const p = isVar(v, 'number'); if (p) return p; }
			} else if (!Number.isFinite(a.value) || Math.abs(a.value) > 32767) return 'value must be a number from -32767 to 32767, or give from: [variable]';
			if (a.series !== undefined && !(Number.isInteger(a.series) && a.series >= 0 && a.series < n)) return `series must be 0 to ${n - 1}`;
		}
		if ((a.do === 'log' || a.do === 'alarm') && typeof a.value !== 'string') return 'value must be the text';
		if (a.do === 'log' && a.level !== undefined && !LOG_KINDS.includes(a.level)) return `level must be one of ${LOG_KINDS.join(', ')}`;
		if (a.do === 'alarm' && a.level !== undefined && !ALARM_LEVELS.includes(a.level)) return `level must be one of ${ALARM_LEVELS.join(', ')}`;
		if ((a.do === 'alarm' || a.do === 'alarm_gone' || (a.do === 'alarm_ack' && a.id !== undefined)) && !(Number.isInteger(a.id) && a.id >= 1 && a.id <= 100000)) return 'id must be the number of the alarm, 1 to 100000';
		if (a.do === 'tint' && !/^(#[0-9a-f]{6})?$/i.test(a.value ?? '')) return 'value must be a colour like "#22c55e", or "" for its own colours';
	}
	if (kind === 'film') return (screen.films || []).some((f) => f.id === a.to) ? '' : `there is no animation "${a.to ?? ''}" on this screen`;
	if (kind === 'group') return Number.isInteger(a.value) && a.value >= 0 && a.value <= 9 ? '' : 'value must be the number of a group, 0 to 9 (0 = all widgets)';
	if (a.do === 'monitor') return '';
	if (kind === 'picture') { if (a.to && !screen.widgets.some((w) => w.id === a.to)) return `there is no widget "${a.to}" on this screen`; return a.value === undefined || (typeof a.value === 'string' && a.value.length < 80) ? '' : 'value must be the name of the file, for example /sdcard/shot{n}.bmp'; }
	if (a.do === 'screen') { if (!design.screens.some((s) => s.id === a.to)) return `there is no screen "${a.to ?? ''}"`; } else if (a.do === 'theme') { if (themes && !themes.includes(a.to)) return `there is no theme "${a.to ?? ''}"`; } else if (a.do === 'setvar' || a.do === 'addvar') { const v = (design.variables || []).find((x) => x.id === a.to); if (!v) return `there is no variable "${a.to ?? ''}"`; if (a.do === 'addvar' && v.type !== 'number') return `"${v.id}" holds a text`; if (v.type === 'text' ? typeof a.value !== 'string' : !Number.isFinite(a.value)) return `value must be a ${v.type}`; } else if (a.do === 'language') { if (!(design.languages?.list || []).includes(a.to)) return `there is no language "${a.to ?? ''}"`; } else if (a.do !== 'back') {
		const t = find(design, a.to);
		if (!t) return `there is no widget "${a.to ?? ''}"`;
		if (t.s !== screen) return `"${a.to}" is on another screen ("${t.s.id}")`;
		if (!canTarget(a.do, t.w.type)) return `a ${t.w.type} has no ${a.do === 'text' ? 'text' : 'value'} that an action can change`;
	}
	if (a.anim !== undefined && !(a.anim in ANIMS)) return `anim must be one of ${Object.keys(ANIMS).join(', ')}`;
	if (a.ms !== undefined && !(a.ms >= 0 && a.ms <= 5000)) return 'ms must be 0 to 5000';
	if (a.after !== undefined && !(a.after >= 0 && a.after <= 3600000)) return 'after must be 0 to 3600000 ms';
	if ((a.do === 'set' || a.do === 'add') && !Number.isFinite(a.value)) return 'value must be a number';
	if (a.do === 'text' && typeof a.value !== 'string') return 'value must be the text';
	return '';
}

/* a widget or screen got another id: actions that mean it follow */
export function renameTarget(design, from, to, isScreen) {
	for (const s of design.screens) for (const o of [s, ...s.widgets]) for (const a of o.actions || []) if (a.to === from && (a.do === 'screen') === !!isScreen && !['theme', 'variable', 'language', 'film'].includes(DO[a.do]?.[1])) a.to = to;
	if (!isScreen) for (const s of design.screens) for (const f of s.films || []) for (const q of f.steps) if (q.widget === from) q.widget = to;
	if (!isScreen) for (const s of design.screens) for (const w of s.widgets) { if (w.parent === from) w.parent = to; if (w.props?.target === from) w.props.target = to; }
}
/* the actions that still work (their screen or widget is there) */
export const liveActions = (design, screen, owner) => (owner || screen).actions?.filter((a) => !actionProblem(design, screen, owner, a)) || [];

/* 0 is no colour, so black is nearly black */
export const tintC = (v) => (!v ? '0' : /^#0{6}$/.test(v) ? '0x010101' : '0x' + v.slice(1).toLowerCase());
/* C statement for one action. cstr: text -> C string */
export function actionCode(design, a, cstr) {
	const SID = (id) => 'UI_SCREEN_' + id.toUpperCase(), o = 'ui_' + a.to, anim = 'ZL_UI_SCR_' + (a.anim || 'none').toUpperCase(), ms = Math.round(a.ms ?? 250);
	if (a.do === 'screen') return `ui_go_anim(${SID(a.to)}, ${anim}, ${ms});`;
	if (a.do === 'back') return `ui_previous_screen(${anim}, ${ms});`;
	if (['show', 'hide', 'toggle'].includes(a.do) && pops(find(design, a.to)?.w.type)) return `if (${o}) { zl_ui_hold_show(${o}, ${a.do === 'toggle' ? `!zl_ui_get_value(${o})` : +(a.do === 'show')}, true); ui_val_${a.to} = zl_ui_get_value(${o}); }`;
	if (a.do === 'show' || a.do === 'hide') return `if (${o}) zl_ui_set_hidden(${o}, ${a.do === 'hide'});`;
	if (a.do === 'toggle') return `if (${o}) zl_ui_set_hidden(${o}, !(${o}->flags & ZL_UI_HIDDEN));`;
	if (a.do === 'theme') return `ui_change_theme(ZL_UI_THEME_${a.to.toUpperCase()});`;
	if (a.do === 'setvar') return typeof a.value === 'string' ? `zl_ui_var_set_text(&ui_var_${a.to}, ${cstr(a.value)});` : `zl_ui_var_set(&ui_var_${a.to}, ${Math.round(a.value)});`;
	if (a.do === 'addvar') return `zl_ui_var_set(&ui_var_${a.to}, ui_var_${a.to}.value + (${Math.round(a.value)}));`;
	if (a.do === 'language') return `ui_set_language(${design.languages.list.indexOf(a.to)});`;
	if (DO[a.do][1] === 'film') {
		const f = design.screens.flatMap((s) => s.films || []).find((x) => x.id === a.to), n = `ui_film_${a.to}`;
		return a.do === 'film_stop' ? `zl_ui_timeline_stop(&${n});` : `zl_ui_timeline_play(&${n}, ${a.do === 'film_back'}, ${!!f.repeat});`;
	}
	if (a.do === 'keys') return `ui_group_now = ${a.value};`;
	if (a.do === 'monitor') return 'ui_monitor_on = !ui_monitor_on; zl_ui_monitor(ui_monitor_on);';
	if (a.do === 'snapshot') return `ui_take_picture(${a.to ? o : 'zl_ui_screen()'}, ${a.value ? cstr(a.value) : 'NULL'});`;
	if (a.do === 'paste') return `if (${o}) zl_ui_textarea_paste(${o});`;
	if (DO[a.do][1] === 'field') return `if (${o}) ${a.do === 'select' ? `zl_ui_textarea_select(${o}, 0, 65535);` : `ui_copy_text(${o}, ${a.do === 'cut'});`}`;
	if (TO_TYPES[DO[a.do][1]]) {
		const w = find(design, a.to).w, t = w.type, p10 = (v) => 10 ** (design.variables.find((q) => q.id === v)?.dec || 0), num = (v) => (typeof v === 'string' ? `ui_var_${v}.value${p10(v) > 1 ? ' / ' + p10(v) : ''}` : String(Math.trunc(v)));
		const text = (f) => { const ids = varsIn(design, a.value); return ids.length ? `{ static zl_ui_var *const v[] = { ${ids.map((x) => '&ui_var_' + x).join(', ')} }; char t[160]; ${f(`ui_fill_text(t, sizeof t, ${cstr(numberVars(a.value, ids))}, v, ${ids.length})`)} }` : f(cstr(a.value)); };
		const go = (c) => `if (${o}) ${c}`;
		if (a.do === 'push') return go(t === 'scope' ? `{ ${pushes(a).map(([s, v]) => `ui_scope_values_${a.to}[${s}] = (int16_t)(${num(v)});`).join(' ')} zl_ui_scope_add(${o}, ui_scope_values_${a.to}); }` : `{ ${pushes(a).map(([s, v]) => `zl_ui_chart_push(${o}, ${s}, (int16_t)(${num(v)}));`).join(' ')} }`);
		if (a.do === 'play' || a.do === 'pause') return go(`${t === 'video' ? 'zl_ui_video' : 'zl_ui_lottie'}_play(${o}, ${a.do === 'play'});`);
		if (a.do === 'restart') return go(t === 'video' ? `zl_ui_video_restart(${o}); zl_ui_video_play(${o}, true);` : `zl_ui_lottie_set_frame(${o}, 0); zl_ui_lottie_play(${o}, true);`);
		if (a.do === 'undo') return go(`zl_ui_paint_undo(${o});`);
		if (a.do === 'clear') return go(t === 'paint' ? `zl_ui_paint_clear(${o});` : t === 'log' ? `zl_ui_log_clear(${o});` : t === 'scope' ? `zl_ui_scope_clear(${o});` : `for (int s = 0; s < ${t === 'chart' ? w.props.series ?? 1 : 1}; s++) for (int i = 0; i < ${w.props.points ?? (t === 'chart' ? 12 : 16)}; i++) zl_ui_chart_set(${o}, s, i, ${Math.trunc(w.props.min ?? (t === 'chart' ? 0 : 30))});`);
		if (a.do === 'log') return go(text((x) => `zl_ui_log_add(${o}, ZL_UI_LOG_${(a.level || 'normal').toUpperCase()}, ${x});`));
		if (a.do === 'alarm') return go(text((x) => `zl_ui_alarms_raise(${o}, ${a.id}, ZL_UI_ALARM_${(a.level || 'error').toUpperCase()}, ${x}, "");`));
		if (a.do === 'alarm_gone') return go(`zl_ui_alarms_gone(${o}, ${a.id});`);
		if (a.do === 'alarm_ack') return go(`zl_ui_alarms_ack(${o}, ${a.id ?? -1});`);
		if (a.do === 'tint') return go(`zl_ui_image_set_tint(${o}, ${tintC(a.value)});`);
		return go(a.do === 'pin_clear' ? `zl_ui_pin_clear(${o});` : `zl_ui_pin_result(${o}, ${a.do === 'pin_ok'});`);
	}
	const type = find(design, a.to).w.type;
	if (a.do === 'text') return type === 'button' ? `if (${o}) zl_ui_label_set_text(zl_ui_child(${o}, 0), ${cstr(a.value)});` : `if (${o}) ${TEXT[type]}(${o}, ${cstr(a.value)});`;
	const k = setKind(type), v = Math.round(a.value), n = (get) => (a.do === 'add' ? `${get}(${o}) + (${v})` : String(v));
	if (hasRooms(type) && k === 'value') return `if (${o}) { zl_ui_hold_show(${o}, ${n('zl_ui_get_value')}, true); ui_val_${a.to} = zl_ui_get_value(${o}); }`;
	const keep = { slider: 1, arc: 1, knob: 1, spinbox: 1, rating: 1, bottomnav: 1, drive: 1 }[type] ? ` ui_val_${a.to} = zl_ui_get_value(${o});` : '';
	if (k === 'led') return `if (${o}) zl_ui_led_set(${o}, ${Math.max(0, Math.min(255, v))});`;
	if (k === 'checked') return `if (${o}) { zl_ui_set_checked(${o}, ${!!v}); ui_val_${a.to} = ${v ? 1 : 0}; }`;
	if (k === 'selected') return `if (${o}) { zl_ui_set_selected(${o}, ${n('zl_ui_get_selected')}, true); ui_val_${a.to} = zl_ui_get_selected(${o}); }`;
	return keep ? `if (${o}) { zl_ui_set_value(${o}, ${n('zl_ui_get_value')}, false);${keep} }` : `if (${o}) zl_ui_set_value(${o}, ${n('zl_ui_get_value')}, false);`;
}
export { find as findWidgetIn };
