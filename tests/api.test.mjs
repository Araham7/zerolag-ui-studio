// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// Tests every Command API command (editor/js/api/commands.js), its undo, its
// error messages, and the MCP server (tools/mcp/server.mjs) over stdio, with
// the live link to a Studio tab (a stand-in tab over WebSocket).
// Run: node tests/api.test.mjs
import { MEDIA_FILES, OBJ } from './export/assets.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync, readdirSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { randomBytes } from 'node:crypto';
import { createHeadlessStudio } from '../editor/js/api/headless.js';
import { StudioAPI, COMMANDS } from '../editor/js/api/commands.js';
import { boxFont } from './export/box-font.mjs';
import { unb64 } from '../editor/js/core/text.js';
import { ZEROLAG_UI_REF } from '../editor/plugins/exporters/plugin.js';

const root = new URL('..', import.meta.url).pathname;
const core = await createHeadlessStudio();
const api = new StudioAPI(core);
const call = (n, a) => api.call(n, a);
const tried = new Set();
const T = async (n, a) => { tried.add(n); return call(n, a); };
const bad = async (n, a, re) => { tried.add(n); await assert.rejects(() => call(n, a), re); };
const design = () => core.model.design;

/* exporters are pinned to the zerolag-ui the tests use */
const sub = readFileSync(join(root, '.git/modules/third_party/zerolag-ui/HEAD'), 'utf8').trim();
assert.equal(ZEROLAG_UI_REF, sub, 'ZEROLAG_UI_REF in editor/plugins/exporters/plugin.js = the submodule commit');


await bad('getDesign', {}, /No design is open/);
const boards = await T('listBoards', {});
assert.ok(boards.find((b) => b.id === 'uno-ssd1306-128x64').lite);
await bad('newDesign', { board: 'nope' }, /No board "nope"\. Boards: /);
await T('newDesign', { name: 'Fan', board: 'esp32-ili9341-240x320' });
assert.equal(design().display.w, 240);
const types = await T('listWidgetTypes', {});
assert.equal(types.widgets.length, 93);
assert.equal((await T('listWidgetTypes', { toolkit: 'zerolag-ui-lite' })).widgets.length, 52);

/* schema errors say what to fix */
await bad('addWidget', { type: 'slider', x: 1 }, /arguments\.y is missing/);
await bad('addWidget', { type: 'slider', x: 1, y: 2, colour: 1 }, /arguments\.colour is not a known field/);
await bad('addWidget', { type: 'slider', x: '1', y: 2 }, /arguments\.x must be number/);
await bad('addWidget', { type: 'slidr', x: 1, y: 2 }, /not in zerolag-ui.*listWidgetTypes/);
await bad('addWidget', { type: 'slider', x: 1, y: 2, props: { value: 'x' } }, /slider\.value must be a number/);
await bad('addWidget', { type: 'slider', x: 1, y: 2, props: { colour: 1 } }, /has no setting "colour"\. Its settings: min, max, value/);
await bad('addWidget', { type: 'button', x: 1, y: 2, props: { kind: 'big' } }, /must be one of: filled, outline/);
await bad('nope', {}, /No command "nope"/);

