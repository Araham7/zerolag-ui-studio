# Code export (phase 3)

Studio turns your design into C code for **zerolag-ui**, and wraps it into a ready project for your board. Every export is built with the real compiler in CI, and the code it writes draws **the same pixels as the preview**.

![Export dialog on a laptop](screens/export-laptop-esp-idf.png)

## How it works

```mermaid
flowchart LR
    D["design.json"] --> IR["Common IR<br/>editor/js/gen/ir.js<br/>every setting filled in,<br/>the same values as the preview"]
    IR --> EF["zerolag-ui emitter<br/>emit-full.js"]
    IR --> EL["zerolag-ui lite emitter<br/>emit-lite.js"]
    EF & EL --> UI["ui_gen.c, ui_gen.h<br/>(new on every export)<br/>ui_user.c (yours, written once)"]
    UI --> X["Exporter plugin<br/>editor/plugins/exporters"]
    X --> P1["Plain C"] & P2["Arduino 32-bit"] & P3["Arduino Uno / Nano / Mega"] & P4["ESP-IDF"] & P5["STM32 CMake"] & P6["Linux framebuffer"]
    P1 & P2 & P3 & P4 & P5 & P6 --> Z[".zip, Update, or Export to folder"]
```

1. `editor/js/gen/ir.js` turns the design into a common IR: the toolkit edition, the screen, the theme and, for every widget, **all** its settings with the toolkit's defaults filled in. These are the same values that the preview engine gets, read the same way (for example `"23.5"` as a whole number is 23, as in `engine/parse.c`).
2. The toolkit's emitter writes C from the IR. The zerolag-ui emitter makes each widget with the same zerolag-ui call, in the same order, with the same values as the preview engine (`engine/full.c`); the lite emitter follows `engine/lite.c`.
3. An exporter plugin wraps the three files into a project: main program, build files, `README.md`, `THIRD_PARTY_NOTICES.md` and a copy of `design.json`.

## The three files

| File | Written | What is in it |
|---|---|---|
| `ui_gen.h` | new on every export | screen size, theme, `UI_POOL_SIZE`, the screen list (`UI_SCREEN_MAIN`...), a handle for every widget (`ui_<name>`), the value variables, and the functions below |
| `ui_gen.c` | new on every export | your screens and widgets as zerolag-ui calls. Do not edit it. |
| `ui_user.c` | **once** | your own code: what happens when a button is pressed or a slider moves. Studio never writes over it. |
| `sdcard/` | new on every export | only with files that the board reads from its SD card (videos, for example): copy what is in it to the card |

What your code gets:

| | zerolag-ui (32-bit boards) | zerolag-ui lite (Uno, Nano, Mega) |
|---|---|---|
| Start | `zl_ui_init(&disp, pool, UI_POOL_SIZE)` then `ui_init()` | `zll_init(&disp)` then `ui_init()` |
| A widget | `zl_ui_obj *ui_speed` (NULL while its screen is not shown) | `zll_obj ui_speed` (always there) |
| Its value | `int32_t ui_val_speed` follows the widget (sliders, arcs, knobs, spin boxes, ratings, switches, check boxes, radio buttons, dropdowns, rollers, segmented, tab views); `ui_lo_` / `ui_hi_` for a range slider | `ui_speed.val` |
| React to it | `void ui_on_speed(zl_ui_obj *o, zl_ui_event *e)` in `ui_user.c` | `void ui_on_speed(zll_obj *o, uint8_t ev)` |
| Change screen | `ui_show_settings()` (safe from callbacks), `ui_show(i)`, `ui_current()` | `ui_show_settings()`, `ui_show(i)` |

- Every `ui_on_...` has an empty default (a weak function) in `ui_gen.c`. So a widget that you add later works without touching `ui_user.c`; copy its line from `ui_gen.h` when you want to use it.
- **Full edition: one screen at a time.** `ui_show()` deletes the shown screen's widgets and builds the new screen, so the object pool only holds one screen. Values are kept in `ui_val_...` and the new screen starts from them. A screen change asked for in a callback (`ui_show_<screen>()` or `ui_go()`) happens on the next `zl_ui_tick()`.
- **Lite: every screen is built once** (22 bytes of RAM per widget) and `zll_show()` switches. Texts are in flash on AVR (`PSTR` + `ZLL_PGM`), so they cost no RAM.
- **PIN entry:** it has its ✓ button by itself (zerolag-ui from 29 December 2026). With *OK button* off the code has `zl_ui_pin_set_ok(o, false)`.
- **Containers:** a widget in a tab, window, card, menu... is made in that container, at the same place. `ui_<name>` works as for every widget.
- **Live data:** the events *Variable changes* and *Every few ms* are written in `ui_gen.c`. Set the variable with `zl_ui_var_set()`, from the task that calls `zl_ui_tick()`.
- Charts, sparklines, scopes (setting *Sample values*), heatmaps and canvas (and an Image widget without a picture) get the preview's sample data, so the board shows what Studio shows. Give them your data with `zl_ui_chart_set()` / `zll_chart_push()` in `ui_user.c`.
- Widget and screen ids are C names. A few names are used by the generated code itself (`init`, `show`, `go`, `current`, and names starting with `show_`, `on_`, `val_`, `lo_`, `hi_`, `scr_`...): Studio refuses them with a message that says what to rename.
- The display shape (round, polygon...) is not part of the code: the code draws the whole W x H framebuffer, and the panel shows its shape.

