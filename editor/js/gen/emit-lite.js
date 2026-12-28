/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* zerolag-ui lite emitter (Arduino Uno / Nano / Mega, 1-bit OLED): IR ->
 * ui_gen.h, ui_gen.c, ui_user.c. Each widget is a static zll_obj (22 bytes of
 * RAM), made with the same zll_* call and values as the preview engine
 * (engine/lite.c). Texts go to flash (PSTR + ZLL_PGM) on AVR boards, so they
 * cost no RAM. Lite widgets size themselves; Studio sets where they sit. */

import { LITE8, LITE16 } from '../core/icon-names.js';
import { cInt, cFixed, valText } from './ir.js';
import { cstr, ccom, genHeader } from './c.js';

const enc = new TextEncoder();
const u8 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
const i16 = (v) => ((v | 0) << 16) >> 16;
/* the design's own icons: "#" + hex (core/text.js liteIcon), each one array in flash */
let ownPics = null;
const ownPic = (n) => {
	if (!ownPics.has(n)) ownPics.set(n, `ui_icon_${ownPics.size + 1}`);
	return ownPics.get(n);
};
const i16pic = (n) => n[0] === '#' ? ownPic(n) : 'zll_i16_' + (n === 'settings' ? 'gear' : LITE16.includes(n) ? n : 'home');
const i8pic = (n) => n[0] === '#' ? ownPic(n) : 'zll_i8_' + (LITE8.includes(n) ? n : 'home');
const SYM8 = { home: 'ZLL_SYM_HOME', settings: 'ZLL_SYM_GEAR', wifi: 'ZLL_SYM_WIFI', bell: 'ZLL_SYM_BELL', heart: 'ZLL_SYM_HEART', play: 'ZLL_SYM_PLAY',
	/* not in lite's 8x8 symbols: the nearest one that is (as in the preview) */
	star: 'ZLL_SYM_OK', power: 'ZLL_SYM_BOLT' };
const WAVE = [40, 52, 61, 57, 45, 38, 44, 60, 72, 69, 58, 50, 55, 67, 80, 74];

export const LITE_EVENTS = new Set(['button', 'check', 'toggle', 'radio', 'list', 'roller', 'tabs', 'spinbox', 'slider', 'knob', 'calendar', 'msgbox', 'textinput', 'keypad', 'tile', 'iconbar', 'pin']);

/* engine/parse.c zs_line(): line idx, at most n-1 bytes */
function lineBytes(s, idx, n) {
	const b = enc.encode(valText(s));
	let i = 0;
	for (let k = 0; k < idx; k++) { while (i < b.length && b[i] !== 10) i++; if (i >= b.length) return null; i++; }
	const out = [];
	while (i < b.length && b[i] !== 10 && out.length < n - 1) out.push(b[i++]);
	return out;
}

/* "Name\nValue" -> "Name|Value" + rows-1 empty rows (engine/lite.c table_cells, 96 byte buffer) */
function tableCells(header, rows, cols) {
	const o = [], n = 96;
	for (let c = 0; c < cols; c++) {
		if (c && o.length < n - 1) o.push(124);
		const m = lineBytes(header, c, 32) || [];
		for (const ch of m) if (o.length < n - 1) o.push(ch);
	}
	for (let r = 1; r < rows; r++) {
		if (o.length < n - 1) o.push(10);
		for (let c = 1; c < cols && o.length < n - 1; c++) o.push(124);
	}
	return Uint8Array.from(o);
}

/* "1\n2\n3\n\n4\n5\n6" -> "123\n456" (engine/lite.c keypad_keys) */
function keypadKeys(map) {
	const b = enc.encode(valText(map)), o = [];
	for (let i = 0; i < b.length && o.length < 95; i++) {
		if (b[i] === 10) { if (b[i + 1] === 10) { o.push(10); i++; } } else o.push(b[i]);
	}
	return Uint8Array.from(o);
}

function msgText(title, text) {
	const a = enc.encode(valText(title)), b = enc.encode(valText(text)), o = [];
	for (let i = 0; i < a.length && o.length < 46; i++) o.push(a[i]);
	if (o.length && b.length) o.push(10);
	for (let i = 0; i < b.length && o.length < 94; i++) o.push(b[i]);
	return Uint8Array.from(o);
}

