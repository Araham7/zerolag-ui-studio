<p align="center">
  <img src="assets/icon/zerolag-ui-studio-256.png" alt="zerolag-ui Studio icon" width="128" height="128">
</p>

<h1 align="center">zerolag-ui Studio</h1>

**A drag-and-drop UI designer in the browser for [zerolag-ui](https://github.com/Araham7/zerolag-ui).**

Put widgets on a screen with the mouse, set their properties, give them variables and events without writing code, see the real zerolag-ui rendering live, check if it fits the flash and RAM of your board, then export a clean C, Arduino, ESP-IDF or STM32 project.

> **Status: architecture stage.** This repo has only the plan for now. No app code yet. Roadmap below.

## What you will be able to do

1. Pick a board and a screen (for example ESP32 + ILI9341 240x320, or Arduino Uno + SSD1306 128x64).
2. Drag widgets from the list onto the canvas: buttons, sliders, arcs, charts, gauges, lists, tabs and the rest of the 60 widgets of zerolag-ui (45 of zerolag-ui-lite on Uno, Nano and Mega).
3. Set each widget's text, size, position, layout and theme from the properties panel. Switch between the 20 themes of zerolag-ui.
4. Make variables (for example `temperature`, `motor_on`) and bind them to widgets. Add events like "on press, set `motor_on` = 1" or "go to screen 2", without code.
5. See the preview: it is zerolag-ui itself, compiled to WebAssembly, so it draws exactly what the board will draw.
6. See the flash and RAM estimate for the chosen board update while you design.
7. Export the project and build it with your normal tools, or push the generated code to your own repo.

## How it works

```mermaid
flowchart LR
    subgraph Studio["zerolag-ui Studio (browser, GitHub Pages)"]
        E["1. Editor<br/>widget list, canvas,<br/>properties, variables, events<br/>plain HTML / CSS / JS"]
        J["2. Design file<br/>design.json<br/>screens, widgets, variables,<br/>events, board, theme"]
        P["3. Preview engine<br/>zerolag-ui C code<br/>compiled to WebAssembly"]
        G["4. Code generator<br/>C, Arduino, ESP-IDF, STM32<br/>+ flash / RAM estimate"]
    end
    B["Board picker<br/>ESP32, STM32, RP2040, Linux,<br/>Uno / Nano / Mega = lite only"]
    Z["zerolag-ui repo<br/>git submodule, fixed version"]
    O["Your project<br/>main.c, ui.c, ui.h, sketch.ino,<br/>CMakeLists.txt ..."]

    E -- "every change" --> J
    J --> P
    P -- "pixels" --> E
    B --> E
    B --> G
    J --> G
    Z --> P
    Z --> G
    G --> O
```

The design file is the center: the editor writes it, the preview reads it, the code generator turns it into C. The same zerolag-ui code is used for the preview and for the board, so they can not look different.

Details of each part: [docs/architecture.md](docs/architecture.md). The icon and its files: [docs/icon.md](docs/icon.md).

## Why a separate repo

- zerolag-ui is a small C library that goes on the board. Studio is a web app (JS + WebAssembly). Someone who downloads the library should not get the web app with it.
- Each can have its own version and its own CI.
- Studio uses zerolag-ui as a **git submodule fixed to one version**, so the preview always matches the library version that the exported code uses.

## Planned folder layout

```
editor/           the web app: index.html, css/, js/ (no framework, no library)
schema/           design.schema.json: the format of a design file
engine/           C glue + build script that compiles zerolag-ui to WebAssembly
generator/        code generators: c/, arduino/, esp-idf/, stm32/ + size estimate
boards/           one small file per board: chip, flash, RAM, screen, edition
examples/         sample designs (thermostat, motor panel, Uno menu)
assets/icon/      app icon: SVG master, PNG sizes, favicon.ico (see docs/icon.md)
docs/             architecture, icon and user guide
third_party/zerolag-ui/   git submodule, fixed to a release tag
.github/workflows/        build WebAssembly, test generators, deploy to Pages
```

## Roadmap

```mermaid
flowchart TD
    S0["Step 0: architecture docs<br/>(this push)"] --> S1["Step 1: design file format<br/>design.schema.json + examples"]
    S1 --> S2["Step 2: preview engine<br/>zerolag-ui to WebAssembly"]
    S2 --> S3["Step 3: editor<br/>drag and drop, properties, undo"]
    S3 --> S4["Step 4: code generator<br/>plain C first, then Arduino,<br/>ESP-IDF, STM32"]
    S4 --> S5["Step 5: flash / RAM estimate<br/>+ board picker, lite for Uno"]
    S5 --> S6["Step 6: variables and events<br/>without code"]
    S6 --> S7["Step 7: GitHub Pages launch<br/>+ 'Open Studio' link in zerolag-ui docs"]
```

Each step is done only after the step before it works.

## Where it will run

On GitHub Pages at **https://araham7.github.io/zerolag-ui-studio**, in any modern browser, on a PC, laptop or tablet. Nothing to install. Designs are saved as a `design.json` file on your computer (and in the browser's local storage), not on any server.

## Related

- [zerolag-ui](https://github.com/Araham7/zerolag-ui): the UI toolkit itself (C99, 60 widgets, 20 themes, no malloc, lite edition for Uno / Nano / Mega).
- [ZeroLag OS](https://github.com/Araham7/zerolag-os): the phone OS that zerolag-ui was made for.

## License

The license will be chosen by the author, Araham Abeddin, and will be the same as zerolag-ui's. Until a LICENSE file is added, all rights are reserved.
