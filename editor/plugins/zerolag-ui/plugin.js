/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* zerolag-ui toolkit plugin: the 89 widgets of zerolag-ui (names, groups,
 * create functions and main settings taken from zerolag-ui's docs/widgets.md)
 * and its 20 ready themes (colors from zerolag-ui's theme presets). */

import { PARTS } from './parts.js';

const T = (key, label, def) => ({ key, label, kind: 'text', default: def });
const L = (key, label, def) => ({ key, label, kind: 'lines', default: def });
const N = (key, label, def, min, max) => ({ key, label, kind: 'number', default: def, min, max });
const B = (key, label, def) => ({ key, label, kind: 'bool', default: def });
const S = (key, label, def, options) => ({ key, label, kind: 'select', default: def, options });
const C = (key, label, def) => ({ key, label, kind: 'color', default: def });
const I = (key, label, def) => ({ key, label, kind: 'icon', default: def });
/* a file of the design (core/media.js), or on the SD card */
const M = (of) => ({ key: 'src', label: 'File', kind: 'media', of, default: '' });
const FILE = { key: 'file', label: 'Read it from the SD card (path)', kind: 'text', default: '' };
const CO = (key, label, from) => ({ key, label, kind: 'color', optional: true, from, default: '' });
/* another widget on the screen (core/links.js) */
const LINK = (label, from) => ({ key: 'target', label, kind: 'widget', from, default: '' });
const F = () => ({ key: 'font', label: 'Own font', kind: 'font', default: '' });
const SIZE = (def, more = []) => S('size', 'Font', def, ['small', 'normal', 'large', 'title', 'huge', ...more]);
const RANGE = (v = 50, lo = 0, hi = 100) => [N('min', 'Min', lo), N('max', 'Max', hi), N('value', 'Value', v)];

/* type, name, group, C create function, default w, h, settings */
const W = (type, name, group, c, w, h, props = [], extra = {}) => ({ type, name, group, c, w, h, props, ...extra });

const widgets = [
	/* made to hold other widgets (core/nest.js) */
	W('container', 'Container', 'Hold other widgets', 'zl_ui_obj_create', 120, 80, [S('layout', 'Layout of what is in it', 'none', ['none', 'row', 'column']), B('scroll', 'Row, column: scrolls when it is full', false)]),
	W('card', 'Card', 'Hold other widgets', 'zl_ui_card_create', 160, 100, [T('title', 'Title', 'Card')]),
	W('accordion', 'Accordion', 'Hold other widgets', 'zl_ui_accordion_create', 200, 80, [T('title', 'Title', 'Details'), B('open', 'Open', true)]),
	W('tabview', 'Tab view', 'Hold other widgets', 'zl_ui_tabview_create', 220, 150, [L('tabs', 'Tabs', 'Home\nStats\nSetup'), N('selected', 'Selected', 0, 0)]),
	W('tileview', 'Tile view', 'Hold other widgets', 'zl_ui_tileview_create', 200, 140, [N('tiles', 'Tiles', 3, 1, 9)]),
	W('menu', 'Menu', 'Hold other widgets', 'zl_ui_menu_create', 200, 150, [T('title', 'Title', 'Settings'), L('items', 'Links', 'Network\nDisplay\nAbout')]),
	W('window', 'Window', 'Hold other widgets', 'zl_ui_window_create', 220, 160, [T('title', 'Title', 'Window'), B('back', 'Back button', true)]),
	W('groupbox', 'Group box', 'Hold other widgets', 'zl_ui_groupbox_create', 180, 110, [T('title', 'Title', 'Group')]),
	W('gridbox', 'Grid box', 'Hold other widgets', 'zl_ui_gridbox_create', 200, 130, [N('cols', 'Columns', 3, 1, 12), N('gap', 'Space between them', 8, 0, 60), B('scroll', 'Scrolls when it is full', true)]),
	W('splitview', 'Split view', 'Hold other widgets', 'zl_ui_split_create', 220, 140, [S('split', 'The two sides', 'left_right', ['left_right', 'top_bottom']), N('value', 'Divider (%)', 50, 10, 90)]),
	W('drawer', 'Drawer / bottom sheet', 'Hold other widgets', 'zl_ui_drawer_create', 160, 320, [S('edge', 'Comes from', 'left', ['left', 'right', 'top', 'bottom']), B('open', 'Open at start', false)], { atEdge: true }),
	W('popup', 'Popup box', 'Hold other widgets', 'zl_ui_popup_create', 200, 160, [T('title', 'Title', 'Popup'), B('open', 'Open at start', false)]),
	W('carousel', 'Carousel', 'Hold other widgets', 'zl_ui_carousel_create', 220, 130, [N('pages', 'Pages', 3, 1, 8), N('value', 'Page at start (0 = the first)', 0, 0, 7), N('auto', 'Next page by itself after (ms, 0 = never)', 0, 0, 600000)]),
	W('wizard', 'Step by step', 'Hold other widgets', 'zl_ui_wizard_create', 230, 220, [L('steps', 'Steps (up to 8)', 'Wi-Fi\nName\nReady'), N('value', 'Step at start (0 = the first)', 0, 0, 7), T('back', 'Back button', 'Back'), T('next', 'Next button', 'Next'), T('done', 'Last button', 'Done')]),
	W('sidetabs', 'Side tabs', 'Hold other widgets', 'zl_ui_sidetabs_create', 230, 170, [L('tabs', 'Tabs (up to 8)', ':home: Home\n:gauge: Motor\n:gear: Setup'), N('value', 'Tab at start (0 = the first)', 0, 0, 7)]),

	/* 1. Basic (19; zerolag-ui lists the two codes as their own group) */
	W('label', 'Label', 'Basic', 'zl_ui_label_create', 100, 24, [T('text', 'Text', 'Label'), S('align', 'Align', 'left', ['left', 'center', 'right']), S('size', 'Font', 'normal', ['small', 'normal', 'large', 'title', 'huge']), S('mode', 'Long text', 'wrap', ['wrap', 'clip', 'dots', 'scroll']), N('letter', 'Letter spacing (px)', 0, -10, 40), N('line', 'Line spacing (px)', 0, -20, 60), B('underline', 'Underline', false), B('strike', 'Line through', false), B('markup', 'Coloured pieces: [#ff8800]text[/]', false), F()]),
	W('button', 'Button', 'Basic', 'zl_ui_button_create', 100, 40, [T('text', 'Text', 'Button'), S('kind', 'Kind', 'filled', ['filled', 'outline', 'text', 'danger', 'round'])]),
	W('checkbox', 'Checkbox', 'Basic', 'zl_ui_checkbox_create', 120, 28, [T('text', 'Text', 'Wi-Fi'), B('checked', 'Checked', true)]),
	W('radio', 'Radio button', 'Basic', 'zl_ui_radio_create', 110, 28, [T('text', 'Text', 'Low'), B('checked', 'On', false)]),
	W('switch', 'Switch', 'Basic', 'zl_ui_switch_create', 52, 28, [B('checked', 'On', true)]),
	W('led', 'LED', 'Basic', 'zl_ui_led_create', 24, 24, [C('color', 'Color', '#22c55e'), N('brightness', 'Brightness', 255, 0, 255)]),
	W('divider', 'Divider', 'Basic', 'zl_ui_divider_create', 160, 2, [B('vertical', 'Vertical', false)]),
	W('badge', 'Badge', 'Basic', 'zl_ui_badge_create', 24, 20, [N('value', 'Number', 3, 0, 999)]),
	W('chip', 'Chip', 'Basic', 'zl_ui_chip_create', 72, 28, [T('text', 'Text', 'Tag'), B('closable', 'Close mark', true)]),
	W('image', 'Image', 'Basic', 'zl_ui_image_create', 64, 64, [{ key: 'src', label: 'Picture', kind: 'image', default: '' }, N('angle', 'Turn (degrees)', 0, -360, 360), N('zoom', 'Zoom (%)', 100, 10, 1000), B('fit', 'As big as the widget', false), B('pinch', 'Two fingers zoom and turn it', false), { key: 'tint', label: 'Colour over it', kind: 'color', default: '', optional: true, none: 'Its own' }, T('file', 'File on the board (/sd/photo.jpg; a .gif plays), empty = the picture above', '')]),
	W('imgbutton', 'Picture button', 'Basic', 'zl_ui_imgbutton_create', 64, 64, [{ key: 'src', label: 'Picture', kind: 'image', default: '' }, { key: 'pressed', label: 'While pressed', kind: 'image', default: '' }, { key: 'checked', label: 'While on (stays on)', kind: 'image', default: '' }]),
	W('arctext', 'Text on a circle', 'Basic', 'zl_ui_arctext_create', 120, 120, [T('text', 'Text', 'ZEROLAG UI'), N('mid', 'Middle of the text (0 right, 90 below, 270 top)', 270, 0, 359), B('inward', 'For the bottom: letters stand upright there', false), SIZE('normal'), F()]),
	W('icon', 'Icon', 'Basic', 'zl_ui_icon_create', 28, 28, [I('symbol', 'Icon', 'home')]),
	W('qrcode', 'QR code', 'Basic', 'zl_ui_qrcode_create', 120, 120, [T('text', 'Text or link', 'https://araham7.github.io/zerolag-ui/'), S('level', 'May be damaged (low 7 %, high 30 %)', 'medium', ['low', 'medium', 'quarter', 'high'])]),
	W('barcode', 'Barcode', 'Basic', 'zl_ui_barcode_create', 230, 80, [S('kind', 'Kind', 'code128', ['code128', 'ean13', 'ean8', 'code39']), T('text', 'Text or number', 'Zerolag-42'), B('show_text', 'Show the text', true)]),
	W('avatar', 'Avatar', 'Basic', 'zl_ui_avatar_create', 40, 40, [T('text', 'Initials', 'AA'), C('color', 'Color', '#7c3aed')]),
	W('line', 'Line', 'Basic', 'zl_ui_line_create', 120, 40, [S('shape', 'Shape', 'zigzag', ['zigzag', 'flat', 'upright', 'falling', 'rising']), N('width', 'Line width', 2, 1, 16), N('dash', 'Dash (px, 0 = solid)', 0, 0, 100), N('gap', 'Gap (px)', 6, 0, 100)]),

	/* 2. Values (14) */
	W('slider', 'Slider', 'Values', 'zl_ui_slider_create', 160, 24, RANGE()),
	W('range', 'Range slider', 'Values', 'zl_ui_range_create', 160, 24, [N('min', 'Min', 0), N('max', 'Max', 100), N('lo', 'Low', 25), N('hi', 'High', 75)]),
	W('bar', 'Bar', 'Values', 'zl_ui_bar_create', 160, 14, RANGE(60)),
	W('arc', 'Arc', 'Values', 'zl_ui_arc_create', 100, 100, RANGE(65)),
	W('knob', 'Knob', 'Values', 'zl_ui_knob_create', 80, 80, RANGE(40)),
	W('progress_ring', 'Progress ring', 'Values', 'zl_ui_progress_ring_create', 80, 80, [N('value', 'Percent', 72, 0, 100)]),
	W('spinbox', 'Spin box', 'Values', 'zl_ui_spinbox_create', 120, 36, [...RANGE(12), N('step', 'Step', 1)]),
	W('rating', 'Rating', 'Values', 'zl_ui_rating_create', 130, 24, [N('stars', 'Stars', 5, 1, 10), N('value', 'Value', 3, 0, 10)]),
	W('segmented', 'Segmented', 'Values', 'zl_ui_segmented_create', 180, 32, [L('items', 'Items', 'Day\nWeek\nMonth'), N('selected', 'Selected', 0, 0)]),
	W('stepper', 'Stepper', 'Values', 'zl_ui_stepper_create', 180, 32, [N('steps', 'Steps', 4, 2, 10), N('current', 'Current', 1, 0)]),
	W('colorpicker', 'Color picker', 'Values', 'zl_ui_colorpicker_create', 110, 110, [N('hue', 'Hue', 200, 0, 359)]),
	W('joystick', 'Joystick', 'Values', 'zl_ui_joystick_create', 90, 90),
	W('spinner', 'Spinner', 'Values', 'zl_ui_spinner_create', 40, 40),
	W('level', 'Level meter', 'Values', 'zl_ui_level_create', 20, 100, [N('segments', 'Segments', 10, 2, 32), N('value', 'Value', 7, 0)]),

	/* 3. Text input (3) */
	W('textarea', 'Text area', 'Text input', 'zl_ui_textarea_create', 180, 40, [T('placeholder', 'Placeholder', 'Type here'), T('text', 'Text', ''), B('one_line', 'One line', true), B('password', 'Password', false), N('max_len', 'Max length', 64, 1, 4096)]),
	W('keyboard', 'Keyboard', 'Text input', 'zl_ui_keyboard_create', 240, 120, [S('mode', 'Mode', 'abc', ['abc', 'ABC', 'symbols', 'number']), { key: 'langs', label: 'Languages', kind: 'langs', default: '' }, LINK('Types into', 'keyboard')]),
	W('buttons', 'Button grid', 'Text input', 'zl_ui_buttons_create', 150, 110, [L('map', 'Buttons (empty line = new row)', '1\n2\n3\n\n4\n5\n6\n\n7\n8\n9')]),

	/* 4. Lists and choices (5) */
	W('list', 'List', 'Lists and choices', 'zl_ui_list_create', 200, 130, [L('items', 'Items', 'Wi-Fi\nBluetooth\nDisplay\nSound')]),
	W('dropdown', 'Dropdown', 'Lists and choices', 'zl_ui_dropdown_create', 140, 36, [L('items', 'Items', 'Red\nGreen\nBlue'), N('selected', 'Selected', 0, 0)]),
	W('roller', 'Roller', 'Lists and choices', 'zl_ui_roller_create', 100, 100, [L('items', 'Items', 'Mon\nTue\nWed\nThu\nFri'), N('selected', 'Selected', 2, 0), N('rows', 'Rows', 3, 1, 9)]),
	W('tooltip', 'Tooltip', 'Lists and choices', 'zl_ui_tooltip_create', 90, 34, [T('text', 'Text', 'Help')]),

	/* 5. Pages and navigation (5) */
	W('dots', 'Page dots', 'Pages and navigation', 'zl_ui_dots_create', 70, 14, [N('count', 'Count', 4, 1, 12), N('current', 'Current', 1, 0)]),
	W('statusbar', 'Status bar', 'Pages and navigation', 'zl_ui_statusbar_create', 240, 24, [T('time', 'Time', '12:45'), N('wifi', 'Wi-Fi bars', 3, 0, 4), N('battery', 'Battery %', 80, 0, 100)], { fullWidth: true }),

	/* 6. Windows and popups (3) */
	W('msgbox', 'Message box', 'Windows and popups', 'zl_ui_msgbox_create', 200, 120, [T('title', 'Title', 'Delete?'), T('text', 'Text', 'This cannot be undone.'), L('buttons', 'Buttons', 'Cancel\nOK')]),
	W('toast', 'Toast', 'Windows and popups', 'zl_ui_toast_show', 120, 32, [T('text', 'Text', 'Saved'), N('ms', 'Time (ms)', 2000, 100, 60000)]),

	/* 7. Charts and data (6) */
	W('chart', 'Chart', 'Charts and data', 'zl_ui_chart_create', 200, 110, [S('kind', 'Kind', 'line', ['line', 'curve', 'area', 'bar', 'stacked', 'scatter']), N('points', 'Points', 12, 2, 256), N('series', 'Series', 1, 1, 4), N('min', 'Lowest value', 0, -32768, 32767), N('max', 'Highest value', 100, -32768, 32767), L('data', 'Values (one line for each series: 10, 25, 40)', ''), B('sample', 'Sample values when it has none', true), B('cursor', 'A finger on it shows the values', false)]),
	W('sparkline', 'Sparkline', 'Charts and data', 'zl_ui_sparkline_create', 100, 30, [N('points', 'Points', 16, 2, 256), N('min', 'Lowest value', 30, -32768, 32767), N('max', 'Highest value', 90, -32768, 32767), B('sample', 'Sample values', true)]),
	W('pie', 'Pie / donut', 'Charts and data', 'zl_ui_pie_create', 100, 100, [B('donut', 'Donut', true), L('values', 'Values', '40\n25\n20\n15')]),
	W('heatmap', 'Heatmap', 'Charts and data', 'zl_ui_heatmap_create', 140, 90, [N('cols', 'Columns', 8, 1, 64), N('rows', 'Rows', 5, 1, 64)]),
	W('table', 'Table', 'Charts and data', 'zl_ui_table_create', 200, 110, [N('rows', 'Rows', 4, 1, 64), N('cols', 'Columns', 3, 1, 16), L('header', 'Header', 'Name\nValue\nUnit'), L('cells', 'Rows below it (Pump|4.2|bar)', ''), L('merge', 'Cells in one (row, column, columns)', ''), L('cell_colors', 'Cell colours (row, column, #back, #text)', ''), L('widths', 'Column widths (2 = twice as wide)', ''), B('clickable', 'Cells can be tapped', false)]),
	W('calendar', 'Calendar', 'Charts and data', 'zl_ui_calendar_create', 200, 180, [N('year', 'Year', 2026, 1970, 2100), N('month', 'Month', 12, 1, 12), N('day', 'Day', 27, 1, 31), L('marks', 'Marked days (2026-12-25 #dd3b3b)', '')]),

	/* 8. Gauges and indicators (9) */
	W('gauge', 'Gauge', 'Gauges and indicators', 'zl_ui_gauge_create', 120, 120, [...RANGE(60, 0, 200), T('unit', 'Unit', 'km/h')]),
	W('scale', 'Scale', 'Gauges and indicators', 'zl_ui_scale_create', 180, 40, [N('min', 'Min', 0), N('max', 'Max', 100), N('major', 'Major marks', 5, 1, 50), N('minor', 'Minor marks', 4, 0, 20), B('vertical', 'Vertical', false)]),
	W('clock', 'Analog clock', 'Gauges and indicators', 'zl_ui_clock_create', 100, 100, [N('h', 'Hour', 10, 0, 23), N('m', 'Minute', 10, 0, 59), N('s', 'Second', 30, 0, 59)]),
	W('segment_display', '7-segment display', 'Gauges and indicators', 'zl_ui_segment_display_create', 140, 50, [T('text', 'Digits', '12:45')]),
	W('battery', 'Battery', 'Gauges and indicators', 'zl_ui_battery_create', 44, 22, [N('value', 'Percent', 70, 0, 100), B('charging', 'Charging', false)]),
	W('signal', 'Signal bars', 'Gauges and indicators', 'zl_ui_signal_create', 28, 20, [N('bars', 'Bars', 3, 0, 4)]),
	W('thermometer', 'Thermometer', 'Gauges and indicators', 'zl_ui_thermometer_create', 36, 120, RANGE(24, -10, 50)),
	W('compass', 'Compass', 'Gauges and indicators', 'zl_ui_compass_create', 100, 100, [N('heading', 'Heading', 45, 0, 359)]),
	W('paint', 'Drawing pad', 'Text input', 'zl_ui_paint_create', 240, 220, [S('tool', 'Tool at start', 'pen', ['pen', 'spray', 'eraser', 'fill', 'line', 'box', 'circle']), C('colour', 'Pen colour', '#111111'), N('size', 'Pen size', 3, 1, 60), C('paper', 'Paper', '#ffffff'), B('bar', 'Tool bar', true), B('undo', 'Undo (needs as much memory again)', true)]),
	/* files that the board draws or plays itself (core/media.js) */
	W('svg', 'SVG drawing', 'SVG, Lottie, video, 3D', 'zl_ui_svg_create', 80, 80, [M('svg'), CO('colour', 'Colour of currentColor', 'text'), FILE]),
	W('lottie', 'Lottie animation', 'SVG, Lottie, video, 3D', 'zl_ui_lottie_create', 120, 120, [M('lottie'), B('play', 'Plays at once', true), B('loop', 'Again and again', true), N('speed', 'Speed (%)', 100, -1000, 1000), FILE]),
	W('video', 'Video', 'SVG, Lottie, video, 3D', 'zl_ui_video_create', 160, 120, [M('video'), B('play', 'Plays at once', true), B('loop', 'Again and again', true), FILE]),
	W('model3d', '3D shape', 'SVG, Lottie, video, 3D', 'zl_ui_3d_create', 140, 140, [S('shape', 'Shape', 'box', ['box', 'sphere', 'cylinder', 'cone', 'pyramid', 'ring', 'file']), M('mesh'), CO('colour', 'Colour', 'primary'), N('yaw', 'Turned (degrees)', 30, -360, 360), N('pitch', 'Tilted (degrees)', 20, -90, 90), N('roll', 'Rolled (degrees)', 0, -360, 360), N('zoom', 'Size (%)', 100, 10, 1000), N('spin', 'Turns by itself (degrees a second)', 0, -720, 720), B('smooth', 'Round sides', false), B('touch', 'The finger turns it', true), { ...FILE, label: 'File on the SD card (.obj, .stl)' }]),
	W('canvas', 'Canvas', 'Gauges and indicators', 'zl_ui_canvas_create', 120, 80),

	/* 9. Readings and notices (4) */
	W('marquee', 'Marquee', 'Readings and notices', 'zl_ui_marquee_create', 200, 26, [T('text', 'Text', 'Line 2 is running at 72 percent. Next service on Monday.'), SIZE('normal'), N('speed', 'Speed (px/s, -1 = theme)', -1, -1, 500), F()]),
	W('bignum', 'Big number', 'Readings and notices', 'zl_ui_bignum_create', 140, 44, [N('value', 'Value', 23.5), T('unit', 'Unit', '°C'), SIZE('huge', ['64 px'])]),
	W('scrollbar', 'Scroll bar', 'Readings and notices', 'zl_ui_scrollbar_create', 12, 120, [LINK('Follows', 'scrollbar'), B('vertical', 'Vertical', true), N('total', 'Total', 100, 1), N('visible', 'Visible', 30, 1), N('value', 'Position', 20, 0)]),
	W('alert', 'Alert banner', 'Readings and notices', 'zl_ui_alert_create', 220, 44, [S('kind', 'Kind', 'warning', ['info', 'success', 'warning', 'error']), T('text', 'Text', 'Filter is 90% full.'), B('closable', 'Close button', true), B('blink', 'Blinks', false)]),

	/* 10. App shell (5) */
	W('appbar', 'App bar', 'App shell', 'zl_ui_appbar_create', 240, 40, [I('icon', 'Left icon', 'menu'), T('title', 'Title', 'Home'), L('actions', 'Buttons on the right (one icon per line)', ':search:\n:more:')], { fullWidth: true }),
	W('bottomnav', 'Bottom navigation', 'App shell', 'zl_ui_bottomnav_create', 240, 48, [L('items', 'Places (2 to 5)', ':home: Home\n:star: Saved\n:gear: Settings'), N('value', 'Selected', 0, 0, 4), L('badges', 'Badges (0 = none, -1 = dot)', '0\n3\n0')], { fullWidth: true }),
	W('settings_row', 'Settings row', 'App shell', 'zl_ui_settings_row_create', 220, 48, [I('icon', 'Icon', 'wifi'), T('title', 'Title', 'Wi-Fi'), T('detail', 'Small text', 'ZeroLag-Home'), S('right', 'Right side', 'switch', ['switch', 'value', 'none']), B('checked', 'Switch on', true), T('text', 'Value text', 'Auto')]),
	W('tile', 'Quick tile', 'App shell', 'zl_ui_tile_create', 110, 56, [I('icon', 'Icon', 'bulb'), T('title', 'Title', 'Light'), T('detail', 'Small text', ''), B('checked', 'On', true)]),
	W('shade', 'Notification shade', 'App shell', 'zl_ui_shade_create', 240, 320, [B('open', 'Open at start', true), L('tiles', 'Tiles (name|on)', ':wifi: Wi-Fi|on\n:bluetooth: Bluetooth|off'), L('notes', 'Notes (title|text|time)', ':info: Update ready|Version 2.1 can be installed.|9:02\n:warning: Filter 90% full|Change it this week.|11:40')], { fullScreen: true }),

	/* 11. Machine panels (7) */
	W('pin', 'PIN entry', 'Machine panels', 'zl_ui_pin_create', 200, 220, [N('digits', 'Digits', 4, 1, 12), T('code', 'Right PIN (empty = your code checks it)', ''), B('ok', 'OK button (✓)', true)]),
	W('swipe', 'Swipe to unlock', 'Machine panels', 'zl_ui_swipe_create', 220, 44, [T('text', 'Text', 'Swipe to unlock')]),
	W('tank', 'Tank', 'Machine panels', 'zl_ui_tank_create', 100, 120, [...RANGE(640, 0, 1000), T('unit', 'Unit', 'L'), B('limits', 'Warning limits', true), N('low', 'Low limit', 100), N('high', 'High limit', 900)]),
	W('alarms', 'Alarm list', 'Machine panels', 'zl_ui_alarms_create', 230, 90, [L('items', 'Alarms (info / warning / error|text|time)', 'warning|Tank 2 almost empty|10:42\nerror|Motor too hot|10:47')]),
	W('log', 'Log view', 'Machine panels', 'zl_ui_log_create', 230, 90, [L('text', 'Lines (dim / ok / warn / error|text)', 'dim|10:41 can0 up, 500 kbit/s\nok|10:41 drive 1 ready\n10:42 speed 1450 rpm\nerror|10:47 motor 96 C, stop'), N('lines', 'Lines kept', 40, 1, 500), N('cols', 'Bytes per line', 60, 8, 200)]),
	W('scope', 'Scope / strip chart', 'Machine panels', 'zl_ui_scope_create', 230, 120, [S('mode', 'Mode', 'sweep', ['sweep', 'roll']), N('points', 'Samples across', 100, 10, 1000), N('min', 'Min', 0), N('max', 'Max', 100), L('traces', 'Traces (up to 4)', 'Temp\nLoad'), T('note', 'Small text', '10 s/div'), B('sample', 'Sample values', true)]),
	W('drive', 'Motor drive (CiA 402)', 'Machine panels', 'zl_ui_drive_create', 230, 190, [T('name', 'Name', 'Conveyor'), N('min', 'Min', 0), N('max', 'Max', 3000), N('value', 'Target', 0), T('unit', 'Unit', 'rpm'), N('timeout', 'No data after (ms, 0 = never)', 1000, 0, 60000)]),
];

/* id, name, dark, 12 colors as in zerolag-ui's theme presets, radius rule */
const P = (n, key, name, dark, c, radius = 0) => ({ id: n, key, name, dark, radius,
	c: Object.fromEntries(['bg', 'surface', 'surface2', 'primary', 'on_primary', 'text', 'muted', 'border', 'success', 'warning', 'danger', 'shadow']
		.map((k, i) => [k, '#' + c[i].toString(16).padStart(6, '0')])) });

const themes = [
	P(0, 'light', 'Light', 0, [0xf2f4f8, 0xffffff, 0xe6eaf0, 0x2f6fe4, 0xffffff, 0x1b2230, 0x6b7588, 0xd3d9e2, 0x22a35a, 0xe8a317, 0xdd3b3b, 0x1b2a44]),
	P(1, 'dark', 'Dark', 1, [0x10141c, 0x1b2130, 0x283043, 0x5b93ff, 0x0b1220, 0xe8ecf3, 0x8f9ab0, 0x333c50, 0x3ccb7f, 0xf5bf42, 0xff6363, 0x000000]),
	P(2, 'amoled', 'AMOLED black', 1, [0x000000, 0x0c0c0e, 0x1c1c21, 0x4f8dff, 0x000000, 0xf2f2f5, 0x8a8a96, 0x26262c, 0x2fd37a, 0xffc23d, 0xff5a5a, 0x000000]),
	P(3, 'high_contrast', 'High contrast', 1, [0x000000, 0x000000, 0x202020, 0xffff00, 0x000000, 0xffffff, 0xd0d0d0, 0xffffff, 0x00ff66, 0xffaa00, 0xff3030, 0x000000], 255),
	P(4, 'zerolag', 'ZeroLag', 1, [0x07121a, 0x0d1f2b, 0x15303f, 0x00d0e0, 0x002a30, 0xdff8fb, 0x7fa7b3, 0x1e4152, 0x2ee59d, 0xffcc4d, 0xff5c7a, 0x000000]),
	P(5, 'ocean', 'Ocean', 0, [0xeaf4fb, 0xffffff, 0xd5e8f5, 0x0077b6, 0xffffff, 0x0b2a3d, 0x557a90, 0xbcd8ea, 0x1a9e6e, 0xe09f1f, 0xd64545, 0x0b2a3d]),
	P(6, 'deep_sea', 'Deep sea', 1, [0x061a2b, 0x0b2740, 0x123756, 0x3fb8ff, 0x04121f, 0xe3f2fc, 0x86a8c0, 0x1b4566, 0x38d39f, 0xf2c14e, 0xff6b6b, 0x000000]),
	P(7, 'forest', 'Forest', 0, [0xeef4ec, 0xffffff, 0xdbe8d6, 0x2e7d32, 0xffffff, 0x1c2a1d, 0x5f7560, 0xc4d7be, 0x2e9d4a, 0xd99a1e, 0xc94040, 0x1c2a1d]),
	P(8, 'night_forest', 'Night forest', 1, [0x0e1a12, 0x16261b, 0x213628, 0x6fcf73, 0x0b1a0e, 0xe4f2e5, 0x8fa894, 0x2b4532, 0x6fcf73, 0xe9c46a, 0xff7070, 0x000000]),
	P(9, 'sunset', 'Sunset', 0, [0xfff3ec, 0xffffff, 0xfde1d3, 0xe8590c, 0xffffff, 0x3a1d12, 0x8a6253, 0xf4cdbb, 0x2f9e5b, 0xe8a317, 0xc92a3a, 0x3a1d12]),
	P(10, 'ember', 'Ember', 1, [0x1a0f0c, 0x2a1913, 0x3a241b, 0xff7a3d, 0x1a0a04, 0xfbe9e1, 0xb08f82, 0x4a3026, 0x4ccf86, 0xffc94d, 0xff5e5e, 0x000000]),
	P(11, 'arctic', 'Arctic', 1, [0x2e3440, 0x3b4252, 0x434c5e, 0x88c0d0, 0x1f2530, 0xeceff4, 0xa3adbf, 0x4c566a, 0xa3be8c, 0xebcb8b, 0xbf616a, 0x1b1f27]),
	P(12, 'paper', 'Paper', 0, [0xfdf6e3, 0xfffbef, 0xeee8d5, 0x268bd2, 0xffffff, 0x3b4a50, 0x7c8b8f, 0xe0d9c3, 0x859900, 0xb58900, 0xdc322f, 0x586e75]),
	P(13, 'retro', 'Retro terminal', 1, [0x000a00, 0x001400, 0x002400, 0x33ff66, 0x001400, 0x33ff66, 0x1fa83f, 0x0f5c20, 0x33ff66, 0xd9ff33, 0xff5533, 0x000000], 255),
	P(14, 'mono', 'Mono', 0, [0xf4f4f4, 0xffffff, 0xe4e4e4, 0x222222, 0xffffff, 0x111111, 0x6e6e6e, 0xcfcfcf, 0x3a3a3a, 0x5a5a5a, 0x000000, 0x000000]),
	P(15, 'rose', 'Rose', 0, [0xfdf0f4, 0xffffff, 0xf8dde6, 0xd6336c, 0xffffff, 0x3b1626, 0x8c5a6c, 0xefc6d4, 0x2f9e6b, 0xe5a01c, 0xc92a2a, 0x3b1626]),
	P(16, 'lavender', 'Lavender', 0, [0xf4f1fb, 0xffffff, 0xe6dff6, 0x7048e8, 0xffffff, 0x241b3d, 0x6f6690, 0xd5cbee, 0x2b9a66, 0xe0a21b, 0xd6336c, 0x241b3d]),
	P(17, 'grape_night', 'Grape night', 1, [0x161226, 0x211b38, 0x2d254b, 0xb197fc, 0x150f2a, 0xefeafc, 0x9c93bd, 0x3a3060, 0x63e6be, 0xffd43b, 0xff6b9a, 0x000000]),
	P(18, 'coffee', 'Coffee', 0, [0xf5efe8, 0xfffaf4, 0xe8ddd1, 0x8b5a2b, 0xffffff, 0x2f2118, 0x7d6656, 0xd9cab9, 0x4f8a3c, 0xc98a14, 0xb3392f, 0x2f2118]),
	P(19, 'mint', 'Mint', 0, [0xecfaf5, 0xffffff, 0xd3f2e7, 0x0ca678, 0xffffff, 0x0f2e25, 0x55806f, 0xb8e5d5, 0x0ca678, 0xe0a21b, 0xe03131, 0x0f2e25]),
];

/* widgets with text: its own colour, '' = the theme's (zl_ui_set_text_color; the lit
 * parts of a 7-segment display are its accent) */
const TEXT_COLOR = 'arctext label button checkbox radio badge chip card icon avatar progress_ring spinbox segmented textarea keyboard buttons list dropdown roller accordion tooltip tabview statusbar menu msgbox toast pie table calendar gauge scale clock segment_display compass marquee bignum alert appbar bottomnav settings_row tile shade pin swipe alarms log scope drive'.split(' ');
for (const d of widgets) if (TEXT_COLOR.includes(d.type)) {
	const at = d.props.findIndex((p) => p.key === 'size');
	d.props.splice(at < 0 ? d.props.length : at + 1, 0, { key: 'text_color', label: d.type === 'icon' ? 'Colour' : d.type === 'segment_display' ? 'Digit colour' : 'Text colour', kind: 'color', default: '', optional: true });
}

/* colours of the parts (parts.js), after the other settings */
for (const d of widgets) for (const p of PARTS[d.type] || []) d.props.push({ ...p, kind: 'color', default: '', optional: true, part: true });

/* these follow the theme's size class: on a bigger screen they start bigger */
for (const d of widgets) if (['Readings and notices', 'App shell', 'Machine panels'].includes(d.group) && d.type !== 'scrollbar') d.scales = true;

export function register(api) {
	api.registerToolkit({
		id: 'zerolag-ui',
		name: 'zerolag-ui',
		edition: 'full',
		mono: false,
		groups: ['Hold other widgets', 'Basic', 'Values', 'Text input', 'Lists and choices', 'Pages and navigation', 'Windows and popups', 'Charts and data', 'Gauges and indicators', 'Readings and notices', 'App shell', 'Machine panels'],
		widgets,
		themes,
		defaultTheme: 'dark',
		/* zerolag-ui's theme size classes: small (<= 240), medium (<= 480), big */
		metrics(w, h) {
			const m = Math.min(w, h), k = m <= 240 ? 0 : m <= 480 ? 1 : 2;
			const fs = [[12, 14, 16, 20, 28], [14, 16, 20, 28, 40], [16, 20, 28, 28, 40]][k];
			return { pad: [6, 12, 16][k], gap: [6, 10, 14][k], radius: [6, 10, 14][k], border: k ? 2 : 1,
				font: { small: fs[0], normal: fs[1], large: fs[2], title: fs[3], huge: fs[4] }, scale: [1, 1.4, 2][k] };
		},
	});
}
