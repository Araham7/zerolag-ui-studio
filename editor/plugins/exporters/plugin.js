/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Built-in exporter plugins. Each takes the IR and the three UI files from
 * the toolkit's emitter (ui_gen.c, ui_gen.h, ui_user.c) and wraps them into a
 * project for one build system: the main program, build files, a README and
 * THIRD_PARTY_NOTICES. Every project here is built by CI with the real
 * compiler (see docs/export.md). The board-side code (pins, display bus) is a
 * start: change the pins to your wiring. */

/* zerolag-ui version the exports are written and tested against (= the
 * submodule third_party/zerolag-ui; tests/api.test.mjs checks they match) */
export const ZEROLAG_UI_REF = 'e43dee15dc606f038d663bbeab0b67c1507e9051';
const ZL_GIT = 'https://github.com/Araham7/zerolag-ui.git';
const ZL_ZIP = `https://github.com/Araham7/zerolag-ui/archive/${ZEROLAG_UI_REF}.zip`;

const slug = (s) => String(s || 'my_ui').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'my_ui';
const sketchName = (ir) => { let n = slug(ir.name); if (/^[0-9]/.test(n)) n = 'ui_' + n; return n.slice(0, 60); };

/* the design's own fonts and icons, with the license noted when they were added */
function own(ir) {
	const A = ir.design.assets || {};
	if (ir.edition !== 'full') {
		const used = new Set(ir.design.screens.flatMap((s) => s.widgets.flatMap((w) => Object.values(w.props || {}).flatMap((v) => String(v).split('\n')))));
		return (A.icons || []).filter((x) => used.has(x.id)).map((x) => `- **Icon ${x.name}** (${x.id}, as a picture in ui_gen.c): ${x.license}`);
	}
	const f = (A.fonts || []).filter((x) => ir.fonts.fonts.includes(x.id)), i = ir.fonts.icons.length ? A.icons : [];
	return [...f.map((x) => `- **Font ${x.name}** (as pictures in ui_gen.c): ${x.license}`), ...i.map((x) => `- **Icon ${x.name}** (:${x.id}:, as a picture in ui_gen.c): ${x.license}`)];
}

function notices(ir) {
	return ['# Third-party notices', '',
		`This project was made with zerolag-ui Studio from the design "${ir.name}".`, '',
		'The UI code that Studio generated from your design (ui_gen.c, ui_gen.h, ui_user.c and the',
		'project files) is yours. zerolag-ui Studio puts no license condition on it.', '',
		'The project uses these libraries, under their own licenses:', '',
		...ir.credits.map((c) => `- **${c.name} ${c.version || ''}**: ${c.credit}. License: ${c.license}. ${c.homepage || ''}`),
		`- **zerolag-ui** (the C library this code calls), by Araham Abeddin: ${ZL_GIT} (tested with commit ${ZEROLAG_UI_REF.slice(0, 7)}). License: Apache License 2.0. If you pass the project or a product with it on, keep zerolag-ui's LICENSE and NOTICE (credit to Araham Abeddin) with it.`,
		...(ir.edition === 'full' ? ['- **Fonts in zerolag-ui**: DejaVu Sans (Bitstream Vera license)' + (ir.fonts.scripts.length ? ' and Noto fonts by Google / Noto Sans CJK by Adobe and Google (SIL Open Font License 1.1)' : '') + '. Texts: `src/fonts/LICENSE-*.txt` in zerolag-ui.'] : []),
		...own(ir),
		''].join('\n');
}

const userNote = '`ui_user.c` is yours: Studio writes it only on the first export. When you export again, take only `ui_gen.c` and `ui_gen.h` (the **Update** download, or **Export to folder**, which never writes over `ui_user.c`).';

function readme(ir, title, steps, extra = []) {
	const e = ir.estimate || {};
	return [`# ${ir.name}: ${title}`, '',
		`Made with [zerolag-ui Studio](https://github.com/Araham7/zerolag-ui-studio). Board: ${ir.board.name || ir.board.id}, screen ${ir.display.w} x ${ir.display.h}, theme ${ir.theme.name}.`, '',
		'## Files', '',
		'| File | What it is |', '|---|---|',
		'| `ui_gen.c`, `ui_gen.h` | your screens and widgets as C code. Written new on every export: do not edit. |',
		'| `ui_user.c` | **your** code: what happens when a button is pressed, a slider moves, a screen opens. Never written over. |',
		...extra.map(([f, w]) => `| \`${f}\` | ${w} |`),
		'| `design.json` | the Studio design (open it in Studio to change the UI) |',
		'| `THIRD_PARTY_NOTICES.md` | the libraries this project uses and their licenses |', '',
		'## Build', '', ...steps, '',
		'## Your code', '',
		'- Each widget has a handle `ui_<name>` (full edition: `zl_ui_obj *`, NULL while its screen is not shown; lite: a `zll_obj`).',
		'- Value widgets have a variable that follows them, for example `ui_val_<name>` (full) or `ui_<name>.val` (lite).',
		'- Write `ui_on_<name>()` in `ui_user.c` to react to a widget. A widget you add later works without it.',
		'- Change screen with `ui_show_<screen>()`.', '',
		userNote, '',
		e.flash ? `Studio's estimate for this design: about ${Math.round(e.flash / 1024)} KB flash and ${Math.round(e.ram / 1024 * 10) / 10} KB RAM on ${e.arch} (measured per widget with the real compiler; your board code adds to it).` : '',
		''].join('\n');
}

const base = (ir, ui, dir = '') => ({
	...Object.fromEntries(Object.entries(ui).map(([k, v]) => [dir + k, v])),
	'design.json': JSON.stringify(ir.design, null, 2) + '\n', 'THIRD_PARTY_NOTICES.md': notices(ir),
});

/* several displays (ui_displays.h): the C files of all of them, and the set-up of number k */
const cFiles = (ui) => Object.keys(ui).filter((f) => /\.(c|cpp)$/.test(f));
const cxx = (ui) => (Object.keys(ui).some((f) => f.endsWith('.cpp')) ? ' CXX' : '');
const all = (ir) => [ir, ...(ir.displays || [])];
const PFX = (k) => (k < 2 ? 'UI' : 'UI' + k);
const moreFiles = (ir) => [...Object.keys(ir.design.code?.files || {}).filter((f) => f !== 'ui_user.c').map((f) => [f, 'your file, written in Studio']), ...(ir.displays ? [['ui2_gen.c, ui2_user.c...', 'the same for display 2 (3): names start with `ui2_`'], ['ui_displays.c, ui_displays.h', 'switches zerolag-ui between the displays']] : [])];
/* names of display k in a piece of code: lcd -> lcd2, PIN_LCD_CS -> PIN_LCD2_CS */
const ofDisplay = (code, k) => (k < 2 ? code : code.map((l) => l.replace(/\b(lcd_cmd|lcd_pixels|lcd_dev|touch_dev|touch_xfer|lcd|touch|disp|lines|was)\b(?!\.(?:h|c)\b)/g, (m, n, at) => (l[at - 1] === '.' ? m : m + k)).replace(/PIN_(LCD|TOUCH)_/g, `PIN_$1${k}_`).replace(/\bUI_/g, `UI${k}_`)));
const PINS2 = [[27, 26, 25, 33], [16, 17, 32, 14]], PINS2_S3 = [[4, 5, 6, 15], [16, 17, 18, 21]], PINS2_RP = [[13, 14, 15, 12], [9, 10, 11, 8]];
function pinsOf(ir, k) {
	const p = panel(all(ir)[k - 1]);
	if (k < 2) return p;
	const id = ir.board.id || '', q = (id.startsWith('rp2040') ? PINS2_RP : id.startsWith('esp32s3') ? PINS2_S3 : PINS2)[k - 2];
	return { ...p, pins: { ...panel(ir).pins, LCD_CS: q[0], LCD_DC: q[1], LCD_RST: q[2], TOUCH_CS: q[3] } };
}

