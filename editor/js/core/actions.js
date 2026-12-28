/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Events without code: "when this happens, do that". A widget and a screen can
 * have a list of actions: { when, do, to, ... }. The same list is used by the
 * Play mode and the preview (render/player.js), by the C code generator
 * (actionCode) and by the Command API. zerolag-ui (full edition) only. */

/* when -> [label, C test, number that the engine sends (engine/play.c)] */
export const WHEN = {
	click: ['Tapped', 'e->code == ZL_UI_EV_CLICKED', 1],
	double: ['Double-tapped', 'e->code == ZL_UI_EV_DOUBLE_CLICKED', 2],
	long: ['Held', 'e->code == ZL_UI_EV_LONG_PRESSED', 3],
	repeat: ['While held (10 times a second)', 'e->code == ZL_UI_EV_LONG_REPEAT', 4],
	change: ['Its value changes', 'e->code == ZL_UI_EV_VALUE_CHANGED', 5],
	ready: ['Input finished (PIN, swipe, Enter)', 'e->code == ZL_UI_EV_READY', 10],
	swipe_left: ['Swiped left', 'e->code == ZL_UI_EV_SWIPE && e->param == ZL_UI_SWIPE_LEFT', 6],
	swipe_right: ['Swiped right', 'e->code == ZL_UI_EV_SWIPE && e->param == ZL_UI_SWIPE_RIGHT', 7],
	swipe_up: ['Swiped up', 'e->code == ZL_UI_EV_SWIPE && e->param == ZL_UI_SWIPE_UP', 8],
	swipe_down: ['Swiped down', 'e->code == ZL_UI_EV_SWIPE && e->param == ZL_UI_SWIPE_DOWN', 9],
};
export const SCREEN_WHEN = { open: ['It opens', '', 0], ...Object.fromEntries(['swipe_left', 'swipe_right', 'swipe_up', 'swipe_down'].map((k) => [k, WHEN[k]])) };
/* do -> [label, what "to" is] */
export const DO = {
	screen: ['Go to a screen', 'screen'], back: ['Go back', ''],
	show: ['Show a widget', 'widget'], hide: ['Hide a widget', 'widget'], toggle: ['Show or hide a widget', 'widget'],
	set: ['Set a value', 'value'], add: ['Add to a value', 'value'], text: ['Set a text', 'text'], theme: ['Change the theme', 'theme'],
	setvar: ['Set a variable', 'variable'], addvar: ['Add to a variable', 'variable'], language: ['Change the language', 'language'],
	film: ['Play an animation', 'film'], film_back: ['Play an animation backwards', 'film'], film_stop: ['Stop an animation', 'film'],
	select: ['Select a text', 'field'], copy: ['Copy a text', 'field'], cut: ['Cut a text', 'field'], paste: ['Paste into a text area', 'field'],
	keys: ['Knob or keys move in a group', 'group'], snapshot: ['Take a picture of the screen', 'picture'], monitor: ['Show or hide the speed monitor', ''],
};
/* the order is zerolag-ui's ZL_UI_SCR_* */
export const ANIMS = { none: 'At once', fade: 'Fade', move_left: 'Move left', move_right: 'Move right', move_up: 'Move up', move_down: 'Move down',
	over_left: 'Over it, from the right', over_right: 'Over it, from the left', over_up: 'Over it, from below', over_down: 'Over it, from above',
	away_left: 'Old one leaves left', away_right: 'Old one leaves right', away_up: 'Old one leaves up', away_down: 'Old one leaves down' };
export const animNumber = (a) => Math.max(0, Object.keys(ANIMS).indexOf(a || 'none'));

const VALUE = 'slider bar arc knob progress_ring spinbox rating level gauge thermometer tank bignum bottomnav drive'.split(' ');
const CHECKED = 'checkbox radio switch tile settings_row imgbutton'.split(' '), SELECTED = 'segmented dropdown roller tabview'.split(' ');
export const setKind = (type) => (VALUE.includes(type) ? 'value' : CHECKED.includes(type) ? 'checked' : SELECTED.includes(type) ? 'selected' : type === 'led' ? 'led' : null);
export const TEXT = { label: 'zl_ui_label_set_text', textarea: 'zl_ui_textarea_set_text', marquee: 'zl_ui_marquee_set_text', segment_display: 'zl_ui_segment_display_set', appbar: 'zl_ui_appbar_set_title', qrcode: 'zl_ui_qrcode_set', arctext: 'zl_ui_arctext_set_text', button: 'button' };
export const canText = (type) => type in TEXT;
/* may this widget be the "to" of that action? */
export const canTarget = (what, type) => (what === 'text' ? canText(type) : what === 'select' || what === 'copy' || what === 'cut' || what === 'paste' ? type === 'textarea' : what === 'set' || what === 'add' ? !!setKind(type) && !(what === 'add' && setKind(type) === 'checked') : true);

const find = (design, id) => { for (const s of design.screens) { const w = s.widgets.find((x) => x.id === id); if (w) return { s, w }; } return null; };

/* what is wrong with an action, or '' */
export function actionProblem(design, screen, owner, a, themes) {
	const W = owner ? WHEN : SCREEN_WHEN;
	if (!W[a.when]) return `when must be one of ${Object.keys(W).join(', ')}`;
	if (!DO[a.do]) return `do must be one of ${Object.keys(DO).join(', ')}`;
	const kind = DO[a.do][1];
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
}
/* the actions that still work (their screen or widget is there) */
export const liveActions = (design, screen, owner) => (owner || screen).actions?.filter((a) => !actionProblem(design, screen, owner, a)) || [];

/* C statement for one action. cstr: text -> C string */
export function actionCode(design, a, cstr) {
	const SID = (id) => 'UI_SCREEN_' + id.toUpperCase(), o = 'ui_' + a.to, anim = 'ZL_UI_SCR_' + (a.anim || 'none').toUpperCase(), ms = Math.round(a.ms ?? 250);
	if (a.do === 'screen') return `ui_go_anim(${SID(a.to)}, ${anim}, ${ms});`;
	if (a.do === 'back') return `ui_previous_screen(${anim}, ${ms});`;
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
	const type = find(design, a.to).w.type;
	if (a.do === 'text') return type === 'button' ? `if (${o}) zl_ui_label_set_text(zl_ui_child(${o}, 0), ${cstr(a.value)});` : `if (${o}) ${TEXT[type]}(${o}, ${cstr(a.value)});`;
	const k = setKind(type), v = Math.round(a.value), n = (get) => (a.do === 'add' ? `${get}(${o}) + (${v})` : String(v));
	const keep = { slider: 1, arc: 1, knob: 1, spinbox: 1, rating: 1, bottomnav: 1, drive: 1 }[type] ? ` ui_val_${a.to} = zl_ui_get_value(${o});` : '';
	if (k === 'led') return `if (${o}) zl_ui_led_set(${o}, ${Math.max(0, Math.min(255, v))});`;
	if (k === 'checked') return `if (${o}) { zl_ui_set_checked(${o}, ${!!v}); ui_val_${a.to} = ${v ? 1 : 0}; }`;
	if (k === 'selected') return `if (${o}) { zl_ui_set_selected(${o}, ${n('zl_ui_get_selected')}, true); ui_val_${a.to} = zl_ui_get_selected(${o}); }`;
	return keep ? `if (${o}) { zl_ui_set_value(${o}, ${n('zl_ui_get_value')}, false);${keep} }` : `if (${o}) zl_ui_set_value(${o}, ${n('zl_ui_get_value')}, false);`;
}
export { find as findWidgetIn };
