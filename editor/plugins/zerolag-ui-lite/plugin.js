/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* zerolag-ui lite toolkit plugin: the 51 widgets of zerolag-ui lite
 * (zll_* makers, from zerolag-ui's docs/lite.md) for 1-bit OLED screens on
 * Arduino Uno, Nano and Mega. "draw" names the shape the canvas renderer
 * uses; "cost" is the flash the widget adds (bytes, from docs/lite.md). */

const T = (key, label, def) => ({ key, label, kind: 'text', default: def });
const L = (key, label, def) => ({ key, label, kind: 'lines', default: def });
const N = (key, label, def, min, max) => ({ key, label, kind: 'number', default: def, min, max });
const B = (key, label, def) => ({ key, label, kind: 'bool', default: def });
const S = (key, label, def, options) => ({ key, label, kind: 'select', default: def, options });
const I = (key, label, def, set = 'lite16') => ({ key, label, kind: 'icon', default: def, set });
const V = (v = 50, lo = 0, hi = 100) => [N('min', 'Min', lo), N('max', 'Max', hi), N('value', 'Value', v)];

const W = (type, name, group, c, w, h, draw, cost, props = []) => ({ type, name, group, c, w, h, draw, cost, props });

const widgets = [
	W('label', 'Label', 'Text and basics', 'zll_label', 60, 10, 'label', 0, [T('text', 'Text', 'Hello'), S('align', 'Align', 'left', ['left', 'center', 'right']), B('inverted', 'Inverted bar', false)]),
	W('marquee', 'Marquee', 'Text and basics', 'zll_marquee', 80, 10, 'label', 540, [T('text', 'Text', 'Scrolling text')]),
	W('button', 'Button', 'Text and basics', 'zll_button', 50, 14, 'button', 546, [T('text', 'Text', 'OK'), S('kind', 'Kind', 'outline', ['outline'])]),
	W('frame', 'Frame', 'Text and basics', 'zll_frame', 80, 40, 'window', 408, [T('title', 'Title', 'Frame'), B('back', 'Back mark', false)]),
	W('separator', 'Separator', 'Text and basics', 'zll_separator', 100, 1, 'divider', 164),
	W('icon', 'Icon', 'Text and basics', 'zll_icon', 16, 16, 'icon', 246, [I('symbol', 'Icon', 'home'), S('px', 'Size', '16', ['16', '8'])]),
	W('icon_big', 'Big icon', 'Text and basics', 'zll_icon_big', 32, 32, 'icon', 800, [I('symbol', 'Icon', 'home'), N('scale', 'Scale', 2, 2, 4)]),
	W('image', 'Image', 'Text and basics', 'zll_icon', 32, 32, 'image', 246, [{ key: 'src', label: 'Picture', kind: 'image', default: '' }]),
	W('symbol', 'Symbol', 'Text and basics', 'zll_symbol', 8, 8, 'icon', 160, [S('symbol', 'Symbol', 'star', ['home', 'settings', 'wifi', 'bell', 'heart', 'star', 'power', 'play'])]),

	W('check', 'Check box', 'Choices', 'zll_check', 60, 10, 'checkbox', 1200, [T('text', 'Text', 'Fan'), B('checked', 'Checked', true)]),
	W('toggle', 'Toggle', 'Choices', 'zll_toggle', 22, 10, 'switch', 1200, [B('checked', 'On', true)]),
	W('radio', 'Radio', 'Choices', 'zll_radio', 60, 10, 'radio', 1200, [T('text', 'Text', 'Auto'), B('checked', 'On', false)]),
	W('list', 'List', 'Choices', 'zll_list', 100, 40, 'list', 1200, [L('items', 'Items', 'Start\nSettings\nAbout')]),
	W('roller', 'Roller', 'Choices', 'zll_roller', 40, 30, 'roller', 1100, [L('items', 'Items', 'Low\nMid\nHigh'), N('selected', 'Selected', 1, 0), N('rows', 'Rows', 3, 1, 5)]),
	W('tabs', 'Tabs', 'Choices', 'zll_tabs', 128, 12, 'segmented', 868, [L('items', 'Tabs', 'Main\nLog\nSet'), N('selected', 'Selected', 0, 0)]),
	W('spinbox', 'Spin box', 'Choices', 'zll_spinbox', 44, 12, 'spinbox', 852, [...V(12), N('step', 'Step', 1)]),

	W('bar', 'Bar', 'Values and meters', 'zll_bar', 80, 8, 'bar', 694, V(60)),
	W('slider', 'Slider', 'Values and meters', 'zll_slider', 80, 10, 'slider', 898, V(40)),
	W('number', 'Number', 'Values and meters', 'zll_number', 100, 10, 'number', 710, [T('text', 'Name', 'Temp'), N('value', 'Value', 23.5), T('unit', 'Unit', 'C')]),
	W('bignum', 'Big number', 'Values and meters', 'zll_bignum', 50, 24, 'bignum', 696, [N('value', 'Value', 42), N('scale', 'Scale', 3, 2, 4)]),
	W('seg7', '7-segment', 'Values and meters', 'zll_seg7', 60, 24, 'segment_display', 1000, [T('text', 'Digits', '23.5')]),
	W('progress_text', 'Progress text', 'Values and meters', 'zll_progress_text', 100, 10, 'progress_text', 862, [N('value', 'Percent', 63, 0, 100)]),
	W('level', 'Level', 'Values and meters', 'zll_level', 10, 40, 'level', 870, [N('segments', 'Segments', 8, 2, 16), N('value', 'Value', 5, 0)]),
	W('gauge', 'Gauge', 'Values and meters', 'zll_gauge', 50, 30, 'gauge', 2100, [...V(60), T('unit', 'Unit', '')]),
	W('knob', 'Knob', 'Values and meters', 'zll_knob', 30, 30, 'knob', 2200, V(40)),
	W('thermo', 'Thermometer', 'Values and meters', 'zll_thermo', 14, 50, 'thermometer', 1200, V(24, -10, 50)),
	W('compass', 'Compass', 'Values and meters', 'zll_compass', 40, 40, 'compass', 2100, [N('heading', 'Heading', 45, 0, 359)]),

	W('clock', 'Clock', 'Time', 'zll_clock', 50, 10, 'digital_clock', 668, [T('text', 'Time', '12:45'), B('seconds', 'Seconds', false), N('scale', 'Scale', 1, 1, 4)]),
	W('aclock', 'Analog clock', 'Time', 'zll_aclock', 40, 40, 'clock', 2000, [N('h', 'Hour', 10, 0, 23), N('m', 'Minute', 10, 0, 59)]),
	W('calendar', 'Calendar', 'Time', 'zll_calendar', 70, 48, 'calendar', 1600, [N('year', 'Year', 2026, 1970, 2100), N('month', 'Month', 12, 1, 12), N('day', 'Day', 27, 1, 31)]),

	W('spark', 'Spark', 'Data', 'zll_spark', 50, 16, 'sparkline', 504, [N('points', 'Points', 16, 2, 64)]),
	W('chart', 'Chart', 'Data', 'zll_chart', 100, 40, 'chart', 1500, [N('points', 'Points', 16, 2, 64), S('kind', 'Kind', 'line', ['line'])]),
	W('barchart', 'Bar chart', 'Data', 'zll_barchart', 80, 40, 'chart', 770, [N('points', 'Bars', 8, 1, 32), S('kind', 'Kind', 'bar', ['bar'])]),
	W('table', 'Table', 'Data', 'zll_table', 100, 40, 'table', 936, [N('rows', 'Rows', 3, 1, 8), N('cols', 'Columns', 2, 1, 6), L('header', 'Header', 'Name\nValue')]),
	W('scrollbar', 'Scroll bar', 'Data', 'zll_scrollbar', 4, 50, 'scrollbar', 754, [N('value', 'Position %', 20, 0, 100)]),

	W('dots', 'Page dots', 'Navigation and status', 'zll_dots', 30, 6, 'dots', 406, [N('count', 'Count', 4, 1, 12), N('current', 'Current', 0, 0)]),
	W('stepper', 'Stepper', 'Navigation and status', 'zll_stepper', 90, 12, 'stepper', 1000, [N('steps', 'Steps', 4, 2, 8), N('current', 'Current', 1, 0)]),
	W('statusbar', 'Status bar', 'Navigation and status', 'zll_statusbar', 128, 10, 'statusbar', 818, [T('title', 'Title', 'Home'), T('time', 'Time', '12:45'), N('wifi', 'Signal', 3, 0, 4), N('battery', 'Battery %', 80, 0, 100)]),
	W('battery', 'Battery', 'Navigation and status', 'zll_battery', 18, 8, 'battery', 452, [N('value', 'Percent', 70, 0, 100)]),
	W('signal', 'Signal', 'Navigation and status', 'zll_signal', 12, 8, 'signal', 380, [N('bars', 'Bars', 3, 0, 4)]),
	W('spinner', 'Spinner', 'Navigation and status', 'zll_spinner', 12, 12, 'spinner', 412),
	W('led', 'LED', 'Navigation and status', 'zll_led', 40, 10, 'led', 848, [T('text', 'Text', 'Pump'), S('state', 'State', 'on', ['off', 'on', 'blink'])]),

	W('iconbar', 'Icon bar', 'Navigation and status', 'zll_iconbar', 128, 12, 'iconbar', 848, [{ ...L('icons', 'Icons (8x8, one per line)', 'home\nfan\nlock\ngear'), icons: 'lite8' }, N('selected', 'Selected', 0, 0, 9)]),

	W('tile', 'On / off tile', 'Panels', 'zll_tile', 40, 31, 'tile', 886, [I('icon', 'Icon', 'bulb'), T('text', 'Text', 'Light'), B('checked', 'On', true)]),
	W('pin', 'PIN entry', 'Panels', 'zll_pin', 58, 19, 'pin', 826, [N('digits', 'Digits', 4, 1, 9)]),
	W('tank', 'Tank', 'Panels', 'zll_tank', 30, 40, 'tank', 1300, V(60)),
	W('log', 'Log', 'Panels', 'zll_log', 126, 32, 'log', 512, [L('text', 'Lines', 'Pump on\nLevel 60 %\nDoor open')]),

	W('msgbox', 'Message box', 'Popups', 'zll_msgbox', 110, 44, 'msgbox', 1500, [T('title', 'Title', 'Save?'), T('text', 'Text', 'Keep changes'), L('buttons', 'Buttons', 'No\nYes')]),
	W('toast', 'Toast', 'Popups', 'zll_toast', 70, 14, 'toast', 462, [T('text', 'Text', 'Saved')]),
	W('alert', 'Alert', 'Popups', 'zll_alert', 128, 12, 'alert', 560, [T('text', 'Text', 'HIGH TEMP')]),

	W('textinput', 'Text input', 'Input', 'zll_textinput', 90, 12, 'textarea', 1300, [T('text', 'Text', 'NAME'), T('placeholder', 'Placeholder', '')]),
	W('keypad', 'Keypad', 'Input', 'zll_keypad', 60, 44, 'buttons', 1300, [L('map', 'Keys (empty line = new row)', '1\n2\n3\n\n4\n5\n6\n\n7\n8\n9\n\n*\n0\n#')]),
];

/* SSD1306 / SH1106 are 1-bit: one "ink" color on black. */
const ink = (n, key, name, color, top) => ({ id: n, key, name, dark: 1, mono: true, ink: color, top, radius: 255,
	c: { bg: '#000000', surface: '#000000', surface2: '#000000', primary: color, on_primary: '#000000', text: color,
		muted: color, border: color, success: color, warning: color, danger: color, shadow: '#000000' } });

const themes = [
	ink(0, 'oled_white', 'OLED white', '#f2f6ff'),
	ink(1, 'oled_blue', 'OLED blue', '#5cc8ff'),
	ink(2, 'oled_yellow_blue', 'OLED yellow + blue', '#5cc8ff', '#ffd84a'),
];

export function register(api) {
	api.registerToolkit({
		id: 'zerolag-ui-lite',
		name: 'zerolag-ui lite',
		edition: 'lite',
		mono: true,
		groups: ['Text and basics', 'Choices', 'Values and meters', 'Time', 'Data', 'Navigation and status', 'Panels', 'Popups', 'Input'],
		widgets,
		themes,
		defaultTheme: 'oled_white',
		ramPerWidget: 22,
		metrics() {
			return { pad: 2, gap: 2, radius: 0, border: 1, font: { small: 7, normal: 8, large: 10, title: 10, huge: 16 }, scale: 0.5 };
		},
	});
}