function hms(text, three) {
	const t = [0, 0, 0];
	let p = 0;
	for (const ch of valText(text)) {
		if (ch === ':') p = three ? (p === 0 ? 1 : 2) : 1;
		else if (ch >= '0' && ch <= '9') t[p] = t[p] * 10 + (ch.charCodeAt(0) - 48);
	}
	return t;
}

const T = (s) => `UI_T(${cstr(s)})`;   /* a text in flash on AVR */

function widget(w, data) {
	const p = w.p, I = (k, d) => cInt(p[k], d), S = (k, d) => (p[k] ?? d);
	const o = '&ui_' + w.id, cb = LITE_EVENTS.has(w.type) ? 'cb_' + w.id : 'NULL';
	const x = u8(w.x), y = u8(w.y), ww = u8(w.w), hh = u8(w.h);
	const L = [];
	const add = (s) => L.push(s);
	switch (w.type) {
	case 'label': {
		const a = S('align', 'left');
		const f = [a === 'center' ? 'ZLL_CENTER' : a === 'right' ? 'ZLL_RIGHT' : '', I('inverted', 0) ? 'ZLL_INVERT' : ''].filter(Boolean);
		add(`zll_label(${o}, ${x}, ${y}, ${T(S('text', ''))}, ${[...f, 'UI_PGM'].join(' | ')});`);
		if (f.length) add(`ui_${w.id}.w = ${ww};`);
		break;
	}
	case 'marquee': add(`zll_marquee(${o}, ${x}, ${y}, ${ww}, ${T(S('text', ''))}, UI_PGM);`); break;
	case 'button': add(`zll_button(${o}, ${x}, ${y}, ${ww}, ${T(S('text', 'OK'))}, UI_PGM, ${cb});`); break;
	case 'frame': add(`zll_frame(${o}, ${x}, ${y}, ${ww}, ${hh}, ${T(S('title', ''))}, UI_PGM);`); break;
	case 'separator': add(`zll_separator(${o}, ${y});`, ); add(`ui_${w.id}.x = ${x}; ui_${w.id}.w = ${ww};`); break;
	case 'icon': add(S('px', '16') === '8' ? `zll_icon(${o}, ${x}, ${y}, ${i8pic(S('symbol', 'home'))}, 8, 8);` : `zll_icon(${o}, ${x}, ${y}, ${i16pic(S('symbol', 'home'))}, 16, 16);`); break;
	case 'image': {
		const s = S('src', '');
		if (s[0] !== '#') { add(`zll_frame(${o}, ${x}, ${y}, ${ww}, ${hh}, ${T('Image')}, UI_PGM);   ${ccom('no picture chosen in Studio yet')}`); break; }
		add(`zll_icon(${o}, ${x}, ${y}, ${ownPic('#' + s.slice(5))}, ${parseInt(s.slice(1, 3), 16)}, ${parseInt(s.slice(3, 5), 16)});`);
		break;
	}
	case 'icon_big': add(`zll_icon_big(${o}, ${x}, ${y}, ${i16pic(S('symbol', 'home'))}, 16, 16, ${u8(I('scale', 2))});`); break;
	case 'symbol': add(`zll_symbol(${o}, ${x}, ${y}, ${SYM8[S('symbol', 'home')] || 'ZLL_SYM_HOME'});`); break;
	case 'check': case 'toggle': case 'radio': {
		const on = I('checked', w.type === 'radio' ? 0 : 1) ? 'true' : 'false';
		add(`zll_${w.type}(${o}, ${x}, ${y}, ${T(w.type === 'toggle' ? '' : S('text', ''))}, UI_PGM, ${on}, ${cb});`);
		break;
	}
	case 'list': add(`zll_list(${o}, ${x}, ${y}, ${ww}, ${hh}, ${T(S('items', ''))}, UI_PGM, ${cb});`); break;
	case 'roller': add(`zll_roller(${o}, ${x}, ${y}, ${ww}, ${T(S('items', ''))}, UI_PGM, ${i16(I('selected', 0))}, ${cb});`); break;
	case 'tabs': add(`zll_tabs(${o}, ${y}, ${T(S('items', ''))}, UI_PGM, ${cb});`); add(`ui_${w.id}.val = ${i16(I('selected', 0))};`); break;
	case 'spinbox': add(`zll_spinbox(${o}, ${x}, ${y}, ${ww}, ${T('')}, UI_PGM, ${i16(I('min', 0))}, ${i16(I('max', 100))}, ${i16(I('value', 12))}, ${i16(I('step', 1))}, ${cb});`); break;
	case 'bar': add(`zll_bar(${o}, ${x}, ${y}, ${ww}, ${hh}, ${i16(I('min', 0))}, ${i16(I('max', 100))}, ${i16(I('value', 60))});`); break;
	case 'slider': add(`zll_slider(${o}, ${x}, ${y}, ${ww}, ${i16(I('min', 0))}, ${i16(I('max', 100))}, ${i16(I('value', 40))}, ${cb});`); break;
	case 'number': {
		const v = cFixed(p.value, 0);
		add(`zll_number(${o}, ${x}, ${y}, ${ww}, ${cstr(S('text', ''))}, 0, ${i16(v.val)}, ${v.dec}, ${cstr(enc.encode(S('unit', '')).slice(0, 95))});   ${ccom('texts stay in RAM: lite reads the unit from RAM')}`);
		break;
	}
	case 'bignum': { const v = cFixed(p.value, 0); add(`zll_bignum(${o}, ${x}, ${y}, ${u8(I('scale', 3))}, ${i16(v.val)}, ${v.dec});`); break; }
	case 'seg7': {
		const s = S('text', '0');
		let digits = 0, val = 0, d = 0, seen = false;
		for (const ch of s) if (ch >= '0' && ch <= '9') digits++;
		for (const ch of s) { if (ch === '.') seen = true; else if (ch >= '0' && ch <= '9') { val = val * 10 + (ch.charCodeAt(0) - 48); if (seen) d++; } }
		add(`zll_seg7(${o}, ${x}, ${y}, ${u8(hh < 10 ? 10 : hh)}, ${u8(digits || 1)}, ${i16(val)}, ${d & 255});`);
		break;
	}
	case 'progress_text': add(`zll_progress_text(${o}, ${x}, ${y}, ${ww}, ${i16(I('value', 63))});`); break;
	case 'level': { const sg = I('segments', 8); add(`zll_level(${o}, ${x}, ${y}, ${ww}, ${hh}, ${i16(Math.trunc(I('value', 5) * 100 / (sg > 0 ? sg : 1)))});`); break; }
	case 'gauge': add(`zll_gauge(${o}, ${x}, ${y}, ${ww}, ${i16(I('min', 0))}, ${i16(I('max', 100))}, ${i16(I('value', 60))});`); break;
	case 'knob': add(`zll_knob(${o}, ${x}, ${y}, ${ww}, ${i16(I('min', 0))}, ${i16(I('max', 100))}, ${i16(I('value', 40))}, ${cb});`); break;
	case 'thermo': add(`zll_thermo(${o}, ${x}, ${y}, ${hh}, ${i16(I('min', -10))}, ${i16(I('max', 50))}, ${i16(I('value', 24))});`); break;
	case 'compass': add(`zll_compass(${o}, ${x}, ${y}, ${ww}, ${i16(I('heading', 45))});`); break;
	case 'clock': {
		const [h, m, s] = hms(S('text', '12:45'), true);
		add(`zll_clock(${o}, ${x}, ${y}, ${u8(I('scale', 1))}, ${I('seconds', 0) ? 'true' : 'false'});`);
		add(`zll_clock_set(${o}, ${u8(h)}, ${u8(m)}, ${u8(s)});`);
		break;
	}
	case 'aclock': add(`zll_aclock(${o}, ${x}, ${y}, ${ww});`); add(`zll_clock_set(${o}, ${u8(I('h', 10))}, ${u8(I('m', 10))}, 0);`); break;
	case 'calendar': add(`zll_calendar(${o}, ${x}, ${y}, ${i16(I('year', 2026))}, ${u8(I('month', 12))}, ${u8(I('day', 27))}, ${cb});`); break;
	case 'spark': {
		const n = ww > 64 ? 64 : ww;
		const v = Array.from({ length: n }, (_, k) => Math.trunc(WAVE[k % 16] * (hh > 1 ? hh - 1 : 1) / 100) & 255);
		data.push(`static uint8_t ui_data_${w.id}[${Math.max(n, 1)}] = { ${v.join(', ') || '0'} };   /* sample values; zll_spark reads them */`);
		add(`zll_spark(${o}, ${x}, ${y}, ${n}, ${hh}, ui_data_${w.id});`);
		break;
	}
	case 'chart': case 'barchart': {
		let n = I('points', 16); if (n > 64) n = 64; if (n < 1) n = 1;
		data.push(`static uint8_t ui_data_${w.id}[${n}] = { ${Array.from({ length: n }, (_, k) => WAVE[k % 16]).join(', ')} };   /* sample values 0..100; zll_chart_push() adds yours */`);
		add(`zll_${w.type}(${o}, ${x}, ${y}, ${ww}, ${hh}, ui_data_${w.id}, ${n});`);
		break;
	}
	case 'table': add(`zll_table(${o}, ${x}, ${y}, ${ww}, ${T(tableCells(S('header', ''), I('rows', 3), I('cols', 2)))}, ZLL_INVERT | UI_PGM);`); break;
	case 'scrollbar': add(`zll_scrollbar(${o}, ${x}, ${y}, ${hh}, 100, 30, ${i16(Math.trunc(I('value', 20) * 70 / 100))});`); break;
	case 'dots': add(`zll_dots(${o}, ${x}, ${y}, ${ww}, ${u8(I('count', 4))}, ${u8(I('current', 0))});`); break;
	case 'stepper': add(`zll_stepper(${o}, ${x}, ${y}, ${ww}, ${u8(I('steps', 4))}, ${u8(I('current', 1))});`); break;
	case 'statusbar': {
		add(`zll_statusbar(${o}, ${T(S('title', ''))}, UI_PGM, ${i16(I('battery', 80))}, ${i16(I('wifi', 3))});`);
		const [h, m] = hms(S('time', ''), false);
		add(`zll_clock_set(${o}, ${u8(h)}, ${u8(m)}, 0);`);
		break;
	}
	case 'battery': add(`zll_battery(${o}, ${x}, ${y}, ${i16(I('value', 70))});`); break;
	case 'signal': add(`zll_signal(${o}, ${x}, ${y}, ${i16(I('bars', 3))});`); break;
	case 'spinner': add(`zll_spinner(${o}, ${x}, ${y});`); break;
	case 'led': { const s = S('state', 'on'); add(`zll_led(${o}, ${x}, ${y}, ${T(S('text', ''))}, UI_PGM, ${s === 'off' ? 0 : s === 'blink' ? 2 : 1});`); break; }
	case 'msgbox': add(`zll_msgbox(${o}, ${T(msgText(S('title', ''), S('text', '')))}, ${T(S('buttons', 'OK'))}, UI_PGM, ${cb});`); break;
	case 'toast': add(`zll_toast(${o}, ${T(S('text', ''))}, UI_PGM, 2000);`); break;
	case 'alert': add(`zll_alert(${o}, ${y}, ${T(S('text', ''))}, UI_PGM);`); break;
	case 'textinput': {
		const b = enc.encode(S('text', '')).slice(0, 32);
		data.push(`static char ui_text_${w.id}[33] = ${cstr(b)};   /* the text the user types */`);
		add(`zll_textinput(${o}, ${x}, ${y}, ${ww}, ui_text_${w.id}, 32, ${cb});`);
		break;
	}
	case 'tile': add(`zll_tile(${o}, ${x}, ${y}, ${ww}, ${i16pic(S('icon', 'bulb'))}, ${T(S('text', ''))}, UI_PGM, ${I('checked', 1) ? 'true' : 'false'}, ${cb});`); break;
	case 'iconbar': {
		const ic = valText(S('icons', '')).split('\n').slice(0, 10).map((n) => i8pic(n.slice(0, 23)));
		data.push(`static const uint8_t *const ui_data_${w.id}[] = { ${ic.join(', ')} };`);
		add(`zll_iconbar(${o}, ${y}, ui_data_${w.id}, ${ic.length}, ${cb});`);
		add(`ui_${w.id}.val = ${i16(I('selected', 0))};`);
		break;
	}
	case 'pin': {
		const n = Math.max(1, Math.min(9, I('digits', 4)));
		data.push(`char ui_data_${w.id}[${n + 1}];   /* the digits the user typed */`);
		add(`zll_pin(${o}, ${x}, ${y}, ui_data_${w.id}, ${n}, ${cb});`);
		break;
	}
	case 'tank': add(`zll_tank(${o}, ${x}, ${y}, ${ww}, ${hh}, ${i16(I('min', 0))}, ${i16(I('max', 100))}, ${i16(I('value', 60))});`); break;
	case 'log': {
		const c = Math.max(1, Math.min(21, Math.trunc(ww / 6))), r = Math.max(1, Math.min(8, Math.trunc(hh / 8)));
		data.push(`static char ui_data_${w.id}[${c * r}];`);
		add(`zll_log(${o}, ${x}, ${y}, ui_data_${w.id}, ${r}, ${c});`);
		for (let i = 0, b; (b = lineBytes(S('text', ''), i, 32)); i++) add(`zll_log_add(${o}, ${T(Uint8Array.from(b))}, UI_PGM);`);
		break;
	}
	case 'keypad': add(`zll_keypad(${o}, ${x}, ${y}, ${ww}, ${hh}, ${T(keypadKeys(S('map', '')))}, UI_PGM, ${cb});`); break;
	default: return null;
	}
	add(`ui_${w.id}.x = ${x}; ui_${w.id}.y = ${y};`);
	if (w.hidden) add(`ui_${w.id}.flags |= ZLL_HIDDEN;`);
	return L;
}