## Targets

| Target | For | What you get | Built in CI with |
|---|---|---|---|
| Plain C | any board | the three files and `main_example.c` | gcc, `-Wall -Wextra -Werror` |
| Arduino sketch | ESP32, ESP32-S3, RP2040, other 32-bit boards | a sketch folder with zerolag-ui's own display driver for the board (ILI9341, ST7789, ST7796S, GC9A01) + XPT2046 on the SPI library | arduino-cli, `esp32:esp32:esp32` and `esp32s3` |
| Arduino sketch (lite) | Uno, Nano, Mega | SSD1306 / SH1106 on I2C, six buttons on D2 to D7 | arduino-cli, `arduino:avr:uno`, `nano`, `mega` |
| ESP-IDF project | ESP32, ESP32-S3 | ESP-IDF 5.x project, zerolag-ui as a component in `components/zerolag-ui` | ESP-IDF 5.3.1, esp32 and esp32s3 |
| STM32 project | STM32F429 (Cortex-M4F) | CMake + Ninja, arm-none-eabi toolchain file, start-up and linker script (no HAL needed), a display port that copies into an LTDC framebuffer. For CubeIDE, copy the `ui` folder into your project. | arm-none-eabi-gcc 13, CMake |
| Linux framebuffer | Raspberry Pi, any Linux | CMake project with zerolag-ui's `/dev/fb0` + evdev port | gcc, CMake |

The pins and the display driver in each main program are a start for the board you picked: change them to your wiring. Each board gets zerolag-ui's own driver for its panel:

| Board | Driver | Set in the code |
|---|---|---|
| ESP32 + ILI9341 2.8", STM32 boards with SPI panels | `ZL_UI_LCD_ILI9341` | `bgr = 1` |
| RP2040 + ST7789 1.3" | `ZL_UI_LCD_ST7789` | `invert = 1` |
| ESP32-S3 + ST7796 3.5" (320 x 480) | `ZL_UI_LCD_ST7796` | `bgr = 1`, `invert = 0` (an IPS module may need 1) |
| ESP32 + GC9A01 1.28" round (240 x 240) | `ZL_UI_LCD_GC9A01` | `bgr = 1`, `invert = 1`, and the round table `disp.visible = UI_VISIBLE_ROWS` |

If the picture is mirrored, set `lcd.mirror = 1`. If a GC9A01 or ST7796S module looks dark or pale, put its maker's power / gamma table in `lcd.init_seq` (zerolag-ui's wiring guide explains it).

