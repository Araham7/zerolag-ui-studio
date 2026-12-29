/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The parts of each widget that can have a colour of their own, with the words
 * a person sees. The key is a colour of zl_ui_set_color(): back = the widget's
 * own box, edge = its frame, the rest take the place of that theme colour in
 * this one widget. '' (nothing set) = the theme's. */


/* setting -> name in C */
export const PART_C = { c_back: 'BACK', c_edge: 'EDGE', c_primary: 'PRIMARY', c_on: 'ON_PRIMARY', c_track: 'TRACK', c_knob: 'KNOB', c_surface: 'SURFACE', c_surface2: 'SURFACE2', c_border: 'BORDER', c_muted: 'MUTED', c_success: 'SUCCESS', c_warning: 'WARNING', c_danger: 'DANGER' };
/* the colour a field starts with while nothing is set: this one of the theme, or after
 * an @ in the table below another one or a fixed one */
const PART_THEME = { c_back: 'bg', c_edge: 'border', c_primary: 'primary', c_on: 'on_primary', c_track: 'surface2', c_knob: '#ffffff', c_surface: 'surface', c_surface2: 'surface2', c_border: 'border', c_muted: 'muted', c_success: 'success', c_warning: 'warning', c_danger: 'danger' };

const T = `
container: back Background, edge Frame
groupbox: border Frame, primary Title, back Background
gridbox: back Background, edge Frame
splitview: border Divider, muted Its dots, primary Divider while dragged, back Background, edge Frame
drawer: back@surface Background, muted Grip, edge Frame
popup: back@surface Background, muted Close mark, border Line, edge Frame
carousel: primary Current dot, muted Other dots, back Background, edge Frame
wizard: primary Steps done, border Steps to do, muted Number, back Background, edge Frame
sidetabs: primary Chosen tab, surface Tab bar, muted Other tabs, border Line, back Page, edge Frame
label: back Background, edge Frame
button: back@primary Button, edge Frame
checkbox: primary Box when on, on Check mark, surface Box when off, muted Its frame, back Background, edge Frame
radio: primary Circle when on, on Dot, surface Circle when off, muted Its ring, back Background, edge Frame
switch: primary On, track Off, knob Knob, back Background, edge Frame
led: back Background, edge Frame
divider: back@border Line
badge: back@danger Badge, edge Frame
chip: back@surface2 Chip, primary Chip when on, edge Frame
card: back@surface Card, edge Frame
icon: back Background, edge Frame
avatar: back Circle, edge Frame
line: primary Line, back Background, edge Frame
slider: primary Filled part, track Empty part, knob Knob, back Background, edge Frame
range: primary Filled part, track Empty part, knob Knobs, back Background, edge Frame
bar: primary Filled part, track Empty part, edge Frame
arc: primary Filled part, track Empty part, knob Knob, back Background, edge Frame
knob: primary Filled ring and pointer, track Empty ring, knob Knob, muted Range numbers, back Background, edge Frame
progress_ring: primary Filled part, track Empty part, back Background, edge Frame
spinbox: primary Plus and minus, back@surface Background, edge Frame
rating: knob@#f5b301 Chosen stars, muted Other stars, back Background, edge Frame
segmented: primary Chosen part (dark themes), surface Chosen part (light themes), surface2 Background, muted Other texts
stepper: primary Steps done, on Check marks, track Steps to come, muted Numbers, back Background, edge Frame
colorpicker: knob Knob, back Background, edge Frame
joystick: knob@primary Stick, surface Plate, track Ring, muted Arrows, back Background, edge Frame
spinner: primary Turning part, track Ring, back Background, edge Frame
level: success Normal, warning High, danger Too high, track Off, back Background, edge Frame
textarea: back@surface Background, muted Placeholder, primary Cursor, edge Frame
keyboard: back Background, surface2 Keys (dark themes), surface Keys (light themes), primary Chosen key, muted Small signs, edge Frame
buttons: back Background, surface2 Keys (dark themes), surface Keys (light themes), primary Chosen key, edge Frame
list: back@surface Background, border Lines, primary Icons, edge Frame
dropdown: back@surface Background, muted Arrow, primary Chosen line, edge Frame
roller: back@surface Background, primary Chosen line, muted Other lines, edge Frame
accordion: back@surface Background, border Lines, muted Arrows, edge Frame
tooltip: back Background, edge Frame
tabview: primary Chosen tab, on Its text, surface2 Tab bar, back Page, edge Frame
tileview: back Background, edge Frame
paint: primary Chosen tool, back@surface Background, edge Frame
dots: primary Current dot, muted Other dots, back Background, edge Frame
statusbar: back@surface Background, success Battery, danger Battery when low, edge Frame
menu: surface Page, border Lines, back Background, edge Frame
window: primary Title bar, on Title, back Page, edge Frame
msgbox: surface Box, surface2 Buttons (dark themes), border Lines, muted Message
toast: back Background, edge Frame
chart: primary First line, border Grid, back Background, edge Frame
sparkline: primary Line, back Background, edge Frame
pie: back Background, edge Frame
heatmap: back Background, edge Frame
table: back@surface Background, surface2 Header, muted Header text, border Lines, edge Frame
calendar: back@surface Background, primary Chosen day, on Its number, muted Day names, danger Weekend, edge Frame
gauge: success Normal range, warning High range, danger Danger range, primary Needle, muted Numbers, back Background, edge Frame
scale: muted Numbers and small lines, back Background, edge Frame
clock: surface Face, track Rim, muted Minute marks, danger Second hand, back Background, edge Frame
segment_display: back Background, edge Frame
battery: success Charge, warning Charge under 35 %, danger Charge under 15 %, back Background, edge Frame
signal: back Background, edge Frame
thermometer: danger Hot end, track Tube, muted Numbers, back Background, edge Frame
compass: surface Face, track Rim, muted Marks, danger North, back Background, edge Frame
marquee: back Background, edge Frame
bignum: back Background, edge Frame
scrollbar: muted Handle, track Track, back Background, edge Frame
alert: primary Info, success Success, warning Warning, danger Error, back Background, edge Frame
appbar: back@surface Background, border Line below, edge Frame
bottomnav: back@surface Background, primary Chosen item, muted Other items, danger Badge, border Line above, edge Frame
settings_row: back@surface Background, primary Icon and switch, knob Switch knob, muted Small text, edge Frame
tile: primary Tile when on, surface2 Tile when off
shade: back Background, primary Tiles that are on, surface2 Tiles that are off, surface Messages, muted Small texts
imgbutton: back Background, edge Frame
arctext: back Background, edge Frame
qrcode: back@#ffffff Light, edge Frame
barcode: back@#ffffff Light, edge Frame
pin: back Background, surface Keys, primary Dots, muted Empty dots, edge Frame
swipe: primary Handle, track Track
tank: primary Liquid, surface Empty part, muted Glass and numbers, warning Low limit, danger High limit, back Background, edge Frame
alarms: back@surface Background, primary Info, warning Warning, danger Error, border Lines, muted Time, edge Frame
log: back@surface Background, muted Dim lines, success Ok lines, warning Warnings, danger Errors, edge Frame
scope: back@surface Background, border Grid, primary First trace, warning Second trace, muted Numbers, edge Frame
drive: back@surface Background, primary Buttons and slider, on Text on buttons, track Off parts, knob Knob, warning Warning state, danger Stop and faults, success Running state, muted Small texts, border Lines, edge Frame`;

/* type -> [{ key, label }] */
export const PARTS = Object.fromEntries(T.trim().split('\n').map((l) => { const [type, rest] = l.split(/: (.*)/s); return [type, rest.split(', ').map((x) => { const [a, ...w] = x.split(' '), [k, from] = a.split('@'); return { key: 'c_' + k, label: w.join(' '), from: from || PART_THEME['c_' + k] }; })]; }));
