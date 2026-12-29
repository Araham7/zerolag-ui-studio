<p align="center">
  <img src="assets/icon/zerolag-ui-studio-256.png" alt="zerolag-ui Studio icon" width="128" height="128">
</p>

<h1 align="center">zerolag-ui Studio</h1>

**A drag-and-drop UI designer in the browser for [zerolag-ui](https://github.com/Araham7/zerolag-ui).** It runs on a phone, tablet, laptop or PC, with nothing to install.

Put widgets on a screen, set their properties, switch boards and themes, and see them drawn by **the real zerolag-ui C code in WebAssembly**, so the preview has the board's own pixels. Then **export the code** for plain C, Arduino, ESP-IDF, STM32 or Linux, or let **an AI tool design it for you** through Studio's MCP server.

> **Status: phase 1 (the editor), phase 2 (WebAssembly preview) and phase 3 (code export + AI tools) work.** Drag and drop, move, resize, snap, properties, layers, screens, undo / redo, one-tap delete button, save / open, autosave, any display shape (round, polygon, custom, SVG), 12 boards, 20 themes, zerolag-ui (80 widgets) and zerolag-ui lite (52 widgets), 194 icons with a picker, Hindi, Urdu, Bangla and 20+ languages, Google Fonts and your own SVG icons, your own pictures with a built-in image editor and Icon Maker, all drawn by zerolag-ui itself and checked pixel for pixel against zerolag-ui's own simulator. Code export to 6 targets, built in CI with gcc, arm-none-eabi-gcc, arduino-cli (AVR, ESP32) and ESP-IDF, with the exported code drawing the preview's pixels (379 screens, 0 pixels differ). A round or shaped display goes into the exported code as a table, so zerolag-ui draws and sends only what the glass shows; each board gets zerolag-ui's own driver (ILI9341, ST7789, ST7796S, GC9A01). A Command API and an MCP server let AI tools drive Studio. Roadmap below.

**Open it:** https://araham7.github.io/zerolag-ui-studio/ · **zerolag-ui docs:** https://araham7.github.io/zerolag-ui/

<p align="center">
  <img src="docs/screens/wasm-vs-js-side-by-side.png" alt="Phase 1 JS drawing vs real zerolag-ui in WebAssembly" width="560"><br>
  <img src="docs/screens/pump-hindi-laptop.png" alt="A pump station in Hindi: app bar, tank, scope, alarms" width="640"><br>
  <img src="docs/screens/wasm-pc-1920x992.png" alt="Studio on a PC" width="640"><br>
  <img src="docs/screens/export-laptop-esp-idf.png" alt="Export code dialog" width="640"><br>
  <img src="docs/screens/export-ai-fan-main.png" alt="Fan controller made by an AI through the MCP server" height="300">
  <img src="docs/screens/export-ai-fan-settings.png" alt="Its settings screen" height="300">
  <img src="docs/screens/export-phone-esp-idf.png" alt="Export dialog on a phone" height="300"><br>
  <img src="docs/screens/tablet-820x1180.png" alt="Studio on a tablet" height="360">
  <img src="docs/screens/phone-390x844-widgets.png" alt="Studio on a phone" height="360">
  <br><img src="docs/screens/part-colours.png" alt="A colour for every part of a widget" width="480">
  <br><img src="docs/screens/images-effects.png" alt="The image editor with its effects" width="480">
  <img src="docs/screens/icon-maker-phone.png" alt="The Icon Maker on a phone" height="280">
  <br><img src="docs/screens/shape-laptop-circle-watch.png" alt="Round watch display" width="320">
  <img src="docs/screens/shape-laptop-svg-warning.png" alt="Custom display shape from an SVG, with warnings" width="320">
  <br><img src="docs/screens/grid-laptop-crosses.png" alt="Grid: crosses in amber" width="320">
  <img src="docs/screens/grid-laptop-major-minor.png" alt="Grid: major + minor lines in mm" width="320">
</p>

## What you can do now

1. Pick a board: ESP32, ESP32-S3, ESP32 + GC9A01 round, RP2040, STM32F429, Raspberry Pi, Linux framebuffer, ZeroLag OS phone, Arduino Uno / Nano / Mega, or any custom size. Uno, Nano and Mega switch to zerolag-ui lite and show the 1-bit OLED look.
2. Drag widgets from the list onto the screen (or tap one to add it on a phone): all 93 zerolag-ui widgets, or the 52 of zerolag-ui lite.
3. Move and resize them with snap to grid, select several with a box, align them, change the order in the layers list.
4. Set each widget's C name, position, size and its own settings (text, min / max / value, items, kind, color...).
5. Add screens, try the 20 zerolag-ui themes, switch the editor between light and dark.
6. Undo / redo everything, save the design as a `.design.json` file and open it again. The open design is saved in the browser by itself.
7. See the screen exactly as the board draws it: the canvas is drawn by zerolag-ui compiled to WebAssembly (full edition, and lite for Uno / Nano / Mega). Details: [docs/wasm-preview.md](docs/wasm-preview.md).
8. Set the background grid your way: unit (px, mm or inch, using the board's real pixel density), spacing, style (lines, dots, crosses, major + minor lines), colour and opacity. Snap follows the grid. The grid is only for the editor: it is never drawn into the preview or the code. Details: [docs/editor.md](docs/editor.md#what-you-can-do).
9. Delete the selected widget with one tap on the red 🗑 button next to it (also Delete / Backspace, or Delete in Properties). Undo brings it back.
10. Design for any display shape: rectangle, rounded rectangle, circle, ellipse, regular polygon (3 to 12 sides, any rotation), or your own shape (tap the points, or paste / import an SVG). The part the panel does not show is dimmed, and widgets outside the shape get a red box and a warning. The export puts the shape into the code (`ui_visible_rows`), so zerolag-ui does not draw or send the hidden part (about 22% less work on a round 240 x 240 panel). Details: [docs/display-shapes.md](docs/display-shapes.md). Try the round watch example: https://araham7.github.io/zerolag-ui-studio/editor/?example=round-watch
11. Put widgets on a circle or an arc in one step (watch dial, round menu) with **Arrange on a circle**. On a touch screen, **Select several** in the bar above the screen lets you tap more than one widget.
12. **Export code** for plain C, Arduino (ESP32, RP2040), Arduino Uno / Nano / Mega (zerolag-ui lite), ESP-IDF, STM32 (CMake) or Linux framebuffer: `ui_gen.c` / `ui_gen.h` with your screens, a `ui_user.c` for your own code that is never written over, a variable for every value widget and a hook for every event, and the flash / RAM the design needs. Download a `.zip`, an update with only `ui_gen`, or write into a folder. Every target is built in CI with the real compiler, and the exported code draws exactly the preview's pixels. Details: [docs/export.md](docs/export.md).
13. **Give a widget its own look:** gradients, glow, shadows, outlines, border sides, a picture behind it, and another look while it is pressed or on.
14. **Make it work without code:** give a widget or a screen events (tap: go to a screen with a movement, swipe: back, switch: hide a widget, +5, change the theme), then press **Play** and use it like the real app. The export does the same. Variables let a slider, a gauge and a text show one value, and the app can have several languages.
15. **Animations, spacing, knobs:** move, fade and turn several widgets on one time line; padding, margins and size limits; a group of widgets for each rotary knob; copy and paste in text areas; a picture of the screen on the SD card; a speed monitor. Details: [docs/editor.md](docs/editor.md#animations).
16. **Two or three displays on one board:** each with its own screens and theme, one variable for all of them. The export has the pins and the code that switches between them. Try it: https://araham7.github.io/zerolag-ui-studio/editor/?example=two-displays ([docs/editor.md](docs/editor.md#more-than-one-display)).
17. **Widgets in widgets, and live data without code:** fifteen boxes hold other widgets: tabs, drawer, bottom sheet, popup, split view, grid, carousel, steps (try `editor/?example=boxes`); drag a chart onto a tab; a variable then fills the chart, writes the log and raises the alarm above 80; one keyboard types into the text area you tap; a PIN entry with a ✓ button that knows its PIN. Try it (PIN 2580): https://araham7.github.io/zerolag-ui-studio/editor/?example=live-tabs ([docs/editor.md](docs/editor.md#widgets-inside-widgets)).
18. **Paint your own pictures:** 11 brushes, 27 shapes, fill, text in any language, free selection and layers ([docs/images.md](docs/images.md#paint)).
19. **SVG, Lottie, video, 3D and effects:** drop a file, or let Studio make any video ready for the board; turn, blend, blur, mask and fade any widget ([docs/editor.md](docs/editor.md#svg-lottie-video-and-3d)).
20. **Write your C code in Studio:** an editor that knows every zerolag-ui function and your widgets, finds mistakes while you write, and takes **extensions**: your own, or themes, snippets and languages of VS Code ([docs/code.md](docs/code.md)).
21. **Let an AI design it:** an MCP server (`tools/mcp/server.mjs`) gives Claude or any MCP client Studio's commands: list boards and widgets, add and change widgets, add React icons, Google Fonts and pictures, look at the real pixels (`renderPreview`), export the code. With the **AI live link** the AI works in your open tab and you can undo every change. No API key is stored anywhere. Details: [docs/mcp.md](docs/mcp.md), [docs/api.md](docs/api.md). Example made this way: https://araham7.github.io/zerolag-ui-studio/editor/?example=ai-fan
22. **Icons, languages, fonts:** a keyboard can have up to 16 of 77 languages (try `editor/?example=keyboards`). pick from zerolag-ui's 194 icons, or write `:save: Save` in any text. Write Hindi, Urdu, Bangla or 20+ other languages in any text and the export adds the fonts. The **Icons** panel also takes [React Icons](https://react-icons.github.io/react-icons/) by name (`LuHouse`, or paste the import line) and your own SVG; the **Fonts** panel shows all Google Fonts in their own letters and takes font files. Details: [docs/fonts-and-icons.md](docs/fonts-and-icons.md). Example: https://araham7.github.io/zerolag-ui-studio/editor/?example=pump-hindi
23. **Pictures:** open a JPG, PNG, WebP, HEIC, AVIF, GIF, SVG, PDF page, BMP, TIFF, PSD and more (file, drag and drop, or paste) in the **image editor**: resize, crop, flip, turn to any angle with a gauge, enhance, edge detection, negative, remove background, 30 effects, drawing, copy and paste. Put it on the screen as RGB565, RGB332, a palette of 2 to 256 colours, gray or 1 bit (also on an Uno's OLED), play a GIF, or save it as one of 12 file types or as C code for TFT_eSPI, Adafruit GFX, U8g2, LVGL and zerolag-ui. The **Icon Maker** draws your own icons pixel by pixel, at 8 to 48 pixels or any size of your own up to 256 x 256. Details: [docs/images.md](docs/images.md).
24. **A colour for every part:** knob, filled and empty part, background, frame, header, lines, text... of every widget, or your own theme for the whole app: [docs/editor.md](docs/editor.md#colours-of-the-parts).
25. **Colours, the same in every browser:** one colour wheel everywhere, with every HTML / CSS colour code, all 148 names, RGB565 for C code and the colour your board really shows ([docs/editor.md](docs/editor.md#colours)). Dropdowns, sliders, fonts, pictures and saved files are Studio's own, so Chrome, Firefox and Safari give the same result, checked byte by byte in all three engines.

Full guide with all keys and touch gestures: [docs/editor.md](docs/editor.md).

## How it works

```mermaid
flowchart LR
    subgraph CORE["Core"]
        M["Design model<br/>versioned JSON"]
        C["Command bus<br/>undo / redo"]
        E["Event bus"]
        L["Plugin loader"]
    end
    subgraph PLUG["Plugins"]
        T1["zerolag-ui<br/>93 widgets, 20 themes"]
        T2["zerolag-ui lite<br/>52 widgets, OLED"]
        B["Boards"]
        GS["Grid styles<br/>lines, dots, crosses,<br/>major + minor"]
        DS["Display shapes<br/>rect, rounded, circle,<br/>ellipse, polygon, custom"]
        X["Exporters<br/>C, Arduino, ESP-IDF,<br/>STM32, Linux"]
    end
    M --> G["Code generator<br/>IR -> zerolag-ui / lite emitter"]
    G --> X
    X --> ZIP["ui_gen.c, ui_gen.h,<br/>ui_user.c (yours), project"]
    AI["AI tool"] --> MCP["MCP server<br/>tools/mcp"] --> API["Command API<br/>JSON Schema"] --> C
    U["You: drag, tap, type"] --> UI["Editor panels<br/>widgets, canvas,<br/>layers, properties"]
    UI --> C --> M --> E --> UI
    E --> R["Renderer<br/>zerolag-ui in WebAssembly<br/>(JS drawing as fallback)"]
    R --> W["engine/ bridge (C)<br/>+ zerolag-ui submodule"]
    L --> T1 & T2 & B & GS & DS & X
    GS --> UI
    DS --> UI
    M --> S["Autosave + .design.json"]
```

Studio is a small core with everything else as plugins, so a new widget, board, export target or another UI library (for example LVGL, with its MIT credit) is added without changing the core. Details: [docs/architecture.md](docs/architecture.md). WebAssembly preview: [docs/wasm-preview.md](docs/wasm-preview.md). Fonts, languages, icons: [docs/fonts-and-icons.md](docs/fonts-and-icons.md). Images: [docs/images.md](docs/images.md). Design file format: [docs/design-format.md](docs/design-format.md). Code export: [docs/export.md](docs/export.md). Command API: [docs/api.md](docs/api.md). MCP server for AI tools: [docs/mcp.md](docs/mcp.md). Display shapes: [docs/display-shapes.md](docs/display-shapes.md). Icon: [docs/icon.md](docs/icon.md).

It is Studio's own web app first (GitHub Pages, every device). The core and editor are plain JS modules, so a thin VS Code extension can wrap them later.

## Folder layout

```
index.html        sends the browser to editor/
editor/           the web app: index.html, css/, js/ (no framework)
  js/core/        design model, command bus, event bus, plugin loader, icons + languages + fonts (text.js)
  js/render/      renderer interface, WebAssembly renderer (wasm.js, scene.js), JS fallback
  js/ui/          canvas, widget list, layers, properties, export dialog + AI live link
  js/image/       image editor, Icon Maker, image formats and effects
  js/gen/         code generator: IR, zerolag-ui and lite emitters, measured flash / RAM sizes, zip
  js/api/         Command API (JSON Schema per command), headless core for Node, live link
  plugins/        built-in plugins: zerolag-ui, zerolag-ui-lite, boards, grid-styles, display-shapes, exporters
  examples/       example designs (editor/?example=round-watch, ?example=ai-fan, ?example=two-displays, ?example=live-tabs, ?example=boxes, ?example=keyboards)
  wasm/           the engine (built by engine/build.sh): zerolag-ui.wasm, -world (+ 25 scripts), -cjk (+ Chinese, Japanese, Korean)
  vendor/         libraries for PDF, SVG, HEIC, WebP... and fonts, each with its license
engine/           the C bridge between a design and zerolag-ui, build script, native checker
third_party/      zerolag-ui as a git submodule, pinned to one commit
tests/            core tests, WebAssembly vs zerolag-ui simulator, exported code vs preview
                  (pixel for pixel, events), Command API + MCP server
tools/            mcp/: the MCP server for AI tools; measure-sizes.mjs, export-examples.mjs;
                  devices.html: the editor at phone, tablet, laptop, PC size (&example=round-watch works too)
assets/icon/      app icon: SVG master, PNG sizes, favicon.ico
docs/             architecture, editor guide, design format, display shapes, icon, screenshots
.github/workflows pages.yml: checks + deploy to GitHub Pages; export.yml: builds every export target
```

## Run it on your computer

Any static web server in the repo folder works, for example:

```sh
python3 -m http.server 8000
# then open http://localhost:8000/editor/
```

(Opening `editor/index.html` straight from the disk does not work, because browsers do not load JS modules from `file://`.)

Clone with the submodule: `git clone --recursive https://github.com/Araham7/zerolag-ui-studio.git` (or `git submodule update --init` after a plain clone).

Tests: `node tests/core.test.mjs`, `node tests/nest.test.mjs`, `node tests/color.test.mjs`, `node tests/image.test.mjs`, `node tests/paint.test.mjs`, `node tests/api.test.mjs`, and `node tests/export.test.mjs` (also needs a C compiler) (Node 18 or newer, no packages). The WebAssembly engine is already built in `editor/wasm/`; to build and check it yourself (Emscripten + a C compiler), see [docs/wasm-preview.md](docs/wasm-preview.md#build-it-yourself).

## Hosting

`.github/workflows/pages.yml` checks the code, builds the WebAssembly engine from the pinned zerolag-ui, checks it pixel for pixel against zerolag-ui's simulator, and then puts the site on GitHub Pages on every push to `main`. (Setting of the repo: **Settings → Pages → Source: GitHub Actions**.) The site is at https://araham7.github.io/zerolag-ui-studio/.

## Roadmap

```mermaid
flowchart TD
    S0["Architecture docs, icon, license"] --> S1["Phase 1: editor (done)<br/>phone, tablet, laptop, PC"]
    S1 --> S2["Phase 2: WebAssembly preview (done)<br/>real zerolag-ui drawing"]
    S2 --> S3["Phase 3: code export (done)<br/>C, Arduino, ESP-IDF, STM32, Linux<br/>+ Command API, MCP server for AI"]
    S3 --> S4["Phase 4: events without code,<br/>variables, languages (done)"]
    S4 --> S5["Phase 5: in-Studio AI panel,<br/>PlatformIO and ZeroLag OS targets"]
    S5 --> S6["Phase 6: theme editor<br/>(fonts, languages, icons,<br/>images and image editor: done)"]
    S6 --> S7["Phase 7: LVGL plugin,<br/>VS Code extension"]
```

## License

zerolag-ui Studio is © 2026 Araham Abeddin and licensed under the **Apache License 2.0** ([LICENSE](LICENSE)).

- Free to use, change and ship, also in commercial products.
- Anyone who passes Studio on, changed or not, must keep the [NOTICE](NOTICE) file and the credit to **Araham Abeddin**, and must mark changed files.
- **Code that Studio generates from your own design is yours**, with no license condition and no credit needed. The [zerolag-ui](https://github.com/Araham7/zerolag-ui) library that it calls is under the Apache License 2.0 too: keep its LICENSE and NOTICE with your product.
- Files and letters inside Studio are handled by open source libraries and fonts (resvg, PDFium, libwebp, libavif, MozJPEG, pdf.js, libheif, HarfBuzz, Inter, Noto and others), kept with their licenses in [`editor/vendor/`](editor/vendor/README.md). They are not in your exports.
- Plugins for other libraries keep their own license; Studio lists each one on its About page and in `THIRD_PARTY_NOTICES` in exports.

## Related

- [zerolag-ui](https://github.com/Araham7/zerolag-ui): the UI toolkit itself (C99, 93 widgets, 20 themes, no malloc, lite edition for Uno / Nano / Mega).
- [ZeroLag OS](https://github.com/Araham7/zerolag-os): the phone OS that zerolag-ui was made for.

---
<sub>© 2026 Araham Abeddin. Licensed under the Apache License 2.0.</sub>
