# The editor

Studio's editor runs in any modern browser on a phone, tablet, laptop or PC, with mouse, touch, pen and keyboard. It is plain HTML, CSS and JavaScript with no framework and no library, so it also works offline once loaded and can later run inside a VS Code extension.

Open it: **https://araham7.github.io/zerolag-ui-studio/** (after GitHub Pages is switched on, see the README).

## Screens

| PC 1920 x 1080 | Laptop 1366 x 768 |
|---|---|
| ![PC](screens/pc-1920x1080.png) | ![Laptop](screens/laptop-1366x768.png) |

With the WebAssembly preview (phase 2):

| PC 1920 x 992 | Laptop 1366 x 768 |
|---|---|
| ![PC](screens/wasm-pc-1920x992.png) | ![Laptop](screens/wasm-laptop-1366x768.png) |

| Tablet 820 x 992 | Tablet, Arduino Uno OLED (lite) | Phone, delete button |
|---|---|---|
| ![Tablet](screens/wasm-tablet-820x992.png) | ![Uno](screens/wasm-tablet-uno-oled.png) | ![Phone](screens/wasm-phone-delete-button.png) |

Phase 1 screens:

| Tablet 820 x 1180 | Phone 390 x 844 | Phone, widget list open |
|---|---|---|
| ![Tablet](screens/tablet-820x1180.png) | ![Phone](screens/phone-390x844.png) | ![Phone widgets](screens/phone-390x844-widgets.png) |

### One-tap delete

When a widget is selected, a small red 🗑 button sits at its top right corner (below it when the widget is at the top of the screen). One click or tap deletes it. With several widgets selected the button shows how many and deletes them all. It goes through the command bus like the Delete key, so undo (↶) brings them back. The button hides while you drag.

![Delete button on a phone](screens/wasm-phone-delete-button.png)

## Layout on each device

```mermaid
flowchart LR
    subgraph PC["PC and laptop (wider than 1180 px)"]
        direction LR
        A1["Widgets<br/>+ Layers"] --- B1["Canvas"] --- C1["Properties"]
    end
    subgraph TAB["Tablet upright"]
        direction TB
        B2["Canvas (full width)"] --- D2["Widgets | Properties / Layers"]
    end
    subgraph PH["Phone (and phone sideways)"]
        direction TB
        B3["Canvas"] --- S3["Bottom sheet<br/>Widgets / Layers / Properties"] --- T3["Tab bar"]
    end
```

- **PC and laptop:** widget list and layers on the left, canvas in the middle, properties on the right.
- **Tablet held sideways** (768 to 1180 px wide): the same three columns, narrower; properties and layers share the right column as tabs.
- **Tablet held upright:** canvas on top at full width, widget list and properties / layers side by side below.
- **Phone:** the canvas fills the screen. The tab bar at the bottom opens a sheet with Widgets, Layers or Properties. Tap the open tab again (or the small bar on top of the sheet) to close it. Board, theme, New, Open, Save and Export are in Properties (with nothing selected) and in the ⋯ menu.

## What you can do

| Action | Mouse / keyboard | Touch |
|---|---|---|
| Add a widget | drag it from the list onto the screen, or click it (it goes in the middle) | tap it (it goes in the middle and the sheet closes), or press it a moment and drag |
| Select | click | tap |
| Select more | Shift or Ctrl + click, or drag a box on an empty spot | one at a time for now (selecting several by touch comes later) |
| Move | drag; arrow keys move 1 px, Shift + arrow one grid step | drag |
| Resize | drag one of the 8 handles | drag a handle (bigger on touch screens) |
| Free move (no snap) | hold Alt while dragging | turn snap off in the bar |
| Undo / redo | Ctrl Z / Ctrl Shift Z (or Ctrl Y), or the arrows in the top bar | the arrows in the top bar |
| Duplicate, copy, cut, paste | Ctrl D, Ctrl C, Ctrl X, Ctrl V | Duplicate button in Properties |
| Delete | the red 🗑 button next to the selection, Delete or Backspace, or Delete in Properties | one tap on the red 🗑 button next to the selected widget (or Delete in Properties) |
| Select all | Ctrl A | |
| Zoom | Ctrl + / Ctrl -, Ctrl + wheel, Ctrl 0 = fit | pinch with two fingers; the fit button |
| Pan | scroll | drag on an empty spot |
| Grid / snap | G / S, or the two buttons in the bar | the two buttons in the bar |
| Edit text | double-click a widget, or type in Properties | Properties tab |
| Save / open | Ctrl S / Ctrl O | ⋯ menu |