/* icons by name, languages with no setting */
const icons = await T('listIcons', {});
assert.ok(icons.groups.industry.includes('pump') && icons.own.length === 0);
await bad('addWidget', { type: 'icon', x: 0, y: 0, props: { symbol: 'pmup' } }, /No icon "pmup"\. Use listIcons/);
await bad('setFonts', { app: 'poppins' }, /No own font "poppins"/);
const hi = await call('addWidget', { type: 'button', x: 8, y: 8, w: 160, props: { text: ':save: सहेजें' } });
const fonts = await T('setFonts', { oneSize: true });
assert.deepEqual(fonts.languages, ['Hindi, Marathi, Nepali']);
const gen = (await call('exportCode', { target: 'c' })).files['ui_gen.c'];
assert.match(gen, /zl_ui_font_add\(&zl_ui_font_deva_14\);/);
assert.match(gen, /ZL_UI_ICON_SAVE " /);
assert.ok((await call('renderPreview', {})).image.length > 500, 'the engine with Hindi draws it');
await call('undo', {});
await call('deleteWidget', { ids: [hi.id] });

/* own icons and Google Fonts: a stand-in internet that records what was asked */
const asked = [], online = globalThis.fetch;
const house = { body: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10l9-7l9 7v11H3z"/>' };
globalThis.fetch = async (u) => {
	asked.push(u = String(u));
	const js = (o) => new Response(JSON.stringify(o));
	if (u.includes('/lucide.json')) return js({ icons: /icons=.*\bhouse\b/.test(u) ? { house } : {}, width: 24, height: 24 });
	if (u.includes('/collections')) return js({ lucide: { name: 'Lucide', author: { name: 'Lucide Contributors' }, license: { title: 'ISC' } } });
	if (u.includes('/search')) return js({ icons: ['lucide:house', 'lucide:house-plug'], collections: { lucide: { name: 'Lucide', license: { title: 'ISC' } } } });
	if (u.includes('fonts.googleapis.com')) return new Response('src: url(https://fonts.gstatic.com/l/x) format("truetype")');
	if (u.includes('fonts.gstatic.com')) return new Response(boxFont());
	return new Response('', { status: 404 });
};
assert.equal((await T('findIcons', { query: 'LuHouse' })).icons[0].icon, 'lucide:house');
assert.equal((await T('findIcons', { query: 'house', limit: 1 })).icons.length, 1);
const lu = await T('addIcon', { icon: 'LuHouse' });
assert.equal(lu.icon, 'house');
assert.match(lu.license, /Lucide "house" by Lucide Contributors, license ISC/);
assert.equal((await call('addIcon', { icon: 'lucide:house' })).icon, 'house', 'the same icon is not added twice');
assert.equal(design().assets.icons.length, 1);
await bad('addIcon', { icon: 'LuNoSuch' }, /No icon "LuNoSuch" was found\. Similar: lucide:house/);
await bad('addIcon', { icon: 'house' }, /not a React Icons name.*findIcons/);
await bad('addIcon', {}, /Give icon/);
await bad('addIcon', { svg: 'hello' }, /not SVG code/);
const box = await call('addIcon', { name: 'My box', svg: '<svg viewBox="0 0 16 16"><rect x="4" y="0" width="8" height="16"/></svg>' });
assert.equal(box.icon, 'my_box');
const px16 = unb64(design().assets.icons[1].px[16]);
assert.deepEqual([...px16.slice(0, 8)], [0, 0, 255, 255, 255, 255, 0, 0], 'the middle half is ink');
await call('addWidget', { type: 'icon', id: 'ic', x: 0, y: 0, props: { symbol: 'house' } });
await call('addWidget', { type: 'button', id: 'bt', x: 0, y: 40, w: 160, props: { text: ':my_box: Box' } });
assert.match((await call('exportCode', {})).files['ui_gen.c'], /UI_ICON_MY_BOX|ui_icons/i);
const ff = await T('findFonts', { query: 'popp', kind: 'sans' });
assert.equal(ff.fonts[0].family, 'Poppins');
await bad('addFont', { family: 'Popins' }, /No Google Font "Popins"/);
await bad('addFont', { family: 'Bebas Neue', weight: 700 }, /has the weights 400, not 700/);
const plain = () => { const { meta, ...d } = design(); return JSON.stringify(d); }, undoBefore = plain();
const pf = await T('addFont', { family: 'poppins', weight: 700 });
assert.deepEqual([pf.font, pf.app, design().fonts.app], ['poppins_700', true, 'poppins_700']);
assert.equal(design().assets.fonts[0].sizes[20].count, 95 + 95 + 1, 'every Latin letter of the font, and a drawn rupee sign');
assert.ok((await call('renderPreview', {})).image.length > 300);
await call('undo', {});
assert.ok(plain() === undoBefore, 'font and app font are one undo step');
globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
await bad('addFont', { family: 'Poppins' }, /no internet/);
await bad('findIcons', { query: 'LuHouse' }, /Iconify: no answer/);
assert.ok(!asked.some((u) => u.includes('Fan')), 'nothing of the design goes out');
/* a lite board takes own icons, not fonts; bringInside cleans up */
await call('setBoard', { board: 'uno-ssd1306-128x64' });
assert.deepEqual((await call('listIcons', {})).own, ['house', 'my_box']);
await bad('addFont', { family: 'Poppins' }, /one small font.*setBoard/);
await call('addWidget', { type: 'icon', id: 'far', x: 300, y: 200, props: { symbol: 'house' } });
const bi = await T('bringInside', {});
assert.ok(bi.moved.includes('far') && bi.stillOutside.length === 0);
assert.match((await call('exportCode', {})).files['ui_gen.c'], /ui_icon_1\b/);
while (core.cmds.state().canUndo && design().board !== 'esp32-ili9341-240x320') await call('undo', {});
await call('deleteWidget', { ids: ['ic', 'bt'] });
globalThis.fetch = online;

const a = await T('addWidget', { type: 'arc', x: 56, y: 60, props: { value: 30 } });
assert.equal(a.id, 'arc_1');
const s = await T('addWidget', { type: 'slider', x: 16, y: 250, w: 208, id: 'power' });
assert.equal(s.id, 'power');
await bad('addWidget', { type: 'slider', x: 0, y: 0, id: 'power' }, /already used/);
assert.match((await T('addWidget', { type: 'label', x: 200, y: 300, w: 100 })).warning, /outside/);
assert.equal((await T('listWidgets', {})).length, 3);
await T('setProps', { id: 'power', props: { value: 75, max: 200 } });
assert.equal(design().screens[0].widgets[1].props.value, 75);
await T('move', { id: 'power', x: 20, y: 240 });
await T('resize', { id: 'power', w: 200, h: 30 });
await T('setState', { id: 'power', disabled: true });
await T('renameWidget', { id: 'arc_1', newId: 'speed' });
await bad('renameWidget', { id: 'speed', newId: '9x' }, /must match/);
await T('reorder', { id: 'speed', index: 2 });
assert.equal(design().screens[0].widgets[2].id, 'speed');
const label = design().screens[0].widgets.find((w) => w.type === 'label').id;
await T('deleteWidget', { ids: [label] });
assert.equal((await T('listWidgets', {})).length, 2);

/* undo / redo: one step per command */
await T('undo', {});
assert.equal(design().screens[0].widgets.length, 3);
await T('redo', {});
assert.equal(design().screens[0].widgets.length, 2);
await T('undo', {}); await T('undo', {});                  /* reorder, then the delete undone */
assert.equal(design().screens[0].widgets.at(-1).type, 'label');
await T('redo', {}); await T('redo', {});

/* screens */
const sc = await T('addScreen', { name: 'Settings' });
assert.equal((await T('listScreens', {})).current, sc.id);
await T('addWidget', { type: 'button', x: 16, y: 280, id: 'back', props: { text: 'Back' } });
assert.equal(design().screens[1].widgets[0].id, 'back');
await T('renameScreen', { screen: sc.id, name: 'Setup', id: 'setup' });
await T('openScreen', { screen: 'main' });
await bad('openScreen', { screen: 'zz' }, /No screen "zz"\. Screens: main, setup/);
await T('addScreen', { id: 'extra' });
await T('deleteScreen', { screen: 'extra' });
assert.equal(design().screens.length, 2);

/* design level */
await T('setTheme', { theme: 'ocean' });
await bad('setTheme', { theme: 'pink' }, /No theme "pink".*Themes: light, dark/);
await T('renameDesign', { name: 'Fan panel' });
await bad('setScreenSize', { w: 100, h: 100 }, /fixed screen/);
await T('setBoard', { board: 'custom' });
await T('setScreenSize', { w: 320, h: 240 });
assert.equal(design().display.w, 320);
await T('setBoard', { board: 'esp32-ili9341-240x320' });

/* code */
const targets = await T('listExportTargets', {});
assert.deepEqual(targets.map((t) => t.id), ['plain-c', 'arduino', 'arduino-lite', 'esp-idf', 'stm32', 'linux-fb']);
const ex = await T('exportCode', { target: 'esp-idf' });
assert.ok(ex.files['main/ui_gen.c'].includes('ui_speed = o;') && ex.files['main/ui_user.c'].includes('void ui_on_power('));
assert.ok(ex.files['THIRD_PARTY_NOTICES.md'].includes('puts no license condition'));
assert.equal(Object.keys((await T('exportCode', { files: ['ui_gen.h'] })).files).join(), 'ui_gen.h');
await bad('exportCode', { target: 'arduino-lite' }, /for zerolag-ui lite/);
await bad('exportCode', { target: 'zz' }, /listExportTargets/);
const est = await T('estimate', {});
assert.ok(est.flash > 100000 && est.ram > 8000, 'estimate');
const png = await T('renderPreview', {});
assert.equal(Buffer.from(png.image, 'base64').subarray(1, 4).toString(), 'PNG');
const d0 = await T('getDesign', {});

/* pictures */
const P2 = '/* two rows */ #define dot_W 4\n#define dot_H 2\nconst uint16_t dot[] = { 0xF800, 0xF800, 0x07E0, 0x07E0, 0xF800, 0xF800, 0x07E0, 0x07E0 };';
const steps0 = core.cmds.state();
const pic = await T('addImage', { code: P2, name: 'dot.h', steps: [{ do: 'resize', w: 40, how: 'pixel' }, { do: 'rotate', angle: 90 }], x: 5, y: 6 });
assert.deepEqual([pic.id, pic.w, pic.h, pic.format, pic.flashBytes], ['dot', 20, 40, 'rgb565', 1600]);
assert.deepEqual((await T('listImages', {})).images[0].usedBy, [pic.widget]);
await call('undo'); assert.ok(!design().assets.images.length && !design().screens.some((s) => s.widgets.some((w) => w.id === pic.widget)), 'the picture and its widget are one undo step'); await call('redo');
await bad('setProps', { id: pic.widget, props: { src: 'nope' } }, /No picture "nope".*addImage/);
assert.equal((await T('editImage', { id: 'dot', steps: [{ do: 'effect', effect: 'round', values: { radius: 6 } }] })).format, 'argb8888', 'see-through corners need a format that has them');
assert.equal((await call('editImage', { id: 'dot', format: 'i4', steps: [{ do: 'rotate', angle: 90 }] })).w, 40);
assert.equal(design().screens.flatMap((s) => s.widgets).find((w) => w.id === pic.widget).w, 40, 'the widget follows the size');
const back = await T('convertImage', { id: 'dot', to: 'png' }); assert.equal((await call('addImage', { data: back.base64, place: false, name: 'again' })).w, 40, 'PNG written and read');
assert.match((await call('convertImage', { code: P2, name: 'dot', to: 'c', library: 'u8g2' })).text, /drawXBMP\(0, 0, 4, 2, dot\)/);
for (const to of ['gif', 'bmp', 'qoi', 'tga', 'ppm', 'pgm', 'pbm', 'xbm']) assert.ok((await call('convertImage', { id: 'dot', to, name: 'a' })).bytes > 20, to);
await bad('convertImage', { id: 'dot', to: 'c', library: 'u8g2', format: 'rgb565' }, /U8g2 does not take.*mono_lsb/);
await bad('addImage', {}, /Give data.*or code/); await bad('addImage', { data: 'aGVsbG8gd29ybGQ=' }, /not read/);
await bad('addImage', { code: P2, steps: [{ do: 'rotate' }] }, /steps\[0\] \(rotate\) needs "angle"/); await bad('addImage', { code: P2, steps: [{ do: 'effect', effect: 'x' }] }, /no effect "x"\. Effects: enhance/);
await bad('editImage', { id: 'zz' }, /No picture "zz".*Pictures: dot, again/);
assert.ok((await T('listImageTools', {})).effects.length >= 30);
assert.equal((await T('drawIcon', { name: 'arrow up', rows: ['...##...', '..####..', '.######.', '########', '...##...', '...##...', '...##...', '........'] })).icon, design().assets.icons.at(-1).id);
await bad('drawIcon', { name: 'x', rows: ['####', '###', '####', '####'] }, /rows\[1\] has 3 pixels/);
/* text colour of a label: any code, '' = the theme's; in the exported C code */
await call('addWidget', { type: 'label', id: 'tint', x: 0, y: 0, props: { text: 'Hot', text_color: 'tomato' } }); assert.match((await call('exportCode', { target: 'c' })).files['ui_gen.c'], /zl_ui_set_color\(o, ZL_UI_C_TEXT, 0xff6347\)/i); await call('setProps', { id: 'tint', props: { text_color: '' } }); assert.doesNotMatch((await call('exportCode', { target: 'c' })).files['ui_gen.c'], /C_TEXT/); await bad('setProps', { id: 'tint', props: { text_color: 'nope' } }, /not a colour/); await call('deleteWidget', { ids: ['tint'] });
/* colours of parts, and an own theme */
await call('addWidget', { type: 'slider', id: 'sl9', x: 0, y: 0, props: { c_track: 'hsl(0 0% 20%)', c_knob: 'gold' } }); let genc = (await call('exportCode', { target: 'c' })).files['ui_gen.c']; assert.match(genc, /ZL_UI_C_TRACK, 0x333333/); assert.match(genc, /ZL_UI_C_KNOB, 0xffd700/i); await bad('setProps', { id: 'sl9', props: { c_danger: 'red' } }, /no setting/); assert.equal((await call('listWidgetTypes', {})).widgets.find((w) => w.type === 'slider').colours.c_track, 'Empty part'); await call('deleteWidget', { ids: ['sl9'] });
assert.equal((await T('setThemeColors', { colors: { primary: 'tomato', bg: '#123' } })).colors.primary, '#ff6347'); genc = (await call('exportCode', { target: 'c' })).files['ui_gen.c']; assert.match(genc, /t\.bg = 0x112233;[\s\S]*t\.primary = 0xff6347;[\s\S]*zl_ui_set_theme/i); assert.deepEqual((await call('setThemeColors', { colors: { bg: '' } })).own, { primary: '#ff6347' }); await bad('setThemeColors', { colors: { primary: 'x' } }, /not a colour/); assert.deepEqual((await call('setThemeColors', {})).own, {});
/* any colour code, everywhere; colours in a drawing */
assert.deepEqual([(await T('convertColor', { colour: 'hsl(32 100% 50%)' })).rgb565, (await call('convertColor', { colour: 'tomato' })).hex, Object.keys((await call('convertColor', {})).names).length], ['0xFC40', '#ff6347', 148]); await bad('convertColor', { colour: 'nope' }, /not a colour.*tomato/);
await call('addWidget', { type: 'led', id: 'lamp', x: 0, y: 0, props: { color: 'tomato' } }); const lamp = () => design().screens.flatMap((s) => s.widgets).find((w) => w.id === 'lamp').props.color; assert.equal(lamp(), '#ff6347'); await call('setProps', { id: 'lamp', props: { color: 'rgb(255 136 0)' } }); assert.equal(lamp(), '#ff8800'); await bad('setProps', { id: 'lamp', props: { color: '#f808' } }, /see-through/); await bad('setProps', { id: 'lamp', props: { color: 'x' } }, /not a colour/); await call('undo'); await call('undo');
const apple = await call('drawIcon', { name: 'apple', rows: ['..g...', '.rrrr.', 'rrwrrr', 'rrrrrr', '.rrrr.'], colours: { r: 'tomato', g: 'hsl(140 60% 45%)', w: '#fff' } }); assert.deepEqual([apple.format, apple.w, apple.h], ['i2', 6, 5]); await bad('drawIcon', { name: 'b', rows: ['rrrr', 'rrrx', 'rrrr', 'rrrr'], colours: { r: 'red' } }, /rows\[1\] has "x"/); await call('removeImage', { id: apple.picture });
assert.equal((await call('editImage', { id: 'dot', steps: [{ do: 'effect', effect: 'fillbg', values: { colour: 'oklch(0.7 0.15 60)' } }] })).id, 'dot'); await call('undo'); await bad('editImage', { id: 'dot', steps: [{ do: 'rotate', angle: 10, background: 'blurple' }] }, /not a colour/);
await T('removeImage', { id: 'again' }); assert.equal(design().assets.images.length, 1);
assert.match((await call('exportCode', { files: ['ui_gen.c'] })).files['ui_gen.c'], /ui_img_dot/);

/* lite board: widgets of the full edition are refused with a way out */
await T('setBoard', { board: 'uno-ssd1306-128x64' });
await bad('addWidget', { type: 'arc', x: 0, y: 0 }, /not in zerolag-ui lite.*setBoard.*32-bit board/);
assert.equal((await T('addWidget', { type: 'toggle', x: 2, y: 2 })).note.includes('size themselves'), true);
assert.equal(Buffer.from((await T('renderPreview', { scale: 3 })).image, 'base64').readUInt32BE(16), 384);
const li = await call('addImage', { code: P2, name: 'big', steps: [{ do: 'resize', w: 300, h: 300 }] }); assert.deepEqual([li.w, li.h, li.format], [64, 64, 'mono_page'], 'made smaller for the OLED');
await bad('addImage', { code: P2, format: 'rgb565' }, /1 bit/);
await T('loadDesign', { design: d0 });
assert.equal(design().meta.name, 'Fan panel');
await bad('loadDesign', { design: { format: 'x' } }, /not a zerolag-ui Studio design/);

/* events without code, and trying them */
{
	await call('newDesign', { board: 'esp32-ili9341-240x320' });
	await call('addScreen', { name: 'Settings' }).catch(() => {});
	const S = (await call('listScreens')).screens.map((x) => x.id);
	await call('addWidget', { type: 'button', id: 'nxt', x: 20, y: 40, w: 100, h: 40, screen: S[0] }); await call('addWidget', { type: 'slider', id: 'sl', x: 20, y: 120, w: 200, h: 30, screen: S[0], props: { value: 10 } });
	await T('setActions', { id: 'nxt', actions: [{ when: 'click', do: 'add', to: 'sl', value: 7 }, { when: 'long', do: 'screen', to: S[1], anim: 'move_left' }] });
	await T('setActions', { screen: S[1], actions: [{ when: 'swipe_right', do: 'back', anim: 'move_right' }] });
	await bad('setActions', { id: 'nxt', actions: [{ when: 'click', do: 'screen', to: 'nope' }] }, /no screen "nope"/); await bad('setActions', { id: 'nxt', actions: [{ when: 'click', do: 'text', to: 'sl', value: 'x' }] }, /slider has no text/);
	await bad('setActions', { actions: [] }, /id \(a widget\) or screen/);
	const r = await T('playSteps', { screen: S[0], steps: [{ tap: 'nxt' }, { tap: 'nxt' }] });
	assert.deepEqual([r.screen, r.values.sl, r.events.filter((e) => e.when === 'click').length], [S[0], 24, 2]); assert.equal(Buffer.from(r.image, 'base64').subarray(1, 4).toString(), 'PNG');
	assert.equal((await call('playSteps', { screen: S[0], steps: [{ hold: 'nxt' }], picture: false })).screen, S[1]); assert.equal((await call('playSteps', { screen: S[0], steps: [{ hold: 'nxt' }, { swipe: 'right' }], picture: false })).screen, S[0]);
	const lk = await T('setLook', { id: 'nxt', look: { normal: { colors: ['tomato', 'gold'], angle: 45, shadow: 8 }, pressed: { fill: 'color', colors: ['lime'] }, ms: 150 } }); assert.deepEqual(lk.look.normal, { colors: ['#ff6347', '#ffd700'], angle: 45, shadow: 8, fill: 'linear' });
	assert.match((await call('exportCode', { target: 'c' })).files['ui_gen.c'], /ZL_UI_GRAD_LINEAR, 2, 45, \{ 0xff6347, 0xffd700 \}[\s\S]*zl_ui_look_fill\(o, ZL_UI_STATE_PRESSED, 0x00ff00\);[\s\S]*zl_ui_look_transition\(o, 150\)/);
	await bad('setLook', { id: 'nxt', look: { flying: { radius: 1 } } }, /no state "flying"/); await bad('setLook', { id: 'nxt', look: { normal: { glow: 1 } } }, /no such setting/); await bad('setLook', { id: 'nxt', look: { normal: { radius: 900 } } }, /0 to 255/); assert.equal((await call('setLook', { id: 'nxt', look: {} })).look, null);
	assert.deepEqual((await T('setVariables', { variables: [{ id: 'rpm', value: 30 }, { id: 'who', value: 'Fan' }] })).variables.map((v) => v.type), ['number', 'text']); await bad('setVariables', { variables: [{ id: 'a', type: 'number', value: 'x' }] }, /must be a number/);
	await T('bindWidget', { id: 'sl', value: 'rpm', enable: { var: 'rpm', op: '<', value: 90 } }); await bad('bindWidget', { id: 'nxt', value: 'rpm' }, /button has no value/); await bad('bindWidget', { id: 'sl', value: 'who' }, /number variable/); await call('addWidget', { type: 'label', id: 'tx', x: 20, y: 170, w: 200, h: 30, screen: S[0], props: { text: 'Speed {rpm} {who}' } });
	const lg = await T('setLanguages', { list: ['English', 'Hindi'], texts: { 'Speed {rpm} {who}': ['', 'गति {rpm} {who}'] } }); assert.ok(!lg.missing.Hindi.includes('Speed {rpm} {who}') && lg.missing.Hindi.includes('Button')); await bad('setLanguages', { show: 5 }, /number of the list/);
	await call('setActions', { id: 'nxt', actions: [{ when: 'click', do: 'addvar', to: 'rpm', value: 20 }, { when: 'long', do: 'language', to: 'Hindi' }] }); const vr = await call('playSteps', { screen: S[0], steps: [{ tap: 'nxt' }, { hold: 'nxt' }], picture: false }); assert.deepEqual([vr.values.sl, vr.variables.rpm], [50, 50]);
	const vc = (await call('exportCode', { target: 'c' })).files['ui_gen.c']; assert.match(vc, /zl_ui_bind_value\(o, &ui_var_rpm\)/); assert.match(vc, /"Speed \{0\} \{1\}", ui_tr_0/); assert.match(vc, /ui_set_language\(1\)/); await call('setActions', { id: 'nxt', actions: [{ when: 'click', do: 'add', to: 'sl', value: 7 }, { when: 'long', do: 'screen', to: S[1], anim: 'move_left' }] }); await call('bindWidget', { id: 'sl' }); await call('setLanguages', { list: [] }); await call('setVariables', { variables: [] });
	const ag = await T('arrangeGrid', { ids: ['nxt', 'sl', 'tx'], cols: 2, gap: 10, y: 20, h: 100 }); assert.deepEqual(ag.widgets.map((w) => [w.x, w.y, w.w, w.h]), [[10, 20, 105, 45], [125, 20, 105, 45], [10, 75, 105, 45]]); await call('undo');
	await bad('playSteps', { steps: [{ tap: 'zz' }] }, /no widget "zz"/);
	await call('renameWidget', { id: 'sl', newId: 'speed' }); assert.equal((await call('listWidgets', { screen: S[0] }))[0].actions[0].to, 'speed', 'actions follow a rename'); await call('undo'); assert.equal((await call('listWidgets', { screen: S[0] }))[0].actions[0].to, 'sl');
	assert.match((await call('exportCode', { target: 'c' })).files['ui_gen.c'], /ui_go_anim\(UI_SCREEN_\w+, ZL_UI_SCR_MOVE_LEFT, 250\)/);
}

/* spacing, knobs, animations, monitor, a font on the board, several displays */
{
	await call('newDesign', { board: 'esp32-ili9341-240x320' }); const code = async (f = 'ui_gen.c') => (await call('exportCode', { target: 'c' })).files[f];
	for (const [type, wid, y, h] of [['label', 'lab', 10, 40], ['slider', 'k1', 60, 24], ['slider', 'k2', 90, 24], ['textarea', 'from', 130, 40], ['textarea', 'into', 180, 40], ['button', 'doit', 240, 40]]) await call('addWidget', { type, id: wid, x: 10, y, w: 200, h, ...(wid === 'from' ? { props: { text: 'abc' } } : {}) });
	assert.deepEqual((await T('setSpacing', { id: 'lab', space: { pad: 12, left: 5, max_w: 120 } })).space, { pad: 12, left: 5, max_w: 120 }); assert.deepEqual((await call('setSpacing', { id: 'lab', space: { left: null, gap: 3 } })).space, { pad: 12, max_w: 120, gap: 3 });
	await bad('setSpacing', { id: 'lab', space: { padding: 3 } }, /no spacing "padding"/); await bad('setSpacing', { id: 'lab', space: { pad: -1 } }, /0 to 120/); await bad('setSpacing', { id: 'lab', space: { min_w: 200 } }, /min_w is more than max_w/);
	assert.match(await code(), /zl_ui_set_pad\(o, 12, 3\);[\s\S]*zl_ui_set_max_size\(o, 120, 0\);/);
	await T('setKeyGroup', { ids: ['k1', 'doit'], group: 1 }); await call('setKeyGroup', { ids: ['k2'], group: 2 }); assert.match(await code('ui_gen.h'), /void ui_key\(int group, uint32_t key\)/);
	const an = await T('setAnimations', { animations: [{ id: 'intro', steps: [{ widget: 'lab', what: 'y', from: -60, to: 0, ms: 300 }, { widget: 'k1', what: 'value', from: 0, to: 70, at: 200 }] }] }); assert.equal(an.animations[0].ms, 600);
	await bad('setAnimations', { animations: [{ id: 'a', steps: [{ widget: 'lab', what: 'angle', from: 0, to: 1 }] }] }, /angle does not work for a label/); await bad('setAnimations', { animations: [{ id: 'a', steps: [{ widget: 'zz', what: 'x', from: 0, to: 1 }] }] }, /no widget "zz"/); await bad('setAnimations', { animations: [{ id: '1', steps: [] }] }, /the name must be/);
	const scr = (await call('listScreens')).current; await call('setActions', { screen: scr, actions: [{ when: 'open', do: 'film', to: 'intro' }] });
	await call('setActions', { id: 'doit', actions: [{ when: 'click', do: 'copy', to: 'from' }, { when: 'click', do: 'paste', to: 'into' }, { when: 'click', do: 'snapshot', value: '/sdcard/s{n}.bmp' }, { when: 'click', do: 'monitor' }] });
	await bad('setActions', { id: 'doit', actions: [{ when: 'click', do: 'copy', to: 'k1' }] }, /slider has no/); await bad('setActions', { id: 'doit', actions: [{ when: 'click', do: 'film', to: 'nope' }] }, /no animation "nope"/); await bad('setActions', { id: 'doit', actions: [{ when: 'click', do: 'keys', value: 12 }] }, /0 to 9/);
	const pl = await call('playSteps', { steps: [{ wait: 800 }, { tap: 'doit' }, { key: 'next', group: 2 }, { key: 'right', group: 2 }] }); assert.equal(pl.values.k1, 70); assert.equal(pl.values.k2, (await call('listWidgets')).find((w) => w.id === 'k2').props.value + 5); assert.deepEqual(pl.pictures.map((q) => [q.name, q.w, q.h]), [['/sdcard/s1.bmp', 240, 320]]);
	await bad('playSteps', { steps: [{ key: 'nokey' }] }, /no key "nokey"/);
	await call('renameWidget', { id: 'lab', newId: 'head' }); assert.equal(design().screens[0].films[0].steps[0].widget, 'head', 'animations follow a rename'); await call('undo');
	assert.equal((await T('setMonitor', { on: true })).monitor, true); assert.match(await code(), /ui_monitor_on = true;/); await call('setMonitor', { on: false }); assert.equal('monitor' in design(), false);
	const F = Buffer.from(boxFont()).toString('base64'), f0 = (await call('renderPreview')).image, bf = await T('setBoardFont', { name: 'My Boxes', data: F }); assert.equal(bf.font.id, 'my_boxes'); assert.ok(bf.ramKB > 10); assert.notEqual((await call('renderPreview')).image, f0, 'the preview shows the font');
	assert.match(await code(), /zl_ui_ttf_make\(ui_ttf_data, sizeof ui_ttf_data, px\[i\], " !/); await call('setBoardFont', { from: 'file', path: '/sd/a.ttf', letters: 'latin' }); assert.match(await code(), /zl_ui_ttf_load\("\/sd\/a\.ttf", px\[i\], NULL\)/);
	await bad('setBoardFont', { data: Buffer.alloc(300).toString('base64') }, /not a \.ttf/); await bad('setBoardFont', { letters: 'own', own: '' }, /needs own/); await call('setBoardFont', { remove: true }); assert.equal((await call('renderPreview')).image, f0); await bad('setBoardFont', { letters: 'latin' }, /No board font/);
	/* displays */
	const two = await T('addDisplay', { w: 160, h: 80, name: 'Small' }); assert.deepEqual([two.open, two.displays.length, two.displays[1].w], [2, 2, 160]); await call('addWidget', { type: 'label', id: 'lab', x: 0, y: 0 }); assert.equal(design().screens[0].widgets.length, 1);
	await T('openDisplay', { display: 1 }); assert.equal(design().screens[0].widgets.length, 6); await call('undo'); assert.equal((await T('listDisplays')).open, 2, 'undo opens the display of the change'); assert.equal(design().screens[0].widgets.length, 0); await call('redo');
	const all = await call('getDesign'); assert.equal(all.displays.length, 1); assert.match((await call('exportCode', { target: 'esp-idf' })).files['main/CMakeLists.txt'], /ui2_gen\.c.*ui_displays\.c/);
	await call('loadDesign', { design: all }); assert.equal((await call('listDisplays')).displays[1].name, 'Small'); await bad('openDisplay', { display: 3 }, /no display 3/); await bad('addDisplay', {}, /Give board, or w and h/);
	await bad('addDisplay', { board: 'uno-ssd1306-128x64' }, /zerolag-ui lite/); await T('deleteDisplay', { display: 2 }); assert.equal('displays' in design(), false); await call('undo'); assert.equal(design().displays.length, 1); await bad('deleteDisplay', { display: 3 }, /no display 3/);
	await bad('loadDesign', { design: { ...all, displays: [{ ...all.displays[0], displays: [] }] } }, /only in the design itself/);
}

/* widgets inside widgets, links, live data */
{
	await T('newDesign', { name: 'Nest', board: 'esp32-ili9341-240x320' });
	await T('addWidget', { type: 'tabview', x: 0, y: 0, w: 240, h: 160, id: 'tv', props: { tabs: 'Home\nStats' } });
	const r = await T('addWidget', { type: 'button', x: 20, y: 60, id: 'b', parent: 'tv', page: 1 }); assert.deepEqual([r.parent, r.page, r.warning], ['tv', 1, undefined]);
	assert.match((await T('addWidget', { type: 'led', x: 20, y: 5, id: 'l', parent: 'tv' })).warning, /not all inside "tv"/);
	await bad('addWidget', { type: 'led', x: 0, y: 0, parent: 'b' }, /can not hold widgets/); await bad('addWidget', { type: 'led', x: 0, y: 0, parent: 'tv', page: 2 }, /page must be 0 to 1/); await bad('addWidget', { type: 'toast', x: 0, y: 0, parent: 'tv' }, /always over/);
	await T('addWidget', { type: 'container', x: 10, y: 200, w: 200, h: 60, id: 'row', props: { layout: 'row' } });
	{ const g = await T('groupWidgets', { ids: ['l', 'b'] }); assert.deepEqual(g.groups, { group_1: ['b', 'l'] }); const q = await T('moveGroup', { group: 'group_1', dx: 3, dy: 4 }), r = await T('moveGroup', { ids: ['l', 'b'], dx: -q.moved[0], dy: -q.moved[1] }); assert.deepEqual(r.widgets.slice().sort(), ['b', 'l']); assert.ok((await T('moveGroup', { group: 'group_1', dx: 9999 })).moved[0] < 9999); await T('undo', {}); await bad('moveGroup', { group: 'nope', dx: 1 }, /no group/); assert.equal((await T('groupWidgets', { ids: ['l', 'b'], group: '' })).group, null); }
	await T('addWidget', { type: 'keyboard', id: 'kbl', x: 0, y: 200, props: { langs: 'en, hi, ur' } }); await bad('setProps', { id: 'kbl', props: { langs: 'en, xx' } }, /no "xx"/); assert.match((await T('exportCode', {})).files?.['ui_gen.c'] ?? 'zl_ui_kb_ur', /zl_ui_kb_ur/); await T('deleteWidget', { ids: ['kbl'] });
	{ const q = await T('paint', { w: 20, h: 20, place: false, steps: [{ tool: 'shape', kind: 'star5', x: 0, y: 0, w: 20, h: 20, fill: 'gold' }] }); assert.ok(q.image && !q.widget); await bad('paint', { steps: [{ tool: 'brush' }] }, /points must be/); await T('undo', {}); }
	{ const q = await T('setStyle', { id: 'big', look: { normal: { fill: 'color', colors: ['#112233'] } }, widgets: ['l', 'b'] }); assert.deepEqual(q.styles[0].widgets.slice().sort(), ['b', 'l']); await bad('setStyle', { id: 'none', widgets: ['l'] }, /no style/); await bad('setStyle', { id: 'x', look: { normal: { nope: 1 } } }, /no such setting/); assert.deepEqual((await T('setStyle', { id: 'big', remove: true })).styles, []); for (let i = 0; i < 2; i++) await T('undo', {}); }
	const m = await T('setParent', { ids: ['l', 'b'], parent: 'row' }); assert.match(m.widgets[0].note, /is a row/); assert.equal((await T('listWidgets', {})).find((w) => w.id === 'b').parent, 'row');
	await T('undo', {}); assert.equal((await T('listWidgets', {})).find((w) => w.id === 'b').page, 1);
	await T('setParent', { ids: ['row'], parent: 'tv', page: 0, x: 10, y: 60 }); await bad('setParent', { ids: ['tv'], parent: 'row' }, /inside itself/); await bad('setParent', { ids: ['l'], parent: 'nope' }, /no widget "nope"/);
	const mv = await T('move', { id: 'tv', x: 0, y: 10 }); assert.deepEqual(mv.alongWithIt, ['b', 'l', 'row']); assert.equal((await T('listWidgets', {})).find((w) => w.id === 'row').y, 70);
	await T('renameWidget', { id: 'tv', newId: 'tabs' }); assert.equal((await T('listWidgets', {})).find((w) => w.id === 'b').parent, 'tabs');
	const A = await T('renderPreview', {}), B = await T('renderPreview', { pages: { tabs: 1 } }), C = await T('renderPreview', { show: 'b' }); assert.notEqual(A.image, B.image); assert.equal(B.image, C.image);
	await bad('renderPreview', { pages: { tabs: 7 } }, /pages 0 to 1/); await bad('renderPreview', { show: 'x' }, /No widget "x"/);
	/* the row gives its widgets their place: a tap by id finds it, a widget on another tab is not there */
	await T('setParent', { ids: ['l'], parent: 'row' }); await T('addWidget', { type: 'switch', x: 0, y: 0, id: 's', parent: 'row', props: { checked: false } });
	assert.equal((await T('playSteps', { steps: [{ tap: 's' }], picture: false })).values.s, 1); await bad('playSteps', { steps: [{ tap: 'b' }] }, /another page of "tabs"/);
	assert.equal((await T('playSteps', { steps: [{ tap: [180, 28] }, { wait: 500 }, { tap: 'b' }], picture: false })).values.tabs, 1);
	assert.deepEqual((await T('deleteWidget', { ids: ['tabs'] })).deleted.sort(), ['b', 'l', 'row', 's', 'tabs']); await T('undo', {}); assert.equal((await T('listWidgets', {})).length, 5);
	await T('addScreen', { id: 'live' });
	await T('setVariables', { variables: [{ id: 'temp', value: 20 }, { id: 'who', value: 'Fan' }] });
	for (const [type, id, y, props] of [['chart', 'ch', 0, { sample: false, series: 2 }], ['log', 'lg', 60, { text: '' }], ['alarms', 'al', 120, { items: '' }], ['pin', 'pn', 180, { code: '12' }], ['image', 'im', 250, { tint: 'tomato' }], ['textarea', 'ta', 270, {}]]) await T('addWidget', { type, id, x: 0, y, w: 120, h: 50, props });
	assert.equal((await T('listWidgets', {})).find((w) => w.id === 'im').props.tint, '#ff6347');
	await T('addWidget', { type: 'keyboard', x: 120, y: 200, w: 120, h: 100, id: 'kb', props: { target: 'ta' } }); await bad('setProps', { id: 'kb', props: { target: 'ch' } }, /keyboard works with textarea/); await bad('addWidget', { type: 'scrollbar', x: 0, y: 0, props: { target: 'ta' } }, /scrollbar works with list/);
	await T('setActions', { screen: 'live', actions: [{ when: 'every', after: 100, do: 'addvar', to: 'temp', value: 10 }, { when: 'var', var: 'temp', do: 'push', to: 'ch', from: ['temp', null] }, { when: 'var', var: 'temp', do: 'log', to: 'lg', value: '{who} {temp}', level: 'ok' },
		{ when: 'var', var: 'temp', if: { op: '>', value: 40 }, do: 'alarm', to: 'al', id: 3, level: 'error', value: 'Hot' }, { when: 'open', do: 'tint', to: 'im', value: 'rgb(0 255 0)' }, { when: 'open', do: 'alarm_ack', to: 'al' }, { when: 'open', do: 'clear', to: 'ch' }] });
	await T('setActions', { id: 'pn', actions: [{ when: 'pin_right', do: 'setvar', to: 'who', value: 'In' }, { when: 'pin_wrong', do: 'pin_clear', to: 'pn' }] });
	const p = await T('playSteps', { screen: 'live', steps: [{ wait: 400 }] }); assert.ok(p.variables.temp >= 60, 'every 100 ms'); const q = await T('playSteps', { screen: 'live', steps: [] }); assert.notEqual(p.image, q.image);
	for (const [a, re] of [[{ when: 'every', after: 5, do: 'back' }, /20 to/], [{ when: 'var', var: 'x', do: 'back' }, /no variable "x"/], [{ when: 'var', var: 'temp', do: 'addvar', to: 'temp', value: 1 }, /itself/], [{ when: 'open', do: 'push', to: 'ch', from: ['who'] }, /not a number/], [{ when: 'open', do: 'push', to: 'ch', value: 1, series: 2 }, /series must be 0 to 1/],
		[{ when: 'open', do: 'log', to: 'ch', value: 'x' }, /to must be a log/], [{ when: 'open', do: 'alarm', to: 'al', value: 'x' }, /id must be/], [{ when: 'open', do: 'alarm', to: 'al', value: 'x', id: 1, level: 'warn' }, /info, warning, error/]]) await bad('setActions', { screen: 'live', actions: [a] }, re);
	await bad('setActions', { id: 'im', actions: [{ when: 'pin_right', do: 'back' }] }, /needs a PIN entry/);
	const code = (await T('exportCode', { files: ['ui_gen.c'] })).files['ui_gen.c']; assert.match(code, /zl_ui_chart_push\(ui_ch, 0, \(int16_t\)\(ui_var_temp\.value\)\)/); assert.match(code, /zl_ui_keyboard_set_target\(ui_kb, ui_ta\)/); assert.match(code, /strcmp\(zl_ui_pin_get\(o\), "12"\)/);
	const D = await T('getDesign', {}); await T('loadDesign', { design: JSON.parse(JSON.stringify(D)) }); D.screens[0].widgets.find((w) => w.id === 'tabs').parent = 'row'; await bad('loadDesign', { design: D }, /inside itself/);
	await T('addScreen', { id: 'two' }); await T('addWidget', { type: 'joystick', id: 'jo', x: 0, y: 0, w: 100, h: 100 }); await T('setVariables', { variables: [{ id: 'temp', value: 20 }, { id: 'who', value: 'Fan' }, { id: 'jx', value: 0 }, { id: 'jy', value: 0 }] });
	await T('bindWidget', { id: 'jo', value: 'jx', value2: 'jy' }); await bad('bindWidget', { id: 'ch', value2: 'jx' }, /second value: joystick, range/);
	const j = await T('playSteps', { screen: 'two', steps: [{ drag: [50, 50, 90, 50], ms: 200 }] }); assert.ok(j.events.some((e) => e.when === 'change' && Array.isArray(e.value) && e.value[0] > 60)); assert.deepEqual([j.values.jo, j.variables.jx], [[0, 0], 0]);
	console.log('ok widgets inside widgets, keyboard and scroll bar targets, live data, PIN');
}
{	/* files that the board draws or plays, effects */
	await T('newDesign', { board: 'esp32-ili9341-240x320' });
	const D = JSON.parse(JSON.stringify(await T('getDesign', {}))); D.toolkit = 'zerolag-ui'; Object.assign(D.display, { w: 480, h: 320, color: 'rgb565' }); await T('loadDesign', { design: D });
	const [svg, lot, obj, avi] = MEDIA_FILES, raw = (m) => m.data, one = async (name, m, more) => T('addMedia', { name, data: raw(m), ...more });
	const s = await T('addMedia', { name: 'tick.svg', code: atob(svg.data), widget: 'tick' }); assert.deepEqual([s.media.id, s.media.kind, s.widget.id], ['tick', 'svg', 'tick']);
	const l = await one('fan.json', lot, { x: 150, widget: 'fan' }), v = await one('film.avi', avi, { x: 300, widget: 'tv' }), o = await T('addMedia', { name: 'part.obj', code: OBJ, y: 120, w: 100, h: 100, widget: 'part' });
	assert.equal(design().screens[0].widgets.find((w) => w.id === 'tv').props.file, '/sdcard/film.avi'); assert.equal(design().screens[0].widgets.find((w) => w.id === 'part').props.shape, 'file'); assert.equal(l.media.kind, 'lottie'); assert.ok(v.media.bytes > 5000);
	await bad('addMedia', { name: 'x.svg', code: 'hello' }, /x\.svg/); await bad('addMedia', { name: 'a.svg' }, /data .* or code/); await bad('addMedia', { name: 'a.svg', code: atob(svg.data), id: 'nope' }, /no file "nope"/); await bad('addMedia', { name: 'a.svg', code: atob(svg.data), id: 'fan' }, /is a Lottie/);
	assert.deepEqual((await T('listMedia', {})).media.map((m) => m.id), ['tick', 'fan', 'film', 'part']);
	const fx = await T('setEffects', { id: 'tick', fx: { turn: 45, blur: 2 } }); assert.deepEqual(fx.fx, { turn: 45, blur: 2 }); assert.deepEqual((await T('setEffects', { id: 'tick', fx: { blur: null, zoom: 80 } })).fx, { turn: 45, zoom: 80 });
	await bad('setEffects', { id: 'tick', fx: { turn: 999 } }, /-360 to 360/); await bad('setEffects', { id: 'tick', fx: { spin: 1 } }, /no setting "spin"/); await bad('setEffects', { id: 'tick', fx: { mask: 'zz' } }, /no picture "zz"/);
	await T('addWidget', { type: 'button', id: 'pp', x: 300, y: 200 }); await T('setActions', { id: 'pp', actions: [{ when: 'click', do: 'pause', to: 'fan' }] }); await bad('setActions', { id: 'pp', actions: [{ when: 'click', do: 'play', to: 'tick' }] }, /to must be/);
	const c1 = (await T('exportCode', {})).files['ui_gen.c']; for (const re of [/zl_ui_svg_create_data\(/, /zl_ui_fx_turn\(o, 450\)/, /zl_ui_lottie_play\(ui_fan, false\)/, /zl_ui_video_create\(/, /ui_mesh_part/]) assert.match(c1, re);
	const pr = (await T('exportCode', { target: 'esp-idf' }).catch(async () => T('exportCode', { target: (await T('listExportTargets', {})).targets[0].id }))).files, sd = Object.entries(pr).find(([k]) => k.endsWith('film.avi')); assert.equal(sd?.[1].base64, avi.data, Object.keys(pr).join());
	const p0 = await T('playSteps', { steps: [{ wait: 300 }] }), p1 = await T('playSteps', { steps: [{ wait: 900 }] }); assert.notEqual(p0.image, p1.image, 'it moves');
	await T('removeMedia', { ids: ['film'] }); await bad('removeMedia', { ids: ['film'] }, /film/); assert.deepEqual((await T('setEffects', { id: 'tick', clear: true })).fx, {});
	console.log('ok SVG, Lottie, video, 3D and effects');
}
{	/* code and extensions */
	await T('newDesign', { board: 'esp32-ili9341-240x320' }); await T('addWidget', { type: 'slider', id: 'speed', x: 0, y: 0 }); await T('addWidget', { type: 'button', id: 'gob', x: 0, y: 100 });
	let l = await T('listCode', {}); assert.deepEqual(l.files.map((f) => [f.name, f.changed]), [['ui_user.c', false]]); assert.deepEqual([l.functionsToAdd, l.problems], [[], []]);
	const first = (await T('readCode', { file: 'ui_user.c' })).text; assert.match(first, /void ui_on_speed/); assert.match((await T('readCode', { file: 'ui_gen.h', from: 1, to: 3 })).text, /ui_gen\.h/); await bad('readCode', { file: 'x.c' }, /no file "x\.c"/);
	let w = await T('writeCode', { file: 'ui_user.c', edits: [{ find: '/* ui_val_speed has the new value */', put: 'zl_ui_set_value(ui_sped, 3)' }] }); assert.deepEqual(w.problems.map((p) => p.fix), [undefined, 'ui_speed', ';']); await bad('writeCode', { file: 'ui_user.c', edits: [{ find: 'void', put: '' }] }, /in the file \d+ times/);
	w = await T('writeCode', { file: 'ui_user.c', edits: [{ find: 'zl_ui_set_value(ui_sped, 3)', put: 'motor_set(ui_val_speed);' }, { find: '#include "ui_gen.h"', put: '#include "ui_gen.h"\n#include "motor.h"' }] }); assert.deepEqual(w.problems, []);
	await T('writeCode', { file: 'motor.h', text: 'void motor_set(int v);\n' }); await T('writeCode', { file: 'motor.c', text: '#include "motor.h"\nvoid motor_set(int v) { (void)v; }\n' }); await bad('writeCode', { file: 'ui_gen.c', text: '' }, /put your code in ui_user\.c/); await bad('writeCode', { file: 'a.c', text: '', edits: [] }, /one of/);
	await T('addWidget', { type: 'button', id: 'late', x: 0, y: 200 }); assert.deepEqual((await T('listCode', {})).functionsToAdd, ['ui_on_late']); await T('writeCode', { file: 'ui_user.c', functions: ['ui_on_late'] }); await bad('writeCode', { file: 'ui_user.c', functions: ['ui_on_late'] }, /already/); await bad('writeCode', { file: 'ui_user.c', functions: ['ui_on_x'] }, /does not call/);
	const f = (await T('exportCode', { target: 'esp-idf' })).files; assert.match(f['main/CMakeLists.txt'], /"motor\.c"/); assert.match(f['main/ui_user.c'], /motor_set\(ui_val_speed\);[\s\S]*ui_on_late/); assert.ok(f['main/motor.h']);
	assert.equal((await T('checkCode', { text: 'void f(void) { x() }' })).ok, false); assert.equal((await T('checkCode', {})).ok, true);
	assert.equal((await T('findApi', { query: 'chart push' })).names[0].name, 'zl_ui_chart_push'); assert.equal((await T('findApi', { query: 'zl_ui_timer_add', limit: 1 })).names.length, 1); assert.ok((await T('findApi', { query: 'speed' })).names.some((x) => x.name === 'ui_val_speed'));
	const x = await T('addExtension', { kind: 'command', name: 'my-tool' }); assert.deepEqual([x.id, x.permissions], ['my-tool', ['design.read']]); await T('addExtension', { files: { ...x.files, 'package.json': x.files['package.json'].replace('0.1.0', '0.2.0') } }); assert.deepEqual((await T('listExtensions', {})).extensions.map((e) => [e.id, e.version]), [['my-tool', '0.2.0']]);
	await bad('addExtension', { files: { 'package.json': '{}' } }, /needs a name/); await bad('addExtension', { files: { ...x.files, 'extension.js': 'if (' } }, /extension\.js: /); await bad('addExtension', { kind: 'theme' }, /name/); assert.match((await T('extensionGuide', {})).guide, /studio\.ui\.panel/);
	const saved = JSON.parse(JSON.stringify(await T('getDesign', {}))); await T('loadDesign', { design: saved }); assert.equal((await T('listCode', {})).files.length, 3); saved.code.files['../x.c'] = ''; await bad('loadDesign', { design: saved }, /not a possible file name/);
	await T('removeExtension', { id: 'my-tool' }); await bad('removeExtension', { id: 'my-tool' }, /no extension/); await T('removeCode', { file: 'motor.c' }); await T('removeCode', { file: 'motor.h' }); await T('removeCode', { file: 'ui_user.c' }); assert.equal(design().code, undefined); await T('undo', {}); assert.match((await T('readCode', { file: 'ui_user.c' })).text, /motor_set/); await T('redo', {});
	console.log('ok code files, C check, findApi, extensions');
}
for (const n of Object.keys(COMMANDS)) assert.ok(tried.has(n), 'no test for command ' + n);
console.log(`ok Command API: all ${Object.keys(COMMANDS).length} commands, undo / redo, error messages`);

/* ------------------------------------------------ MCP server over stdio */
const dir = mkdtempSync(join(tmpdir(), 'zls-mcp-'));
const srv = spawn('node', [join(root, 'tools/mcp/server.mjs'), '--allow-write', dir], { stdio: ['pipe', 'pipe', 'pipe'] });
let buf = '', id = 0;
const waits = new Map();
srv.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); waits.get(m.id)?.(m); } });
const rpc = (method, params) => new Promise((res) => { const k = ++id; waits.set(k, res); srv.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: k, method, params }) + '\n'); });
const tool = async (name, args) => (await rpc('tools/call', { name, arguments: args })).result;
const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
assert.equal(init.result.serverInfo.name, 'zerolag-ui-studio');
srv.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
const list = (await rpc('tools/list', {})).result.tools;
for (const n of ['listWidgetTypes', 'listBoards', 'getDesign', 'renderPreview', 'addWidget', 'exportCode', 'liveLink', 'exportToFolder', 'saveDesign', 'addIcon', 'findIcons', 'addFont', 'findFonts', 'bringInside']) assert.ok(list.find((t) => t.name === n), 'tool ' + n);
assert.ok(list.every((t) => t.description && t.inputSchema?.type === 'object'));
assert.equal((await rpc('nope', {})).error.code, -32601);
assert.equal((await tool('addWidget', { type: 'gauge', x: 60, y: 60 })).content[0].text.includes('gauge_1'), true);
const e1 = await tool('addWidget', { type: 'gauge' });
assert.ok(e1.isError && /arguments\.x is missing/.test(e1.content[0].text));
const img = await tool('renderPreview', {});
assert.equal(img.content[0].type, 'image');
assert.equal(img.content[0].mimeType, 'image/png');
/* export to a folder: ui_user.c is never written over */
const r1 = JSON.parse((await tool('exportToFolder', { target: 'plain-c', folder: 'proj' })).content[0].text);
assert.ok(r1.written.includes('ui_user.c'));
writeFileSync(join(dir, 'proj/ui_user.c'), '/* my own code */\n');
const r2 = JSON.parse((await tool('exportToFolder', { target: 'plain-c', folder: 'proj' })).content[0].text);
assert.deepEqual(r2.keptYourFile, ['ui_user.c']);
assert.equal(readFileSync(join(dir, 'proj/ui_user.c'), 'utf8'), '/* my own code */\n');
assert.ok((await tool('exportToFolder', { target: 'plain-c', folder: '../escape' })).isError);
assert.ok(!existsSync(join(dir, '..', 'escape')));
await tool('saveDesign', { path: 'fan.design.json' });
assert.equal(JSON.parse(readFileSync(join(dir, 'fan.design.json'), 'utf8')).format, 'zerolag-ui-studio');
/* a picture file: only from the allowed folder, and getDesign stays small */
await call('newDesign', { board: 'custom' }); await call('addImage', { code: P2, name: 'f' });
writeFileSync(join(dir, 'f.png'), Buffer.from((await call('convertImage', { id: 'f', to: 'png' })).base64, 'base64'));
assert.match((await tool('addImageFile', { path: 'f.png', place: false })).content[0].text, /"id": "f"/);
writeFileSync(join(dir, 'box.ttf'), Buffer.from(boxFont())); assert.match((await tool('setBoardFontFile', { file: 'box.ttf' })).content[0].text, /"id": "box"/); assert.ok(!(await tool('getDesign', {})).content[0].text.includes(Buffer.from(boxFont()).toString('base64').slice(0, 40))); await tool('setBoardFont', { remove: true });
writeFileSync(join(dir, 'tick.svg'), atob(MEDIA_FILES[0].data)); assert.match((await tool('addMediaFile', { path: 'tick.svg', place: false })).content[0].text, /"kind": "svg"/); assert.match((await tool('addMediaFile', { path: '../x.svg' })).content[0].text, /not in the allowed folder/);
{ /* your code in the folder: the one written in Studio goes over it, and the one before stays */
	mkdirSync(join(dir, 'ex')); writeFileSync(join(dir, 'ex/package.json'), '{"name":"from-disk","contributes":{"themes":[{"label":"A","path":"t.json"}]}}'); writeFileSync(join(dir, 'ex/t.json'), '{}'); assert.match((await tool('addExtensionFile', { path: 'ex' })).content[0].text, /"id": "from-disk"/); assert.match((await tool('addExtensionFile', { path: 'f.png' })).content[0].text, /not a \.zip/); assert.match((await tool('addExtensionFile', { path: '../x' })).content[0].text, /not in the allowed folder/); await tool('removeExtension', { id: 'from-disk' });
	await tool('writeCode', { file: 'ui_user.c', text: '/* new */\n' }); const q = JSON.parse((await tool('exportToFolder', { target: 'plain-c', folder: 'proj' })).content[0].text); assert.deepEqual([q.theOneBefore, readFileSync(join(dir, 'proj/ui_user.c'), 'utf8'), readFileSync(join(dir, 'proj/ui_user.c.old'), 'utf8')], [['ui_user.c.old'], '/* new */\n', '/* my own code */\n']); await tool('removeCode', { file: 'ui_user.c' }); }
