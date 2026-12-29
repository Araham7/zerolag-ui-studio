# zerolag-ui Studio: architecture (v2)

> **Status.** Phase 1 (the editor, [editor.md](editor.md)), phase 2 (the WebAssembly preview, [wasm-preview.md](wasm-preview.md)) and phase 3 (code export, [export.md](export.md), with the [Command API](api.md) and the [MCP server](mcp.md) for AI tools) are built. Variables and no-code events come next. This file is updated in the same push as every change.

Studio is a **small core with everything else as plugins**. A new widget, board, export target or a whole other UI library (for example LVGL) is added as a plugin, without changing the core.

## Decision: own web app first, VS Code later

- Studio is its **own standalone web app**, hosted on GitHub Pages. It opens from a link on a phone, tablet, laptop or PC, with nothing to install, and it can also run on ZeroLag OS.
- The core and the editor are plain JavaScript modules (no framework; the libraries in `editor/vendor/` are loaded only when a file needs them). A **VS Code extension** comes later as a thin wrapper that opens the same modules inside a VS Code webview. An Arduino IDE wrapper may follow the same way.
- So the work is done once, and every place where Studio runs shows the same editor.

```mermaid
flowchart LR
    M["core + editor<br/>(plain JS modules)"] --> W["Web app<br/>GitHub Pages<br/>phone, tablet, laptop, PC"]
    M -. "later" .-> V["VS Code extension<br/>(thin webview wrapper)"]
    M -. "maybe" .-> A["Arduino IDE wrapper"]
```

## The four layers

```mermaid
flowchart TD
    subgraph CORE["1. Core (small, stable)"]
        DM["Design model<br/>versioned JSON + migrations"]
        CB["Command bus<br/>every change is a command<br/>= undo / redo"]
        EB["Event bus<br/>changed, selected, board, theme"]
        PL["Plugin loader<br/>reads manifest.json,<br/>checks apiVersion"]
    end
    subgraph PLUG["2. Plugins"]
        TK["Toolkit<br/>zerolag-ui, zerolag-ui lite, LVGL"]
        WP["Widget pack<br/>widgets, properties, events,<br/>flash / RAM cost"]
        BD["Board<br/>Uno, ESP32, STM32, RPi, phone..."]
        EX["Exporter<br/>Arduino, ESP-IDF, STM32,<br/>PlatformIO, Linux, ZeroLag OS"]
        TL["Tool panel<br/>theme editor, image and<br/>font converter"]
        IM["Importer<br/>other design files"]
    end
    subgraph PREV["3. Preview"]
        R["Renderer interface"]
        PH["JS canvas renderer<br/>(fallback)"]
        WA["zerolag-ui in WebAssembly<br/>(board pixels, default)"]
    end
    subgraph GEN["4. Code generator"]
        IR["Common IR<br/>(screens, widgets, props, events)"]
        EM["Per-toolkit emitter"]
        OUT["ui_gen.c / ui_gen.h (always new)<br/>ui_user.c (never overwritten)<br/>THIRD_PARTY_NOTICES"]
    end
    PL --> TK & WP & BD & EX & TL & IM
    CB --> DM
    DM --> EB
    EB --> R
    R --> WA
    R -.-> PH
    DM --> IR --> EM --> OUT
    TK --> EM
    EX --> OUT
```

### 1. Core

The core knows nothing about any one widget, board or library. It has these parts:

| Part | File | What it does |
|---|---|---|
| Design model | `editor/js/core/model.js` | The design as one JSON object. Has a `format` and a `version`. `migrate()` brings old files up to the current version, so old designs always open. `validate()` checks a file before it is opened. See [design-format.md](design-format.md). |
| Command bus | `editor/js/core/commands.js` | Every change (add, delete, move, resize, set a property, reorder, add a screen, change board or theme) is a command with `do` and `undo`. The bus keeps the undo and redo lists. A drag shows live and becomes **one** command when it ends. |
| Event bus | `editor/js/core/events.js` | Parts talk through events (`design:changed`, `selection:changed`, `screen:changed`...), so the canvas, layers and properties panels do not depend on each other. |
| Icons and Fonts panels | `editor/js/ui/assets.js` | The two panels. `core/react-icons.js` turns a React Icons name into Iconify names; `data/google-fonts.json` is the font list, made by `tools/make-font-list.mjs`. |
| Code window | `editor/js/ide/`, `editor/js/core/code.js`, `ext.js` | `code.js` (your files in the design, the C check, names of a header) and `ext.js` (package.json, themes, snippets) run in Node.js too; `edit.js` (CodeMirror, completion, themes, grammars), `host.js` (the closed box of extensions), `store.js` (installed ones), `app.js` (the window). Loaded when it is opened. See [code.md](code.md). |
| Image editor and Icon Maker | `editor/js/image/` | `ops.js` (changes and effects), `formats.js` (pixel formats, files, C code), `codecs.js` (SVG, PDF, JPG, WebP, AVIF, HEIC, text), `icc.js` (colour profiles), `open.js` (any file -> picture), `brush.js` (pen and shapes), `draw.js` (icons and letters), `store.js` and `design.js` (pictures in a design), `editor.js` and `panel.js` (the UI). All but `editor.js` and `panel.js` also run in Node.js. See [images.md](images.md). |
| Icons and fonts from the internet | `editor/js/core/online.js` | Iconify and Google Fonts, for the panels and for the Command API. The pictures are drawn by `core/raster.js`, in the browser and in Node.js. |
| Own controls | `editor/js/ui/controls.js`, `colorwheel.js`, `clipboard.js`, `editor/js/core/color.js` | Dropdowns, colour wheel, sliders, tooltips and paste box, the same in every browser. Panels write a plain `<select>` or `<input type="color">`; `controls.js` puts Studio's control in front of it. |
| Icons, languages, fonts | `editor/js/core/text.js` | Turns icon names into characters, finds the scripts in the texts, and says which fonts the preview and the code must add. Holds the format of own fonts and icons. See [fonts-and-icons.md](fonts-and-icons.md). |
| Plugin loader | `editor/js/core/plugins.js` | Reads each plugin's `manifest.json`, checks `apiVersion`, loads its JS module and registers what it gives. Keeps the license and credit of every plugin for the About page. |

### 2. Plugins

Every plugin is a folder with a `manifest.json` and one JS module. The kinds:

| Kind | Gives | Built-in examples |
|---|---|---|
| `toolkit` | which widget pack, how to draw, how to emit code | zerolag-ui (93 widgets), zerolag-ui lite (52 widgets) |
| `widget-pack` | widgets: name, group, default size, properties, events, flash / RAM cost | inside each toolkit plugin |
| `board` | chip, flash, RAM, screen size, color format, touch, which toolkit | ESP32, STM32, RP2040, Raspberry Pi, Linux, ZeroLag OS phone, Arduino Uno / Nano / Mega |
| `exporter` | turns the IR and the emitter's files into a project for one build system: `{ id, name, editions, description, project(ir, ui) }` | plain C, Arduino (32-bit), Arduino Uno / Nano / Mega (lite), ESP-IDF, STM32 (CMake), Linux framebuffer (`editor/plugins/exporters/`) |
| `tool` | an extra panel | (later) theme editor, image and font converter |
| `importer` | reads another file format into a design | (later) |
| `display-shape` | a display shape: turns its settings into an outline polygon; Studio dims what is outside it and warns about widgets outside; the export writes it as a visible rows table for zerolag-ui (see [display-shapes.md](display-shapes.md)) | rectangle, rounded rectangle, circle, ellipse, regular polygon, custom (points or SVG) |
| `grid-style` | an editor grid look: draws one SVG tile, repeated by the browser (editor only, never in the preview or exported code) | lines, dots, crosses, major + minor lines |

Example `manifest.json` (this is the real one of the built-in zerolag-ui plugin):

```json
{
  "id": "zerolag-ui",
  "name": "zerolag-ui",
  "kind": "toolkit",
  "version": "0.1.0",
  "apiVersion": 1,
  "entry": "plugin.js",
  "edition": "full",
  "license": "Apache-2.0",
  "credit": "zerolag-ui, © 2026 Araham Abeddin",
  "homepage": "https://github.com/Araham7/zerolag-ui"
}
```