/* display driver settings for a board (zerolag-ui's own drivers) */
function panel(ir) {
	const id = ir.board.id || '';
	if (id.startsWith('rp2040')) return { type: 'ZL_UI_LCD_ST7789', invert: 1, bgr: 0, pins: { MOSI: 19, MISO: 16, SCK: 18, LCD_CS: 17, LCD_DC: 20, LCD_RST: 21, TOUCH_CS: 22 } };
	if (id.includes('gc9a01')) return { type: 'ZL_UI_LCD_GC9A01', invert: 1, bgr: 1, note: 'GC9A01 IPS panels want invert = 1. Picture mirrored? set lcd.mirror = 1. Dark or pale? put your module maker\'s init table in lcd.init_seq.', pins: { MOSI: 23, MISO: 19, SCK: 18, LCD_CS: 5, LCD_DC: 2, LCD_RST: 4, TOUCH_CS: 15 } };
	if (id.startsWith('esp32s3')) return { type: 'ZL_UI_LCD_ST7796', invert: 0, bgr: 1, note: 'Most ST7796S modules are not inverted; an IPS one may need lcd.invert = 1.', pins: { MOSI: 11, MISO: 13, SCK: 12, LCD_CS: 10, LCD_DC: 9, LCD_RST: 8, TOUCH_CS: 7 } };
	return { type: 'ZL_UI_LCD_ILI9341', invert: 0, bgr: 1, pins: { MOSI: 23, MISO: 19, SCK: 18, LCD_CS: 5, LCD_DC: 2, LCD_RST: 4, TOUCH_CS: 15 } };
}

/* ------------------------------------------------------------ plain C */
const plainC = {
	id: 'plain-c', name: 'Plain C (any board)', editions: ['full', 'lite'],
	description: 'The three UI files and a short example main. Add them to your own project.',
	project(ir, ui) {
		const full = ir.edition === 'full';
		const main = ir.displays ? [
			'/* main_example.c: how to start your UI on ' + all(ir).length + ' displays. Put the display part of your board here. */',
			'#include "ui_displays.h"', '',
			...all(ir).flatMap((q, i) => [`static uint16_t lines${i + 1}[${PFX(i + 1)}_SCREEN_W * 20];   /* 20 lines of RGB565 */`,
				`static void flush${i + 1}(zl_ui_display *d, const zl_ui_area *a, const void *px) { (void)d; (void)a; (void)px; }   /* send area a to display ${i + 1} */`]), '',
			`static zl_ui_display disp[UI_DISPLAYS];`, '', 'int main(void)', '{',
			...all(ir).map((q, i) => { const u = PFX(i + 1); return `\tdisp[${i}].w = ${u}_SCREEN_W; disp[${i}].h = ${u}_SCREEN_H; disp[${i}].fmt = ${u}_SCREEN_FMT; disp[${i}].buf = lines${i + 1}; disp[${i}].buf_px = ${u}_SCREEN_W * 20; disp[${i}].flush = flush${i + 1}; disp[${i}].visible = ${u}_VISIBLE_ROWS;`; }),
			`\tzl_ui_display *const list[UI_DISPLAYS] = { ${all(ir).map((q, i) => `&disp[${i}]`).join(', ')} };`, '\tif (!ui_displays_start(list)) return 1;', '\tfor (;;) {',
			'\t\t/* ui_display_pointer(1, x, y, down) when the touch screen of display 1 reports, (2, ...) for display 2 */', '\t\tui_displays_tick(0 /* your millisecond clock */);', '\t}', '}', ''].join('\n') : full ? [
			'/* main_example.c: how to start your UI. Put the display part of your board here. */',
			'#include "ui_gen.h"', '',
			'static uint8_t pool[UI_POOL_SIZE];', 'static uint16_t lines[UI_SCREEN_W * 20];   /* 20 lines of RGB565 */', 'static zl_ui_display disp;', '',
			'static void flush(zl_ui_display *d, const zl_ui_area *a, const void *px)', '{',
			'\t(void)d; (void)a; (void)px;   /* send the pixels of area a to your screen */', '}', '',
			'int main(void)', '{', '\tdisp.w = UI_SCREEN_W; disp.h = UI_SCREEN_H; disp.fmt = UI_SCREEN_FMT;',
			'\tdisp.buf = lines; disp.buf_px = UI_SCREEN_W * 20; disp.flush = flush;',
			'\tdisp.visible = UI_VISIBLE_ROWS;   /* round or shaped glass: draw only what it shows */',
			'\tzl_ui_init(&disp, pool, sizeof pool);', '\tui_init();', '\tfor (;;) {',
			'\t\t/* zl_ui_pointer(x, y, down) when the touch screen reports */',
			'\t\tzl_ui_tick(0 /* your millisecond clock */);', '\t}', '}', ''].join('\n') : [
			'/* main_example.c: how to start your lite UI. Put the OLED part of your board here. */',
			'#include "ui_gen.h"', '',
			'static void send(zll_display *d, uint8_t page, uint8_t x0, uint8_t x1, const uint8_t *px)', '{',
			'\t(void)d; (void)page; (void)x0; (void)x1; (void)px;   /* send one 8-row page to the OLED */', '}', '',
			'int main(void)', '{', '\tstatic zll_display disp;', '\tdisp.w = UI_SCREEN_W; disp.h = UI_SCREEN_H; disp.send = send;', '\tzll_init(&disp);', '\tui_init();',
			'\tfor (;;) {', '\t\t/* zll_key(ZLL_KEY_UP ... ZLL_KEY_BACK) when a button is pressed */', '\t\tzll_tick(0 /* your millisecond clock */);', '\t}', '}', ''].join('\n');
		return { files: { ...base(ir, ui), 'main_example.c': main,
			'README.md': readme(ir, 'plain C', ['Add ' + cFiles(ui).map((f) => '`' + f + '`').join(', ') + ' to your build, with zerolag-ui' + (full ? ' (`src/`, `src/fonts/`)' : ' lite (`lite/src/`)') + ` from ${ZL_GIT} (commit ${ZEROLAG_UI_REF.slice(0, 7)}) on the include path. Start it like \`main_example.c\` shows.`], [...moreFiles(ir), ['main_example.c', 'how to start the UI on your board']]) }, main: 'main_example.c' };
	},
};