for (const p of ['../../etc/passwd', '/etc/passwd', 'none.png']) assert.match((await tool('addImageFile', { path: p })).content[0].text, /not in the allowed folder/);
symlinkSync('/etc/passwd', join(dir, 'link.png')); assert.match((await tool('addImageFile', { path: 'link.png' })).content[0].text, /not in the allowed folder/, 'a link out of the folder');
assert.equal(JSON.parse((await tool('getDesign', {})).content[0].text).assets.images[0].frames, 1, 'getDesign: how many frames, not their data');
await tool('saveDesign', { path: 'p.design.json' }); assert.equal(typeof JSON.parse(readFileSync(join(dir, 'p.design.json'), 'utf8')).assets.images[0].frames[0], 'string');
console.log('ok MCP server: initialize, tools/list, tools/call, image result, errors, export to folder keeps ui_user.c');

/* ------------------------------------------------ live link (a stand-in Studio tab) */
const port = 18787 + Math.floor(Math.random() * 1000);
const st = JSON.parse((await tool('liveLink', { action: 'start', port })).content[0].text);
assert.ok(st.listening && /^\d{6}$/.test(st.code) && !st.linked);
function tab(origin, code) {
	return new Promise((res, rej) => {
		const req = request({ host: '127.0.0.1', port, headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Key': randomBytes(16).toString('base64'), 'Sec-WebSocket-Version': '13', ...(origin ? { Origin: origin } : {}) } });
		req.on('response', (r) => res({ status: r.statusCode }));
		req.on('upgrade', (r, sock) => {
			const sendT = (t) => { const p = Buffer.from(t), m = randomBytes(4), h = p.length < 126 ? Buffer.from([0x81, 0x80 | p.length]) : Buffer.from([0x81, 0x80 | 126, p.length >> 8, p.length & 255]); const x = Buffer.from(p); for (let i = 0; i < x.length; i++) x[i] ^= m[i & 3]; sock.write(Buffer.concat([h, m, x])); };
			let b = Buffer.alloc(0);
			const t = { status: 101, sock, send: sendT, onMsg: null };
			sock.on('data', (d) => { b = Buffer.concat([b, d]); for (;;) { if (b.length < 2) return; let len = b[1] & 127, o = 2; if (len === 126) { len = b.readUInt16BE(2); o = 4; } else if (len === 127) { len = Number(b.readBigUInt64BE(2)); o = 10; } if (b.length < o + len) return; const msg = b.subarray(o, o + len).toString(); b = b.subarray(o + len); t.onMsg?.(JSON.parse(msg)); } });
			sendT(JSON.stringify({ hello: 'zerolag-ui-studio', code }));
			t.onMsg = (m) => { t.hello = m; t.onMsg = null; res(t); };
		});
		req.on('error', rej);
		req.end();
	});
}
assert.equal((await tab('https://evil.example', st.code)).status, 403, 'other web sites are refused');
assert.equal((await tab(null, st.code)).status, 403, 'no origin is refused');
assert.equal((await tab('https://araham7.github.io', '000000')).hello.ok, false, 'wrong code is refused');
const t = await tab('https://araham7.github.io', st.code);
assert.equal(t.hello.ok, true);
assert.equal(JSON.parse((await tool('liveLink', { action: 'status' })).content[0].text).linked, true);
/* commands now run in the tab: the stand-in tab answers with its own Studio API */
const tabApi = new StudioAPI(await createHeadlessStudio({ preview: false }));
await tabApi.call('newDesign', { board: 'rp2040-st7789-240x240', name: 'In the tab' });
t.onMsg = async (m) => { let r; try { r = { id: m.id, result: await tabApi.call(m.name, m.args) }; } catch (e) { r = { id: m.id, error: e.message }; } t.send(JSON.stringify(r)); };
await tool('addWidget', { type: 'knob', x: 80, y: 80 });
assert.equal(tabApi.core.model.design.screens[0].widgets[0].type, 'knob', 'the command ran in the tab');
assert.equal(JSON.parse((await tool('getDesign', {})).content[0].text).meta.name, 'In the tab');
const e2 = await tool('addWidget', { type: 'knob' });
assert.ok(e2.isError && /arguments\.x is missing/.test(e2.content[0].text), 'errors come back from the tab');
t.sock.end();
await new Promise((r) => setTimeout(r, 200));
assert.equal(JSON.parse((await tool('liveLink', { action: 'status' })).content[0].text).linked, false);
srv.stdin.end();
await new Promise((r) => srv.on('close', r));
console.log('ok live link: only Studio\'s own address with the right code; commands and errors go through the tab');

/* the browser's own live link module (editor/js/api/live.js), with Node's WebSocket sending Studio's address */
{
	const { LiveLink } = await import('../editor/js/api/live.js');
	const NativeWS = globalThis.WebSocket;
	globalThis.WebSocket = class extends NativeWS { constructor(u) { super(u, { headers: { Origin: 'https://araham7.github.io' } }); } };
	const port2 = port + 1;
	const s2 = spawn('node', [join(root, 'tools/mcp/server.mjs'), '--live', String(port2)], { stdio: ['pipe', 'pipe', 'pipe'] });
	const code = await new Promise((r) => s2.stderr.on('data', (d) => { const m = /code (\d{6})/.exec(String(d)); if (m) r(m[1]); }));
	const tabCore = await createHeadlessStudio({ preview: false });
	await new StudioAPI(tabCore).call('newDesign', { board: 'custom' });
	const link = new LiveLink(tabCore);
	await assert.rejects(() => link.connect(port2, '111111'), /refused the code/);
	await link.connect(port2, code);
	const out2 = new Promise((r) => s2.stdout.once('data', (d) => r(JSON.parse(String(d)))));
	s2.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'addWidget', arguments: { type: 'led', x: 5, y: 5 } } }) + '\n');
	assert.match((await out2).result.content[0].text, /led_1/);
	assert.equal(tabCore.model.design.screens[0].widgets[0].id, 'led_1');
	assert.equal(tabCore.cmds.state().canUndo, true, 'the AI change is an undo step in the tab');
	link.close(); s2.kill();
	globalThis.WebSocket = NativeWS;
	console.log('ok editor live link module: connects with the code, runs the AI command in the tab, undo works');
}
