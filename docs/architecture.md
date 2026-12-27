# zerolag-ui Studio: architecture

> **Status: plan.** Nothing here is built yet. Names and formats may still change in the step where each part is built. This file is updated in the same push as every change.

Studio has four parts and one board picker. The design file in the middle is the only thing the parts share.

```mermaid
flowchart LR
    U["You"] --> E["Editor"]
    E <--> J["design.json"]
    J --> P["Preview engine<br/>(WebAssembly)"]
    P --> E
    J --> G["Code generator"]
    BP["Board picker"] --> E
    BP --> G
    G --> X["Exported project<br/>(zip or files)"]
```

## 1. Editor

Plain HTML, CSS and JavaScript. No framework and no library, so the page stays small and loads fast on GitHub Pages.

| Panel | What it does |
|---|---|
| Widget list | All widgets of the chosen edition: 60 for zerolag-ui, 45 for zerolag-ui-lite. Search by name. |
| Canvas | The screen at its real size (with zoom). Drag to place, handles to resize, snap to grid, row / column layout like zerolag-ui's own layout. The pixels come from the preview engine. |
| Tree | Screens and the widgets inside them, parent and child. Drag to reorder. |
| Properties | Text, position, size, layout, font size, theme, and the settings each widget has (min / max of a slider, items of a list...). |
| Variables | Make a variable with a name, a type (bool, int, float, text) and a start value. Bind it to a widget property. |
| Events | "When this happens, do that" rows, for example: on press, set `motor_on` = 1; on value change, copy to `speed`; go to screen 2. |
| Board and theme | Board picker (see below) and the 20 zerolag-ui themes. |

Undo / redo keeps a list of changes to design.json. The design is saved to the browser's local storage while you work and can be downloaded or opened as a design.json file.

## 2. Design file (design.json)

One JSON file holds the whole UI. It is plain text, so it works well with git. A schema file (`schema/design.schema.json`) checks it.

```json
{
  "format": "zerolag-ui-studio/1",
  "zerolag_ui": "0.1.0",
  "board": "esp32-ili9341-240x320",
  "theme": "dark",
  "variables": [
    { "name": "motor_on", "type": "bool", "value": false },
    { "name": "speed", "type": "int", "value": 0, "min": 0, "max": 100 }
  ],
  "screens": [
    {
      "name": "main",
      "layout": "column",
      "children": [
        { "id": "title", "type": "label", "text": "Motor" },
        { "id": "run", "type": "switch", "bind": { "checked": "motor_on" } },
        { "id": "spd", "type": "slider", "min": 0, "max": 100, "bind": { "value": "speed" } },
        { "id": "go", "type": "button", "text": "Settings",
          "events": [ { "on": "press", "do": "screen", "to": "settings" } ] }
      ]
    }
  ]
}
```

Rules:

- `id` is the C name used in the generated code, so it must be a valid C name and unique.
- `type` is a zerolag-ui widget name. The list of types and their properties is made from zerolag-ui's own widget list, so the two can not drift apart.
- `zerolag_ui` records the library version the design was made with.

## 3. Preview engine

The real zerolag-ui C code, compiled to WebAssembly. The page gives it the design, it draws into a pixel buffer, and the editor shows that buffer on the canvas. Mouse and touch on the canvas go into `zl_ui_pointer()`, so sliders and buttons work in the preview just like on the board.

```mermaid
flowchart LR
    J["design.json"] --> L["loader (C)<br/>creates widgets with<br/>zl_ui_*_create()"]
    L --> ZL["zerolag-ui core<br/>(same source as the board)"]
    M["mouse / touch"] --> ZL
    ZL --> F["flush() writes into<br/>a WebAssembly memory buffer"]
    F --> C["canvas in the page<br/>(putImageData)"]
```

