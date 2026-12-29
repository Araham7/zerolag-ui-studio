/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* zerolag-ui (full edition) emitter: IR -> ui_gen.h, ui_gen.c, ui_user.c.
 * Every widget is written with the same zerolag-ui calls, in the same order
 * and with the same values as the preview engine (engine/full.c), so the
 * board shows the pixels that Studio shows. tests/export.test.mjs builds the
 * output natively and checks it against the WebAssembly preview, pixel for
 * pixel, for every widget. */

import { rtlLangs, languages, translations, varsIn, numberVars, textKey, findVar, printVar, OPS } from '../core/data.js';
import { toCName } from '../core/model.js';
import { spaceCode, innerSize } from '../core/space.js';
import { filmTables, MOVE_C, curves } from '../core/films.js';
import { lookCode } from '../core/look.js';
import { fxCode } from '../core/fx.js';
import { findMedia, meshParts, mediaBytes } from '../core/media.js';
import { FX_MOVES } from '../core/films.js';
import { WHEN, TEXT, TWO, setKind, actionCode, tintC } from '../core/actions.js';
import { pageC, pops, flows, pagesOf } from '../core/nest.js';
import { scrollC } from '../core/links.js';
import { valText, cInt, cFixed, cColor, lines } from './ir.js';
import { PART_C } from '../../plugins/zerolag-ui/parts.js';
import { THEME_COLOURS } from '../core/theme.js';
import { findTtf, ttfLetters, unb64, expandIcons, CP_ICON, OWN_ICON0, FONT_SIZES, ownSets, unpackGlyphs, kbLangs } from '../core/text.js';
import { imageData, imageBytes } from '../image/store.js';
import { pixelFormat, cBytes, cWords } from '../image/formats.js';
import { cstr as rawstr, ccom, hex6, genHeader } from './c.js';

const pick = (v, names, def) => { const i = names.indexOf(v); return i < 0 ? def : i; };
const LAYOUT = ['ZL_UI_LAYOUT_NONE', 'ZL_UI_LAYOUT_ROW', 'ZL_UI_LAYOUT_COLUMN'];
const ALIGN = ['ZL_UI_ALIGN_LEFT', 'ZL_UI_ALIGN_CENTER', 'ZL_UI_ALIGN_RIGHT'];
const MODE = ['ZL_UI_LABEL_WRAP', 'ZL_UI_LABEL_CLIP', 'ZL_UI_LABEL_DOTS', 'ZL_UI_LABEL_SCROLL'];
const KIND = ['ZL_UI_BTN_FILLED', 'ZL_UI_BTN_OUTLINE', 'ZL_UI_BTN_TEXT', 'ZL_UI_BTN_DANGER', 'ZL_UI_BTN_ROUND'];
const KB = ['ZL_UI_KB_LOWER', 'ZL_UI_KB_UPPER', 'ZL_UI_KB_SYMBOLS', 'ZL_UI_KB_NUMBER'];
const CHART = ['ZL_UI_CHART_LINE', 'ZL_UI_CHART_BAR', 'ZL_UI_CHART_AREA', 'ZL_UI_CHART_CURVE', 'ZL_UI_CHART_STACKED', 'ZL_UI_CHART_SCATTER'];
const FONTS = ['small', 'normal', 'large', 'title', 'huge'];
const bool = (v) => (v ? 'true' : 'false');

/* A C string; icon characters are written by name: ZL_UI_ICON_SAVE " Save" */
let OWN = [];   /* the design's own icon ids while a design is written */
let TR = new Set();   /* texts of the design that have translations */
const cstr = (s) => (TR.has(String(s ?? '')) ? `zl_ui_tr(${rawc(s)})` : rawc(s));
function rawc(s) {
	const t = String(s ?? ''), out = [];
	let run = '';
	for (const ch of t) {
		const c = ch.codePointAt(0), n = CP_ICON.get(c), own = c >= OWN_ICON0 && OWN[c - OWN_ICON0];
		if (!n && !own) { run += ch; continue; }
		if (run) out.push(rawstr(run));
		run = '';
		out.push(own ? 'UI_ICON_' + own.toUpperCase() : 'ZL_UI_ICON_' + n.toUpperCase());
	}
	if (run || !out.length) out.push(rawstr(run));
	return out.join(' ');
}
const orNull = (s) => (s ? cstr(s) : 'NULL');
const isIcon = (ch) => { const c = ch?.codePointAt(0) || 0; return (c >= 0xE000 && c < 0xE100) || (c >= OWN_ICON0 && c < OWN_ICON0 + 0x900); };
/* ":home: Home" -> [icon, text] (engine/full.c lead_icon) */
const lead = (s) => (isIcon(s[0]) ? [cstr(s[0]), s.slice(1).replace(/^ +/, '')] : ['NULL', s]);
/* "a|b|c" -> at most max parts (engine/full.c parts) */
function split(s, max) { const p = s.split('|'); return p.length <= max ? p : [...p.slice(0, max - 1), p.slice(max - 1).join('|')]; }

/* the font of an icon widget (engine/fonts.c zs_icon_font) */
function iconFont(ir, s, h) {
	const c = s.codePointAt(0) || 0;
	if (c >= OWN_ICON0 && ir.fonts.icons.length) return `&ui_icons_${Math.max(...ir.fonts.icons.filter((p) => p <= h), ir.fonts.icons[0])}`;
	return h >= 24 ? '&zl_ui_icons_24' : '&zl_ui_icons_16';
}
/* an own font in the size of a theme font (engine/fonts.c zs_own_font) */
const ownFont = (ir, id, def, size) => (id && ir.fonts.fonts.includes(id) ? `&ui_font_${id}_${ir.metrics.font[size]}` : def);

/* the design's own fonts and icons as C tables (the end of ui_gen.c), and the lines that add
 * every font the design needs (core/text.js fontPlan) */
function fontCode(ir) {
	const plan = ir.fonts, A = ir.design.assets || { fonts: [], icons: [] };
	const add = [], decl = [], theme = [], sizes = new Set(Object.values(ir.metrics.font));
	const sets = ownSets(ir.design, plan).filter((s) => !s.name || sizes.has(s.px));
	if (plan.scripts.length) add.push('\t/* the languages of this design */');
	for (const n of plan.add) add.push(n.startsWith('icons_') ? `\tzl_ui_icons_add(&zl_ui_${n});` : `\tzl_ui_font_add(&zl_ui_font_${n});`);
	if (plan.thai) add.push('\tzl_ui_use_thai_words();');
	for (const p of plan.icons) add.push(`\tzl_ui_icons_add(&ui_icons_${p});`);
	if (plan.icons.length) decl.push('/* your own icons: use them in any text */', ...A.icons.map((ic, i) => `#define UI_ICON_${ic.id.toUpperCase()} ${rawstr(String.fromCodePoint(OWN_ICON0 + i + (ir.iconShift || 0)))}`));
	const cname = (s) => (s.name ? `ui_font_${s.name}_${s.px}` : `ui_icons_${s.px}`);
	if (sets.length) decl.push(`extern const zl_ui_font ${sets.map(cname).join(', ')};`, '');
	if (plan.app) {
		const m = ir.metrics.font;
		theme.push('\t{', '\t\tzl_ui_theme t = *zl_ui_theme_get();   /* your font for the whole app */',
			...['small', 'normal', 'large', 'title', 'huge'].map((k) => `\t\tt.${k} = &ui_font_${plan.app}_${m[k]};`), '\t\tzl_ui_set_theme(&t);', '\t}');
	}
	const pics = imageCode(ir, decl) + mediaCode(ir, decl) + ttfCode(ir, theme);
	if (!sets.length) return { add, decl, theme, file: pics, fwd: findTtf(ir.design) };
	const wrap = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push('\t' + a.slice(i, i + n).join(',') + ','); return o; };
	const near = (px) => FONT_SIZES.reduce((a, b) => (Math.abs(b - px) < Math.abs(a - px) ? b : a));
	const credits = A.fonts.filter((f) => plan.fonts.includes(f.id)).map((f) => ` * - ${String(f.name).replace(/\*\//g, '')}: ${String(f.license || 'license: see where you got the font').replace(/\*\//g, '')}`)
		.concat(plan.icons.length ? A.icons.map((i) => ` * - icon ${i.id}: ${String(i.license || 'your SVG').replace(/\*\//g, '')}`) : []);
	const body = sets.flatMap((s) => {
		const g = unpackGlyphs(s.set), n = cname(s), bits = [];
		const gl = g.map((x) => { const o = bits.length; bits.push(...x.bits); return `{${o},${x.adv},${x.w},${x.h},${x.x},${x.y}}`; });
		return [`/* ${s.name || 'icons'}, ${s.px} px: ${g.length} characters */`, `static const uint8_t ${n}_px[] = {`, ...(bits.length ? wrap(bits, 32) : ['\t0']), '};',
			`static const uint32_t ${n}_cp[] = {`, ...wrap(g.map((x) => (s.name ? x.cp : x.cp + (ir.iconShift || 0))), 24), '};', `static const zl_ui_glyph ${n}_gl[] = {`, ...wrap(gl, 8), '};',
			`const zl_ui_font ${n} = { ${s.set.line_h}, ${s.set.base}, 4, ${g.length}, ${n}_cp, ${n}_gl, ${n}_px, ${s.name ? '&zl_ui_font_' + near(s.px) : 'NULL'}, NULL, ${s.px} };`, ''];
	});
	return { add, decl, theme, file: ['/* ------------------------------------------------ your own fonts and icons, as pictures',
		' * These shapes come from other people\'s fonts and icons and keep their licenses:', ...credits, ' */', '', ...body].join('\n') + pics, fwd: findTtf(ir.design) };
}

/* files that the board draws or plays itself; those that it reads from the SD card are not in the program */
const MOVING = ['svg', 'lottie', 'video', 'model3d'];
function mediaCode(ir, decl) {
	const o = [], used = new Set(ir.screens.flatMap((s) => s.widgets.filter((w) => MOVING.includes(w.type) && (w.type === 'model3d' ? w.p.shape === 'file' : !w.p.file)).map((w) => w.p.src)));
	for (const id of ir.fonts.media) {
		if (!used.has(id)) continue;
		const m = findMedia(ir.design, id), u = unb64(m.data), note = `/* ${String(m.name).replace(/\*\//g, '')}${m.info ? ': ' + m.info : ''}, ${mediaBytes(m)} bytes */`;
		if (m.kind === 'mesh') {
			const q = meshParts(u), list = (L) => { const r = []; for (let i = 0; i < L.length; i += 24) r.push('\t' + L.slice(i, i + 24).join(', ')); return r.join(',\n'); };
			o.push(note, `static const int16_t ui_mesh_${id}_v[${q.v.length}] = {`, list(q.v), '};', `static const uint16_t ui_mesh_${id}_f[${q.f.length}] = {`, list(q.f), '};', ...(q.c ? [`static const uint16_t ui_mesh_${id}_c[${q.c.length}] = {`, list(q.c), '};'] : []),
				`const zl_ui_mesh ui_mesh_${id} = { ${q.nv}, ${q.nf}, ui_mesh_${id}_v, ui_mesh_${id}_f, ${q.c ? `ui_mesh_${id}_c` : 'NULL'}, ${q.solid} };`, ''), decl.push(`extern const zl_ui_mesh ui_mesh_${id};`);
		} else o.push(note, `const uint8_t ui_media_${id}[${u.length}] = {`, cBytes(u, 24), '};', ''), decl.push(`extern const uint8_t ui_media_${id}[${u.length}];`);
	}
	return o.length ? '\n' + ['/* ------------------------------------------------ your drawings, animations, videos, 3D shapes */', '', ...o].join('\n') + '\n' : '';
}

/* a .ttf that the board turns into letters: the font of the whole app */
function ttfCode(ir, theme) {
	const t = findTtf(ir.design), m = ir.metrics.font;
	if (!t) return '';
	const letters = ttfLetters(t), L = letters ? rawstr(letters) : 'NULL', S = ['small', 'normal', 'large', 'title', 'huge'];
	theme.push(`\tui_ttf_theme();   ${ccom(String(t.name).replace(/\*\//g, ''))}`);
	const u = t.from === 'file' ? null : unb64(t.data);
	return ['', '/* ------------------------------------------------ your .ttf font, made into letters on the board', ` * ${String(t.name).replace(/\*\//g, '')}: ${String(t.license || 'its own license applies').replace(/\*\//g, '')} */`,
		'#include <stdlib.h>', '#ifndef UI_MALLOC          /* other memory, such as PSRAM: define UI_MALLOC(n) for the build, with the header it needs */', '#define UI_MALLOC malloc', '#endif',
		...(u ? [`static const uint8_t ui_ttf_data[${u.length}] = {`, cBytes(u, 24), '};'] : []),
		'static void *ui_ttf_get(size_t n) { return UI_MALLOC(n); }',
		'static void ui_ttf_theme(void)', '{', '\tstatic const zl_ui_font *f[5];', '\tstatic bool made;', `\tstatic const uint8_t px[5] = { ${S.map((k) => m[k]).join(', ')} };`,
		'\tif (!made) {', '\t\tzl_ui_pic_memory(ui_ttf_get, free);', '\t\tfor (int i = 0; i < 5; i++) {', '\t\t\tfor (int k = 0; k < i; k++) if (px[k] == px[i]) f[i] = f[k];',
		`\t\t\tif (!f[i]) f[i] = ${u ? `zl_ui_ttf_make(ui_ttf_data, sizeof ui_ttf_data, px[i], ${L})` : `zl_ui_ttf_load(${rawstr(t.path)}, px[i], ${L})`};`, '\t\t}', '\t\tzl_ui_pic_memory(NULL, NULL);', '\t\tmade = true;', '\t}',
		'\tzl_ui_theme t = *zl_ui_theme_get();   /* a size that could not be made keeps zerolag-ui\'s font */', ...S.map((k, i) => `\tif (f[${i}]) t.${k} = f[${i}];`), '\tzl_ui_set_theme(&t);', '}', ''].join('\n');
}