Fields: `id` (unique, lower case), `name`, `kind`, `version` (of the plugin), `apiVersion` (the core API it was written for; the loader refuses a plugin it does not support), `entry` (the JS module), `license` (SPDX name), `credit` (the line shown on the About page and in exports), `homepage`.

### 3. Preview

The editor never draws widgets itself. It calls a **renderer** with this small interface (`editor/js/render/renderer.js`):

```js
renderer.draw(ctx, design, screen)   // draw one screen (ctx scaled to design pixels)
renderer.theme(design)               // colors + sizes in use
renderer.hit(screen, x, y)           // WebAssembly renderer: widget under a point, as the toolkit sees it
```

- **WebAssembly renderer (phase 2, default):** `editor/js/render/wasm.js` sends the screen as a small scene text to zerolag-ui compiled to WebAssembly (`editor/wasm/zerolag-ui.wasm`, built from `engine/` and the pinned `third_party/zerolag-ui` submodule). zerolag-ui draws through its normal display port into a pixel buffer that the editor shows. It is the same C code as on the board, checked pixel for pixel against zerolag-ui's own simulator. Full story: [wasm-preview.md](wasm-preview.md).
- **JS canvas renderer (phase 1, fallback):** draws each widget in plain JS with the theme colors, close to the real look but not pixel exact. It is used if the engine can't load, for screens bigger than the engine takes, and when you pick it in ⋯ → Preview.
- The built-in engine runs on the page itself, because one screen draws in a few milliseconds and the canvas needs the picture at once while you drag. It has no imports, so it can't reach anything outside its own memory; a WebAssembly trap is caught and the JS renderer takes over. Toolkit plugins from others (for example LVGL) will run in a Web Worker as a sandbox.

### 4. Code generator (phase 3, built)

```mermaid
flowchart LR
    D["design.json"] --> IR["Common IR<br/>screens, widgets,<br/>properties, events,<br/>variables"]
    IR --> E1["zerolag-ui emitter"]
    IR --> E2["zerolag-ui lite emitter"]
    IR --> E3["LVGL emitter (plugin)"]
    E1 & E2 & E3 --> X["Exporter plugin<br/>Arduino / ESP-IDF / STM32 /<br/>PlatformIO / Linux / ZeroLag OS"]
    X --> Z["project folder or zip"]
```

- The design is first turned into a common IR, then the toolkit's emitter writes C from it. A new library needs only a new emitter, not a new generator.
- `ui_gen.c` and `ui_gen.h` are written new on every export. **`ui_user.c` is never overwritten**: your own code (read a sensor, drive a motor) lives there and stays.
- Every export gets a `THIRD_PARTY_NOTICES` file with the license and credit of each plugin that the design used.
- Code that Studio generates from your design is **yours**, with no license condition from Studio.
- Built: `editor/js/gen/` (ir.js, emit-full.js, emit-lite.js, generate.js, estimate.js + measured sizes.js, zip.js) and `editor/plugins/exporters/`. The emitters follow the preview engine call for call, and `tests/export.test.mjs` checks the exported code against the preview pixel for pixel. Full story: [export.md](export.md).

### 5. Command API and MCP server (for AI tools)

```mermaid
flowchart LR
    AI["AI tool (MCP client)"] --> MCP["tools/mcp/server.mjs<br/>stdio, JSON-RPC"]
    MCP --> API["Command API<br/>editor/js/api/commands.js<br/>JSON Schema per command"]
    API --> CB["Command bus (undo)"]
    MCP -. "live link: 127.0.0.1 + code" .-> TAB["Studio tab:<br/>the same Command API"]
    API --> H["headless core in Node<br/>editor/js/api/headless.js"]
```

- Every Studio action is a command with a JSON Schema (`addWidget`, `setProps`, `move`, `resize`, `deleteWidget`, `setBoard`, `exportCode`, `renderPreview`...). It runs on the core alone, so it works in a tab and in Node. Details: [api.md](api.md).
- The MCP server exposes the commands to AI tools; an optional live link runs them in an open Studio tab, where undo works. Details: [mcp.md](mcp.md).

## How a change flows