- Source: the zerolag-ui submodule, not a copy, so the preview is the library.
- Build: clang targeting wasm32. zerolag-ui uses a few C library functions (`snprintf`, `memcpy`, `math.h`), so a small C library for WebAssembly is needed (wasi-libc or Emscripten). Which one is decided in Step 2; the rule is a small file and no JS framework.
- The lite edition (`zll_*` functions) gets its own small build, drawn as the 1-bit OLED it will run on.
- Fonts and themes are the same as on the board.

## 4. Code generator

Turns design.json into source code for the chosen board. It is plain JS and runs in the browser.

| Target | Output |
|---|---|
| Plain C | `ui.h`, `ui.c` (creates all screens and widgets), `ui_vars.c` (variables and events), a `main.c` example |
| Arduino | a sketch folder with `.ino` + the same `ui.c`, uses the zerolag-ui Arduino library (or zerolag-ui-lite for Uno / Nano / Mega) |
| ESP-IDF | a project with `CMakeLists.txt`, `main/`, and zerolag-ui as a component |
| STM32 | files for a HAL / CubeIDE project, using `ports/stm32-hal` |

The generated code:

- calls only the public zerolag-ui API (`zl_ui_*`, lite: `zll_*`);
- has one C variable per Studio variable and one small function per event, with clear names taken from the `id`s;
- marks the places where your own code goes (read a sensor, drive a motor) and keeps them when you export again;
- is tested in CI: each example design is generated and compiled for every target.

### Flash and RAM estimate

While you design, a bar shows how much flash and RAM the UI will use on the chosen board.

- Flash: core + each widget type used + each font used. The numbers come from zerolag-ui's own measured sizes (for example core + all 60 widgets + drivers about 49 KB on Cortex-M4 -Os; lite widgets 80 B to 2.3 KB each).
- RAM: pool size for the widgets and texts + draw buffer (rows x width x bytes per pixel). Lite: 22 bytes per widget.
- It is an estimate. The real size is what the compiler reports; CI checks the estimate against real builds of the example designs.

## Board picker

Each board is one small file in `boards/`: chip, flash, RAM, screen size, color format, touch, and which edition it uses.

```mermaid
flowchart TD
    B{"Board chosen"} -->|"ESP32, RP2040, STM32,<br/>SAMD, Teensy, Linux, ZeroLag OS"| F["zerolag-ui (full)<br/>60 widgets, color, 20 themes"]
    B -->|"Arduino Uno, Nano, Mega<br/>(2 to 8 KB RAM)"| L["zerolag-ui-lite<br/>45 widgets, SSD1306 / SH1106 OLED"]
    F --> W["Widget list shows<br/>only widgets this edition has"]
    L --> W
```

If a design is moved to a smaller board, Studio lists the widgets that the smaller edition does not have and what the estimate goes over.

## How zerolag-ui is included

- `third_party/zerolag-ui` is a git submodule, fixed to a zerolag-ui release tag.
- Moving to a newer zerolag-ui is one commit that changes the submodule, rebuilds the WebAssembly and reruns the generator tests.
- No zerolag-ui code is copied into this repo, and no code from any other UI designer is used. Studio is written from scratch.

> Note: zerolag-ui has no release tag yet (version 0.1.0 is in `library.properties`, but no git tag). The submodule will be added when the tag `v0.1.0` exists.

## Hosting

```mermaid
flowchart LR
    R["push to main"] --> A["GitHub Actions<br/>build WebAssembly,<br/>test generators"]
    A --> PG["GitHub Pages<br/>araham7.github.io/zerolag-ui-studio"]
    D["zerolag-ui docs<br/>araham7.github.io/zerolag-ui"] -- "Open Studio link" --> PG
```

The site is static: no server, no account, no data sent anywhere. Designs stay on your computer.

The site and the editor use the Studio icon from `assets/icon/` as favicon, touch icon and header logo. See [icon.md](icon.md).

## Later

- Link with IoT Studio, so a widget can show or control an IoT device value.
- Import a screenshot or sketch as a background to trace over.
