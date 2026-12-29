// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// Example designs for the export tests: every widget of both editions, every
// theme, both colour formats, hidden / disabled, several screens, and texts
// that are hard for C (quotes, backslashes, UTF-8, comment ends).

const base = (toolkit, board, w, h, color, theme, screens, name) => ({
	format: 'zerolag-ui-studio', version: 4,
	meta: { name, created: '2026-12-27T00:00:00.000Z', modified: '2026-12-27T00:00:00.000Z', studio: '0.1.0' },
	toolkit, board, display: { w, h, color, dpi: null, shape: { type: 'rect' } }, theme,
	grid: { show: true, snap: true, unit: 'px', spacing: 8, style: 'lines', majorEvery: 4, color: '#78a0ff', opacity: 0.16 },
	fonts: { app: '', urdu: 'naskh', oneSize: false }, assets: { fonts: [], icons: [] }, variables: [], screens,
});

/* widgets placed row after row at their default size; a new screen when full */
function pack(tk, W, H, pad, tag) {
	const screens = [];
	let ws = [], x = pad, y = pad, rowH = 0;
	for (const d of tk.widgets) {
		if (d.fullScreen) { if (ws.length) screens.push(ws); screens.push([{ id: d.type + '_1', type: d.type, x: 0, y: 0, w: W, h: H, props: {}, hidden: false, disabled: false }]); ws = []; x = pad; y = pad; rowH = 0; continue; }
		const w = Math.min(d.w, W - 2 * pad), h = Math.min(d.h, H - 2 * pad);
		if (x + w > W - pad) { x = pad; y += rowH + pad; rowH = 0; }
		if (y + h > H - pad) { screens.push(ws); ws = []; x = pad; y = pad; rowH = 0; }
		ws.push({ id: d.type + '_1', type: d.type, x, y, w, h, props: {}, hidden: false, disabled: false });
		x += w + pad; rowH = Math.max(rowH, h);
	}
	if (ws.length) screens.push(ws);
	return screens.map((widgets, i) => ({ id: `${tag}_${i}`, name: `${tag} ${i}`, widgets }));
}

import { nested } from './nested.mjs';
import { readFileSync } from 'node:fs';
import { imageWidgets, ownAssets, TEXTS, MEDIA_FILES, mediaWidgets } from './assets.mjs';
import { packImage } from '../../editor/js/image/store.js';
import { designTexts } from '../../editor/js/core/data.js';
import { migrate, normalize } from '../../editor/js/core/model.js';