/* ------------------------------------------------------------ Arduino (32-bit) */
const arduino = {
	id: 'arduino', name: 'Arduino sketch (ESP32, RP2040, 32-bit boards)', editions: ['full'],
	description: 'A sketch folder with zerolag-ui\'s own display drivers (ILI9341, ST7789, ST7796S, GC9A01) and XPT2046 touch on the SPI library.',
	project(ir, ui) {
		const n = sketchName(ir), d = n + '/', pn = panel(ir), touch = ir.board.touch !== false;
		const many = !!ir.displays, each = (f) => all(ir).flatMap((q, i) => { const pn = pinsOf(ir, i + 1); return ofDisplay(f(i + 1, { pn, pins: pn.pins, touch: q.board.touch !== false }).filter((l) => l !== null), i + 1); });
		const ino = [`/* ${n}.ino: "${ir.name}" made with zerolag-ui Studio.`,
			` * Board: ${ir.board.name || ir.board.id}. Display: ${pn.type.replace('ZL_UI_LCD_', '')} on SPI${touch ? ', touch: XPT2046 on the same bus' : ''}.`,
			' * Change the pins below to your wiring. Your UI code goes in ui_user.c. */',
			pn.note ? '/* ' + pn.note + ' */' : null,
			'#include <SPI.h>', '#include <zerolag_ui.h>', many ? '#include "ui_displays.h"' : '#include "ui_gen.h"', '',
			...each((k, { pins: P, touch }) => [`#define PIN_LCD_CS   ${P.LCD_CS}`, `#define PIN_LCD_DC   ${P.LCD_DC}`, `#define PIN_LCD_RST  ${P.LCD_RST}`, touch ? `#define PIN_TOUCH_CS ${P.TOUCH_CS}` : null, '',
			'static uint16_t lines[UI_SCREEN_W * 16];', many ? null : 'static uint8_t pool[UI_POOL_SIZE];', 'static zl_ui_display disp;', 'static zl_ui_lcd lcd;', touch ? 'static zl_ui_xpt2046 touch;' : null, '',
			'static void lcd_cmd(void *u, uint8_t c, const uint8_t *d, size_t n)', '{', '\t(void)u;',
			'\tSPI.beginTransaction(SPISettings(40000000, MSBFIRST, SPI_MODE0));', '\tdigitalWrite(PIN_LCD_CS, LOW);',
			'\tdigitalWrite(PIN_LCD_DC, LOW); SPI.transfer(c);', '\tdigitalWrite(PIN_LCD_DC, HIGH);', '\tfor (size_t i = 0; i < n; i++) SPI.transfer(d[i]);',
			'\tdigitalWrite(PIN_LCD_CS, HIGH);', '\tSPI.endTransaction();', '}',
			'static void lcd_pixels(void *u, const void *px, size_t bytes)', '{', '\t(void)u;',
			'\tSPI.beginTransaction(SPISettings(40000000, MSBFIRST, SPI_MODE0));', '\tdigitalWrite(PIN_LCD_CS, LOW);', '\tdigitalWrite(PIN_LCD_DC, HIGH);',
			'\tconst uint8_t *p = (const uint8_t *)px;', '\tfor (size_t i = 0; i < bytes; i++) SPI.transfer(p[i]);',
			'\tdigitalWrite(PIN_LCD_CS, HIGH);', '\tSPI.endTransaction();', '}',
			...(touch ? ['static uint16_t touch_xfer(void *u, uint8_t ctrl)', '{', '\t(void)u;', '\tSPI.beginTransaction(SPISettings(2000000, MSBFIRST, SPI_MODE0));',
				'\tdigitalWrite(PIN_TOUCH_CS, LOW);', '\tSPI.transfer(ctrl);', '\tuint16_t v = (uint16_t)(SPI.transfer(0) << 8);', '\tv |= SPI.transfer(0);',
				'\tdigitalWrite(PIN_TOUCH_CS, HIGH);', '\tSPI.endTransaction();', '\treturn v >> 3;', '}'] : []), '']),
			'static void wait_ms(uint32_t ms) { delay(ms); }', '',
			'void setup()', '{', ...(many ? each((k) => ['\tpinMode(PIN_LCD_CS, OUTPUT); digitalWrite(PIN_LCD_CS, HIGH);   /* all displays off the bus first */']) : []),
			...each((k, { pn, touch }) => [
			'\tpinMode(PIN_LCD_CS, OUTPUT); pinMode(PIN_LCD_DC, OUTPUT); pinMode(PIN_LCD_RST, OUTPUT);', touch ? '\tpinMode(PIN_TOUCH_CS, OUTPUT); digitalWrite(PIN_TOUCH_CS, HIGH);' : null,
			'\tdigitalWrite(PIN_LCD_CS, HIGH);', '\tdigitalWrite(PIN_LCD_RST, LOW); delay(10); digitalWrite(PIN_LCD_RST, HIGH); delay(120);', k < 2 ? '\tSPI.begin();' : null, '',
			'\tlcd.bus.cmd = lcd_cmd; lcd.bus.pixels = lcd_pixels; lcd.bus.delay_ms = wait_ms;',
			`\tlcd.type = ${pn.type}; lcd.bgr = ${pn.bgr}; lcd.invert = ${pn.invert}; lcd.w = UI_SCREEN_W; lcd.h = UI_SCREEN_H;`, '\tzl_ui_lcd_init(&lcd);',
			...(touch ? ['\ttouch.xfer = touch_xfer; touch.z_min = 300;', '\ttouch.cal.raw_x0 = 200; touch.cal.raw_x1 = 3900;   /* measure yours at the corners */',
				'\ttouch.cal.raw_y0 = 240; touch.cal.raw_y1 = 3800;', '\ttouch.cal.w = UI_SCREEN_W; touch.cal.h = UI_SCREEN_H;'] : []), '',
			'\tdisp.w = UI_SCREEN_W; disp.h = UI_SCREEN_H; disp.fmt = ZL_UI_FMT_RGB565_SWAP;', '\tdisp.buf = lines; disp.buf_px = UI_SCREEN_W * 16;',
			'\tdisp.flush = zl_ui_lcd_flush; disp.user = &lcd;', '\tdisp.visible = UI_VISIBLE_ROWS;   /* round or shaped glass: draw only what it shows */', '']),
			...(many ? [`\tzl_ui_display *const list[UI_DISPLAYS] = { ${all(ir).map((q, i) => '&disp' + (i ? i + 1 : '')).join(', ')} };`, '\tif (!ui_displays_start(list)) Serial.println("not enough memory");'] : ['\tzl_ui_init(&disp, pool, sizeof pool);', '\tui_init();']), '}', '',
			'void loop()', '{',
			...each((k, { touch }) => (touch ? [many ? '\t{' : null, '\tstatic bool was;', '\tzl_coord x, y;', '\tbool down = zl_ui_xpt2046_read(&touch, &x, &y);', `\tif (down || was) ${many ? `ui_display_pointer(${k}, ` : 'zl_ui_pointer('}x, y, down);`, '\twas = down;', many ? '\t}' : null] : [])),
			many ? '\tui_displays_tick(millis());' : '\tzl_ui_tick(millis());', '\tdelay(5);', '}', ''].filter((l) => l !== null).join('\n');
		return { files: { ...base(ir, ui, d), [d + n + '.ino']: ino,
			'README.md': readme(ir, 'Arduino sketch', [
				`1. Install the zerolag-ui library: download ${ZL_ZIP} and in the Arduino IDE use **Sketch > Include library > Add .ZIP Library**.`,
				`2. Open \`${n}/${n}.ino\`, pick your board, change the pins at the top to your wiring, and upload.`,
				...((ir.estimate?.flash || 0) > 700000 ? ['', 'This design has big language fonts. If the sketch does not fit, pick **Tools > Partition Scheme > Huge APP (3MB No OTA)** on an ESP32, or turn on **One size only** in Studio (Properties > Fonts, languages, icons).'] : []), '',
				'With arduino-cli:', '', '```sh', 'arduino-cli config set library.enable_unsafe_install true',
				`arduino-cli lib install --git-url ${ZL_GIT}#${ZEROLAG_UI_REF}`, `arduino-cli compile --fqbn esp32:esp32:esp32 ${n}`, '```'],
			[...moreFiles(ir), [`${n}/${n}.ino`, 'the sketch: display, touch, and the loop']]) }, main: d + n + '.ino' };
	},
};

/* ------------------------------------------------------------ Arduino lite */
const arduinoLite = {
	id: 'arduino-lite', name: 'Arduino sketch (Uno, Nano, Mega + OLED)', editions: ['lite'],
	description: 'A sketch for an SSD1306 or SH1106 I2C OLED and six buttons, with zerolag-ui lite.',
	project(ir, ui) {
		const n = sketchName(ir), d = n + '/', sh = /sh1106/.test(ir.board.id || '');
		const ino = [`/* ${n}.ino: "${ir.name}" made with zerolag-ui Studio, for zerolag-ui lite.`,
			` * Board: ${ir.board.name || ir.board.id}. OLED: ${sh ? 'SH1106' : 'SSD1306'} ${ir.display.w}x${ir.display.h} on I2C (address 0x3C; Uno / Nano: SDA A4, SCL A5).`,
			' * Buttons to GND: D2 up, D3 down, D4 left, D5 right, D6 ok, D7 back. Your UI code goes in ui_user.c. */',
			'#include <Wire.h>', '#include <zl_lite.h>', '#include "ui_gen.h"', '',
			'static zll_oled oled;', 'static const uint8_t pins[6] = { 2, 3, 4, 5, 6, 7 };',
			'static const uint8_t keys[6] = { ZLL_KEY_UP, ZLL_KEY_DOWN, ZLL_KEY_LEFT, ZLL_KEY_RIGHT, ZLL_KEY_OK, ZLL_KEY_BACK };', '',
			'static void oled_write(void *u, uint8_t ctrl, const uint8_t *d, uint8_t n)', '{', '\t(void)u;',
			'\tWire.beginTransmission(0x3C);', '\tWire.write(ctrl);', '\tWire.write(d, n);', '\tWire.endTransmission();', '}', '',
			'void setup()', '{', '\tfor (uint8_t i = 0; i < 6; i++) pinMode(pins[i], INPUT_PULLUP);', '\tWire.begin();', '\tWire.setClock(400000);',
			`\toled.write = oled_write; oled.chunk = 30;${sh ? ' oled.sh1106 = 1;' : ''}`, '\tzll_oled_init(&oled, UI_SCREEN_W, UI_SCREEN_H);', '\tzll_init(&oled.disp);', '\tui_init();', '}', '',
			'void loop()', '{', '\tstatic uint8_t last = 0x3F;', '\tuint8_t now = 0;',
			'\tfor (uint8_t i = 0; i < 6; i++) if (digitalRead(pins[i])) now |= (uint8_t)(1 << i);',
			'\tuint8_t pressed = (uint8_t)(last & ~now);', '\tlast = now;', '\tfor (uint8_t i = 0; i < 6; i++) if (pressed & (1 << i)) zll_key(keys[i]);',
			'\tzll_tick(millis());', '\tdelay(10);', '}', ''].join('\n');
		const fqbn = /mega/.test(ir.board.id || '') ? 'arduino:avr:mega' : /nano/.test(ir.board.id || '') ? 'arduino:avr:nano' : 'arduino:avr:uno';
		return { files: { ...base(ir, ui, d), [d + n + '.ino']: ino,
			'README.md': readme(ir, 'Arduino sketch (zerolag-ui lite)', [
				`1. Install zerolag-ui lite: download ${ZL_ZIP}, unzip it, and copy its \`lite\` folder into your Arduino \`libraries\` folder as \`zerolag-ui-lite\`.`,
				`2. Open \`${n}/${n}.ino\`, pick your board and upload.`, '', 'With arduino-cli:', '', '```sh', `arduino-cli compile --fqbn ${fqbn} ${n}`, '```'],
			[[`${n}/${n}.ino`, 'the sketch: OLED on I2C, six buttons, the loop']]) }, main: d + n + '.ino' };
	},
};

/* ------------------------------------------------------------ ESP-IDF */
const espIdf = {
	id: 'esp-idf', name: 'ESP-IDF project (ESP32, ESP32-S3)', editions: ['full'],
	description: 'An ESP-IDF 5.x project with zerolag-ui as a component, its own display driver for the board (ILI9341, ST7796S, GC9A01...) + XPT2046 on SPI.',
	project(ir, ui) {
		const n = sketchName(ir).toLowerCase(), pn = panel(ir), touch = ir.board.touch !== false;
		const many = !!ir.displays, each = (f) => all(ir).flatMap((q, i) => { const p = pinsOf(ir, i + 1); return ofDisplay(f(i + 1, { pn: p, pins: p.pins, touch: q.board.touch !== false }).filter((l) => l !== null), i + 1); });
		const target = (ir.board.id || '').startsWith('esp32s3') ? 'esp32s3' : 'esp32';
		const main = [`/* main.c: "${ir.name}" made with zerolag-ui Studio, for ESP-IDF 5.x.`,
			` * Display: ${pn.type.replace('ZL_UI_LCD_', '')} on SPI2${touch ? ', touch: XPT2046 on the same bus' : ''}. Change the pins to your wiring. */`,
			pn.note ? '/* ' + pn.note + ' */' : null,
			'#include "driver/gpio.h"', '#include "driver/spi_master.h"', '#include "esp_heap_caps.h"', '#include "esp_timer.h"',
			'#include "freertos/FreeRTOS.h"', '#include "freertos/task.h"', '#include <stdlib.h>', '#include "zerolag_ui.h"', many ? '#include "ui_displays.h"' : '#include "ui_gen.h"', '',
			...each((k, { pins: P, touch }) => Object.entries(P).filter(([x]) => (touch || x !== 'TOUCH_CS') && (k < 2 || /_/.test(x))).map(([x, v]) => `#define PIN_${x} ${v}`)), '#define ROWS 24', '',
			...each((k, { touch }) => ['static spi_device_handle_t lcd_dev' + (touch ? ', touch_dev;' : ';'), 'static zl_ui_lcd lcd;', touch ? 'static zl_ui_xpt2046 touch;' : null,
			'static zl_ui_display disp;', many ? null : 'static uint8_t pool[UI_POOL_SIZE];', '']),
			'static void spi_send(spi_device_handle_t dev, const void *data, size_t n)', '{', '\tconst uint8_t *p = data;', '\twhile (n) {', '\t\tsize_t k = n > 4092 ? 4092 : n;',
			'\t\tspi_transaction_t t = { .length = k * 8, .tx_buffer = p };', '\t\tspi_device_polling_transmit(dev, &t);', '\t\tp += k; n -= k;', '\t}', '}',
			...each((k, { touch }) => [
			'static void lcd_cmd(void *u, uint8_t c, const uint8_t *d, size_t n)', '{', '\t(void)u;',
			'\tgpio_set_level(PIN_LCD_DC, 0); spi_send(lcd_dev, &c, 1);', '\tgpio_set_level(PIN_LCD_DC, 1); if (n) spi_send(lcd_dev, d, n);', '}',
			'static void lcd_pixels(void *u, const void *px, size_t bytes) { (void)u; gpio_set_level(PIN_LCD_DC, 1); spi_send(lcd_dev, px, bytes); }',
			...(touch ? ['static uint16_t touch_xfer(void *u, uint8_t ctrl)', '{', '\t(void)u;', '\tuint8_t tx[3] = { ctrl, 0, 0 }, rx[3] = { 0 };',
				'\tspi_transaction_t t = { .length = 24, .tx_buffer = tx, .rx_buffer = rx };', '\tspi_device_polling_transmit(touch_dev, &t);',
				'\treturn (uint16_t)(((rx[1] << 8) | rx[2]) >> 3);', '}'] : []), '']),
			'static void wait_ms(uint32_t ms) { vTaskDelay(pdMS_TO_TICKS(ms) ? pdMS_TO_TICKS(ms) : 1); }', '',
			'void app_main(void)', '{', ...each(() => ['\tgpio_set_direction(PIN_LCD_DC, GPIO_MODE_OUTPUT);', '\tgpio_set_direction(PIN_LCD_RST, GPIO_MODE_OUTPUT);',
			'\tgpio_set_level(PIN_LCD_RST, 0); vTaskDelay(pdMS_TO_TICKS(10));', '\tgpio_set_level(PIN_LCD_RST, 1); vTaskDelay(pdMS_TO_TICKS(120));', '']),
			'\tspi_bus_config_t bus = { .mosi_io_num = PIN_MOSI, .miso_io_num = PIN_MISO, .sclk_io_num = PIN_SCK,',
			'\t                         .quadwp_io_num = -1, .quadhd_io_num = -1, .max_transfer_sz = 4096 };',
			'\tESP_ERROR_CHECK(spi_bus_initialize(SPI2_HOST, &bus, SPI_DMA_CH_AUTO));',
			...each((k, { pn, touch }) => [many ? '\t{' : null,
			'\tspi_device_interface_config_t lcfg = { .clock_speed_hz = 40 * 1000 * 1000, .mode = 0, .spics_io_num = PIN_LCD_CS, .queue_size = 4 };',
			'\tESP_ERROR_CHECK(spi_bus_add_device(SPI2_HOST, &lcfg, &lcd_dev));',
			...(touch ? ['\tspi_device_interface_config_t tcfg = { .clock_speed_hz = 2 * 1000 * 1000, .mode = 0, .spics_io_num = PIN_TOUCH_CS, .queue_size = 1 };',
				'\tESP_ERROR_CHECK(spi_bus_add_device(SPI2_HOST, &tcfg, &touch_dev));'] : []), '',
			`\tlcd = (zl_ui_lcd){ .bus = { lcd_cmd, lcd_pixels, wait_ms, NULL }, .type = ${pn.type}, .bgr = ${pn.bgr}, .invert = ${pn.invert}, .w = UI_SCREEN_W, .h = UI_SCREEN_H };`,
			'\tzl_ui_lcd_init(&lcd);',
			touch ? '\ttouch = (zl_ui_xpt2046){ .xfer = touch_xfer, .z_min = 300, .cal = { .raw_x0 = 200, .raw_x1 = 3900, .raw_y0 = 240, .raw_y1 = 3800, .w = UI_SCREEN_W, .h = UI_SCREEN_H } };' : null, '',
			'\tdisp = (zl_ui_display){ .w = UI_SCREEN_W, .h = UI_SCREEN_H, .fmt = ZL_UI_FMT_RGB565_SWAP,',
			'\t                        .buf = heap_caps_malloc(UI_SCREEN_W * ROWS * 2, MALLOC_CAP_DMA), .buf_px = UI_SCREEN_W * ROWS,',
			'\t                        .flush = zl_ui_lcd_flush, .user = &lcd, .visible = UI_VISIBLE_ROWS };', many ? '\t}' : null, '']),
			...(many ? [`\tzl_ui_display *const list[UI_DISPLAYS] = { ${all(ir).map((q, i) => '&disp' + (i ? i + 1 : '')).join(', ')} };`, '\tif (!ui_displays_start(list)) abort();   /* not enough memory */', ''] : ['\tzl_ui_init(&disp, pool, sizeof pool);', '\tui_init();', '']),
			...each((k, { touch }) => [touch ? '\tbool was = false;' : null]), '\tfor (;;) {',
			...each((k, { touch }) => (touch ? [many ? '\t\t{' : null, '\t\tzl_coord x, y;', '\t\tbool down = zl_ui_xpt2046_read(&touch, &x, &y);', `\t\tif (down || was) ${many ? `ui_display_pointer(${k}, ` : 'zl_ui_pointer('}x, y, down);`, '\t\twas = down;', many ? '\t\t}' : null] : [])),
			`\t\t${many ? 'ui_displays_tick' : 'zl_ui_tick'}((uint32_t)(esp_timer_get_time() / 1000));`, '\t\tvTaskDelay(pdMS_TO_TICKS(5));', '\t}', '}', ''].filter((l) => l !== null).join('\n');
		const files = {
			...base(ir, ui, 'main/'),
			'main/main.c': main,
			'main/CMakeLists.txt': 'idf_component_register(SRCS "main.c" ' + cFiles(ui).map((f) => `"${f}"`).join(' ') + ' INCLUDE_DIRS "." REQUIRES zerolag-ui driver esp_timer)\n',
			'CMakeLists.txt': ['# ESP-IDF project made with zerolag-ui Studio.', 'cmake_minimum_required(VERSION 3.16)',
				'if(NOT EXISTS ${CMAKE_CURRENT_LIST_DIR}/components/zerolag-ui/CMakeLists.txt)',
				`  message(FATAL_ERROR "zerolag-ui is missing: git clone ${ZL_GIT} components/zerolag-ui (see README.md)")`, 'endif()',
				'include($ENV{IDF_PATH}/tools/cmake/project.cmake)', `project(${n})`, ''].join('\n'),
			'sdkconfig.defaults': `CONFIG_IDF_TARGET="${target}"\nCONFIG_ESPTOOLPY_FLASHSIZE_4MB=y\nCONFIG_PARTITION_TABLE_SINGLE_APP_LARGE=y\n`,
			'.gitignore': 'build/\nsdkconfig\nsdkconfig.old\nmanaged_components/\n',
		};
		files['README.md'] = readme(ir, 'ESP-IDF project', ['Needs ESP-IDF 5.x.', '', '```sh',
			`git clone ${ZL_GIT} components/zerolag-ui`, `git -C components/zerolag-ui checkout ${ZEROLAG_UI_REF}`,
			`idf.py set-target ${target}`, 'idf.py build flash monitor', '```', '', 'Change the pins at the top of `main/main.c` to your wiring.'],
		[...moreFiles(ir), ['main/main.c', 'display, touch and the loop'], ['CMakeLists.txt', 'the project; zerolag-ui goes in components/zerolag-ui']]).replace(/`ui_gen\.c`, `ui_gen\.h`/, '`main/ui_gen.c`, `main/ui_gen.h`').replace('| `ui_user.c` |', '| `main/ui_user.c` |');
		return { files, main: 'main/main.c' };
	},
};

/* ------------------------------------------------------------ STM32 */
const stm32 = {
	id: 'stm32', name: 'STM32 project (CMake, arm-none-eabi)', editions: ['full'],
	description: 'A CMake project for STM32F429 (Cortex-M4F): startup, linker script, an LTDC framebuffer display port. For CubeIDE, copy the ui folder into your project.',
	project(ir, ui) {
		const many = !!ir.displays, n = sketchName(ir).toLowerCase(), fb = ir.display.color === 'xrgb8888' ? 'uint32_t' : 'uint16_t';
		const port = ['/* ui_port_stm32.c: zerolag-ui on an STM32 LCD-TFT controller (LTDC) framebuffer.',
			' * Your board code (CubeMX: clocks, SDRAM, LTDC) sets the framebuffer address; this file',
			' * copies what zerolag-ui draws into it and counts milliseconds with SysTick. */',
			many ? '#include "ui_displays.h"' : '#include "ui_gen.h"', '#include <stdint.h>', '',
			`${fb} *ui_framebuffer = (${fb} *)0xD0000000;   /* STM32F429 Discovery: SDRAM bank 2 (set it from your LTDC layer) */`,
			'volatile uint32_t ui_ms;', ...(many ? [] : ['static uint8_t pool[UI_POOL_SIZE];']), `static ${fb} lines[UI_SCREEN_W * 20];`, 'static zl_ui_display disp;', '',
			'static void flush(zl_ui_display *d, const zl_ui_area *a, const void *px)', '{', `\tconst ${fb} *p = px;`, '\tint w = a->x1 - a->x0;',
			'\tfor (int y = a->y0; y < a->y1; y++)', '\t\tfor (int x = 0; x < w; x++) ui_framebuffer[y * d->w + a->x0 + x] = *p++;', '}', '',
			...(many ? ir.displays.flatMap((q, i) => [`/* display ${i + 2}: not on the LTDC. Write this in your own file: send area a to it (SPI, zl_ui_lcd_flush...). */`, `__attribute__((weak)) void ui${i + 2}_flush(zl_ui_display *d, const zl_ui_area *a, const void *px) { (void)d; (void)a; (void)px; }`, '']) : []),
			'void ui_port_start(void)', '{', '\tdisp.w = UI_SCREEN_W; disp.h = UI_SCREEN_H; disp.fmt = UI_SCREEN_FMT;',
			'\tdisp.buf = lines; disp.buf_px = UI_SCREEN_W * 20; disp.flush = flush;', '\tdisp.visible = UI_VISIBLE_ROWS;',
			...(many ? [...ir.displays.flatMap((q, i) => { const u = PFX(i + 2), n = i + 2; return ['', `\tstatic uint16_t lines${n}[${u}_SCREEN_W * 20];`, `\tstatic zl_ui_display disp${n};`, `\tdisp${n}.w = ${u}_SCREEN_W; disp${n}.h = ${u}_SCREEN_H; disp${n}.fmt = ZL_UI_FMT_RGB565_SWAP;   /* the byte order of an SPI display */`, `\tdisp${n}.buf = lines${n}; disp${n}.buf_px = ${u}_SCREEN_W * 20; disp${n}.flush = ui${n}_flush; disp${n}.visible = ${u}_VISIBLE_ROWS;`]; }),
				`\tzl_ui_display *const list[UI_DISPLAYS] = { &disp, ${ir.displays.map((q, i) => '&disp' + (i + 2)).join(', ')} };`, '\tif (!ui_displays_start(list)) for (;;) { }   /* not enough memory */'] : ['\tzl_ui_init(&disp, pool, sizeof pool);', '\tui_init();']), '}', '',
			'void ui_port_loop(void)', '{', many ? '\t/* touch: call ui_display_pointer(1, x, y, down) with your touch driver here */' : '\t/* touch: call zl_ui_pointer(x, y, down) with your touch driver here */', many ? '\tui_displays_tick(ui_ms);' : '\tzl_ui_tick(ui_ms);', '}', ''].join('\n');
		const main = ['/* main.c: starts the UI. With CubeMX / CubeIDE, call ui_port_start() after the',
			' * MX_..._Init() calls and ui_port_loop() in the while (1) loop, and drop this file. */',
			'#include <stdint.h>', 'void ui_port_start(void);', 'void ui_port_loop(void);', '',
			'/* clocks, SDRAM and LTDC: from CubeMX (this empty one keeps the reset clock) */',
			'__attribute__((weak)) void board_init(void) {}', '',
			'int main(void)', '{', '\tboard_init();', '\tui_port_start();', '\tfor (;;) ui_port_loop();', '}', ''].join('\n');
		const startup = ['/* startup.c: reset handler and vector table for STM32F429 (Cortex-M4F), no HAL needed. */',
			'#include <stdint.h>', '', 'extern uint32_t _sidata, _sdata, _edata, _sbss, _ebss, _estack;', 'extern volatile uint32_t ui_ms;',
			'int main(void);', 'void __libc_init_array(void);', '',
			'void Reset_Handler(void)', '{', '\tuint32_t *s = &_sidata, *d = &_sdata;', '\twhile (d < &_edata) *d++ = *s++;',
			'\tfor (d = &_sbss; d < &_ebss; ) *d++ = 0;', '\t*(volatile uint32_t *)0xE000ED88 |= 0xFu << 20;   /* turn on the FPU */',
			'\t/* SysTick: 1 ms at the 16 MHz reset clock; change with your clock */',
			'\t*(volatile uint32_t *)0xE000E014 = 16000 - 1;', '\t*(volatile uint32_t *)0xE000E018 = 0;', '\t*(volatile uint32_t *)0xE000E010 = 7;',
			'\t__libc_init_array();', '\tmain();', '\tfor (;;) {}', '}', '',
			'void SysTick_Handler(void) { ui_ms++; }', 'void Default_Handler(void) { for (;;) {} }', '',
			'__attribute__((section(".isr_vector"), used)) static void (*const vectors[16])(void) = {',
			'\t(void (*)(void))&_estack, Reset_Handler, Default_Handler, Default_Handler, Default_Handler, Default_Handler, Default_Handler,',
			'\t0, 0, 0, 0, Default_Handler, Default_Handler, 0, Default_Handler, SysTick_Handler,', '};', ''].join('\n');
		const ld = ['/* STM32F429ZI: 2 MB flash, 192 KB RAM */', 'ENTRY(Reset_Handler)',
			'MEMORY', '{', '  FLASH (rx)  : ORIGIN = 0x08000000, LENGTH = 2048K', '  RAM   (rwx) : ORIGIN = 0x20000000, LENGTH = 192K', '}',
			'_estack = ORIGIN(RAM) + LENGTH(RAM);', 'SECTIONS', '{',
			'  .isr_vector : { KEEP(*(.isr_vector)) } > FLASH', '  .text : { *(.text*) *(.rodata*) KEEP(*(.init)) KEEP(*(.fini)) . = ALIGN(4); } > FLASH',
			'  .preinit_array : { PROVIDE_HIDDEN(__preinit_array_start = .); KEEP(*(.preinit_array*)) PROVIDE_HIDDEN(__preinit_array_end = .); } > FLASH',
			'  .init_array : { PROVIDE_HIDDEN(__init_array_start = .); KEEP(*(SORT(.init_array.*))) KEEP(*(.init_array*)) PROVIDE_HIDDEN(__init_array_end = .); } > FLASH',
			'  .fini_array : { PROVIDE_HIDDEN(__fini_array_start = .); KEEP(*(.fini_array*)) PROVIDE_HIDDEN(__fini_array_end = .); } > FLASH',
			'  .ARM.exidx : { *(.ARM.exidx*) } > FLASH',
			'  _sidata = LOADADDR(.data);', '  .data : { _sdata = .; *(.data*) . = ALIGN(4); _edata = .; } > RAM AT > FLASH',
			'  .bss (NOLOAD) : { _sbss = .; *(.bss*) *(COMMON) . = ALIGN(4); _ebss = .; } > RAM',
			'  ._heap_stack (NOLOAD) : { . = ALIGN(8); end = .; . = . + 0x2000; } > RAM', '}', ''].join('\n');
		const cmake = ['# STM32 project made with zerolag-ui Studio.', '#   cmake -B build -G Ninja -DCMAKE_TOOLCHAIN_FILE=arm-none-eabi.cmake', '#   cmake --build build',
			'cmake_minimum_required(VERSION 3.16)', `project(${n} C${cxx(ui)} ASM)`, '',
			`set(ZEROLAG_UI_DIR "" CACHE PATH "a zerolag-ui folder (empty = download commit ${ZEROLAG_UI_REF.slice(0, 7)})")`,
			'if(ZEROLAG_UI_DIR)', '  add_subdirectory(${ZEROLAG_UI_DIR} zerolag-ui)', 'else()', '  include(FetchContent)',
			`  FetchContent_Declare(zerolag_ui GIT_REPOSITORY ${ZL_GIT} GIT_TAG ${ZEROLAG_UI_REF})`, '  FetchContent_MakeAvailable(zerolag_ui)', 'endif()', '',
			'add_executable(${PROJECT_NAME}.elf main.c startup.c syscalls.c ui/ui_port_stm32.c ' + cFiles(ui).map((f) => 'ui/' + f).join(' ') + ')',
			'target_include_directories(${PROJECT_NAME}.elf PRIVATE ui)', 'target_link_libraries(${PROJECT_NAME}.elf PRIVATE zerolag_ui)',
			'target_link_options(${PROJECT_NAME}.elf PRIVATE -T${CMAKE_CURRENT_SOURCE_DIR}/stm32f429zi.ld -Wl,-Map=${PROJECT_NAME}.map -Wl,--print-memory-usage)',
			'add_custom_command(TARGET ${PROJECT_NAME}.elf POST_BUILD COMMAND ${CMAKE_OBJCOPY} -O binary ${PROJECT_NAME}.elf ${PROJECT_NAME}.bin COMMAND ${CMAKE_SIZE} ${PROJECT_NAME}.elf)', ''].join('\n');
		const tc = ['# arm-none-eabi-gcc for Cortex-M4F', 'set(CMAKE_SYSTEM_NAME Generic)', 'set(CMAKE_SYSTEM_PROCESSOR arm)', 'set(CMAKE_TRY_COMPILE_TARGET_TYPE STATIC_LIBRARY)',
			'set(CMAKE_C_COMPILER arm-none-eabi-gcc)', ...(cxx(ui) ? ['set(CMAKE_CXX_COMPILER arm-none-eabi-g++)'] : []), 'set(CMAKE_ASM_COMPILER arm-none-eabi-gcc)', 'set(CMAKE_OBJCOPY arm-none-eabi-objcopy)', 'set(CMAKE_SIZE arm-none-eabi-size)',
			'set(CPU "-mcpu=cortex-m4 -mthumb -mfpu=fpv4-sp-d16 -mfloat-abi=hard")',
			'set(CMAKE_C_FLAGS_INIT "${CPU} -Os -ffunction-sections -fdata-sections")',
			...(cxx(ui) ? ['set(CMAKE_CXX_FLAGS_INIT "${CPU} -Os -ffunction-sections -fdata-sections -fno-exceptions -fno-rtti")'] : []),
			'set(CMAKE_EXE_LINKER_FLAGS_INIT "${CPU} -Wl,--gc-sections --specs=nano.specs")', ''].join('\n');
		const sys = ['/* syscalls.c: the C library calls a board without an OS does not have (no files, no console). */',
			'#include <errno.h>', '#include <sys/stat.h>', '#undef errno', 'extern int errno;', '',
			'int _close(int f) { (void)f; return -1; }', 'int _fstat(int f, struct stat *st) { (void)f; st->st_mode = S_IFCHR; return 0; }',
			'int _isatty(int f) { (void)f; return 1; }', 'int _lseek(int f, int p, int d) { (void)f; (void)p; (void)d; return 0; }',
			'int _read(int f, char *b, int n) { (void)f; (void)b; (void)n; return 0; }', 'int _write(int f, char *b, int n) { (void)f; (void)b; return n; }',
			'int _getpid(void) { return 1; }', 'int _open(const char *p, int f, int m) { (void)p; (void)f; (void)m; errno = ENOENT; return -1; }   /* files: put your SD card driver here (FatFs) */',
			'/* heap after .bss up to 8 KB under the stack (see stm32f429zi.ld) */',
			'extern char end, _estack;', 'void *_sbrk(int n) { static char *h = &end; char *p = h; if (h + n > &_estack - 0x2000) { errno = ENOMEM; return (void *)-1; } h += n; return p; }', 'int _kill(int p, int s) { (void)p; (void)s; errno = EINVAL; return -1; }', 'void _exit(int s) { (void)s; for (;;) {} }', ''].join('\n');
		const files = { ...base(ir, ui, 'ui/'), 'ui/ui_port_stm32.c': port, 'main.c': main, 'startup.c': startup, 'syscalls.c': sys, 'stm32f429zi.ld': ld,
			'CMakeLists.txt': cmake, 'arm-none-eabi.cmake': tc, '.gitignore': 'build/\n' };
		files['README.md'] = readme(ir, 'STM32 project', ['Needs `arm-none-eabi-gcc`, CMake and Ninja. zerolag-ui is downloaded by CMake.', '', '```sh',
			'cmake -B build -G Ninja -DCMAKE_TOOLCHAIN_FILE=arm-none-eabi.cmake', 'cmake --build build', '```', '',
			'This builds `build/' + n + '.elf` and `.bin` for an STM32F429 with zerolag-ui drawing into an LTDC framebuffer. The clocks, SDRAM and LTDC set-up come from your board: with STM32CubeMX / CubeIDE, copy the `ui` folder into your project, call `ui_port_start()` after the `MX_..._Init()` calls and `ui_port_loop()` in `while (1)`, and set `ui_framebuffer` to your LTDC layer address.'],
		[...moreFiles(ir), ['ui/ui_port_stm32.c', 'display port: copies the drawing into the LTDC framebuffer'], ['main.c, startup.c, stm32f429zi.ld', 'start-up without the HAL'], ['CMakeLists.txt, arm-none-eabi.cmake', 'the build']])
			.replace(/`ui_gen\.c`, `ui_gen\.h`/, '`ui/ui_gen.c`, `ui/ui_gen.h`').replace('| `ui_user.c` |', '| `ui/ui_user.c` |');
		return { files, main: 'ui/ui_port_stm32.c' };
	},
};

/* ------------------------------------------------------------ Linux framebuffer */
const linuxFb = {
	id: 'linux-fb', name: 'Linux framebuffer (Raspberry Pi, any Linux)', editions: ['full'],
	description: 'A CMake project with zerolag-ui\'s /dev/fb0 + evdev port.',
	project(ir, ui) {
		const n = sketchName(ir).toLowerCase();
		const main = ir.displays ? ['/* main.c: runs the UI on ' + all(ir).length + ' Linux framebuffers: /dev/fb0, /dev/fb1... Touch works display 1.', ' *   ZL_UI_INPUT=/dev/input/event0 ./' + n + ' */',
			'#include "zl_ui_linux_fb.h"', '#include "ui_displays.h"', '#include <signal.h>', '', 'static volatile int stop;', 'static void on_sig(int s) { (void)s; stop = 1; }',
			'static void others(void *u) { (void)u; ui_displays_tick_others(zl_ui_now()); }', '',
			'int main(void)', '{', '\tstatic uint8_t tmp[16384];   /* only while the displays are opened */', '\tstatic zl_ui_linux_fb fb[UI_DISPLAYS];', `\tstatic const char *const dev[UI_DISPLAYS] = { ${all(ir).map((q, i) => (i ? `"/dev/fb${i}"` : 'NULL')).join(', ')} };`,
			'\tzl_ui_display *list[UI_DISPLAYS];', '\tfor (int i = 0; i < UI_DISPLAYS; i++) {', '\t\tif (zl_ui_linux_fb_open(&fb[i], dev[i], i ? "/dev/null" : NULL, tmp, sizeof tmp)) return 1;', '\t\tlist[i] = &fb[i].disp;', '\t}',
			...all(ir).map((q, i) => `\tfb[${i}].disp.visible = ${PFX(i + 1)}_VISIBLE_ROWS;`), '\tsignal(SIGINT, on_sig); signal(SIGTERM, on_sig);', '\tif (!ui_displays_start(list)) return 1;', '\tzl_ui_timer_add(16, others, NULL);', '\tzl_ui_linux_fb_run(&fb[0], &stop);',
			'\tfor (int i = 0; i < UI_DISPLAYS; i++) zl_ui_linux_fb_close(&fb[i]);', '\treturn 0;', '}', ''].join('\n') : ['/* main.c: runs the UI on a Linux framebuffer (Raspberry Pi with a DSI / SPI / HDMI screen).',
			' *   ZL_UI_INPUT=/dev/input/event0 ./' + n + ' */', '#include "zl_ui_linux_fb.h"', '#include "ui_gen.h"', '#include <signal.h>', '',
			'static uint8_t pool[UI_POOL_SIZE];', 'static volatile int stop;', 'static void on_sig(int s) { (void)s; stop = 1; }', '',
			'int main(void)', '{', '\tzl_ui_linux_fb fb;', '\tif (zl_ui_linux_fb_open(&fb, NULL, NULL, pool, sizeof pool)) return 1;',
			'\tsignal(SIGINT, on_sig); signal(SIGTERM, on_sig);', '\tzl_ui_display_set_visible(UI_VISIBLE_ROWS);   /* round or shaped screen: only what it shows */', '\tui_init();', '\tzl_ui_linux_fb_run(&fb, &stop);', '\tzl_ui_linux_fb_close(&fb);', '\treturn 0;', '}', ''].join('\n');
		const cmake = ['# Linux framebuffer project made with zerolag-ui Studio.', 'cmake_minimum_required(VERSION 3.13)', `project(${n} C${cxx(ui)})`,
			`set(ZEROLAG_UI_DIR "" CACHE PATH "a zerolag-ui folder (empty = download commit ${ZEROLAG_UI_REF.slice(0, 7)})")`,
			'if(ZEROLAG_UI_DIR)', '  add_subdirectory(${ZEROLAG_UI_DIR} zerolag-ui)', '  set(ZL ${ZEROLAG_UI_DIR})', 'else()', '  include(FetchContent)',
			`  FetchContent_Declare(zerolag_ui GIT_REPOSITORY ${ZL_GIT} GIT_TAG ${ZEROLAG_UI_REF})`, '  FetchContent_MakeAvailable(zerolag_ui)', '  set(ZL ${zerolag_ui_SOURCE_DIR})', 'endif()',
			'add_executable(${PROJECT_NAME} main.c ' + cFiles(ui).join(' ') + ' ${ZL}/ports/linux-fb/zl_ui_linux_fb.c)',
			'target_include_directories(${PROJECT_NAME} PRIVATE . ${ZL}/ports/linux-fb)', 'target_link_libraries(${PROJECT_NAME} PRIVATE zerolag_ui)', ''].join('\n');
		return { files: { ...base(ir, ui), 'main.c': main, 'CMakeLists.txt': cmake, '.gitignore': 'build/\n',
			'README.md': readme(ir, 'Linux framebuffer', ['```sh', 'cmake -B build && cmake --build build', 'ZL_UI_INPUT=/dev/input/event0 ./build/' + n, '```', '',
				'zerolag-ui is downloaded by CMake. The screen size comes from the framebuffer; the design is ' + ir.display.w + ' x ' + ir.display.h + '.'],
			[...moreFiles(ir), ['main.c', 'opens /dev/fb0 and the touch device, runs the loop'], ['CMakeLists.txt', 'the build']]) }, main: 'main.c' };
	},
};

export const EXPORTERS = [plainC, arduino, arduinoLite, espIdf, stm32, linuxFb];

export function register(api) {
	for (const e of EXPORTERS) api.registerExporter(e);
}