```mermaid
sequenceDiagram
    participant U as You
    participant E as Editor (canvas, panels)
    participant C as Command bus
    participant M as Design model
    participant B as Event bus
    participant R as Renderer
    participant S as Autosave
    U->>E: drag a slider onto the canvas
    E->>C: run(add widget)
    C->>M: change the design
    C->>B: design:changed
    B->>R: draw the screen again
    B->>E: update layers and properties
    B->>S: save to local storage
    U->>E: Ctrl+Z
    E->>C: undo()
    C->>M: put it back
```

## Third-party libraries and credit (for example LVGL)

- LVGL is under the MIT license. It can be added as an **optional toolkit plugin**. The plugin's manifest names its license (`MIT`) and its credit (the LVGL copyright line).
- Studio shows the license and credit of every loaded plugin on its **About** page, and adds them to `THIRD_PARTY_NOTICES` in every export that uses the plugin.
- No LVGL code is copied into this repo. The LVGL plugin downloads LVGL's official release when it is built. No code or design from SquareLine Studio or any other UI designer is used. Studio is written from scratch.

## Features and roadmap

```mermaid
flowchart TD
    P1["Phase 1: editor (done)<br/>responsive shell, widget list, canvas,<br/>drag and drop, move, resize, snap,<br/>properties, layers, screens, undo / redo,<br/>save / open JSON, autosave, 20 themes"]
    P2["Phase 2: WebAssembly preview (done)<br/>real zerolag-ui and lite drawing"]
    P3["Phase 3: code export (done)<br/>IR, emitters, plain C / Arduino / ESP-IDF /<br/>STM32 / Linux, zip, flash / RAM estimate,<br/>Command API + MCP server for AI"]
    P4["Phase 4: variables and no-code events<br/>bind to properties, go to screen"]
    P5["Phase 5: flash / RAM from the real build<br/>in the browser, more boards"]
    P6["Phase 6: tools<br/>image to C array, theme editor<br/>(fonts, languages, icons: done)"]
    P7["Phase 7: LVGL plugin,<br/>VS Code extension"]
    P1 --> P2 --> P3 --> P4 --> P5 --> P6 --> P7
```

Full feature list: drag and drop, snap and grid, any display shape (round, polygon, custom, SVG) with a circular layout helper, layers, many screens and transitions between them, the 20 zerolag-ui themes, variables and no-code events, image and font conversion to C arrays, text in many languages, live flash / RAM meter, autosave, zip export.

## How zerolag-ui is included

- Phase 1 needs no zerolag-ui code: the widget list and theme colors are written in the plugin from zerolag-ui's docs ([widgets](https://github.com/Araham7/zerolag-ui/blob/main/docs/widgets.md), [lite](https://github.com/Araham7/zerolag-ui/blob/main/docs/lite.md), [themes](https://github.com/Araham7/zerolag-ui/blob/main/docs/themes.md)).
- The site build adds `?v=<commit>` to every file the editor loads (`tools/version-site.mjs`), so a tab never mixes files of two versions after an update.
- From phase 2, `third_party/zerolag-ui` is a git submodule fixed to one commit, and the WebAssembly is built from it. When it moves: `node tools/make-icons.mjs` (icon names), `engine/build.sh wasm`, `node tools/measure-sizes.mjs`, the new commit in `editor/plugins/exporters/plugin.js`, then the tests.

## Hosting

```mermaid
flowchart LR
    R["push to main"] --> A["GitHub Actions<br/>.github/workflows/pages.yml"]
    A --> PG["GitHub Pages<br/>araham7.github.io/zerolag-ui-studio"]
    D["zerolag-ui docs"] -- "Open Studio link" --> PG
```

The site is static: no server, no account, no data sent anywhere. Designs stay on your device (browser storage and the `.json` files you save).

## License

Studio's own code: Apache License 2.0 with a `NOTICE` file. Anyone who passes Studio on, changed or not, must keep the `NOTICE` and the credit to Araham Abeddin. See [LICENSE](../LICENSE) and [NOTICE](../NOTICE).

---
<sub>© 2026 Araham Abeddin. Licensed under the Apache License 2.0.</sub>
