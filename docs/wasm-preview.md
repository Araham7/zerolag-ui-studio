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
| Engine file | `editor/wasm/zerolag-ui.wasm`, about 860 KB, full + lite and the icon fonts in one file. `zerolag-ui-world.wasm` (4 MB, 1.6 MB over the net) adds the fonts of 25 scripts, `zerolag-ui-cjk.wasm` (5.5 MB, 2.5 MB) also Chinese, Japanese, Korean. The editor loads those two only when a text needs them |
| Imports | none (no Emscripten JS glue, no WASI): loaded with plain `WebAssembly.instantiate` |
| Memory | no malloc: a 2 MB object pool, a 40-line draw buffer, 16 MB for own fonts, pictures and media files, 16 MB for what SVG, Lottie, video, 3D and effects need, and the RGBA picture are static |
| Biggest screen | 2048 px wide, 2048 x 1600 pixels; bigger custom screens use the JS drawing |
| zerolag-ui version | git submodule `third_party/zerolag-ui`, pinned to commit `e7d57c4` (no release tag yet; it moves to a tag later). It brought 16 new full and 5 new lite widgets, the 194 icons and the new shaper |
| Fallback | if the .wasm file can't load or a render fails, the phase 1 JS drawing is used; ⋯ menu → Preview switches between them, `editor/?renderer=js` opens with the JS drawing |

## Checked pixel for pixel

`tests/wasm.test.mjs` draws the same scenes twice: with the WebAssembly engine, and with **zerolag-ui's own simulator ports** (`ports/sim` for the full edition, `lite/sim` for lite) built natively with the C compiler of the PC (`engine/native/compare.c`). Every pixel must be the same.

| What | Screens | Result |
|---|---|---|
| All 93 full widgets, in all 20 themes, RGB565 480 x 320 | 260 | same |
| All 93 full widgets, XRGB8888 1024 x 600 | 5 | same |
| Hidden and disabled widgets | 1 | same |
| 194 icons; 192 + 67 lite icons | 8 | same |
| 19 texts (Hindi, Bangla, Urdu Naskh and Nastaliq, Chinese, mixed...) in 5 sizes | 19 | same |
| Own font and own icons | 2 | same |
| All 52 lite widgets, 3 OLED colors, 128 x 64, and 128 x 32 | 85 | same |
| Own pictures: every format, an animation; 1 bit on lite | 2 | same |
| Own icons on lite, 1-bit | 1 | same |
| Every widget with text, in a colour of its own, light and dark | 18 | same |
| Every part of every widget in a colour of its own, light and dark; an own theme | 27 | same |
| **Total** | **450 screens, 58 million pixels** | **0 pixels differ** |

The test runs in GitHub Actions on every push, before the site is put online.

60 of the widgets as the engine draws them (dark theme, 1024 x 600); the 16 newer ones are in [editor.md](editor.md#icons-languages-and-fonts):

![60 widgets](screens/wasm-full-all-60-widgets.png)

46 of the lite widgets on a 128 x 64 OLED:

![46 lite widgets](screens/wasm-lite-all-46-widgets.png)

## What the preview shows that you should know

- **Sample data.** Charts, sparkline, heatmap, canvas and image get fixed sample data in the preview, so they are not empty. On the board they show your app's data.
- **Popups in their box.** Message box, toast and tooltip open over the screen on the board when your code shows them. In Studio they are drawn in their box so you can place them.
- **Lite widgets size themselves.** In lite, Studio sets only where a widget sits; its size is what lite draws.
- **Icons.** They come from zerolag-ui's own icon fonts at 16 and 24 px, and from your own icons at 16 to 48 px; a bigger icon box does not make them bigger. Lite's *Symbol* widget has no star or power symbol and shows the nearest one.
- **Motor drive** shows "No data" until your code calls `zl_ui_drive_update()`, the same as on the board.
- **A widget type the toolkit does not have** (after switching to a board with the other edition) still shows as "?".

## Keyboard in dark themes

zerolag-ui commit `9752bf2` fixed the keyboard in dark themes: the keys had the colour of the keyboard behind them, so the space bar looked like a gap and labels like **m** and the backspace sign ran together. Now each key is a little lighter, with a thin outline, and the space bar shows its open box sign. The button grid, the tab bar and message box buttons got the same look. The quick JS drawing (`editor/?renderer=js`) was changed to match, with zerolag-ui's own key layout.

| Before (`3211def`) | After (`15d9c18`) | JS drawing, after |
|---|---|---|
| ![before](screens/keyboard-dark-before.png) | ![after](screens/keyboard-dark-after.png) | <img src="screens/keyboard-js-fallback.png" width="320"> |

When the pin moved, the pixel test showed changes on 42 screens, all on the keyboard, the button grid, the tab view and the message box (the space sign alone in light themes); every other widget stayed the same. The engine was then built again from the new pin, and the test is back to 0 pixels differ.

## Build it yourself

```sh
git submodule update --init                 # zerolag-ui
# Emscripten (official emsdk), once:
git clone https://github.com/emscripten-core/emsdk.git && cd emsdk && ./emsdk install 7.0.5 && ./emsdk activate 7.0.5 && . ./emsdk_env.sh && cd ..
engine/build.sh wasm                        # editor/wasm/*.wasm
engine/build.sh native                      # build/compare (needs cc)
node tests/wasm.test.mjs                    # WebAssembly vs zerolag-ui's simulator
```

No Emscripten? `pip install ziglang`, then `ZIG="python3 -m ziglang" engine/build.sh wasm` builds the same engine with zig's clang.

The built .wasm is also kept in the repo, so Studio works from any static web server without building. GitHub Actions builds it again from the pinned zerolag-ui and puts that build online.

## Engine files

| File | What it is |
|---|---|
| `engine/zs.h` | the scene format and the bridge's functions |
| `engine/parse.c` | reads the scene text (in place, no malloc) |
| `engine/full.c` | makes the 93 zerolag-ui widgets from the scene |
| `engine/lite.c` | makes the 52 zerolag-ui lite widgets (static `zll_obj`, as in a sketch) |
| `engine/fonts.c` | adds icon and script fonts by name, reads the design's own fonts and icons |
| `engine/pixels.c`, `engine/engine.h` | toolkit pixels to RGBA, sizes, letting animations finish |
| `engine/wasm.c` | the WebAssembly exports: `zs_scene_buf`, `zs_render`, `zs_pixels`, `zs_width`, `zs_height`, `zs_hit` |
| `engine/native/compare.c` | the same scene drawn by zerolag-ui's own simulator ports, for the test |
| `engine/build.sh` | builds `wasm` (emcc) or `native` (cc) |
| `editor/js/render/scene.js` | design screen → scene text |
| `editor/js/render/wasm.js` | loads the engine, draws, hit test, falls back to JS |

`zs_hit(x, y)` returns the widget under a point as zerolag-ui sees it (its real area after layout); the editor uses it for nothing yet, it is there for the later "click to test" mode.

---
<sub>© 2026 Araham Abeddin. Licensed under the Apache License 2.0.</sub>
