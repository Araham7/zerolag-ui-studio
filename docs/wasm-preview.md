# WebAssembly preview (phase 2)

Studio's canvas is drawn by **the real zerolag-ui C code**, compiled to WebAssembly. The same code that runs on the ESP32, STM32, Raspberry Pi or Arduino draws the screen in the browser, so the preview shows the board's own pixels: its fonts, its shapes, its RGB565 colors, and for Uno / Nano / Mega the 1-bit OLED of zerolag-ui lite.

![JS drawing vs real zerolag-ui](screens/wasm-vs-js-side-by-side.png)

Left: the phase 1 JS drawing, a guess of the look (for example it showed "65" inside the arc and the switch knob dark). Right: what zerolag-ui really draws.

## How it works

```mermaid
flowchart LR
    D["design.json<br/>(one screen)"] --> S["scene.js<br/>small text scene:<br/>board, theme, widgets,<br/>all their settings"]
    S --> M["WebAssembly memory<br/>zs_scene_buf()"]
    M --> B["Studio bridge (C)<br/>engine/parse.c<br/>engine/full.c / lite.c"]
    B --> Z["zerolag-ui (full)<br/>or zerolag-ui lite<br/>= the same C code<br/>as on the board"]
    Z --> F["display port:<br/>40-line draw buffer,<br/>RGB565 or XRGB8888,<br/>flush() like a board"]
    F --> P["RGBA picture<br/>zs_pixels()"]
    P --> C["canvas<br/>(scaled up with sharp pixels)"]
```

1. On every change, `editor/js/render/scene.js` turns the screen into a short text: the board size and color format, the theme, and for each widget its type, x, y, w, h, hidden / disabled and all its settings.
2. `editor/js/render/wasm.js` writes it into the engine's memory and calls `zs_render()`.
3. The bridge (`engine/`) starts zerolag-ui with a normal display port, makes each widget with the same zerolag-ui call that the code generator will write (`zl_ui_arc_create`, `zll_gauge`...), places it at the design's position and size, lets animations finish, and draws.
4. zerolag-ui draws through its own draw buffer and `flush()`, exactly as on a board. The flush copies the pixels into an RGBA picture. For lite, each 8-row OLED page is turned into pixels with the OLED color (white, blue, or yellow + blue).

The editor grid, the selection box and the delete button are drawn on a separate layer on top of the canvas (`editor/js/ui/canvas.js`). `scene.js` never sends them to the engine, so they are never part of zerolag-ui's pixels or of the exported code.
5. The editor puts the picture on the canvas with sharp, square pixels at any zoom.

Same text = same picture, so a screen that did not change is not drawn again.

## Facts

| | |
|---|---|
| Engine file | `editor/wasm/zerolag-ui.wasm`, about 267 KB, full + lite in one file |
| Imports | none (no Emscripten JS glue, no WASI): loaded with plain `WebAssembly.instantiate` |
| Memory | no malloc: a 2 MB object pool, a 40-line draw buffer and the RGBA picture are static |
| Biggest screen | 2048 px wide, 2048 x 1600 pixels; bigger custom screens use the JS drawing |
| zerolag-ui version | git submodule `third_party/zerolag-ui`, pinned to commit `15d9c18` (no release tag yet; it moves to a tag later). From `3211def` the move brought: keyboard keys that show in dark themes and a space bar with its sign, ST7796S and GC9A01 drivers, safe delete inside callbacks, and the visible rows table for shaped screens |
| Fallback | if the .wasm file can't load or a render fails, the phase 1 JS drawing is used; ⋯ menu → Preview switches between them, `editor/?renderer=js` opens with the JS drawing |

## Checked pixel for pixel

`tests/wasm.test.mjs` draws the same scenes twice: with the WebAssembly engine, and with **zerolag-ui's own simulator ports** (`ports/sim` for the full edition, `lite/sim` for lite) built natively with the C compiler of the PC (`engine/native/compare.c`). Every pixel must be the same.

| What | Screens | Result |
|---|---|---|
| All 60 full widgets, in all 20 themes, RGB565 480 x 320 | 160 | same |
| All 60 full widgets, XRGB8888 1024 x 600 | 3 | same |
| Hidden and disabled widgets | 1 | same |
| All 46 lite widgets, 3 OLED colors, 128 x 64 | 48 | same |
| All 46 lite widgets, 128 x 32 | 25 | same |
| **Total** | **237 screens, 27 million pixels** | **0 pixels differ** |