export function examples(reg) {
	const full = reg.toolkits.get('zerolag-ui'), lite = reg.toolkits.get('zerolag-ui-lite');
	const out = [];
	for (const th of full.themes) out.push({ name: 'full-' + th.key, design: base('zerolag-ui', 'custom', 480, 320, 'rgb565', th.key, pack(full, 480, 320, 6, 's'), 'All widgets ' + th.name) });
	out.push({ name: 'full-xrgb', design: base('zerolag-ui', 'linux-fb-1024x600', 1024, 600, 'xrgb8888', 'dark', pack(full, 1024, 600, 10, 'big'), 'All widgets XRGB8888') });
	const hd = pack(full, 480, 320, 6, 'hd');
	hd[0].widgets = hd[0].widgets.map((w, i) => ({ ...w, hidden: i % 3 === 1, disabled: i % 3 === 2 }));
	out.push({ name: 'full-hidden-disabled', design: base('zerolag-ui', 'custom', 480, 320, 'rgb565', 'dark', [hd[0]], 'Hidden and disabled') });
	/* values that are hard for C and changed settings */
	out.push({ name: 'full-tricky', design: base('zerolag-ui', 'esp32-ili9341-240x320', 240, 320, 'rgb565', 'ocean', [{ id: 'main', name: 'Main */ "x"', widgets: [
		{ id: 'q', type: 'label', x: 4, y: 4, w: 232, h: 40, props: { text: 'Say "hi" \\ */ temp 23°C ½', size: 'large', align: 'center', mode: 'dots' } },
		{ id: 'neg', type: 'slider', x: 4, y: 50, w: 232, h: 24, props: { min: -50, max: 50, value: -12.7 } },
		{ id: 'btn', type: 'button', x: 4, y: 84, w: 110, h: 40, props: { text: 'Start ▶', kind: 'round' } },
		{ id: 'dd', type: 'dropdown', x: 124, y: 84, w: 112, h: 36, props: { items: 'Uno\nDue\nTre', selected: 2 } },
		{ id: 'pie2', type: 'pie', x: 4, y: 130, w: 90, h: 90, props: { donut: false, values: '10\n20x\n\n70' } },
		{ id: 'tb', type: 'table', x: 100, y: 130, w: 136, h: 90, props: { rows: 3, cols: 2, header: 'K\n"V"\nextra' } },
		{ id: 'ic', type: 'icon', x: 4, y: 230, w: 40, h: 40, props: { symbol: 'wifi' } },
		{ id: 'cont', type: 'container', x: 50, y: 230, w: 100, h: 80, props: { layout: 'column' } },
		{ id: 'sw', type: 'switch', x: 160, y: 230, w: 60, h: 30, props: { checked: false } },
		{ id: 'unknown', type: 'not_a_widget', x: 160, y: 270, w: 60, h: 30, props: {} },
	] }], 'Tricky "texts" */') });
	/* Studio's starter design (editor/js/main.js starter()): two screens */
	const def = (t) => Object.fromEntries((full.widgets.find((w) => w.type === t)?.props || []).map((p) => [p.key, p.default]));
	const M = (id, type, x, y, w, h, props = {}) => ({ id, type, x, y, w, h, props: { ...def(type), ...props }, hidden: false, disabled: false });
	out.push({ name: 'full-motor', design: base('zerolag-ui', 'esp32-ili9341-240x320', 240, 320, 'rgb565', 'dark', [
		{ id: 'main', name: 'Main', widgets: [M('status', 'statusbar', 0, 0, 240, 24, { time: '09:41', wifi: 3, battery: 76 }), M('title', 'label', 16, 32, 208, 32, { text: 'Motor 1', size: 'title' }),
			M('speed', 'arc', 56, 72, 128, 128, { value: 65 }), M('run_label', 'label', 16, 216, 120, 28, { text: 'Running' }), M('run', 'switch', 168, 216, 56, 28, { checked: true }),
			M('power', 'slider', 16, 256, 208, 24, { value: 40 }), M('stop', 'button', 16, 288, 96, 28, { text: 'Stop', kind: 'danger' }), M('settings', 'button', 128, 288, 96, 28, { text: 'Settings', kind: 'outline' })] },
		{ id: 'settings_screen', name: 'Settings', widgets: [M('set_title', 'label', 16, 32, 208, 28, { text: 'Settings', size: 'title' }), M('mode', 'segmented', 16, 72, 208, 32, { items: 'Auto\nManual\nOff' }),
			M('wifi_on', 'checkbox', 16, 120, 208, 28, { text: 'Wi-Fi', checked: true }), M('brightness', 'bar', 16, 164, 208, 14, { value: 70 }), M('back', 'button', 16, 280, 208, 32, { text: 'Back' })] },
	], 'Motor panel') });
	/* the round watch example of the display shapes (design format 3, GC9A01 240 x 240 circle) */
	out.push({ name: 'full-round-watch', design: normalize(migrate(JSON.parse(readFileSync(new URL('../../editor/examples/round-watch.design.json', import.meta.url), 'utf8')))) });
	/* the same watch on a hexagon (a polygon shape): one span per row from the outline,
	 * and rows at the top and bottom that the glass hides */
	const hex = normalize(migrate(JSON.parse(readFileSync(new URL('../../editor/examples/round-watch.design.json', import.meta.url), 'utf8'))));
	hex.display.shape = { type: 'polygon', sides: 6, rotation: 30 };   /* flat top and bottom: those rows are hidden */
	out.push({ name: 'full-hex-watch', design: hex });
	/* two displays: the loop checks display 1, events_displays.c both */
	out.push({ name: 'full-two-displays', design: normalize(migrate(JSON.parse(readFileSync(new URL('../../editor/examples/two-displays.design.json', import.meta.url), 'utf8')))) });
	/* containers, live data, PIN, keyboard; its clock is slow here, because the picture is compared with the still preview */
	{ const d = normalize(migrate(JSON.parse(readFileSync(new URL('../../editor/examples/live-tabs.design.json', import.meta.url), 'utf8')))); for (const s of d.screens) for (const a of s.actions || []) if (a.when === 'every') a.after *= 1000; out.push({ name: 'full-live-tabs', design: d }); }
	/* the design an AI made through the MCP server (tools/mcp/examples/ai-fan.mjs) */
	out.push({ name: 'full-ai-fan', design: normalize(migrate(JSON.parse(readFileSync(new URL('../../editor/examples/ai-fan.design.json', import.meta.url), 'utf8')))) });
	/* languages, icons in texts, own font for the app and own icons */
	const X = (id, type, x, y, w, h, props = {}) => ({ id, type, x, y, w, h, props, hidden: false, disabled: false });
	const page = (k, i) => ({ id: 'l_' + k, name: k, widgets: [X('h' + i, 'label', 4, 4, 232, 60, { text: TEXTS[k], size: 'large' }), X('m' + i, 'marquee', 4, 70, 232, 26, { text: TEXTS[k] + ' ' + TEXTS[k] }),
		X('b' + i, 'button', 4, 100, 180, 40, { text: ':save: ' + TEXTS[k].slice(0, 12) }), X('li' + i, 'list', 4, 146, 232, 120, { items: `:home: ${TEXTS[k].slice(0, 9)}\nPlain :fan:` })] });
	const langs = (keys, name, fonts = {}) => { const d = base('zerolag-ui', 'esp32-ili9341-240x320', 240, 320, 'rgb565', 'light', keys.map(page), name); Object.assign(d.fonts, fonts); return { name: 'full-' + name, design: d }; };
	out.push(langs(['deva', 'arab', 'beng', 'mix'], 'languages'), langs(['nast', 'thai', 'taml', 'latn'], 'languages2', { urdu: 'nastaliq', oneSize: true }), langs(['jpan', 'kore'], 'cjk'), langs(['deva'], 'hindi'), langs(['lao', 'khmr', 'mymr', 'sinh', 'tibt'], 'southeast'));
	const own = base('zerolag-ui', 'custom', 480, 320, 'rgb565', 'forest', pack(full, 480, 320, 6, 'o').slice(0, 2), 'Own font and icons');
	own.assets = ownAssets(); own.fonts.app = 'blocks';
	own.screens.push({ id: 'icons', name: 'Icons', widgets: [X('logo', 'icon', 4, 4, 60, 60, { symbol: 'my_logo' }), X('start', 'button', 80, 4, 200, 44, { text: ':my_logo: Go "fast" :save:' }), X('nav', 'bottomnav', 0, 270, 480, 50, { items: ':my_logo: One\n:pump: Two' }), X('bar', 'appbar', 0, 80, 480, 44, { actions: ':my_logo:\n:gear:' })] });
	out.push({ name: 'full-own', design: own });
	/* own pictures: every format zerolag-ui draws, and an animation */
	const pics = base('zerolag-ui', 'esp32-ili9341-240x320', 240, 320, 'rgb565', 'light', [{ id: 'main', name: 'Main', widgets: [...imageWidgets(), X('no_pic', 'image', 4, 200, 64, 64)] }], 'Own pictures');
	pics.assets = ownAssets();
	out.push({ name: 'full-pictures', design: pics });
	const own2 = base('zerolag-ui', 'esp32-ili9341-240x320', 240, 320, 'rgb565', 'dark', [{ id: 'main', name: 'Main', widgets: [X('p_sl', 'slider', 10, 10, 200, 24, { c_primary: '#ff8800', c_track: '#443355', c_knob: '#ffe0b0', c_back: '#112233' }), X('p_sw', 'switch', 10, 44, 60, 30, { c_primary: '#22c55e', c_knob: '#101010' }), X('p_btn', 'button', 90, 44, 120, 34, { c_back: '#8b5cf6', c_edge: '#ffffff', text_color: '#ffff00' }), X('p_list', 'list', 10, 86, 110, 110, { c_back: '#102a20', c_border: '#22c55e' }), X('p_win', 'window', 126, 86, 110, 110, { c_primary: '#b91c1c', c_on: '#fff000' }), X('p_g', 'gauge', 10, 204, 100, 100, { c_success: '#00e5ff', c_primary: '#ff00ff' }), X('p_none', 'arc', 126, 204, 100, 100)] }], 'Colours of the parts');
	own2.colors = { bg: '#1a1026', primary: '#f59e0b' };
	out.push({ name: 'full-part-colours', design: own2 });
	out.push({ name: 'full-text-colours', design: base('zerolag-ui', 'esp32-ili9341-240x320', 240, 320, 'rgb565', 'dark', [{ id: 'main', name: 'Main', widgets: [X('c_label', 'label', 4, 4, 110, 24, { text: 'Tomato', text_color: '#ff6347' }), X('c_btn', 'button', 120, 4, 110, 36, { text_color: '#ffd700' }), X('c_list', 'list', 4, 44, 110, 120, { text_color: '#38bdf8' }), X('c_clock', 'clock', 120, 44, 110, 110, { text_color: '#22c55e' }), X('c_seg', 'segment_display', 4, 170, 140, 50, { text_color: '#ff8800' }), X('c_tile', 'tile', 4, 230, 110, 56, { text_color: '#ffffff' })] }], 'Text colours') });
	for (const th of lite.themes) out.push({ name: 'lite-' + th.key, design: base('zerolag-ui-lite', 'uno-ssd1306-128x64', 128, 64, 'mono', th.key, pack(lite, 128, 64, 1, 'p'), 'Lite ' + th.name) });
	out.push({ name: 'lite-128x32', design: base('zerolag-ui-lite', 'nano-ssd1306-128x32', 128, 32, 'mono', 'oled_white', pack(lite, 128, 32, 1, 'q'), 'Lite 128x32') });
	/* a small 2-screen panel that fits an Arduino Uno (all 51 lite widgets need a Mega) */
	const LW = (id, type, x, y, w, h, props = {}) => ({ id, type, x, y, w, h, props, hidden: false, disabled: false });
	out.push({ name: 'lite-panel', design: base('zerolag-ui-lite', 'uno-ssd1306-128x64', 128, 64, 'mono', 'oled_white', [
		{ id: 'home', name: 'Home', widgets: [LW('bar_top', 'statusbar', 0, 0, 128, 10, { title: 'Pump', time: '08:30' }), LW('temp', 'bignum', 0, 14, 60, 24, { value: 23.5 }),
			LW('pump', 'toggle', 100, 16, 22, 10), LW('speed', 'slider', 0, 42, 90, 10, { value: 60 }), LW('go_set', 'button', 94, 52, 34, 12, { text: 'Set' })] },
		{ id: 'setup', name: 'Setup', widgets: [LW('menu', 'list', 0, 0, 128, 52, { items: 'Speed\nTimer\nAbout' }), LW('back', 'button', 0, 52, 40, 12, { text: 'Back' })] },
	], 'Pump panel') });
	/* own icons (from React Icons or an SVG) as 1-bit pictures */
	const lo = base('zerolag-ui-lite', 'uno-ssd1306-128x64', 128, 64, 'mono', 'oled_white', [{ id: 'main', name: 'Main', widgets: [{ id: 'o1', type: 'icon', x: 2, y: 2, w: 16, h: 16, props: { symbol: 'my_logo' } }, { id: 'o2', type: 'icon', x: 22, y: 2, w: 8, h: 8, props: { symbol: 'my_logo', px: '8' } }, { id: 'o3', type: 'icon', x: 34, y: 2, w: 8, h: 8, props: { symbol: 'wifi', px: '8' } },
		{ id: 'o4', type: 'icon_big', x: 50, y: 2, w: 32, h: 32, props: { symbol: 'my_logo' } }, { id: 'o5', type: 'tile', x: 86, y: 2, w: 40, h: 31, props: { icon: 'my_logo' } }, { id: 'o7', type: 'image', x: 2, y: 20, w: 45, h: 30, props: { src: 'img_mono' } }, { id: 'o6', type: 'iconbar', x: 0, y: 50, w: 128, h: 12, props: { icons: 'home\nmy_logo\nfan' } }] }], 'Lite own icons');
	lo.assets = ownAssets();
	out.push({ name: 'lite-own-icons', design: lo });
	out.push({ name: 'lite-tricky', design: base('zerolag-ui-lite', 'mega-sh1106-128x64', 128, 64, 'mono', 'oled_white', [{ id: 'main', name: 'Main', widgets: [
		{ id: 'a', type: 'label', x: 0, y: 0, w: 128, h: 10, props: { text: 'Say "hi" \\', align: 'center', inverted: true } },
		{ id: 'n', type: 'number', x: 0, y: 12, w: 128, h: 10, props: { text: 'Temp', value: -3.25, unit: 'C' } },
		{ id: 'c', type: 'clock', x: 0, y: 24, w: 60, h: 10, props: { text: '7:05:09', seconds: true } },
		{ id: 'm', type: 'msgbox', x: 2, y: 30, w: 110, h: 30, props: { title: 'A very long title that goes on and on and on past 46', text: 'Text', buttons: 'No\nYes' } },
		{ id: 'big', type: 'label', x: 300, y: -5, w: 400, h: 10, props: { text: 'off screen' } },
	] }], 'Lite tricky') });
	/* looks: every kind, every state, on widgets of different kinds; label extras */
	const LK = [{ fill: 'color', colors: ['#ff8800'], radius: 0 }, { fill: 'linear', colors: ['#ff0000', '#00ff00', '#0000ff'], at: [0, 20, 100], angle: 30, shadow: 10, shadow_color: '#00ffff', shadow_opa: 80, shadow_x: -6, shadow_y: 5 },
		{ fill: 'radial', colors: ['#ffffff', '#7c3aed'], outline: 3, outline_color: '#22c55e', outline_gap: 2, text: '#101010' }, { fill: 'conic', colors: ['#f00000', '#00f000', '#0000f0', '#f00000'], angle: 200, border: 4, border_color: '#ffffff', sides: ['left', 'bottom'], radius: 12 },
		{ image: 'pic', tile: true, opacity: 60 }, { border: 3, border_color: '#ff00ff', radius: 255, shadow: 6 }];
	const LT = ['button', 'label', 'card', 'slider', 'gauge', 'container'];
	const lw = LT.flatMap((type, y) => LK.map((l, x) => ({ id: `${type}_${x}`, type, x: 14 + x * 78, y: 12 + y * 52, w: 64, h: 38, props: { text: 'Ab' }, hidden: false, disabled: x === 1, look: { normal: l, disabled: { fill: 'color', colors: ['#404040'], opacity: 80 }, checked: { radius: 3 }, hover: { fill: 'color', colors: ['#123456'] }, ms: 100 } })));
	const L2 = (id, y, text, props) => ({ id, type: 'label', x: 10, y, w: 300, h: 44, props: { text, ...props }, hidden: false, disabled: false });
	const pic = packImage('pic', 'pic', 'rgb565', [{ img: { w: 8, h: 8, d: Uint8ClampedArray.from({ length: 256 }, (_, k) => (k % 4 === 3 ? 255 : (k * 37) & 255)) }, ms: 0 }], {});
	for (const [n, color] of [['565', 'rgb565'], ['888', 'xrgb8888']]) { const d = base('zerolag-ui', 'custom', 480, 320, color, 'dark', [{ id: 'looks', name: 'Looks', widgets: lw }, { id: 'texts', name: 'Texts', widgets: [L2('a1', 10, 'Wide letters\nand lines', { letter: 3, line: 6 }), L2('a2', 70, 'Under and through', { underline: true, strike: true, size: 'large' }), L2('a3', 120, 'Speed [#ff8800]1450[/] rpm [[x] [#22c55e]ok', { markup: true }), L2('a4', 170, 'नमस्ते [#ff0000]दुनिया[/]', { markup: true, underline: true }), L2('a5', 220, 'A long text with [#00ffff]dots at the end of it', { markup: true, mode: 'dots', letter: 2, w: 100 })] }], 'Looks'); d.assets.images = [pic]; out.push({ name: 'looks-' + n, design: d }); }
	/* the settings of part 3 that are off by default */
	{ const q = (id, type, x, y, w, h, props) => ({ id, type, x, y, w, h, props, hidden: false, disabled: false }), T3 = 'Pump|4.2|bar\nP2||rpm\n|x|y';
		const d = base('zerolag-ui', 'custom', 480, 320, 'rgb565', 'light', [{ id: 'more', name: 'More', widgets: [q('i1', 'image', 5, 5, 60, 60, { src: 'pic', angle: 33, zoom: 400, pinch: true }), q('i2', 'image', 70, 5, 60, 60, { src: 'pic', fit: true, file: '/no/such/file.png' }), q('i3', 'image', 135, 5, 60, 60, { angle: -90, zoom: 80 }), q('b1', 'imgbutton', 200, 5, 40, 40, { src: 'pic', checked: 'pic' }),
			q('a1', 'arctext', 250, 5, 110, 110, { text: 'नमस्ते ZeroLag', mid: 270 }), q('a2', 'arctext', 365, 5, 110, 110, { text: 'bottom text', mid: 90, inward: true, size: 'small', text_color: '#ff0000' }),
			...['flat', 'upright', 'falling', 'rising', 'zigzag'].map((s, i) => q('l' + i, 'line', 5 + i * 48, 70, 44, 40, { shape: s, width: 3, dash: 7, gap: 4 })), ...['curve', 'stacked', 'scatter'].map((k, i) => q('c' + i, 'chart', 5 + i * 120, 120, 114, 80, { kind: k, points: 6, series: 2, data: '10, 80, 30,50,-5,90\n5,10,20,30' })),
			q('t1', 'table', 5, 205, 230, 110, { cells: T3, merge: '1,0,2\n3,1,2', cell_colors: '1,0,#ffcc00,#000000\n2,2,,#ff0000', widths: '3\n1', clickable: true }), q('k1', 'calendar', 250, 205, 200, 112, { marks: '2026-12-25 #ff0000\n0-12-25\n2026-12-1 #00aa00' })] }], 'More'); d.assets.images = [pic]; out.push({ name: 'more', design: d }); }
	/* every text of every widget translated (into the same text with a mark), and shown in that language */
	{ const d = base('zerolag-ui', 'custom', 480, 320, 'rgb565', 'ocean', pack(full, 480, 320, 6, 'lang'), 'All widgets in another language'); d.languages = { list: ['English', 'Hindi'], show: 1, texts: {} }; d.variables = [{ id: 'n', type: 'number', value: -235, dec: 1 }];
		for (const { text } of designTexts(d, full)) d.languages.texts[text] = [null, text.split('\n').map((l) => l && l.split('|').map((x) => (/^(:|\d|on$|off$|info|warning|error|dim|ok|warn)/.test(x) ? x : 'क ' + x)).join('|')).join('\n')];
		d.screens.flatMap((q) => q.widgets).find((w) => w.type === 'label').props.text = 'n = {n} {x}'; out.push({ name: 'language', design: d }); }
	out.push({ name: 'nested', design: nested() });
	/* files that the board draws or plays, effects, and films with effects */
	{ const lab = (id, x, y, fx, more = {}) => ({ id, type: 'button', x, y, w: 90, h: 50, props: { ...def('button'), text: id }, fx, ...more }), box = (id, x, y, fx) => [{ id, type: 'card', x, y, w: 110, h: 90, props: def('card'), fx, ...(fx.glass ? { look: { normal: { fill: 'color', colors: ['#4080ff'], opacity: 40 } } } : {}) }, { id: id + '_s', type: 'slider', parent: id, x: x + 8, y: y + 45, w: 90, h: 20, props: def('slider') }];
		const film = (id, move, from, to, i) => ({ id: 'f' + i, name: 'f' + i, loop: 1, tracks: [{ widget: id, move, keys: [{ at: 0, v: from }, { at: 400, v: to }] }] });
		for (const [n, th, color] of [['565', 'dark', 'rgb565'], ['888', 'light', 'xrgb8888']]) {
			const d = base('zerolag-ui', 'custom', 480, 320, color, th, [
				{ id: 'files', name: 'Files', widgets: mediaWidgets().map((w) => ({ ...w, props: { ...def(w.type), ...w.props } })) },
				{ id: 'fx', name: 'Effects', widgets: [lab('turn', 20, 20, { turn: 30 }), lab('zoom', 130, 20, { zoom: 130, px: 0, py: 0 }), lab('blur', 270, 20, { blur: 4 }), lab('fade', 370, 20, { fade: 30, sides: ['left', 'bottom'] }), lab('mask', 20, 100, { mask: 'pic' }),
					...['add', 'subtract', 'multiply', 'screen', 'darken', 'lighten', 'difference'].map((b, i) => lab('b' + i, 120 + (i % 4) * 85, 90 + (i >> 2) * 45, { blend: b })), ...box('turned', 20, 190, { turn: -20, zoom: 90 }), ...box('glass', 170, 190, { glass: 6 }), ...box('all', 320, 190, { turn: 90, blur: 2, blend: 'screen', fade: 10 })] },
			], 'Files and effects ' + n); d.assets = { images: [pic], fonts: [], media: MEDIA_FILES }; out.push({ name: 'media-' + n, design: d }); } }
	return out;
}
