<p align="center">
  <img src="assets/icon/zerolag-ui-studio-256.png" alt="zerolag-ui Studio icon" width="128" height="128">
</p>

<h1 align="center">zerolag-ui Studio</h1>

**A drag-and-drop UI designer in the browser for [zerolag-ui](https://github.com/Araham7/zerolag-ui).** It runs on a phone, tablet, laptop or PC, with nothing to install.

Put widgets on a screen, set their properties, switch boards and themes, then (in the next phases) see the real zerolag-ui rendering and export a clean C, Arduino, ESP-IDF or STM32 project.

> **Status: phase 1 (the editor) works.** Drag and drop, move, resize, snap, properties, layers, screens, undo / redo, save / open, autosave, 11 boards, 20 themes, zerolag-ui (60 widgets) and zerolag-ui lite (46 widgets). The WebAssembly preview and code export are the next phases. Roadmap below.

**Open it:** https://araham7.github.io/zerolag-ui-studio/ (once GitHub Pages is on, see [Hosting](#hosting)).

<p align="center">
  <img src="docs/screens/pc-1920x1080.png" alt="Studio on a PC" width="640"><br>
  <img src="docs/screens/tablet-820x1180.png" alt="Studio on a tablet" height="360">
  <img src="docs/screens/phone-390x844-widgets.png" alt="Studio on a phone" height="360">
</p>

## What you can do now

1. Pick a board: ESP32, ESP32-S3, RP2040, STM32F429, Raspberry Pi, Linux framebuffer, ZeroLag OS phone, Arduino Uno / Nano / Mega, or any custom size. Uno, Nano and Mega switch to zerolag-ui lite and show the 1-bit OLED look.
2. Drag widgets from the list onto the screen (or tap one to add it on a phone): all 60 zerolag-ui widgets, or the 46 of zerolag-ui lite.
3. Move and resize them with snap to grid, select several with a box, align them, change the order in the layers list.
4. Set each widget's C name, position, size and its own settings (text, min / max / value, items, kind, color...).
5. Add screens, try the 20 zerolag-ui themes, switch the editor between light and dark.
6. Undo / redo everything, save the design as a `.design.json` file and open it again. The open design is saved in the browser by itself.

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
        T1["zerolag-ui<br/>60 widgets, 20 themes"]
        T2["zerolag-ui lite<br/>46 widgets, OLED"]
        B["Boards"]
        X["Exporters (phase 3)"]
    end
    U["You: drag, tap, type"] --> UI["Editor panels<br/>widgets, canvas,<br/>layers, properties"]
    UI --> C --> M --> E --> UI
    E --> R["Renderer<br/>phase 1: JS canvas<br/>phase 2: WebAssembly"]
    L --> T1 & T2 & B & X
    M --> S["Autosave + .design.json"]
```

Studio is a small core with everything else as plugins, so a new widget, board, export target or another UI library (for example LVGL, with its MIT credit) is added without changing the core. Details: [docs/architecture.md](docs/architecture.md). Design file format: [docs/design-format.md](docs/design-format.md). Icon: [docs/icon.md](docs/icon.md).

It is Studio's own web app first (GitHub Pages, every device). The core and editor are plain JS modules, so a thin VS Code extension can wrap them later.

## Folder layout

```
index.html        sends the browser to editor/
editor/           the web app: index.html, css/, js/ (no framework, no library)
  js/core/        design model, command bus, event bus, plugin loader
  js/render/      renderer interface + phase 1 canvas renderer
  js/ui/          canvas, widget list, layers, properties
  plugins/        built-in plugins: zerolag-ui, zerolag-ui-lite, boards
tests/            core tests (node tests/core.test.mjs)
tools/            devices.html: the editor at phone, tablet, laptop, PC size
assets/icon/      app icon: SVG master, PNG sizes, favicon.ico
docs/             architecture, editor guide, design format, icon, screenshots
.github/workflows pages.yml: checks + deploy to GitHub Pages
```

## Run it on your computer

Any static web server in the repo folder works, for example:

```sh
python3 -m http.server 8000
# then open http://localhost:8000/editor/
```

(Opening `editor/index.html` straight from the disk does not work, because browsers do not load JS modules from `file://`.)

Tests: `node tests/core.test.mjs` (Node 18 or newer, no packages).

## Hosting

`.github/workflows/pages.yml` checks the code and puts the site on GitHub Pages on every push to `main`. It needs one setting, once, by the repo owner: **Settings → Pages → Build and deployment → Source: GitHub Actions**. After that the site is at https://araham7.github.io/zerolag-ui-studio/.

## Roadmap

```mermaid
flowchart TD
    S0["Architecture docs, icon, license"] --> S1["Phase 1: editor (done)<br/>phone, tablet, laptop, PC"]
    S1 --> S2["Phase 2: WebAssembly preview<br/>real zerolag-ui drawing"]
    S2 --> S3["Phase 3: code export<br/>C, Arduino, ESP-IDF, STM32,<br/>PlatformIO, Linux, ZeroLag OS"]
    S3 --> S4["Phase 4: variables and<br/>no-code events"]
    S4 --> S5["Phase 5: flash / RAM meter"]
    S5 --> S6["Phase 6: image and font converter,<br/>theme editor, languages"]
    S6 --> S7["Phase 7: LVGL plugin,<br/>VS Code extension"]
```

## License

zerolag-ui Studio is © 2026 Araham Abeddin and licensed under the **Apache License 2.0** ([LICENSE](LICENSE)).

- Free to use, change and ship, also in commercial products.
- Anyone who passes Studio on, changed or not, must keep the [NOTICE](NOTICE) file and the credit to **Araham Abeddin**, and must mark changed files.
- **Code that Studio generates from your own design is yours**, with no license condition and no credit needed.
- Plugins for other libraries keep their own license; Studio lists each one on its About page and in `THIRD_PARTY_NOTICES` in exports.

## Related

- [zerolag-ui](https://github.com/Araham7/zerolag-ui): the UI toolkit itself (C99, 60 widgets, 20 themes, no malloc, lite edition for Uno / Nano / Mega).
- [ZeroLag OS](https://github.com/Araham7/zerolag-os): the phone OS that zerolag-ui was made for.

---
<sub>© 2026 Araham Abeddin. Licensed under the Apache License 2.0.</sub>