The test runs in GitHub Actions on every push, before the site is put online.

All 60 full widgets as the engine draws them (dark theme, 1024 x 600):

![60 widgets](screens/wasm-full-all-60-widgets.png)

All 46 lite widgets on a 128 x 64 OLED:

![46 lite widgets](screens/wasm-lite-all-46-widgets.png)

## What the preview shows that you should know

- **Sample data.** Charts, sparkline, heatmap, canvas and image get fixed sample data in the preview, so they are not empty. On the board they show your app's data.
- **Popups in their box.** Message box, toast and tooltip open over the screen on the board when your code shows them. In Studio they are drawn in their box so you can place them.
- **Lite widgets size themselves.** In lite, Studio sets only where a widget sits; its size is what lite draws.
- **Icons.** zerolag-ui's fonts have no Wi-Fi, bell or power symbol, so those icons show the nearest symbol that exists. Lite's 8x8 symbols have no star or power symbol either.
- **A widget type the toolkit does not have** (after switching to a board with the other edition) still shows as "?".

## Keyboard in dark themes

zerolag-ui commit `9752bf2` (in the pin above) fixed the keyboard in dark themes: the keys had the colour of the keyboard behind them, so the space bar looked like a gap and labels like **m** and the backspace sign ran together. Now each key is a little lighter, with a thin outline, and the space bar shows its open box sign. The button grid, the tab bar and message box buttons got the same look. The quick JS drawing (`editor/?renderer=js`) was changed to match, with zerolag-ui's own key layout.

| Before (`3211def`) | After (`15d9c18`) | JS drawing, after |
|---|---|---|
| ![before](screens/keyboard-dark-before.png) | ![after](screens/keyboard-dark-after.png) | <img src="screens/keyboard-js-fallback.png" width="320"> |

When the pin moved, the pixel test showed changes on 42 screens, all on the keyboard, the button grid, the tab view and the message box (the space sign alone in light themes); every other widget stayed the same. The engine was then built again from the new pin, and the test is back to 0 pixels differ.

## Build it yourself

```sh
git submodule update --init                 # zerolag-ui
# Emscripten (official emsdk), once:
git clone https://github.com/emscripten-core/emsdk.git && cd emsdk && ./emsdk install 7.0.5 && ./emsdk activate 7.0.5 && . ./emsdk_env.sh && cd ..
engine/build.sh wasm                        # editor/wasm/zerolag-ui.wasm
engine/build.sh native                      # build/compare (needs cc)
node tests/wasm.test.mjs                    # WebAssembly vs zerolag-ui's simulator
```

The built .wasm is also kept in the repo, so Studio works from any static web server without building. GitHub Actions builds it again from the pinned zerolag-ui and puts that build online.

## Engine files

| File | What it is |
|---|---|
| `engine/zs.h` | the scene format and the bridge's functions |
| `engine/parse.c` | reads the scene text (in place, no malloc) |
| `engine/full.c` | makes the 60 zerolag-ui widgets from the scene |
| `engine/lite.c` | makes the 46 zerolag-ui lite widgets (static `zll_obj`, as in a sketch) |
| `engine/pixels.c`, `engine/engine.h` | toolkit pixels to RGBA, sizes, letting animations finish |
| `engine/wasm.c` | the WebAssembly exports: `zs_scene_buf`, `zs_render`, `zs_pixels`, `zs_width`, `zs_height`, `zs_hit` |
| `engine/native/compare.c` | the same scene drawn by zerolag-ui's own simulator ports, for the test |
| `engine/build.sh` | builds `wasm` (emcc) or `native` (cc) |
| `editor/js/render/scene.js` | design screen → scene text |
| `editor/js/render/wasm.js` | loads the engine, draws, hit test, falls back to JS |

`zs_hit(x, y)` returns the widget under a point as zerolag-ui sees it (its real area after layout); the editor uses it for nothing yet, it is there for the later "click to test" mode.

---
<sub>© 2026 Araham Abeddin. Licensed under the Apache License 2.0.</sub>