/* the design's pictures: zl_ui_image_dsc tables at the end of ui_gen.c */
function imageCode(ir, decl) {
	const recs = ir.fonts.images.map((id) => ir.design.assets.images.find((x) => x.id === id));
	if (!recs.length) return '';
	decl.push('/* your pictures: zl_ui_image_create(parent, &ui_img_...) */');
	const o = ['/* ------------------------------------------------ your pictures */', ''];
	for (const r of recs) {
		const n = 'ui_img_' + r.id, f = pixelFormat(r.fmt), fr = imageData(r), many = fr.length > 1, word = { rgb565: 2, argb8888: 4 }[r.fmt] || 1;
		decl.push(many ? `extern const zl_ui_image_dsc ${n}[${fr.length}];` : `extern const zl_ui_image_dsc ${n};`);
		if (many) decl.push(`extern const uint16_t ${n}_ms[${fr.length}];   /* how long each frame stays */`);
		o.push(`/* ${String(r.name).replace(/\*\//g, '')}: ${r.w} x ${r.h}, ${f.name}${many ? `, ${fr.length} frames` : ''}, ${imageBytes(r)} bytes */`);
		fr.forEach((u, k) => o.push(`static const uint${word * 8}_t ${n}_px${many ? k : ''}[${u.length / word}] = {`, word > 1 ? cWords(u, word, 16) : cBytes(u, 24), '};'));
		const d = (k) => `{ ${r.w}, ${r.h}, ${f.zl}, ${n}_px${many ? k : ''} }`;
		if (many) o.push(`const zl_ui_image_dsc ${n}[${fr.length}] = {`, ...fr.map((_, k) => `\t${d(k)},`), '};', `const uint16_t ${n}_ms[${fr.length}] = { ${r.ms.join(', ')} };`, '');
		else o.push(`const zl_ui_image_dsc ${n} = ${d(0)};`, '');
	}
	return '\n' + o.join('\n') + '\n';
}

/* What the widget gives your code: a variable that follows it, and an event hook. */
export const FULL_VARS = {
	colorpicker: 'value', slider: 'value', arc: 'value', knob: 'value', spinbox: 'value', rating: 'value',
	checkbox: 'checked', radio: 'checked', switch: 'checked',
	segmented: 'selected', dropdown: 'selected', roller: 'selected', tabview: 'selected',
	imgbutton: 'checked', range: 'range', scrollbar: 'value', bottomnav: 'value', drive: 'value', tile: 'checked', settings_row: 'checked',
	splitview: 'value', drawer: 'value', popup: 'value', carousel: 'value', wizard: 'value', sidetabs: 'value',
};
export const FULL_EVENTS = new Set(['chart', 'lottie', 'video', 'model3d', 'button', 'checkbox', 'radio', 'switch', 'chip', 'imgbutton', 'table', 'slider', 'range', 'arc', 'knob', 'spinbox', 'rating',
	'segmented', 'colorpicker', 'joystick', 'textarea', 'keyboard', 'buttons', 'list', 'dropdown', 'roller', 'accordion', 'tabview',
	'tileview', 'menu', 'window', 'msgbox', 'calendar', 'scrollbar', 'alert', 'appbar', 'bottomnav', 'settings_row', 'tile', 'shade',
	'pin', 'swipe', 'alarms', 'scope', 'drive', 'paint', 'splitview', 'drawer', 'popup', 'carousel', 'wizard', 'sidetabs']);

/* the theme, with the design's own colours in it */
function themeCode(ir) {
	const own = THEME_COLOURS.map((k) => [k, cColor(ir.design.colors?.[k], null)]).filter(([, c]) => c !== null);
	if (!own.length) return ['\tzl_ui_use_theme(UI_THEME);'];
	return ['\t{', '\t\tzl_ui_theme t;                       /* UI_THEME with your own colours */', '\t\tzl_ui_theme_preset(&t, UI_SCREEN_W, UI_SCREEN_H, UI_THEME);', ...own.map(([k, c]) => `\t\tt.${k} = ${hex6(c)};`), '\t\tzl_ui_set_theme(&t);', '\t}'];
}
const C_THEME = (key) => 'ZL_UI_THEME_' + key.toUpperCase();

/* the start value of a widget's variable (same as the preview) */
function varInit(w) {
	const p = w.p, k = FULL_VARS[w.type];
	if (pops(w.type)) return cInt(p.open, 0) ? 1 : 0;
	if (k === 'value') return w.type === 'colorpicker' ? cInt(p.hue, 200) : cInt(p.value, 0);
	if (k === 'checked') return cInt(p.checked, ['switch', 'tile', 'settings_row'].includes(w.type) ? 1 : 0) ? 1 : 0;
	if (k === 'selected') return cInt(p.selected, 0);
	return 0;
}