Other things:

- **Screens:** add, copy, rename (Properties with nothing selected), switch with the pills above the canvas, delete from the layers panel. Every change is one undo step.
- **Layers:** top of the list = drawn last = on top. Hide a widget with the eye, move it with Up / Down or "To front".
- **Properties:** C name (checked: letters, digits, `_`, unique, not a C keyword), X, Y, W, H, the widget's own settings (text, min, max, value, items, kind, color...), hidden and disabled. Several widgets selected: align left, centers, right, top, middles, bottom.
- **Board:** 11 boards. Arduino Uno, Nano and Mega switch to zerolag-ui lite (46 widgets, 1-bit OLED look, pixel exact size); Studio says first which widget types the lite edition does not have. "Custom screen" lets you type any size.
- **Themes:** the 20 zerolag-ui themes with their real colors, or the 3 OLED colors for lite.
- **Preview:** the canvas is drawn by the real zerolag-ui in WebAssembly, with the board's own pixels ([wasm-preview.md](wasm-preview.md)). ⋯ menu → Preview switches to the quick JS drawing and back; `editor/?renderer=js` opens with the JS drawing. If the engine can't load, the JS drawing is used.
- **Editor theme:** light, dark or the same as the device (⋯ menu).
- **Autosave:** the design is saved in the browser while you work and comes back when you open Studio again. Open `editor/?fresh` to start with the example design instead.
- **About:** shows each plugin with its license and credit.

## How the code is split

| File | What it is |
|---|---|
| `editor/index.html` | the page |
| `editor/css/studio.css` | all styles and the three layouts |
| `editor/js/main.js` | start-up, the shared app object, toolbar, dialogs, keys, layouts |
| `editor/js/core/model.js` | design model, migrations, checks |
| `editor/js/core/commands.js` | command bus (undo / redo) and the commands |
| `editor/js/core/events.js` | event bus |
| `editor/js/core/plugins.js` | plugin loader |
| `editor/js/render/wasm.js` | the WebAssembly renderer: real zerolag-ui pixels, falls back to the JS renderer |
| `editor/js/render/scene.js` | turns a screen into the small scene text that the engine reads |
| `editor/wasm/zerolag-ui.wasm` | zerolag-ui (full + lite) and the Studio bridge from `engine/` |
| `editor/js/render/renderer.js` | renderer interface + the JS canvas renderer (fallback) |
| `editor/js/render/draw.js` | how each widget is drawn by the JS renderer |
| `editor/js/ui/canvas.js` | canvas: select, move, resize, box select, pan, pinch zoom |
| `editor/js/ui/palette.js`, `layers.js`, `props.js` | the three panels |
| `editor/js/storage.js` | save, open, autosave |
| `editor/plugins/` | built-in plugins: `zerolag-ui`, `zerolag-ui-lite`, `boards` (each with `manifest.json`) |
| `tests/core.test.mjs` | tests for the model and undo / redo (`node tests/core.test.mjs`) |
| `tests/wasm.test.mjs` | WebAssembly engine vs zerolag-ui's own simulator, pixel for pixel |
| `tools/devices.html` | shows the editor at phone, tablet, laptop and PC size in one window |

## Not yet (next phases)

- Phase 2 is done: the canvas is drawn by zerolag-ui in WebAssembly ([wasm-preview.md](wasm-preview.md)).
- Phase 3: code export. Phase 4: variables and no-code events. Phase 5: flash / RAM meter. See [architecture.md](architecture.md).

---
<sub>© 2026 Araham Abeddin. Licensed under the Apache License 2.0.</sub>