A design with a round or other shaped display also gets the table of the rows the glass shows (`ui_visible_rows`), and every main program sets `disp.visible = UI_VISIBLE_ROWS;` before `zl_ui_init()`. For a rectangle it is `NULL`. See [display-shapes.md](display-shapes.md#option-b-the-shape-in-exported-code).

The projects take zerolag-ui from GitHub at the commit that Studio is tested with (`8610034`, the same as the `third_party/zerolag-ui` submodule; a test checks they match).

### More than one display

A design with several displays gets, next to `ui_gen.c`, `ui_gen.h` and `ui_user.c`:

- `ui2_gen.c`, `ui2_gen.h`, `ui2_user.c` (and `ui3_...`): the same for display 2. Its names start with `ui2_` and `UI2_`.
- `ui_displays.c`, `ui_displays.h`: start all displays, `ui_displays_tick(ms)`, touch with `ui_display_pointer(2, x, y, down)`. zerolag-ui works for one display at a time: before you change widgets of another one call `ui_display_use(2)`, and `ui_display_use(1)` after it.

| Target | Display 2 |
|---|---|
| Arduino, ESP-IDF | on the same SPI bus, with its own CS, DC and RST pins (and touch CS) at the top of the main file |
| Linux framebuffer | `/dev/fb1`; touch works display 1 |
| STM32 | display 1 is the LTDC; write `ui2_flush()` for the second one (an SPI panel) |
| Plain C | a `flush2()` in `main_example.c` |

```mermaid
flowchart LR
    T["ui_displays_tick()"] --> A["display 1<br/>ui_gen.c"] --> P1["ILI9341"]
    T --> B["display 2<br/>ui2_gen.c"] --> P2["GC9A01"]
    A <-- "variable with the same name" --> B
```

Both displays are checked against their previews pixel for pixel in one program (`tests/export/events_displays.c`). This was not tried with two real panels yet.

## The three ways to save an export

```mermaid
flowchart TD
    E["Export dialog"] --> Z["Download project .zip<br/>everything, ui_user.c too<br/>(the first time)"]
    E --> U["Update (ui_gen only)<br/>ui_gen.c + ui_gen.h:<br/>put them over the old ones"]
    E --> F["Export to folder<br/>(Chrome, Edge)<br/>writes into your project folder,<br/>keeps your ui_user.c"]
```

On a phone the dialog shows the files under each other:

<img src="screens/export-phone-esp-idf.png" alt="Export dialog on a phone" height="560">

## Checked: the exported code draws the preview's pixels

`tests/export.test.mjs` exports example designs, builds them with the PC's C compiler against **zerolag-ui's own simulator ports** (`ports/sim`, `lite/sim`), runs them, and compares every screen with the WebAssembly preview:

| What | Exports | Screens | Result |
|---|---|---|---|
| All 93 widgets in each of the 20 themes, RGB565 480 x 320 | 20 | 260 | same pixels |
| All 93 widgets, XRGB8888 1024 x 600 | 1 | 5 | same pixels |
| Hidden and disabled widgets | 1 | 1 | same pixels |
| Hard texts (quotes, backslash, `*/`, UTF-8), changed settings, a widget type the toolkit does not have | 1 | 1 | same pixels |
| Studio's starter (2 screens), the round watch, the AI-made fan controller | 3 | 6 | same pixels |
| The watch on a flat-top hexagon (shaped screen, rows table set) | 1 | 1 | same pixels inside the shape; hidden rows never sent |
| All 52 lite widgets in the 3 OLED colours, 128 x 64 and 128 x 32 | 4 | 85 | same pixels |
| Lite: small panel (2 screens), hard texts | 2 | 3 | same pixels |
| Hindi, Urdu (Naskh, Nastaliq), Bangla, Tamil, Thai, Japanese, Korean... with icons in the texts | 4 | 11 | same pixels |
| Own font for the app and own icons | 1 | 3 | same pixels |
| Own icons as 1-bit pictures on lite (16x16, 8x8, big icon, tile, icon bar) | 1 | 1 | same pixels |
| Own pictures in the zerolag-ui formats, one of them an animation | 1 | 1 | same pixels |
| Texts with their own colour (label, button, list, clock, 7-segment, tile) | 1 | 1 | same pixels |
| Colours of the parts (slider, switch, button, list, window, gauge) in an own theme | 1 | 1 | same pixels |
| Widgets in every container, up to three deep; tabs with live data | 2 | 6 | same pixels |
| Looks, spacing, turned pictures, chart kinds, languages, several displays | 5 | 40 | same pixels |
| **Total** | **49** | **425 screens, 52.3 million pixels** | **0 pixels differ** |

- The exported files are built with `-Wall -Wextra -Werror`.
- The pool the native build uses is exactly `UI_POOL_SIZE` from `ui_gen.h`, so the test also shows that Studio's pool size is enough.
- **Events without code:** a design with a splash screen, swipe, back, +5, a switch that hides a label and a theme change is exported and touched on the simulated board, in a pool of exactly `UI_POOL_SIZE`. Play mode gets the same touches; both must end with the same pixels.
- **Events:** a test `ui_user.c` taps a button, drags a slider and taps a switch through zerolag-ui's normal input path, and presses keys for lite. It checks that the hooks run, that `ui_val_...` follows the widgets, that a screen change from a callback works, and that values are kept when a screen is built again.
- **Shaped screens** (round watch, hexagon): the harness sets `UI_VISIBLE_ROWS` as a board does. Pixels inside the shape must be the same as the preview, and the rows the glass hides must never be sent (see [display-shapes.md](display-shapes.md#checked)).
- On GitHub, the same test runs against the WebAssembly engine that CI builds from the submodule, before the site goes online.

## Flash and RAM estimate

The Export dialog shows how much flash and RAM the design needs, next to the board's flash and RAM:

- The numbers come from `editor/js/gen/sizes.js`, **measured** by `tools/measure-sizes.mjs` with the real compilers: arm-none-eabi-gcc for Cortex-M4F (STM32F4, `-Os`, gc-sections) for zerolag-ui, avr-gcc for ATmega328P (Arduino Uno) for lite, and zerolag-ui's own pool use (`zl_ui_mem_get`).
- For each widget type, exports with 0, 1 and 2 of it are linked: what one more widget costs, the code only that type has, and the code that widgets share.
- `node tools/measure-sizes.mjs --check` builds example designs for real and compares; CI fails if the flash estimate is more than 10% off. Today:

| Design | Real flash | Estimate | | Real RAM | Estimate |
|---|---|---|---|---|---|
| All 93 widgets and the icons (Cortex-M4F) | 318,185 | 317,455 | -0.2% | 105,464 | 105,464 |
| Studio's starter (Cortex-M4F) | 192,357 | 185,605 | -3.5% | 16,012 | 16,012 |
| Hard texts and an icon (Cortex-M4F) | 252,645 | 246,720 | -2.3% | 15,988 | 15,988 |
| A page in Hindi, 4 sizes (Cortex-M4F) | 653,640 | 653,071 | -0.1% | 44,392 | 44,397 |
| Own font and icons (Cortex-M4F) | 304,045 | 307,285 | 1.1% | 24,328 | 24,328 |
| All 52 lite widgets (128 KB chip) | 34,970 | 34,708 | -0.7% | 1,566 | 1,530 |
| Lite hard texts (ATmega328P) | 6,208 | 6,205 | 0.0% | 281 | 285 |

  (bytes; RAM here without the display buffer and pool, which both builds give the same way)
- An ESP32 (Xtensa) build is a little different from Cortex-M4F; the board's own drivers and your code come on top. All 52 lite widgets together need about 35 KB, so they fit a Mega, not an Uno (32 KB with the boot loader); the meter turns red when a design is too big.

### Real builds in CI (whole program: board core, drivers and the UI)

The latest sizes are in the summary of each run on GitHub (Actions → Export builds). From the first run, before the 16 newer widgets, of `.github/workflows/export.yml` (December 27, 2026), all builds passed:

| Project | Toolchain | Flash | RAM |
|---|---|---|---|
| Pump panel, lite, 2 screens, Arduino Uno | arduino-cli, avr-gcc | 10,794 B (33%) | 560 B (27%) |
| Hard texts, lite, Arduino Nano | arduino-cli, avr-gcc | 9,182 B (29%) | 524 B (25%) |
| All lite widgets of the pin before (46), Arduino Mega | arduino-cli, avr-gcc | 32,758 B (12%) | 1,572 B (19%) |
| Motor panel (Studio's starter), ESP32 Arduino | arduino-cli, esp32 core | 449,865 B (34%) | 44,940 B (13%) |
| All widgets of the pin before (60), ESP32-S3 Arduino | arduino-cli, esp32 core | 497,457 B (37%) | 136,544 B (41%) |
| Motor panel, ESP-IDF esp32 | ESP-IDF 5.3.1 | 0x617f0 = 399,344 B app | |
| All widgets of the pin before (60), ESP-IDF esp32s3 | ESP-IDF 5.3.1 | 0x717d0 = 464,848 B app | |
| All widgets of the pin before (60), STM32F429 | arm-none-eabi-gcc 13 | 211,468 B | 155,948 B (incl. sample buffers) |

The ESP32 numbers include the Arduino core or ESP-IDF itself (FreeRTOS, start-up, the SPI driver); the UI part is what the estimate shows.

## Build an export yourself

```sh
node tools/export-examples.mjs build/exports     # example projects for every target
cmake -S build/exports/stm32-motor -B b -G Ninja -DCMAKE_TOOLCHAIN_FILE=arm-none-eabi.cmake -DZEROLAG_UI_DIR=$PWD/third_party/zerolag-ui
cmake --build b
```

`.github/workflows/export.yml` builds all of them on every push (gcc, arm-none-eabi-gcc, arduino-cli for AVR and ESP32, ESP-IDF 5.3.1) and writes the sizes into the run's summary.

## Who owns the code

Code that Studio generates from your design is **yours**, with no license condition from Studio. `THIRD_PARTY_NOTICES.md` in each export lists the libraries the project uses (zerolag-ui, and any toolkit plugin) with their licenses. zerolag-ui itself is under the Apache License 2.0: when you pass a product on, keep its LICENSE and NOTICE (credit to Araham Abeddin) with it, for example in the manual or on an "About" screen.

---
<sub>© 2026 Araham Abeddin. Licensed under the Apache License 2.0.</sub>