/* One widget -> C lines (inside a block that has zl_ui_obj *o, *scr and th). */
function widget(w, use, ir) {
	const p = w.p, I = (k, d) => cInt(p[k], d), S = (k, d) => (p[k] ?? d);
	const v = 'ui_val_' + w.id, L = [];
	const add = (s) => L.push(s);
	switch (w.type) {
	/* 1. Basic */
	case 'container': {
		add('o = zl_ui_obj_create(scr);');
		const l = pick(S('layout', 'none'), ['none', 'row', 'column'], 0);
		if (l) add(`zl_ui_set_layout(o, ${LAYOUT[l]}, ZL_UI_PLACE_START, ZL_UI_PLACE_START, false);`);
		break;
	}
	case 'label': {
		add(`o = zl_ui_label_create(scr, ${cstr(S('text', 'Label'))});`);
		add(`zl_ui_set_text_align(o, ${ALIGN[pick(S('align', 'left'), ['left', 'center', 'right'], 0)]});`);
		const f = FONTS.includes(S('size', 'normal')) ? S('size', 'normal') : 'normal';
		add(`zl_ui_set_font(o, ${ownFont(ir, p.font, 'th->' + f, f)});`);
		add(`zl_ui_label_set_mode(o, ${MODE[pick(S('mode', 'wrap'), ['wrap', 'clip', 'dots', 'scroll'], 0)]});`);
		if (I('letter', 0) || I('line', 0)) add(`zl_ui_label_set_spacing(o, ${I('letter', 0)}, ${I('line', 0)});`);
		if (I('underline', 0) || I('strike', 0)) add(`zl_ui_label_set_decor(o, ${[I('underline', 0) && 'ZL_UI_UNDERLINE', I('strike', 0) && 'ZL_UI_STRIKE'].filter(Boolean).join(' | ')});`);
		if (I('markup', 0)) add('zl_ui_label_set_markup(o, true);   ' + ccom('[#ff8800]coloured[/] pieces'));
		break;
	}
	case 'button':
		add(`o = zl_ui_button_create(scr, ${cstr(S('text', 'Button'))});`);
		add(`zl_ui_button_set_kind(o, ${KIND[pick(S('kind', 'filled'), ['filled', 'outline', 'text', 'danger', 'round'], 0)]});`);
		break;
	case 'checkbox': case 'radio':
		add(`o = zl_ui_${w.type}_create(scr, ${cstr(S('text', ''))});`);
		add(`zl_ui_set_checked(o, ${v});`);
		break;
	case 'switch':
		add('o = zl_ui_switch_create(scr);');
		add(`zl_ui_set_checked(o, ${v});`);
		break;
	case 'led':
		add(`o = zl_ui_led_create(scr, ${hex6(cColor(p.color, 0x22c55e))});`);
		add(`zl_ui_led_set(o, ${(I('brightness', 255) & 255)});`);
		break;
	case 'divider': add(`o = zl_ui_divider_create(scr, ${I('vertical', 0) ? 'true' : 'false'});`); break;
	case 'badge': add(`o = zl_ui_badge_create(scr, ${I('value', 3)});`); break;
	case 'chip': add(`o = zl_ui_chip_create(scr, ${cstr(S('text', 'Tag'))}, ${I('closable', 1) ? 'true' : 'false'});`); break;
	case 'card':
		add('o = zl_ui_card_create(scr);');
		if (S('title', '')) add(`zl_ui_set_font(zl_ui_label_create(o, ${cstr(S('title', ''))}), th->large);`);
		break;
	case 'imgbutton': {
		const pic = (k) => (ir.fonts.images.includes(S(k, '')) ? `${ir.design.assets.images.find((x) => x.id === S(k, '')).frames.length > 1 ? '' : '&'}ui_img_${S(k, '')}` : null);
		if (!pic('src')) use.image = true;
		add(`o = zl_ui_imgbutton_create(scr, ${pic('src') || '&ui_sample_image'}, ${pic('pressed') || 'NULL'}, ${pic('checked') || 'NULL'});`);
		if (pic('checked')) add(`zl_ui_set_checked(o, ui_val_${w.id});`);
		break;
	}
	case 'arctext': {
		add(`o = zl_ui_arctext_create(scr, ${cstr(S('text', ''))}, ${I('mid', 270)}, ${!!I('inward', 0)});`);
		const f = FONTS.includes(S('size', 'normal')) ? S('size', 'normal') : 'normal';
		add(`zl_ui_set_font(o, ${ownFont(ir, p.font, 'th->' + f, f)});`);
		break;
	}
	case 'image': {
		/* the board plays a .gif from its card; the picture is there when it can not be read */
		const gifCode = () => { if (gif) L.gif = `zl_ui_picture_create(scr, ${rawc(S('file', ''))})`; };
		const gif = /\.gif$/i.test(S('file', ''));
		const turn = () => {
			if (cColor(p.tint, null) !== null) add(`zl_ui_image_set_tint(o, ${tintC(valText(p.tint))});`);
			if (S('file', '') && !gif) {
				add(`{ static zl_ui_image_dsc f;   ${ccom('PNG, JPG, BMP or GIF from the SD card; the picture above stays when it can not be read')}`);
				add(`  if (f.data || zl_ui_pic_load(${rawc(S('file', ''))}, ZL_UI_PIC_AUTO, &f)) zl_ui_image_set_src(o, &f); }`);
			}
			if (I('pinch', 0)) add(`zl_ui_image_set_pinch(o, true);   ${ccom('your touch driver calls zl_ui_touch() with two fingers')}`);
			if (I('angle', 0)) add(`zl_ui_image_set_angle(o, ${I('angle', 0) * 10});   ${ccom('tenths of a degree; zl_ui_anim() can turn it')}`);
			if (I('fit', 0) || I('zoom', 100) !== 100) add(`zl_ui_image_set_zoom(o, ${I('fit', 0) ? 0 : Math.trunc(I('zoom', 100) * 256 / 100)});   ${ccom(I('fit', 0) ? 'as big as the widget' : '256 = 100 %')}`);
		};
		if (ir.fonts.images.includes(S('src', ''))) {
			gifCode();
			const n = S('src', ''), many = ir.design.assets.images.find((x) => x.id === n).frames.length;
			add(`o = zl_ui_image_create(scr, ${many > 1 ? '' : '&'}ui_img_${n});`);
			if (many > 1) add(`zl_ui_image_set_frames(o, ui_img_${n}, ui_img_${n}_ms, ${many}, true);`);
			turn();
			break;
		}
		use.image = true;
		gifCode();
		add('o = zl_ui_image_create(scr, &ui_sample_image);   ' + ccom('64x64 sample picture; put yours in with zl_ui_image_create / your own zl_ui_image_dsc'));
		turn();
		break;
	}
	case 'icon':
		add(`o = zl_ui_icon_create(scr, ${cstr(S('symbol', ''))}, ${iconFont(ir, S('symbol', ''), w.h)});`);
		add('zl_ui_set_text_color(o, th->primary);');
		add('zl_ui_set_text_align(o, ZL_UI_ALIGN_CENTER);');
		break;
	case 'avatar': add(`o = zl_ui_avatar_create(scr, ${cstr(S('text', 'AA'))}, ${hex6(cColor(p.color, 0x7c3aed))});`); break;
	case 'line': {
		const xy = [0, w.h - 1, Math.trunc(w.w / 3), 0, Math.trunc(w.w * 2 / 3), w.h - 1, w.w - 1, 0].map((n) => ((n << 16) >> 16));
		const k = I('width', 2), W = w.w - k, H = w.h - k, m = Math.trunc, two = { flat: [0, m(H / 2), W, m(H / 2)], upright: [m(W / 2), 0, m(W / 2), H], falling: [0, 0, W, H], rising: [0, H, W, 0] }[S('shape', 'zigzag')] || xy;
		add(`static const zl_coord xy[${two.length}] = { ${two.join(', ')} };`);
		add(`o = zl_ui_line_create(scr, xy, ${two.length / 2}, ${k});`);
		if (I('dash', 0)) add(`zl_ui_line_set_dash(o, ${I('dash', 0)}, ${I('gap', 6)});`);
		break;
	}
	/* 2. Values */
	case 'slider': case 'arc': case 'knob':
		add(`o = zl_ui_${w.type}_create(scr, ${I('min', 0)}, ${I('max', 100)}, ${v});`); break;
	case 'range':
		add(`o = zl_ui_range_create(scr, ${I('min', 0)}, ${I('max', 100)}, ui_lo_${w.id}, ui_hi_${w.id});`); break;
	case 'bar': add(`o = zl_ui_bar_create(scr, ${I('min', 0)}, ${I('max', 100)}, ${I('value', 60)});`); break;
	case 'progress_ring': add(`o = zl_ui_progress_ring_create(scr, ${I('value', 72)});`); break;
	case 'spinbox': add(`o = zl_ui_spinbox_create(scr, ${I('min', 0)}, ${I('max', 100)}, ${v}, ${I('step', 1)});`); break;
	case 'rating': add(`o = zl_ui_rating_create(scr, ${I('stars', 5)}, ${v});`); break;
	case 'segmented':
		add(`o = zl_ui_segmented_create(scr, ${cstr(S('items', 'A\nB'))});`);
		add(`zl_ui_set_selected(o, ${v}, false);`);
		break;
	case 'stepper': add(`o = zl_ui_stepper_create(scr, ${I('steps', 4)}, ${I('current', 1)});`); break;
	case 'colorpicker': add(`o = zl_ui_colorpicker_create(scr, (uint16_t)${v});`); break;
	case 'joystick': add('o = zl_ui_joystick_create(scr);'); break;
	case 'spinner': add('o = zl_ui_spinner_create(scr);'); break;
	case 'level': {
		const sg = I('segments', 10);
		add(`o = zl_ui_level_create(scr, ${sg}, ${Math.trunc(I('value', 7) * 100 / (sg > 0 ? sg : 1))});`);
		break;
	}
	/* 3. Text input */
	case 'textarea':
		add(`o = zl_ui_textarea_create(scr, ${cstr(S('placeholder', ''))}, ${I('one_line', 1) ? 'true' : 'false'});`);
		add(`zl_ui_textarea_set_max(o, ${I('max_len', 64) & 0xffff});`);
		if (S('text', '')) add(`zl_ui_textarea_set_text(o, ${cstr(S('text', ''))});`);
		if (I('password', 0)) add('zl_ui_textarea_set_password(o, true);');
		break;
	case 'keyboard': {
		add('o = zl_ui_keyboard_create(scr, NULL);' + (w.link ? '' : '   ' + ccom('give it your text area: zl_ui_keyboard_set_target(ui_' + w.id + ', ui_<text area>)')));
		const m = pick(S('mode', 'abc'), ['abc', 'ABC', 'symbols', 'number'], 0);
		if (m) add(`zl_ui_keyboard_set_mode(o, ${KB[m]});`);
		const ls = kbLangs(p.langs);
		if (ls.length) add(`{ static const zl_ui_kb_lang *const langs[] = { ${ls.map((l) => '&zl_ui_kb_' + l[0]).join(', ')} }; zl_ui_keyboard_set_langs(o, langs, ${ls.length}); }   ${ccom(ls.map((l) => l[1]).join(', ').replace(/\*\//g, ''))}`);
		break;
	}
	case 'buttons': add(`o = zl_ui_buttons_create(scr, ${cstr(S('map', '1\n2\n3'))});`); break;
	/* 4. Lists and choices */
	case 'list':
		add('o = zl_ui_list_create(scr);');
		for (const it of lines(S('items', ''))) { const [ic, t] = lead(it); add(`zl_ui_list_add(o, ${ic}, ${cstr(t)}, NULL);`); }
		break;
	case 'dropdown': add(`o = zl_ui_dropdown_create(scr, ${cstr(S('items', 'A'))}, ${v});`); break;
	case 'roller': add(`o = zl_ui_roller_create(scr, ${cstr(S('items', 'A'))}, ${v}, ${I('rows', 3)});`); break;
	case 'accordion': add(`o = zl_ui_accordion_create(scr, ${cstr(S('title', 'Details'))}, ${I('open', 1) ? 'true' : 'false'});`); break;
	case 'tooltip': add(`o = zl_ui_tooltip_create(NULL, ${cstr(S('text', 'Help'))});`); break;
	/* made to hold other widgets */
	case 'groupbox': add(`o = zl_ui_groupbox_create(scr, ${cstr(S('title', ''))});`); break;
	case 'gridbox': add(`o = zl_ui_gridbox_create(scr, ${I('cols', 3)}, ${I('gap', 8)});`); break;
	case 'splitview': add(`o = zl_ui_split_create(scr, ${p.split === 'top_bottom'}, ${v});`); break;
	case 'drawer': add(`o = zl_ui_drawer_create(scr, ZL_UI_EDGE_${(['right', 'top', 'bottom'].includes(p.edge) ? p.edge : 'left').toUpperCase()}, false);`); break;
	case 'popup': add(`o = zl_ui_popup_create(scr, ${cstr(S('title', ''))}, false);`); break;
	case 'carousel':
		add(`o = zl_ui_carousel_create(scr, ${I('auto', 0)});`);
		for (let i = 0, n = I('pages', 3); i < n && i < 8; i++) add('zl_ui_hold_add(o, NULL, NULL);');
		break;
	case 'wizard':
		add(`o = zl_ui_wizard_create(scr, ${cstr(S('back', 'Back'))}, ${cstr(S('next', 'Next'))}, ${cstr(S('done', 'Done'))});`);
		for (const t of lines(S('steps', ''))) add(`zl_ui_hold_add(o, NULL, ${cstr(t)});`);
		break;
	case 'sidetabs':
		add('o = zl_ui_sidetabs_create(scr);');
		for (const it of lines(S('tabs', ''))) { const [ic, t] = lead(it); add(`zl_ui_hold_add(o, ${ic}, ${cstr(t)});`); }
		break;
	/* 5. Pages and navigation */
	case 'tabview':
		add('o = zl_ui_tabview_create(scr);');
		for (const t of lines(S('tabs', ''))) add(`zl_ui_tabview_add(o, ${cstr(t)});`);
		add(`zl_ui_set_selected(o, ${v}, false);`);
		break;
	case 'tileview':
		add('o = zl_ui_tileview_create(scr);');
		for (let i = 0, n = I('tiles', 3); i < n && i < 9; i++) add('zl_ui_tileview_add(o);');
		break;
	case 'dots': add(`o = zl_ui_dots_create(scr, ${I('count', 4)}, ${I('current', 1)});`); break;
	case 'statusbar':
		add('o = zl_ui_statusbar_create(scr);');
		add(`zl_ui_statusbar_set(o, ${cstr(S('time', '12:45'))}, ${I('wifi', 3)}, ${I('battery', 80)});`);
		break;
	case 'menu': {
		add(`o = zl_ui_menu_create(scr, ${cstr(S('title', 'Menu'))});`);
		const it = lines(S('items', ''));
		if (it.length) {
			add('{ zl_ui_obj *root = zl_ui_menu_root(o);');
			it.forEach((s, i) => { const [ic, t] = lead(s); add(`  if (root) zl_ui_menu_link(root, ${ic}, ${cstr(t)}, ${w.holds.some(([k]) => k === i) ? `zl_ui_menu_page(o, ${cstr(t)})` : 'NULL'});`); });
			add('}');
		}
		break;
	}
	/* 6. Windows and popups: placed where the design puts them */
	case 'window': add(`o = zl_ui_window_create(scr, ${cstr(S('title', 'Window'))}, ${I('back', 1) ? 'true' : 'false'});`); break;
	case 'msgbox':
		add(`o = zl_ui_msgbox_create(${cstr(S('title', ''))}, ${cstr(S('text', ''))}, ${cstr(S('buttons', 'OK'))});`);
		add('zl_ui_set_bg(o, 0, 0);');
		add('{ zl_ui_obj *card = zl_ui_child(o, 0); if (card) { zl_ui_set_at(card, ZL_UI_AT_TOP_LEFT, 0, 0); zl_ui_set_size(card, ZL_UI_FILL, ZL_UI_FILL); } }');
		break;
	case 'toast':
		add(`o = zl_ui_toast_show(${cstr(S('text', 'Saved'))}, ${I('ms', 2000) >>> 0}u);`);
		add('zl_ui_anim_stop(o, NULL);   ' + ccom('stays on screen at its design place; delete it or use zl_ui_toast_show() yourself for a short message'));
		add('zl_ui_set_opa(o, 255);');
		add('zl_ui_set_at(o, ZL_UI_AT_TOP_LEFT, 0, 0);');
		add('o->max_w = 0;');
		break;
	/* 7. Charts and data (sample data as in the preview; give it yours with zl_ui_chart_set) */
	case 'chart': {
		const pts = I('points', 12), ns = I('series', 1);
		add(`o = zl_ui_chart_create(scr, ${CHART[pick(S('kind', 'line'), ['line', 'bar', 'area', 'curve', 'stacked', 'scatter'], 0)]}, ${pts});`);
		if (I('min', 0) || I('max', 100) !== 100) add(`zl_ui_chart_range(o, ${I('min', 0)}, ${I('max', 100)});`);
		const own = lines(S('data', '')).map((l) => l.split(',').map((x) => ((cInt(x.trim(), 0) << 16) >> 16)).slice(0, pts));
		const sample = !S('data', '') && I('sample', 1);
		if (sample) use.wave = true;
		if (S('data', '') || sample) {
		add('{ const zl_color col[4] = { ZL_UI_COLOR_PRIMARY, th->success, th->warning, th->danger };');
		add(`  for (int s = 0; s < ${ns} && s < 4; s++) {`);
		add('    int id = zl_ui_chart_series(o, col[s]);');
		if (S('data', '')) {
			const n = Math.max(1, ...own.map((l) => l.length)), rows = Array.from({ length: Math.min(4, ns) }, (_, q) => (S('data', '').split('\n')[q] ? own[q] : []) || []);
			add(`    static const int16_t v[${rows.length}][${n}] = { ${rows.map((l) => `{ ${l.length ? l.join(', ') : 0} }`).join(', ')} }; static const int16_t len[${rows.length}] = { ${rows.map((l) => l.length).join(', ')} };`);
			add('    for (int i = 0; i < len[s]; i++) zl_ui_chart_set(o, id, i, v[s][i]);');
		} else
		add(`    for (int i = 0; i < ${pts}; i++) zl_ui_chart_set(o, id, i, (int16_t)(ui_sample_wave[(i + s * 5) % 16] - s * 12));   ${ccom('sample data')}`);
		add('  }');
		add('}');
		} else ['ZL_UI_COLOR_PRIMARY', 'th->success', 'th->warning', 'th->danger'].slice(0, ns).forEach((c) => add(`zl_ui_chart_series(o, ${c});`));
		if (I('cursor', 0)) add('zl_ui_chart_set_cursor(o, true);');
		break;
	}
	case 'sparkline': {
		if (I('sample', 1)) use.wave = true;
		const pts = I('points', 16);
		add(`o = zl_ui_sparkline_create(scr, ${pts});`);
		add(`zl_ui_chart_range(o, ${I('min', 30)}, ${I('max', 90)});`);
		if (I('sample', 1)) add(`for (int i = 0; i < ${pts}; i++) zl_ui_chart_set(o, 0, i, ui_sample_wave[i % 16]);   ${ccom('sample data')}`);
		break;
	}
	case 'pie': {
		add(`o = zl_ui_pie_create(scr, ${I('donut', 1) ? 'true' : 'false'});`);
		const vals = lines(S('values', '')).slice(0, 8);
		if (vals.length) {
			add('{ const zl_color col[8] = { th->primary, th->success, th->warning, th->danger, th->muted, 0x7c3aed, 0x0ea5e9, 0xf472b6 };');
			vals.forEach((s, i) => { const m = /^\d*/.exec(s)[0]; add(`  zl_ui_pie_add(o, ${m ? Number(m) | 0 : 0}, col[${i}]);`); });
			add('}');
		}
		break;
	}
	case 'heatmap': {
		use.heat = true;
		const c = I('cols', 8), r = I('rows', 5);
		add(`o = zl_ui_heatmap_create(scr, ${c > 64 ? 64 : c}, ${r > 64 ? 64 : r}, ui_sample_heat);   ${ccom('sample data')}`);
		break;
	}
	case 'table': {
		const r = I('rows', 4), c = I('cols', 3);
		add(`o = zl_ui_table_create(scr, ${r}, ${c});`);
		lines(S('header', '')).slice(0, Math.max(0, c)).forEach((h, i) => add(`zl_ui_table_set(o, 0, ${i}, ${cstr(h)});`));
		const each = (k, f) => S(k, '') && lines(S(k, '')).forEach(f), colr = (x) => (/#[0-9a-f]{6}/i.test(x || '') ? '0x' + /#([0-9a-f]{6})/i.exec(x)[1] : 'ZL_UI_COLOR_PRIMARY'), int = (x) => cInt(String(x ?? '').trim(), 0);
		each('cells', (l, i) => i + 1 < r && l.split('|').slice(0, c).forEach((x, q) => x && add(`zl_ui_table_set(o, ${i + 1}, ${q}, ${cstr(x)});`)));
		each('merge', (l) => { const [a, b, n] = l.split(',').map(int); if (n > 1) add(`zl_ui_table_merge(o, ${a}, ${b}, ${n});`); });
		each('cell_colors', (l) => { const [a, b, x, y] = l.split(','); add(`zl_ui_table_cell_color(o, ${int(a)}, ${int(b)}, ${colr(x)}, ${colr(y)});`); });
		each('widths', (l, i) => i < c && int(l) > 0 && add(`zl_ui_table_col_width(o, ${i}, ${int(l) & 255});`));
		if (I('clickable', 0)) add('zl_ui_table_set_clickable(o, true);   ' + ccom('VALUE_CHANGED: zl_ui_table_selected(o) = row * columns + column'));
		break;
	}
	case 'calendar': add(`o = zl_ui_calendar_create(scr, ${I('year', 2026)}, ${I('month', 12)}, ${I('day', 27)});`);
		for (const l of lines(S('marks', ''))) { const q = /^\s*(-?\d+)-(\d+)-(\d+)\s*(#[0-9a-f]{6})?/i.exec(l); if (q) add(`zl_ui_calendar_mark(o, ${+q[1]}, ${+q[2]}, ${+q[3]}, ${q[4] ? '0x' + q[4].slice(1) : 'th->primary'});`); }
		break;
	/* 8. Gauges and indicators */
	case 'gauge': add(`o = zl_ui_gauge_create(scr, ${I('min', 0)}, ${I('max', 200)}, ${I('value', 60)}, ${cstr(S('unit', ''))});`); break;
	case 'scale': add(`o = zl_ui_scale_create(scr, ${I('min', 0)}, ${I('max', 100)}, ${I('major', 5)}, ${I('minor', 4)}, ${I('vertical', 0) ? 'true' : 'false'});`); break;
	case 'clock': add(`o = zl_ui_clock_create(scr, ${I('h', 10)}, ${I('m', 10)}, ${I('s', 30)});`); break;
	case 'segment_display': add(`o = zl_ui_segment_display_create(scr, ${cstr(S('text', '12:45'))}, ${Math.trunc(w.h * 7 / 10)});`); break;
	case 'battery': add(`o = zl_ui_battery_create(scr, ${I('value', 70)}, ${I('charging', 0) ? 'true' : 'false'});`); break;
	case 'signal': add(`o = zl_ui_signal_create(scr, ${I('bars', 3)});`); break;
	case 'thermometer': add(`o = zl_ui_thermometer_create(scr, ${I('min', -10)}, ${I('max', 50)}, ${I('value', 24)});`); break;
	case 'compass': add(`o = zl_ui_compass_create(scr, ${I('heading', 45)});`); break;
	/* 9. Readings and notices */
	case 'marquee': {
		add(`o = zl_ui_marquee_create(scr, ${cstr(S('text', ''))});`);
		const f = FONTS.includes(S('size', 'normal')) ? S('size', 'normal') : 'normal';
		add(`zl_ui_set_font(o, ${ownFont(ir, p.font, 'th->' + f, f)});`);
		if (I('speed', -1) >= 0) add(`zl_ui_marquee_set_speed(o, ${I('speed', -1)});`);
		break;
	}
	case 'bignum': {
		const n = cFixed(p.value, 0), z = S('size', 'huge');
		add(`o = zl_ui_bignum_create(scr, ${n.val}, ${n.dec}, ${cstr(S('unit', ''))});   ${ccom('change it with zl_ui_set_value(ui_' + w.id + ', number, false)' + (n.dec ? ', ' + n.dec + ' decimals: 235 = 23.5' : ''))}`);
		add(`zl_ui_set_font(o, ${z === '64 px' ? '&zl_ui_font_num_64' : 'th->' + (FONTS.includes(z) ? z : 'normal')});`);
		break;
	}
	case 'scrollbar':
		add(`o = zl_ui_scrollbar_create(scr, ${bool(I('vertical', 1))});   ${w.link ? '' : ccom('to follow a list: zl_ui_scrollbar_attach(ui_' + w.id + ', ui_<list>)')}`);
		add(`zl_ui_scrollbar_set(o, ${I('total', 100)}, ${I('visible', 30)}, ${v});`);
		break;
	case 'alert':
		add(`o = zl_ui_alert_create(scr, ${['ZL_UI_ALERT_INFO', 'ZL_UI_ALERT_SUCCESS', 'ZL_UI_ALERT_WARNING', 'ZL_UI_ALERT_ERROR'][pick(S('kind', 'warning'), ['info', 'success', 'warning', 'error'], 2)]}, ${cstr(S('text', ''))}, ${bool(I('closable', 1))});`);
		if (I('blink', 0)) add('zl_ui_alert_set_blink(o, true);');
		break;
	/* 10. App shell */
	case 'appbar': {
		add(`o = zl_ui_appbar_create(scr, ${orNull(S('icon', ''))}, ${cstr(S('title', ''))});`);
		const act = lines(S('actions', '')).filter(Boolean);
		if (act.length) {
			use.actions = [...(use.actions || []), w.id];
			add('{ zl_ui_obj *a;');
			act.forEach((ic, i) => add(`  a = zl_ui_appbar_action(o, ${cstr(ic)}); if (a) zl_ui_set_cb(a, act_${w.id}, (void *)(intptr_t)${i});`));
			add('}');
		}
		break;
	}
	case 'bottomnav':
		add('o = zl_ui_bottomnav_create(scr);');
		for (const it of lines(S('items', '')).slice(0, 5)) { const [ic, t] = lead(it); add(`zl_ui_bottomnav_add(o, ${ic}, ${cstr(t)});`); }
		lines(S('badges', '')).slice(0, 5).forEach((b, i) => { if (cInt(b, 0)) add(`zl_ui_bottomnav_badge(o, ${i}, ${cInt(b, 0)});`); });
		add(`zl_ui_set_value(o, ${v}, false);`);
		break;
	case 'settings_row': {
		add(`o = zl_ui_settings_row_create(scr, ${orNull(S('icon', ''))}, ${cstr(S('title', ''))}, ${orNull(S('detail', ''))});`);
		const r = S('right', 'switch');
		if (r === 'switch') add(`{ zl_ui_obj *sw = zl_ui_settings_row_switch(o, ${v}); if (sw) zl_ui_set_cb(sw, cb_${w.id}, NULL); }`);
		else if (r === 'value') add(`zl_ui_settings_row_value(o, ${cstr(S('text', ''))});`);
		break;
	}
	case 'tile':
		add(`o = zl_ui_tile_create(scr, ${orNull(S('icon', ''))}, ${cstr(S('title', ''))}, ${v});`);
		if (S('detail', '')) add(`zl_ui_tile_set_detail(o, ${cstr(S('detail', ''))});`);
		break;
	case 'shade': {
		const ti = lines(S('tiles', '')).filter(Boolean);
		add('o = zl_ui_shade_create();   ' + ccom('covers the whole screen; pull it down from the top edge'));
		if (ti.length) {
			add('{ zl_ui_obj *t = zl_ui_shade_tiles(o), *q;');
			for (const s of ti) {
				const q = split(s, 2), [ic, t] = lead(q[0]);
				add(`  q = zl_ui_tile_create(t, ${ic}, ${cstr(t)}, ${bool(q[1] === 'on')}); zl_ui_set_size(q, ZL_UI_PCT(45), ZL_UI_CONTENT); zl_ui_set_grow(q, 1);`);
			}
			add('}');
		}
		for (const s of lines(S('notes', '')).filter(Boolean)) { const q = split(s, 3), [ic, t] = lead(q[0]); add(`zl_ui_shade_notify(o, ${ic}, ${cstr(t)}, ${orNull(q[1])}, ${orNull(q[2])});`); }
		if (I('open', 1)) add('zl_ui_shade_open(o, true);');
		break;
	}
	/* 11. Machine panels */
	case 'pin': add(`o = zl_ui_pin_create(scr, ${S('code', '') ? S('code', '').length : I('digits', 4)});`); if (!I('ok', 1)) add('zl_ui_pin_set_ok(o, false);   ' + ccom('no check mark button: ready after the last digit')); break;
	case 'swipe': add(`o = zl_ui_swipe_create(scr, ${cstr(S('text', ''))});`); break;
	case 'tank':
		add(`o = zl_ui_tank_create(scr, ${I('min', 0)}, ${I('max', 1000)}, ${I('value', 640)}, ${cstr(S('unit', ''))});`);
		if (I('limits', 1)) add(`zl_ui_tank_set_limits(o, ${I('low', 100)}, ${I('high', 900)});`);
		break;
	case 'alarms':
		add('o = zl_ui_alarms_create(scr);   ' + ccom('sample alarms; use zl_ui_alarms_raise / _gone / _ack in your code'));
		lines(S('items', '')).forEach((s, i) => {
			const q = split(s, 3);
			if (!s || q.length < 2) return;
			add(`zl_ui_alarms_raise(o, ${i + 1}, ${['ZL_UI_ALARM_INFO', 'ZL_UI_ALARM_WARNING', 'ZL_UI_ALARM_ERROR'][pick(q[0], ['info', 'warning', 'error'], 0)]}, ${cstr(q[1])}, ${cstr(q[2] ?? '')});`);
		});
		break;
	case 'log':
		add(`o = zl_ui_log_create(scr, ${I('lines', 40)}, ${I('cols', 60)});`);
		for (const s of lines(S('text', '')).filter(Boolean)) {
			const q = split(s, 2), k = q.length > 1 ? ['normal', 'dim', 'ok', 'warn', 'error'].indexOf(q[0]) : -1;
			add(`zl_ui_log_add(o, ${['ZL_UI_LOG_NORMAL', 'ZL_UI_LOG_DIM', 'ZL_UI_LOG_OK', 'ZL_UI_LOG_WARN', 'ZL_UI_LOG_ERROR'][Math.max(0, k)]}, ${cstr(k < 0 ? s : q[1])});`);
		}
		break;
	case 'scope': {
		const lo = I('min', 0), hi = I('max', 100), pts = I('points', 100), tr = lines(S('traces', '')).slice(0, 4).filter(Boolean);
		add(`o = zl_ui_scope_create(scr, ${S('mode', 'sweep') === 'sweep' ? 'ZL_UI_SCOPE_SWEEP' : 'ZL_UI_SCOPE_ROLL'}, ${pts}, ${lo}, ${hi});`);
		for (const t of tr) add(`zl_ui_scope_add_trace(o, ${cstr(t)});`);
		if (S('note', '')) add(`zl_ui_scope_note(o, ${cstr(S('note', ''))});`);
		if (tr.length && I('sample', 1)) {
			use.wave = true;
			add(`for (int i = 0; i < ${pts}; i++) {   ${ccom('sample data: add yours with zl_ui_scope_add(ui_' + w.id + ', v)')}`);
			add('  int16_t v[4];');
			add(`  for (int t = 0; t < 4; t++) v[t] = (int16_t)(${lo} + ${hi - lo} * (ui_sample_wave[(i / 3 + t * 5) % 16] - t * 8) / 100);`);
			add('  zl_ui_scope_add(o, v);');
			add('}');
		}
		break;
	}
	case 'drive':
		add(`o = zl_ui_drive_create(scr, ${cstr(S('name', 'Motor'))}, ${I('min', 0)}, ${I('max', 3000)}, ${cstr(S('unit', 'rpm'))});   ${ccom('call zl_ui_drive_update(ui_' + w.id + ', statusword, actual) in every cycle')}`);
		add(`zl_ui_set_value(o, ${v}, false);`);
		add(`zl_ui_drive_set_timeout(o, ${I('timeout', 1000) >>> 0}u);`);
		break;
	case 'svg': case 'lottie': case 'video': {
		const file = S('file', ''), id = S('src', ''), have = ir.fonts.media.includes(id), fn = 'zl_ui_' + w.type;
		if (file) add(`o = ${fn}_create(scr, ${rawc(file)});`);
		else add(`o = ${fn}_create_data(scr, ${have ? `${w.type === 'video' ? '' : '(const char *)'}ui_media_${id}, sizeof ui_media_${id}` : 'NULL, 0'});`);
		if (w.type === 'svg') { const c = cColor(p.colour, null); if (c !== null) add(`zl_ui_svg_set_color(o, ${hex6(c)});`); break; }
		if (!I('loop', 1)) add(`${fn}_loop(o, false);`);
		if (w.type === 'lottie' && I('speed', 100) !== 100) add(`zl_ui_lottie_speed(o, ${I('speed', 100)});`);
		if (!I('play', 1)) add(`${fn}_play(o, false);`);
		break;
	}
	case 'model3d': {
		const k = pick(S('shape', 'box'), ['box', 'sphere', 'cylinder', 'cone', 'pyramid', 'ring', 'file'], 0), id = S('src', ''), mesh = k === 6 && ir.fonts.media.includes(id) ? `&ui_mesh_${id}` : 'NULL', file = k === 6 ? S('file', '') : '';
		add(`o = zl_ui_3d_create(scr, ${mesh});`);
		if (k < 6) add(`zl_ui_3d_shape(o, ZL_UI_3D_${['BOX', 'SPHERE', 'CYLINDER', 'CONE', 'PYRAMID', 'RING'][k]});`);
		if (file) add(mesh === 'NULL' ? `zl_ui_3d_load(o, ${rawc(file)});` : `if (!zl_ui_3d_load(o, ${rawc(file)})) zl_ui_3d_set_mesh(o, ${mesh});`);
		add(`zl_ui_3d_turn(o, ${I('yaw', 30) * 10}, ${I('pitch', 20) * 10}, ${I('roll', 0) * 10});`);
		if (I('zoom', 100) !== 100) add(`zl_ui_3d_zoom(o, ${I('zoom', 100)});`);
		{ const c = cColor(p.colour, null); if (c !== null) add(`zl_ui_3d_color(o, ${hex6(c)});`); }
		if (I('spin', 0)) add(`zl_ui_3d_spin(o, ${I('spin', 0) * 10});`);
		if (I('smooth', 0)) add('zl_ui_3d_smooth(o, true);');
		if (!I('touch', 1)) add('zl_ui_3d_touch(o, false);');
		break;
	}
	case 'paint': {
		const bar = I('bar', 1), [sw, sh] = innerSize(w), H = bar ? `${sh} - zl_ui_paint_bar_height()` : String(sh), hold = `ui_sheet_${w.id}`;
		add(`static uint16_t *${hold}, *${hold}_undo;   ${ccom('the drawing stays when the screen changes')}`);
		add(`bool fresh = !${hold};`);
		add(`if (fresh) { ${hold} = UI_MALLOC(${sw} * ${sh} * 2);${I('undo', 1) ? ` ${hold}_undo = UI_MALLOC(${sw} * ${sh} * 2);` : ''} }`);
		add(`o = zl_ui_paint_create(scr, ${sw}, ${H}, ${hold}, ${hold}_undo);`);
		if (!bar) add('zl_ui_paint_set_bar(o, false);');
		add(`zl_ui_paint_set_tool(o, ZL_UI_PAINT_${(['spray', 'eraser', 'fill', 'line', 'box', 'circle'].includes(p.tool) ? p.tool : 'pen').toUpperCase()});`);
		add(`zl_ui_paint_set_color(o, ${hex6(cColor(p.colour, 0x111111))});`); add(`zl_ui_paint_set_size(o, ${I('size', 3)});`);
		add(`zl_ui_paint_set_back(o, ${hex6(cColor(p.paper, 0xffffff))});`); add('if (fresh) zl_ui_paint_clear(o);');
		break;
	}
	case 'canvas':
		use.canvas = true;
		add('o = zl_ui_canvas_create(scr, 160, 120, ui_sample_canvas);   ' + ccom('160x120 XRGB8888 pixels you draw into'));
		break;
	case 'qrcode':
		add(`o = zl_ui_qrcode_create(scr, ${cstr(S('text', ''))});   ${ccom('change it with zl_ui_qrcode_set(ui_' + w.id + ', text)')}`);
		add(`zl_ui_qrcode_set_level(o, ZL_UI_QR_${{ low: 'LOW', quarter: 'QUARTER', high: 'HIGH' }[S('level', 'medium')] || 'MEDIUM'});`);
		break;
	case 'barcode':
		add(`o = zl_ui_barcode_create(scr, ZL_UI_BARCODE_${{ ean13: 'EAN13', ean8: 'EAN8', code39: '39' }[S('kind', 'code128')] || '128'}, ${cstr(S('text', ''))});`);
		if (!I('show_text', 1)) add('zl_ui_barcode_show_text(o, false);');
		break;
	default: return null;
	}
	if (L.gif) {
		const rest = L.splice(0);
		L.push(`o = ${L.gif};   ${ccom('an animation from the SD card')}`, 'if (!o || !zl_ui_picture_ok(o)) {   ' + ccom('not there: the picture of the design'), '\tif (o) zl_ui_obj_del(o);', ...rest.map((l) => '\t' + l), '}');
	}
	return L;
}

/* a container with widgets in it: its pages (engine/full.c holder) */
function holdCode(w, use) {
	const start = ['carousel', 'wizard', 'sidetabs'].includes(w.type) ? [`zl_ui_hold_show(o, ui_val_${w.id}, false);`] : [];
	if (!w.holds.length) return start;
	use.inside = true;
	const flow = flows({ type: w.type, props: w.p }), [iw, ih] = innerSize(w);
	if (flow) return [`zl_ui_set_flag(o, ZL_UI_SCROLLABLE, ${!!w.holds[0][1]});`];
	const L = [...start, ...w.holds.map(([k, scroll]) => { const c = pageC(w.screen, w, k, 'o'); return `ui_make_page(${c}, ${c === 'o'}, ${scroll});`; })];
	if (w.type === 'accordion') L.push(`zl_ui_accordion_content(o)->h = (zl_coord)(${ih} - ui_head_height(o) - 2 * ui_pad_height(o));   ${ccom('closed: only its title is there')}`, 'o->h = ZL_UI_CONTENT;');
	if (w.type === 'tabview') L.push(`zl_ui_child(o, 1)->scroll_x = (zl_coord)(ui_val_${w.id} * (${iw} - 2 * o->st.pad));`);
	return L;
}

/* everything the generated files need from the IR */
export function emitFull(ir) {
	const D = ir.design, langs = languages(D), VARS = D.variables || [];
	const conv = (t, ids) => valText(expandIcons(numberVars(t, ids), D));       /* {speed} -> {0}, :icon: -> its character */
	const table = new Map();
	for (const [k, v] of translations(D, ir.tk)) { const ids = varsIn(D, k), c = conv(k, ids); if (!table.has(c)) table.set(c, v.map((x) => (x ? conv(x, ids) : null))); }
	TR = new Set(table.keys());
	OWN = (ir.design.assets?.icons || []).map((x) => x.id);
	const use = {};
	const all = ir.screens.flatMap((s) => s.widgets);
	const known = all.filter((w) => w.known);
	const vars = known.filter((w) => FULL_VARS[w.type]);
	const events = known.filter((w) => FULL_EVENTS.has(w.type));
	const SID = (s) => 'UI_SCREEN_' + s.id.toUpperCase();
	/* events without code: one if () for each "when" */
	const say = (t) => cstr(valText(expandIcons(t, D)));
	const doIt = (list) => list.map((a) => actionCode(ir.design, a, say)).join(' ');
	const whens = (o) => Object.entries(WHEN).map(([k, [, test]]) => [test, o.actions.filter((a) => a.when === k)]).filter(([, l]) => l.length).map(([test, l]) => `if (${test}) { ${doIt(l)} }`).join('\n\t');
	const extra = known.filter((w) => w.actions.length && !FULL_EVENTS.has(w.type));          /* a label or picture that is tapped */
	const touched = ir.screens.filter((s) => s.actions.some((a) => !['open', 'every', 'var'].includes(a.when))), later = ir.screens.flatMap((s) => s.actions.filter((a) => a.when === 'open').map((a) => ({ s, a })));
	/* again and again: one timer for each time of a screen */
	const every = ir.screens.flatMap((s) => [...new Set(s.actions.filter((a) => a.when === 'every').map((a) => Math.round(a.after)))].map((ms) => ({ s, ms, l: s.actions.filter((a) => a.when === 'every' && Math.round(a.after) === ms) })));
	const onVar = ir.screens.flatMap((s) => s.actions.filter((a) => a.when === 'var').map((a) => ({ s, a }))), varCb = (id) => onVar.some(({ a }) => a.var === id);
	const acts = [...known, ...ir.screens].flatMap((o) => o.actions), does = (...k) => acts.some((a) => k.includes(a.do));
	const films = filmTables(D), autos = new Set(ir.screens.flatMap((s) => s.actions.filter((a) => a.when === 'open' && a.do === 'film').map((a) => a.to)));
	const groups = known.filter((w) => w.group), knobs = groups.length > 0 || does('keys'), mon = D.monitor || does('monitor');

	/* ---- screens ---- */
	const extras = [];   /* before the callbacks */
	const builds = ir.screens.map((s) => {
		const out = [`/* screen "${s.name.replace(/\*\//g, '* /')}" */`, `static void build_${s.id}(zl_ui_obj *scr)`, '{', '\tconst zl_ui_theme *th = zl_ui_theme_get();', '\tzl_ui_obj *o;', '\t(void)th; (void)o; (void)scr;'];
		if (touched.includes(s)) out.push(`\tzl_ui_set_cb(scr, scr_cb_${s.id}, NULL);`);
		for (const w of s.widgets) {
			const body = w.known ? widget(w, use, ir) : null;
			if (!body) { out.push(`\t${ccom(`"${w.id}": widget type "${w.type}" is not in zerolag-ui, skipped (it shows as "?" in Studio)`)}`); continue; }
			out.push(`\t/* ${w.id}: ${w.name} */`);
			out.push('\t{');
			const N = w.inside, n = N && !N.flow, box = N && `ui_${N.p.id}`;
			if (N?.rooms) use.rooms = true;
			if (N) out.push(`\t\tzl_ui_obj *in = ${box} ? ${pageC(w.screen, N.p, N.page, box)} : NULL;   ${ccom(`in ${N.p.id}${pagesOf(N.p).length ? ', page ' + N.page : ''}`)}`);
			for (const l of body) out.push('\t\t' + (N ? l.replace(/^(\t?o = zl_ui_\w+_create\()scr\b/, '$1in') : l));
			const tc = cColor(w.p.text_color, null);   /* '' = the theme's */
			if (tc !== null) out.push(`\t\t${w.type === 'segment_display' ? 'zl_ui_set_accent(o' : 'zl_ui_set_color(o, ZL_UI_C_TEXT'}, ${hex6(tc)});`);
			for (const [k, n] of Object.entries(PART_C)) { const c = cColor(w.p[k], null); if (c !== null) out.push(`\t\tzl_ui_set_color(o, ZL_UI_C_${n}, ${hex6(c)});`); }
			if (w.style) out.push(`\t\tzl_ui_add_style(o, ui_style_${w.style});`);
			if (w.look) for (const l of lookCode(w.look, ir.design)) out.push('\t\t' + l);
			const FXL = [];
			const [pads, outside] = w.space ? spaceCode(w.space, w.type !== 'shade') : [[], []];
			for (const l of pads) out.push('\t\t' + l);
			out.push(`\t\t${w.type === 'shade' ? 'ui_flags(o' : `ui_place(o, ${n && N.rooms ? `ui_room_x(${box}, ${N.page}, ${N.dx}), ui_room_y(${box}, ${N.page}, ${N.dy})` : n ? `ui_inner_x(${box}, ${N.dx}), ui_inner_y(${box}, ${N.dy}, ${N.head})` : N ? '0, 0' : `${w.x}, ${w.y}`}, ${innerSize(w).join(', ')}`}, ${(w.hidden ? 1 : 0) | (w.disabled ? 2 : 0)});`);
			for (const l of outside) out.push('\t\t' + l);
			if (w.fx) for (const l of fxCode(w.fx, ir.design)) FXL.push('\t\t' + l);
			for (const l of holdCode(w, use)) out.push('\t\t' + l);
			out.push(...FXL);
			if (w.type === 'scope' && acts.some((a) => a.do === 'push' && a.to === w.id)) out.push(`\t\tmemset(ui_scope_values_${w.id}, 0, sizeof ui_scope_values_${w.id});`);
			if (extra.includes(w)) out.push('\t\tzl_ui_set_flag(o, ZL_UI_CLICKABLE, true);');
			if (FULL_EVENTS.has(w.type) || extra.includes(w)) out.push(`\t\tzl_ui_set_cb(o, cb_${w.id}, NULL);`);
			const B = w.bind || {}, tkey = textKey(w.type), ids = tkey ? varsIn(D, w.raw[tkey]) : [];
			if (B.value && findVar(D, B.value) && setKind(w.type)) out.push(`\t\tzl_ui_bind_value(o, &ui_var_${B.value});`);
			if (ids.length) {
				const set = { button: 'ui_button_text', qrcode: 'ui_qrcode_text' }[w.type] || TEXT[w.type];
				if (w.type === 'button' || w.type === 'qrcode') use[set] = true;
				out.push(`\t\t{ static zl_ui_var *const v[] = { ${ids.map((x) => '&ui_var_' + x).join(', ')} }; zl_ui_bind_text(o, ${set}, ${cstr(conv(w.raw[tkey], ids))}, v, ${ids.length}); }`);
			}
			for (const [k, f] of [['show', 'zl_ui_bind_show'], ['enable', 'zl_ui_bind_enable']]) if (B[k] && findVar(D, B[k].var)) out.push(`\t\t${f}(o, &ui_var_${B[k].var}, ${OPS[B[k].op]}, ${Math.round(B[k].value)});`);
			out.push(`\t\tui_${w.id} = o;`);
			out.push('\t}');
		}
		for (const w of s.widgets) if (w.known && pops(w.type)) out.push(`\tif (ui_${w.id} && ui_val_${w.id}) zl_ui_hold_show(ui_${w.id}, 1, false);   ${ccom('open, over all the others')}`);
		for (const w of s.widgets) if (w.known && w.link) out.push(w.type === 'keyboard' ? `\tif (ui_${w.id}) zl_ui_keyboard_set_target(ui_${w.id}, ui_${w.link.w.id});` : `\tif (ui_${w.id} && ui_${w.link.w.id}) zl_ui_scrollbar_attach(ui_${w.id}, ${scrollC(w.link.w)});`);
		for (const f of films.filter((q) => q.screen.id === s.id)) {
			f.L.forEach((q, i) => out.push(`\tui_steps_${f.film.id}[${i}].o = ui_${q.id};${q.inside ? ` if (ui_${q.id}) { ui_steps_${f.film.id}[${i}].from = ui_${q.id}->${q.inside} + (${q.dx}); ui_steps_${f.film.id}[${i}].to = ui_${q.id}->${q.inside} + (${q.dy}); }` : ''}`));
			out.push(autos.has(f.film.id) ? `\tzl_ui_timeline_seek(&ui_film_${f.film.id}, 0);   ${ccom('it plays when the screen opens: from its start')}` : `\tui_film_${f.film.id}.pos = 0;`);
		}
		out.push('}');
		return out.join('\n');
	});

	/* looks that several widgets share: made once */
	const styles = (D.styles || []).filter((s) => known.some((w) => w.style === s.id));
	if (styles.length) extras.push('/* styles: one look for many widgets. Change one with the zl_ui_look_... functions and all follow */', ...styles.map((s) => `zl_ui_obj *ui_style_${s.id};${s.name !== s.id ? '   ' + ccom(s.name) : ''}`), 'static void ui_make_styles(void)', '{', '\tzl_ui_obj *o;', ...styles.flatMap((s) => [`\tif (!ui_style_${s.id} && (o = ui_style_${s.id} = zl_ui_style_create())) {`, ...lookCode(s.look, D).map((l) => '\t\t' + l), '\t}']), '}', '');
	const big = known.some((w) => (w.type === 'image' && w.p.file) || w.fx || MOVING.includes(w.type)) || films.some((f) => f.film.steps.some((q) => FX_MOVES.includes(q.what)));
	if (big || known.some((w) => w.type === 'paint')) extras.push('/* too big for the widgets\' pool: pictures from files, SVG, Lottie, video, 3D, effects, drawing pads. Other memory, such as PSRAM: define UI_MALLOC(n) for the build */', '#ifndef UI_MALLOC', '#define UI_MALLOC malloc', '#endif', '');
	if (big) extras.push('static void *ui_file_memory(size_t n) { return UI_MALLOC(n); }', '');
	const curveLines = curves(D).map((c, i) => `\tzl_ui_ease_curve(${i}, ${c.map((v) => (v / 1000).toFixed(3) + 'f').join(', ')});`);
	const fonts = fontCode(ir);
	const rows = ir.display.rows;   /* display shape: visible span per row, or null */

	/* ---- header ---- */
	const h = [genHeader('ui_gen.h', ir, 'your UI as C code. Written new on every export: do not edit, put your code in ui_user.c.'), '',
		'#ifndef UI_GEN_H', '#define UI_GEN_H', '#include "zl_ui.h"', '', '#ifdef __cplusplus', 'extern "C" {', '#endif', '',
		`#define UI_SCREEN_W ${ir.display.w}`, `#define UI_SCREEN_H ${ir.display.h}`,
		`#define UI_SCREEN_FMT ${ir.display.color === 'xrgb8888' ? 'ZL_UI_FMT_XRGB8888' : 'ZL_UI_FMT_RGB565'}   /* the panel's own byte order may need ZL_UI_FMT_RGB565_SWAP */`,
		`#define UI_THEME ${C_THEME(ir.theme.key)}`,
		...(rows ? [`/* display shape: ${ir.display.shape}. Set disp.visible = UI_VISIBLE_ROWS before zl_ui_init():`,
			' * zerolag-ui then draws and sends only the rows and pixels the glass shows. */',
			'extern const uint16_t ui_visible_rows[2 * UI_SCREEN_H];   /* x0, x1 (x1 not included) per row */',
			'#define UI_VISIBLE_ROWS ui_visible_rows']
			: ['#define UI_VISIBLE_ROWS NULL   /* the whole rectangle is shown */']),
		...fonts.decl,
		`#define UI_POOL_SIZE ${ir.poolSize || 32768}u   /* bytes for zl_ui_init(); Studio's estimate for this design */`, '',
		'/* screens */',
		'enum {', ...ir.screens.map((s) => `\t${SID(s)},   /* ${s.name.replace(/\*\//g, '* /')} */`), '\tUI_SCREEN_COUNT', '};', '',
		'/* widgets of the screen that is shown (NULL while their screen is not shown) */',
		...known.map((w) => `extern zl_ui_obj *ui_${w.id};`), '',
		'/* values that follow the widgets (kept when you change screens) */',
		...vars.flatMap((w) => (FULL_VARS[w.type] === 'range'
			? [`extern int32_t ui_lo_${w.id}, ui_hi_${w.id};`]
			: [`extern int32_t ui_val_${w.id};   /* ${FULL_VARS[w.type]} */`])), '',
		...(VARS.length ? ['/* variables: change them with zl_ui_var_set(&ui_var_..., n) or zl_ui_var_set_text, the widgets follow */', ...VARS.map((v) => `extern zl_ui_var ui_var_${v.id};${v.dec ? `   /* ${v.dec} decimals: ${v.value} = ${printVar(v)} */` : ''}`), ''] : []),
		...(ir.many ? ['void ui_shared_use(void);    /* ui_displays.c: this display works now */', ''] : []),
		...(langs.length > 1 ? ['/* languages */', `enum { ${langs.map((l) => 'UI_LANG_' + toCName(l, 'x').toUpperCase()).join(', ')} };`, 'void ui_set_language(int language);   /* shows the screen again in that language */', ''] : []),
		...(styles.length ? ['/* styles: zl_ui_look_fill(ui_style_..., ZL_UI_STATE_NORMAL, 0x22c55e) changes all widgets that have it */', ...styles.map((s) => `extern zl_ui_obj *ui_style_${s.id};`), ''] : []),
		...(films.length ? ['/* animations: zl_ui_timeline_play(&ui_film_..., backwards, repeat), zl_ui_timeline_stop(...); only while their screen is shown */', ...films.map((f) => `extern zl_ui_timeline ui_film_${f.film.id};`), ''] : []),
		...(knobs ? ['/* Several knobs (encoders) or key pads: each group of widgets has a focus of its own. Call this for every step',
			' * of a knob: ui_key(1, ZL_UI_KEY_NEXT), ZL_UI_KEY_PREV, ZL_UI_KEY_ENTER, _LEFT, _RIGHT... Group 0: the group',
			' * that an event has chosen, or all widgets. */', 'void ui_key(int group, uint32_t key);', ''] : []),
		'void ui_init(void);          /* after zl_ui_init(): sets the theme and shows the first screen */',
		'void ui_show(int screen);    /* show a screen now (not from inside a widget callback) */',
		'void ui_go(int screen);      /* show a screen on the next zl_ui_tick(): safe from callbacks */',
		'/* the same with a movement: ZL_UI_SCR_MOVE_LEFT, OVER_..., AWAY_..., FADE. Both screens need room in the pool',
		' * while they move; when there is none, the change is at once. */',
		'void ui_go_anim(int screen, int anim, uint32_t ms);',
		'void ui_previous_screen(int anim, uint32_t ms);   /* the screen before (the last 8 are kept) */',
		'int  ui_current(void);       /* the screen that is shown */',
		...ir.screens.map((s) => `static inline void ui_show_${s.id}(void) { ui_go(${SID(s)}); }`), '',
		'/* your code (ui_user.c); each has an empty default, so leave out what you do not need */',
		'void ui_user_init(void);                      /* once, after the first screen is shown */',
		'void ui_on_screen(int screen);                /* after a screen was built */',
		...(does('snapshot') ? ['void ui_on_picture(const uint16_t *px, int w, int h);   /* a picture was taken: w x h pixels RGB565, only valid now */'] : []),
		...VARS.map((v) => `void ui_on_var_${v.id}(zl_ui_var *v);         /* the variable changed */`),
		...events.flatMap((w) => [`void ui_on_${w.id}(zl_ui_obj *o, zl_ui_event *e);`,
			...((use.actions || []).includes(w.id) ? [`void ui_on_${w.id}_action(int button);     /* a button on the right of the bar, 0 = the first */`] : [])]), '',
		'#ifdef __cplusplus', '}', '#endif', '#endif', ''].join('\n');

	/* ---- helpers and samples ---- */
	const helpers = [];
	if (use.wave) helpers.push('/* sample data for charts (as in the preview) */', 'static const int16_t ui_sample_wave[16] = { 42, 55, 63, 58, 47, 40, 46, 61, 72, 70, 59, 52, 57, 68, 80, 76 };', '');
	if (use.heat) helpers.push('static uint8_t ui_sample_heat[64 * 64];   /* sample heatmap values; fill with yours */', '');
	if (use.canvas) helpers.push('static uint32_t ui_sample_canvas[160 * 120];   /* canvas pixels (XRGB8888) */', '');
	if (use.image) helpers.push('static uint16_t ui_sample_image_px[64 * 64];', 'static zl_ui_image_dsc ui_sample_image;', '');
	
	const talks = acts.some((a) => ['log', 'alarm'].includes(a.do) && varsIn(D, a.value).length);
	if (talks) extras.push('/* "Speed {0}" with the variables in it */', 'static const char *ui_fill_text(char *t, size_t n, const char *f, zl_ui_var *const *v, int nv)', '{', '\tsize_t k = 0;', '\tfor (; *f && k < n - 1; f++) {',
		"\t\tif (f[0] == '{' && f[1] >= '0' && f[1] < '0' + nv && f[2] == '}') { int q = zl_ui_var_print(v[f[1] - '0'], t + k, n - k); if (q > 0) k += (size_t)q; if (k > n - 1) k = n - 1; f += 2; }", '\t\telse t[k++] = *f;', '\t}', '\twhile (k == n - 1 && k && ((unsigned char)t[k - 1] & 0xC0) == 0x80) k--;', '\tt[k] = 0;', '\treturn t;', '}', '');
	const pins = known.filter((w) => w.type === 'pin' && w.p.code), scopes = known.filter((w) => w.type === 'scope' && acts.some((a) => a.do === 'push' && a.to === w.id));
	if (pins.length) extras.push('static bool ui_pin_is_right;                         /* was the last PIN right? */', '');
	if (scopes.length) extras.push(`static int16_t ${scopes.map((w) => `ui_scope_values_${w.id}[4]`).join(', ')};   /* the last sample */`, '');
	const kbAny = known.filter((w) => w.type === 'keyboard' && w.link?.any);
	if (mon) extras.push(`static bool ui_monitor_on${D.monitor ? ' = true' : ''};`, '');
	if (knobs) extras.push('static int ui_group_now;                       /* 0 = all widgets */', 'static zl_ui_obj *ui_group_at[10];             /* where each group is */',
		'static zl_ui_obj **const ui_group_of[] = {', ...groups.map((w) => `\t&ui_${w.id},`), '\tNULL };', `static const uint8_t ui_group_no[] = { ${groups.map((w) => w.group + ', ').join('')}0 };`,
		'static void ui_group_list(zl_ui_obj *o, zl_ui_obj **l, int *n)', '{', '\tif (o->flags & (ZL_UI_HIDDEN | ZL_UI_DISABLED)) return;',
		'\tif (*n < 48 && !o->cls->touch_only && (o->flags & (ZL_UI_CLICKABLE | ZL_UI_FOCUSABLE))) l[(*n)++] = o;', '\tfor (zl_ui_obj *c = o->child; c; c = c->next) ui_group_list(c, l, n);', '}',
		'void ui_key(int group, uint32_t key)', '{', '\tzl_ui_obj *l[48];', '\tint n = 0, at = -1;', '\tif (group <= 0) group = ui_group_now;', '\tif (group <= 0 || group > 9) { zl_ui_key(key); return; }',
		'\tfor (int i = 0; ui_group_of[i]; i++) if (ui_group_no[i] == group && *ui_group_of[i]) ui_group_list(*ui_group_of[i], l, &n);', '\tif (!n) return;',
		'\tfor (int i = 0; i < n; i++) if (l[i] == ui_group_at[group]) at = i;', '\tbool step = key == ZL_UI_KEY_NEXT || key == ZL_UI_KEY_PREV;',
		'\tif (step && at >= 0) at = (at + (key == ZL_UI_KEY_NEXT ? 1 : n - 1)) % n;', '\tif (at < 0) at = 0;',
		'\tif (zl_ui_focused() != l[at]) { zl_ui_focus(NULL); zl_ui_focus_group(l[at]); zl_ui_key(ZL_UI_KEY_NEXT); zl_ui_focus_group(NULL); }',
		'\tui_group_at[group] = l[at];', '\tif (!step) zl_ui_key(key);', '}', '');
	if (does('copy', 'cut')) extras.push('/* the selected text, or all of it */', 'static void ui_copy_text(zl_ui_obj *o, bool cut)', '{', '\tint a, b;', '\tif (!zl_ui_textarea_selection(o, &a, &b)) zl_ui_textarea_select(o, 0, 65535);', '\tzl_ui_textarea_copy(o, cut);', '}', '');
	if (does('snapshot')) extras.push('UI_WEAK void ui_on_picture(const uint16_t *px, int w, int h) { (void)px; (void)w; (void)h; }',
		'static bool ui_save_bmp(const char *path, const uint16_t *px, int w, int h)', '{', '\tFILE *f = fopen(path, "wb");', '\tif (!f) return false;',
		'\tuint32_t row = ((uint32_t)w * 3 + 3) & ~3u, v[13] = { 54 + row * (uint32_t)h, 0, 54, 40, (uint32_t)w, (uint32_t)h, 1 | 24 << 16, 0, row * (uint32_t)h, 2835, 2835, 0, 0 };',
		'\tbool ok = fwrite("BM", 1, 2, f) == 2;', '\tfor (int i = 0; i < 13; i++) { uint8_t b[4] = { (uint8_t)v[i], (uint8_t)(v[i] >> 8), (uint8_t)(v[i] >> 16), (uint8_t)(v[i] >> 24) }; ok = fwrite(b, 1, 4, f) == 4 && ok; }',
		'\tfor (int y = h - 1; y >= 0; y--) {', '\t\tfor (int x = 0; x < w; x++) {', '\t\t\tuint16_t p = px[(size_t)y * (size_t)w + (size_t)x];', '\t\t\tint r = p >> 11 & 31, g = p >> 5 & 63, b = p & 31;',
		'\t\t\tuint8_t q[3] = { (uint8_t)(b << 3 | b >> 2), (uint8_t)(g << 2 | g >> 4), (uint8_t)(r << 3 | r >> 2) };', '\t\t\tok = fwrite(q, 1, 3, f) == 3 && ok;', '\t\t}',
		'\t\tfor (uint32_t k = (uint32_t)w * 3; k < row; k++) ok = fputc(0, f) != EOF && ok;', '\t}', '\treturn fclose(f) == 0 && ok;', '}',
		'/* a picture of a widget or the screen: into a file (.bmp; {n} in the name becomes 1, 2, 3...) and to ui_on_picture() */',
		'static void ui_take_picture(zl_ui_obj *o, const char *path)', '{', '\tstatic int count;', '\tif (!o) return;', '\tint w = o->a.x1 - o->a.x0, h = o->a.y1 - o->a.y0;', '\tif (w < 1 || h < 1) return;',
		'\tsize_t n = (size_t)w * (size_t)h * 2;', '\tuint16_t *px = malloc(n);   /* from the heap: 2 bytes a pixel, 150 KB for 240 x 320 */', '\tif (px && zl_ui_snapshot(o, ZL_UI_FMT_RGB565, px, n)) {', '\t\tcount++;',
		'\t\tif (path) {', '\t\t\tchar name[96];', '\t\t\tconst char *q = strstr(path, "{n}");', '\t\t\tif (q) snprintf(name, sizeof name, "%.*s%d%s", (int)(q - path), path, count, q + 3); else snprintf(name, sizeof name, "%s", path);',
		'\t\t\tui_save_bmp(name, px, w, h);', '\t\t}', '\t\tui_on_picture(px, w, h);', '\t}', '\tfree(px);', '}', '');
	if (films.length) extras.push('/* ---- animations */', ...MOVE_C.filter((l) => films.some((f) => f.code.some((x) => x.includes(/ui_move_\w+/.exec(l)[0])))), ...films.flatMap((f) => f.code),
		'static void ui_films_stop(void) { ' + films.map((f) => `zl_ui_timeline_stop(&ui_film_${f.film.id});`).join(' ') + ' }', '');
	const samples = [];
	if (use.heat) samples.push('\tfor (int i = 0; i < 64 * 64; i++) ui_sample_heat[i] = (uint8_t)((i % 64) * 3 + (i / 64) * 5 + ((i * 37) % 23) * 4);');
	if (use.canvas) samples.push('\tfor (int y = 0; y < 120; y++)', '\t\tfor (int x = 0; x < 160; x++) ui_sample_canvas[y * 160 + x] = (uint32_t)((x * 255 / 159) << 16 | (y * 255 / 119) << 8 | 0x60);');
	if (use.image) samples.push('\tfor (int y = 0; y < 64; y++)', '\t\tfor (int x = 0; x < 64; x++) {',
		'\t\t\tint r = x * 31 / 63, g = (63 - y) * 63 / 63, b = ((x + y) / 8 & 1) ? 31 : 12;',
		'\t\t\tui_sample_image_px[y * 64 + x] = (uint16_t)(r << 11 | g << 5 | b);', '\t\t}',
		'\tui_sample_image.w = 64; ui_sample_image.h = 64;', '\tui_sample_image.fmt = ZL_UI_IMG_RGB565; ui_sample_image.data = ui_sample_image_px;');

	const cbs = events.map((w) => {
		const k = FULL_VARS[w.type];
		/* joystick x and y, range low and high -> their variables */
		const B2 = TWO[w.type] ? [w.bind?.value, w.bind?.value2].map((id) => id && findVar(D, id) && 'ui_var_' + id) : [];
		const both = B2.some(Boolean) ? ` if (e->code == ZL_UI_EV_VALUE_CHANGED) { ${w.type === 'range' ? 'int32_t a, b; zl_ui_range_get' : 'int a, b; zl_ui_joystick_get'}(o, &a, &b); ${B2.map((id, i) => (id ? `zl_ui_var_set(&${id}, ${'ab'[i]});` : `(void)${'ab'[i]};`)).join(' ')} }` : '';
		const keep = both.trimStart() + (both && k ? ' ' : '') + (k === 'value' ? `if (e->code == ZL_UI_EV_VALUE_CHANGED) ui_val_${w.id} = zl_ui_get_value(o);`
			: k === 'checked' ? `if (e->code == ZL_UI_EV_VALUE_CHANGED) ui_val_${w.id} = zl_ui_is_checked(o);`
				: k === 'selected' ? `if (e->code == ZL_UI_EV_VALUE_CHANGED) ui_val_${w.id} = zl_ui_get_selected(o);`
					: k === 'range' ? `if (e->code == ZL_UI_EV_VALUE_CHANGED) zl_ui_range_get(o, &ui_lo_${w.id}, &ui_hi_${w.id});`
						: w.type === 'textarea' && kbAny.some((q) => q.screen === w.screen) ? `if (e->code == ZL_UI_EV_FOCUSED) { ${kbAny.filter((q) => q.screen === w.screen).map((q) => `if (ui_${q.id}) zl_ui_keyboard_set_target(ui_${q.id}, o);`).join(' ')} }`
							: pins.includes(w) ? `if (e->code == ZL_UI_EV_READY) ui_pin_is_right = !strcmp(zl_ui_pin_get(o), "${w.p.code}");` : ''), end = pins.includes(w) ? ' if (e->code == ZL_UI_EV_READY && o == ui_' + w.id + ') zl_ui_pin_result(o, ui_pin_is_right);' : '';
		const act = !(use.actions || []).includes(w.id) ? '' : `\nUI_WEAK void ui_on_${w.id}_action(int button) { (void)button; }\n` +
			`static void act_${w.id}(zl_ui_obj *o, zl_ui_event *e) { if (e->code == ZL_UI_EV_CLICKED) ui_on_${w.id}_action((int)(intptr_t)o->user); }`;
		return `UI_WEAK void ui_on_${w.id}(zl_ui_obj *o, zl_ui_event *e) { (void)o; (void)e; }\n` +
			(w.actions.length ? `static void cb_${w.id}(zl_ui_obj *o, zl_ui_event *e)\n{\n${keep ? '\t' + keep + '\n' : ''}\t${whens(w)}\n\tui_on_${w.id}(o, e);${end}\n}` : `static void cb_${w.id}(zl_ui_obj *o, zl_ui_event *e) { ${keep ? keep + ' ' : ''}ui_on_${w.id}(o, e);${end} }`) + act;
	});
	for (const w of extra) cbs.push(`static void cb_${w.id}(zl_ui_obj *o, zl_ui_event *e)\n{\n\t(void)o;\n\t${whens(w)}\n}`);
	for (const s of touched) cbs.push(`static void scr_cb_${s.id}(zl_ui_obj *o, zl_ui_event *e)\n{\n\t(void)o;\n\t${whens(s)}\n}`);
	if (later.length) cbs.push(`/* what happens by itself after a screen opened */\nstatic int ui_after_open[${later.length}];`, ...later.map(({ a }, i) => `static void later_${i}(void *user) { (void)user; zl_ui_timer_del(ui_after_open[${i}]); ui_after_open[${i}] = -1; ${doIt([a])} }`));
	every.forEach(({ s, ms, l }, i) => cbs.push(`${i ? '' : `/* again and again while their screen is shown */\nstatic int ui_every_timer[${every.length}];\n`}static void again_${i}(void *user) { (void)user; ${doIt(l)} }   /* ${s.id}, every ${ms} ms */`));
	const varCbs = VARS.filter((v) => varCb(v.id)).map((v) => [`/* the variable changed: what the screens do then */`, `static void var_${v.id}(zl_ui_var *v)`, '{', '\tstatic int deep;', '\tif (++deep <= 4) {',
		...onVar.filter(({ a }) => a.var === v.id).map(({ s, a }) => `\t\tif (ui_cur == ${SID(s)}${a.if ? ` && v->value ${a.if.op === '=' ? '==' : a.if.op} ${Math.round(a.if.value)}` : ''}) { ${doIt([a])} }`), '\t}', '\tdeep--;', `\tui_on_var_${v.id}(v);`, '}'].join('\n'));
	if (acts.some((a) => a.do === 'theme')) cbs.unshift(['static int ui_theme_now = UI_THEME;', '/* the shown screen is made again in the new theme; values stay */', 'static void ui_change_theme(int id)', '{', '\tif (id == ui_theme_now) return;', '\tui_theme_now = id;',
		'\tif (id != UI_THEME) zl_ui_use_theme((uint8_t)id);', ...(themeCode(ir).length === 1 ? ['\telse zl_ui_use_theme(UI_THEME);'] : ['\telse', ...themeCode(ir)]), ...fonts.theme, '\tui_go(ui_cur);', '}'].join('\n'));
	const opened = later.length ? [`\tfor (int i = 0; i < ${later.length}; i++) if (ui_after_open[i] >= 0) { zl_ui_timer_del(ui_after_open[i]); ui_after_open[i] = -1; }`,
		...later.map(({ s, a }, i) => `\tif (screen == ${SID(s)}) ui_after_open[${i}] = zl_ui_timer_add(${Math.round(a.after || 0)}, later_${i}, NULL);`)] : [];
	if (every.length) opened.push(`\tfor (int i = 0; i < ${every.length}; i++) if (ui_every_timer[i] >= 0) { zl_ui_timer_del(ui_every_timer[i]); ui_every_timer[i] = -1; }`, ...every.map(({ s, ms }, i) => `\tif (screen == ${SID(s)}) ui_every_timer[${i}] = zl_ui_timer_add(${ms}, again_${i}, NULL);`));
	const fill = ['\tzl_ui_set_pad(scr, 0, 0);', '\tzl_ui_set_flag(scr, ZL_UI_SCROLLABLE, false);', ...(rtlLangs(D).length ? [`\tzl_ui_set_rtl(scr, ${rtlLangs(D).map((i) => 'zl_ui_tr_lang() == ' + i).join(' || ')});`] : [])];

	const c = [genHeader('ui_gen.c', ir, 'your UI as C code. Written new on every export: do not edit, put your code in ui_user.c.'), '',
		'#include "ui_gen.h"', ...(does('snapshot') ? ['#include <stdio.h>'] : []), ...(does('snapshot') || big || known.some((w) => w.type === 'paint') ? ['#include <stdlib.h>'] : []), ...(does('snapshot') || pins.length || scopes.length ? ['#include <string.h>'] : []), '', '#if defined(__GNUC__) || defined(__clang__)', '#define UI_WEAK __attribute__((weak))', '#else',
		'#define UI_WEAK   /* no weak symbols: write every ui_on_... in ui_user.c */', '#endif', '',
		...(rows ? ['/* the rows the glass shows: x0, x1 (x1 not included) for each of the ' + ir.display.h + ' rows */',
			'const uint16_t ui_visible_rows[2 * UI_SCREEN_H] = {',
			...Array.from({ length: Math.ceil(ir.display.h / 8) }, (_, k) => '\t' + rows.slice(16 * k, 16 * k + 16).join(', ') + ','), '};', ''] : []),
		...known.map((w) => `zl_ui_obj *ui_${w.id};`), '',
		...vars.map((w) => (FULL_VARS[w.type] === 'range'
			? `int32_t ui_lo_${w.id} = ${cInt(w.p.lo, 25)}, ui_hi_${w.id} = ${cInt(w.p.hi, 75)};`
			: `int32_t ui_val_${w.id} = ${varInit(w)};`)), '',
		...(fonts.fwd ? ['static void ui_ttf_theme(void);', ''] : []),
		'static int ui_cur = -1, ui_next = -1, ui_go_timer = -1, ui_go_how, ui_go_hist[8], ui_go_nhist;', 'static uint32_t ui_go_ms;', '',
		...(VARS.length ? [...VARS.filter((v) => varCb(v.id)).map((v) => `static void var_${v.id}(zl_ui_var *v);`), ...VARS.flatMap((v) => [`UI_WEAK void ui_on_var_${v.id}(zl_ui_var *v) { (void)v; }`, `zl_ui_var ui_var_${v.id} = { ${v.type === 'text' ? 0 : Math.round(v.value)}, ${v.dec || 0}, ${v.type === 'text' ? rawc(v.value) : 'NULL'}, ${varCb(v.id) ? 'var' : 'ui_on_var'}_${v.id}, NULL };`]), ''] : []),
		...(use.ui_button_text ? ['static void ui_button_text(zl_ui_obj *o, const char *t) { zl_ui_label_set_text(zl_ui_child(o, 0), t); }'] : []),
		...(use.ui_qrcode_text ? ['static void ui_qrcode_text(zl_ui_obj *o, const char *t) { zl_ui_qrcode_set(o, t); }'] : []),
		...(langs.length > 1 ? ['/* the texts in ' + langs.slice(1).join(', ').replace(/\*\//g, '') + ' */', ...[...table.values()].map((a, i) => `static const char *const ui_tr_${i}[] = { ${a.map((x) => (x === null ? 'NULL' : rawc(x))).join(', ')} };`),
			`static const zl_ui_translation ui_tr[] = {`, ...([...table.keys()].map((k, i) => `\t{ ${rawc(k)}, ui_tr_${i} },`)), ...(table.size ? [] : ['\t{ "", NULL }']), '};', '',
			...(ir.many ? [`static int ui_lang = ${D.languages.show || 0};`] : []),
			'void ui_set_language(int language)', '{', '\tif (language < 0 || language >= ' + langs.length + ' || language == zl_ui_tr_lang()) return;', '\tzl_ui_tr_use(language);', ...(ir.many ? ['\tui_lang = language;'] : []), '\tif (ui_cur >= 0) ui_go(ui_cur);', '}', ''] : []),
		'UI_WEAK void ui_user_init(void) {}', 'UI_WEAK void ui_on_screen(int screen) { (void)screen; }', '', ...extras, ...cbs, ...varCbs, '',
		...helpers,
		'static void ui_flags(zl_ui_obj *o, int flags)', '{', '\tif (!o) return;',
		'\tif (flags & 2) zl_ui_set_flag(o, ZL_UI_DISABLED, true);', '\tif (flags & 1) zl_ui_set_hidden(o, true);', '}', '',
		'static void ui_place(zl_ui_obj *o, zl_coord x, zl_coord y, zl_coord w, zl_coord h, int flags)', '{',
		'\tif (!o) return;', '\tzl_ui_set_pos(o, x, y);', '\tzl_ui_set_size(o, w, h);', '\tui_flags(o, flags);', '}', '',
		...(use.inside ? ['/* a container for widgets with a place of their own */', 'static void ui_make_page(zl_ui_obj *p, bool keep_pad, bool scroll)', '{', '\tif (!p) return;', '\tzl_ui_set_layout(p, ZL_UI_LAYOUT_NONE, ZL_UI_PLACE_START, ZL_UI_PLACE_START, false);', '\tif (!keep_pad) zl_ui_set_pad(p, 0, 0);', '\tzl_ui_set_flag(p, ZL_UI_SCROLLABLE, scroll);', '}',
			'static int ui_pad_height(const zl_ui_obj *o) { return o->st.pad_v == 255 ? o->st.pad : o->st.pad_v; }',
			...(use.rooms ? ['/* x, y from the box\'s corner -> from the corner of the room of a page (zl_ui_hold_room) */', 'static zl_coord ui_room_x(zl_ui_obj *box, int page, int x) { zl_ui_area r; if (!box) return (zl_coord)x; zl_ui_hold_room(box, page, &r); return (zl_coord)(x - box->st.pad - r.x0); }', 'static zl_coord ui_room_y(zl_ui_obj *box, int page, int y) { zl_ui_area r; if (!box) return (zl_coord)y; zl_ui_hold_room(box, page, &r); return (zl_coord)(y - ui_pad_height(box) - r.y0); }'] : []),
			'/* the height of its title or tabs */', 'static inline int ui_head_height(zl_ui_obj *box) { const zl_ui_obj *h = zl_ui_child(box, 0); return !h ? 0 : h->h > 0 ? h->h : h->st.font->line_h + 2 * ui_pad_height(h); }',
			"/* x, y from the box's corner -> from the corner of the room in it */", 'static inline zl_coord ui_inner_x(zl_ui_obj *box, int x) { return (zl_coord)(box ? x - box->st.pad : x); }', 'static inline zl_coord ui_inner_y(zl_ui_obj *box, int y, bool head) { return (zl_coord)(box ? y - ui_pad_height(box) - (head ? ui_head_height(box) : 0) : y); }', ''] : []),
		...builds.flatMap((b) => [b, '']),
		'static void ui_forget(void)', '{', ...known.map((w) => `\tui_${w.id} = NULL;`), ...(knobs ? ['\tfor (int i = 0; i < 10; i++) ui_group_at[i] = NULL;'] : []), '}', '',
		'static void ui_fill_screen(int screen, zl_ui_obj *scr)', '{', ...(films.length ? ['\tui_films_stop();'] : []), '\tzl_ui_obj_clean(zl_ui_top_layer());', ...(mon ? ['\tif (ui_monitor_on) zl_ui_monitor(true);'] : []), '\tui_forget();', ...(styles.length ? ['\tui_make_styles();'] : []), ...fill, '\tui_cur = screen;', '\tswitch (screen) {',
		...ir.screens.map((s) => `\tcase ${SID(s)}: build_${s.id}(scr); break;`), '\t}', ...opened, '\tui_on_screen(screen);', '}', '',
		'void ui_show(int screen)', '{', '\tif (screen < 0 || screen >= UI_SCREEN_COUNT) return;', '\tzl_ui_obj *scr = zl_ui_screen();',
		'\t/* inside a timer or an event zerolag-ui frees the old widgets after the callback */',
		...(films.length ? ['\tui_films_stop();'] : []), '\tzl_ui_obj_clean(scr);', '\tzl_ui_set_cb(scr, NULL, NULL);', '\tui_fill_screen(screen, scr);', '}', '',
		'static void ui_go_cb(void *user)', '{', '\t(void)user;', '\tzl_ui_timer_del(ui_go_timer);', '\tui_go_timer = -1;',
		'\tint to = ui_next, back = to < 0;', '\tif (back && !ui_go_nhist) return;', '\tif (back) to = ui_go_hist[--ui_go_nhist];',
		'\telse if (to != ui_cur && ui_cur >= 0) {', '\t\tif (ui_go_nhist == 8) { for (int i = 0; i < 7; i++) ui_go_hist[i] = ui_go_hist[i + 1]; ui_go_nhist = 7; }', '\t\tui_go_hist[ui_go_nhist++] = ui_cur;', '\t}',
		'\tzl_ui_obj *scr = ui_go_how && ui_go_ms ? zl_ui_screen_create() : NULL;', '\tif (!scr) { ui_show(to); return; }',
		'\tui_fill_screen(to, scr);', '\tzl_ui_screen_load_anim(scr, (uint8_t)ui_go_how, ui_go_ms, true);', '}', '',
		'void ui_go_anim(int screen, int anim, uint32_t ms)', '{', '\tif (screen >= UI_SCREEN_COUNT) return;', '\tui_next = screen; ui_go_how = anim; ui_go_ms = ms;', '\tif (ui_go_timer < 0) ui_go_timer = zl_ui_timer_add(0, ui_go_cb, NULL);', '}', '',
		'void ui_previous_screen(int anim, uint32_t ms) { ui_go_anim(-1, anim, ms); }', '',
		'void ui_go(int screen) { if (screen >= 0) ui_go_anim(screen, ZL_UI_SCR_NONE, 0); }', '',
		'int ui_current(void) { return ui_cur; }', '',
		...(ir.many ? ['void ui_shared_use(void)', '{', ...curveLines, ...(langs.length > 1 ? [`\tzl_ui_tr_table(ui_tr, ${table.size});`, '\tzl_ui_tr_use(ui_lang);'] : ['\tzl_ui_tr_use(0);']), '}', ''] : []),
		'void ui_init(void)', '{', ...styles.map((s) => `\tui_style_${s.id} = NULL;`), ...(known.some((w) => /\.webp$/i.test(w.p.file || '')) ? ['\tzl_ui_use_webp();   ' + ccom('.webp pictures on the card')] : []), ...samples, ...curveLines, ...fonts.add, ...themeCode(ir), ...fonts.theme, ...(langs.length > 1 ? [`\tzl_ui_tr_table(ui_tr, ${table.size});`, `\tzl_ui_tr_use(${D.languages.show || 0});`] : []), ...(later.length ? [`\tfor (int i = 0; i < ${later.length}; i++) ui_after_open[i] = -1;`] : []), ...(every.length ? [`\tfor (int i = 0; i < ${every.length}; i++) ui_every_timer[i] = -1;`] : []), ...(big ? ['\tzl_ui_pic_memory(ui_file_memory, free);'] : []), '\tui_show(0);', '\tui_user_init();', '}', ''].join('\n');

	/* ---- ui_user.c (written once) ---- */
	const u = ['/* ui_user.c: YOUR code for the UI "' + String(ir.name).replace(/\*\//g, '* /') + '".',
		' * zerolag-ui Studio writes this file only once, on the first export, and never over it.',
		' * Every function here is optional: delete what you do not need.',
		' * New widgets you add later get an empty default in ui_gen.c; copy their',
		' * ui_on_... line from ui_gen.h to here when you want to use them. */', '',
		'#include "ui_gen.h"', '',
		'void ui_user_init(void)', '{', '\t/* runs once after the first screen is shown: start sensors, timers ... */', '}', '',
		'void ui_on_screen(int screen)', '{', '\t(void)screen;   /* a screen was built: ui_... handles of its widgets are ready */', '}', ''];
	for (const w of events) {
		const k = FULL_VARS[w.type];
		const hint = k === 'value' ? `/* ui_val_${w.id} has the new value */`
			: k === 'checked' ? `/* ui_val_${w.id} is 1 when on */`
				: k === 'selected' ? `/* ui_val_${w.id} is the chosen item */`
					: k === 'range' ? `/* ui_lo_${w.id} .. ui_hi_${w.id} */`
						: w.type === 'button' && ir.screens.length > 1 ? `/* go to another screen: ui_show_${ir.screens.find((s) => !s.widgets.includes(w))?.id || ir.screens[0].id}(); */` : '';
		const code = k || w.type === 'alarms' || w.type === 'scope' || w.type === 'shade' ? 'ZL_UI_EV_VALUE_CHANGED' : w.type === 'pin' || w.type === 'swipe' ? 'ZL_UI_EV_READY' : w.type === 'alert' || w.type === 'appbar' ? 'ZL_UI_EV_CANCEL' : 'ZL_UI_EV_CLICKED';
		u.push(`void ui_on_${w.id}(zl_ui_obj *o, zl_ui_event *e)`, '{', '\t(void)o;', `\tif (e->code == ${code}) {`, `\t\t${hint || '/* ' + w.name + ' "' + w.id + '" */'}`, '\t}', '}', '');
	}
	return { 'ui_gen.h': h, 'ui_gen.c': fonts.file ? c + '\n' + fonts.file : c, 'ui_user.c': u.join('\n') };
}