export function emitLite(ir) {
	const known = ir.screens.flatMap((s) => s.widgets).filter((w) => w.known);
	const events = known.filter((w) => LITE_EVENTS.has(w.type));
	const SID = (s) => 'UI_SCREEN_' + s.id.toUpperCase();
	const data = [];
	ownPics = new Map();
	const builds = ir.screens.map((s) => {
		const out = [`/* screen "${s.name.replace(/\*\//g, '* /')}" */`, `static void build_${s.id}(void)`, '{'];
		for (const w of s.widgets) {
			const body = w.known ? widget(w, data) : null;
			if (!body) { out.push(`\t${ccom(`"${w.id}": widget type "${w.type}" is not in zerolag-ui lite, skipped`)}`); continue; }
			out.push(`\t/* ${w.id}: ${w.name} */`);
			for (const l of body) out.push('\t' + l);
			out.push(`\tzll_add(&ui_scr_${s.id}, &ui_${w.id});`);
		}
		out.push('}');
		return out.join('\n');
	});
	const ink = ir.theme.top ? `yellow + blue OLED (${ir.theme.top} top rows, ${ir.theme.ink})` : `${ir.theme.name} (${ir.theme.ink})`;
	const h = [genHeader('ui_gen.h', ir, 'your UI as C code for zerolag-ui lite. Written new on every export: do not edit, put your code in ui_user.c.'), '',
		'#ifndef UI_GEN_H', '#define UI_GEN_H', '#include "zl_lite.h"', '', '#ifdef __cplusplus', 'extern "C" {', '#endif', '',
		`#define UI_SCREEN_W ${ir.display.w}`, `#define UI_SCREEN_H ${ir.display.h}`, `/* OLED colour in Studio: ${ink} */`, '',
		'enum {', ...ir.screens.map((s) => `\t${SID(s)},   /* ${s.name.replace(/\*\//g, '* /')} */`), '\tUI_SCREEN_COUNT', '};', '',
		...ir.screens.map((s) => `extern zll_screen ui_scr_${s.id};`), '',
		'/* widgets: read a value with ui_<name>.val, change it with zll_set_value(&ui_<name>, v) */',
		...known.map((w) => `extern zll_obj ui_${w.id};`),
		...known.filter((w) => w.type === 'pin').map((w) => `extern char ui_data_${w.id}[];   /* the digits typed; zll_set_value(&ui_${w.id}, 0) empties it */`), '',
		'void ui_init(void);          /* after zll_init(): builds every screen and shows the first */',
		'void ui_show(int screen);    /* safe from callbacks */',
		'int  ui_current(void);',
		...ir.screens.map((s) => `static inline void ui_show_${s.id}(void) { ui_show(${SID(s)}); }`), '',
		'/* your code (ui_user.c); each has an empty default */',
		'void ui_user_init(void);',
		...events.map((w) => `void ui_on_${w.id}(zll_obj *o, uint8_t ev);   /* ev: ZLL_EV_CLICK, ZLL_EV_CHANGE or ZLL_EV_BACK */`), '',
		'#ifdef __cplusplus', '}', '#endif', '#endif', ''].join('\n');
	const c = [genHeader('ui_gen.c', ir, 'your UI as C code for zerolag-ui lite. Written new on every export: do not edit, put your code in ui_user.c.'), '',
		'#include "ui_gen.h"', '',
		'#ifdef __AVR__', '#define UI_T(s) PSTR(s)          /* texts in flash: no RAM used */', '#define UI_PGM ZLL_PGM', '#else', '#define UI_T(s) (s)', '#define UI_PGM 0', '#endif',
		'#if defined(__GNUC__) || defined(__clang__)', '#define UI_WEAK __attribute__((weak))', '#else', '#define UI_WEAK', '#endif', '',
		...ir.screens.map((s) => `zll_screen ui_scr_${s.id};`),
		...known.map((w) => `zll_obj ui_${w.id};`), '',
		...[...ownPics].map(([hex, n]) => `static const uint8_t ${n}[${(hex.length - 1) / 2}] ZLL_PROGMEM = { ${hex.slice(1).match(/../g).map((h) => '0x' + h).join(', ')} };   /* your own icon or picture */`), ...data, data.length ? '' : null,
		'static int ui_cur = -1;', '',
		'UI_WEAK void ui_user_init(void) {}',
		...events.flatMap((w) => [`UI_WEAK void ui_on_${w.id}(zll_obj *o, uint8_t ev) { (void)o; (void)ev; }`,
			`static void cb_${w.id}(zll_obj *o, uint8_t ev) { ui_on_${w.id}(o, ev); }`]), '',
		...builds.flatMap((b) => [b, '']),
		'void ui_show(int screen)', '{', '\tswitch (screen) {', ...ir.screens.map((s) => `\tcase ${SID(s)}: zll_show(&ui_scr_${s.id}); break;`),
		'\tdefault: return;', '\t}', '\tui_cur = screen;', '}', '', 'int ui_current(void) { return ui_cur; }', '',
		'void ui_init(void)', '{', ...ir.screens.map((s) => `\tbuild_${s.id}();`), '\tui_show(0);', '\tui_user_init();', '}', ''].filter((l) => l !== null).join('\n');
	const u = ['/* ui_user.c: YOUR code for the UI "' + String(ir.name).replace(/\*\//g, '* /') + '" (zerolag-ui lite).',
		' * zerolag-ui Studio writes this file only once, on the first export, and never over it.',
		' * Every function here is optional. New widgets get an empty default in ui_gen.c. */', '',
		'#include "ui_gen.h"', '', 'void ui_user_init(void)', '{', '\t/* runs once after the first screen is shown */', '}', ''];
	for (const w of events) {
		const hint = w.type === 'button' && ir.screens.length > 1 ? `/* go to another screen: ui_show_${ir.screens[1].id}(); */` : `/* ui_${w.id}.val has the value */`;
		u.push(`void ui_on_${w.id}(zll_obj *o, uint8_t ev)`, '{', '\t(void)o;', `\tif (ev == ${['button', 'msgbox', 'calendar', 'list', 'keypad', 'pin'].includes(w.type) ? 'ZLL_EV_CLICK' : 'ZLL_EV_CHANGE'}) {`, `\t\t${hint}`, '\t}', '}', '');
	}
	return { 'ui_gen.h': h, 'ui_gen.c': c, 'ui_user.c': u.join('\n') };
}
