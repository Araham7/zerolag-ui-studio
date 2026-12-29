# AI: the MCP server

Let an AI tool design your UI: **"Make a fan controller screen for my ESP32"**, and it adds the widgets, looks at the picture, fixes what overlaps, and gives you the code. Studio has a server for the **Model Context Protocol (MCP)**, the open standard that Claude and other AI tools use to call an app's tools.

```mermaid
flowchart LR
    U["You"] -- "make a fan screen" --> AI["AI tool<br/>(Claude Desktop, Claude Code,<br/>any MCP client)"]
    AI -- "tools/call over stdio" --> S["tools/mcp/server.mjs<br/>on your computer"]
    S --> API["Command API<br/>(docs/api.md)"]
    API --> H["design in the server<br/>(no tab needed)"]
    S -. "live link (optional)<br/>ws://127.0.0.1:8787 + code" .-> T["Studio tab in your browser:<br/>you see each change, undo works"]
    API --> P["renderPreview: PNG,<br/>the board's real pixels"]
    API --> C["exportCode: C files"]
```

- It runs **on your own computer**, started by the AI tool. Node.js 18 or newer, no packages.
- **No API key** is read, stored or sent. The AI tool talks to the server; the server talks to the Studio tab you link yourself. Only `findIcons` and `addIcon` (Iconify) and `addFont` (Google Fonts) use the internet: they send the icon or font name, never your design. Pictures are read and changed on your computer.
- **It writes no files** unless you start it with `--allow-write <folder>`, and then only inside that folder. `ui_user.c` (your own code) is never written over.
- **It reads no files** either, unless you allow a folder with `--allow-read <folder>` (the `--allow-write` folder can be read too): then `addImageFile` opens pictures inside it, and nothing outside it.
- Every change the AI makes is one undo step.

## Set it up

```sh
git clone --recursive https://github.com/Araham7/zerolag-ui-studio.git
```

**Claude Desktop:** Settings → Developer → Edit config, and add:

```json
{
  "mcpServers": {
    "zerolag-ui-studio": {
      "command": "node",
      "args": ["/path/to/zerolag-ui-studio/tools/mcp/server.mjs", "--allow-write", "/path/to/my-ui-projects"]
    }
  }
}
```

**Claude Code:**

```sh
claude mcp add zerolag-ui-studio -- node /path/to/zerolag-ui-studio/tools/mcp/server.mjs --allow-write ./ui
```

Any other MCP client: start `node tools/mcp/server.mjs` and talk JSON-RPC 2.0 on its stdin / stdout, one message per line.

| Option | What it does |
|---|---|
| `--design file.json` | open this design at start (else an empty one on an ESP32 2.8" screen) |
| `--allow-read folder` | let `addImageFile` open pictures, only inside this folder. Off by default. |
| `--allow-write folder` | let `saveDesign` and `exportToFolder` write, only inside this folder. Off by default. |
| `--live [port]` | listen for a Studio tab on `127.0.0.1:port` (default 8787) at start. The AI can also start it with `liveLink`. |

## Tools

All [Command API](api.md#commands) commands are tools, with the same names, descriptions and JSON Schemas. The most useful for an AI:

| Tool | Why |
|---|---|
| `listBoards` | boards with screen size, chip, flash / RAM and toolkit; `lite: true` = Arduino Uno / Nano / Mega with zerolag-ui lite |
| `listWidgetTypes` | the widgets of the design's board with every setting, its kind, default and allowed values |
| `getDesign` | the whole design as JSON |
| `addWidget`, `setProps`, `move`, `resize`, `deleteWidget`... | change the design |
| `findIcons`, `addIcon` | icons from the internet: a React Icons name (`LuHouse`), a word to search, or SVG code the AI drew |
| `findFonts`, `addFont` | any of the Google Fonts for the whole app or for one text |
| `addImage`, `editImage`, `convertImage`, `drawIcon`, `listImageTools` | pictures and own icons, see [below](#pictures) |
| `setThemeColors` | an own theme: any of its 12 colours for the whole app |
| `convertColor` | one colour in every notation, with RGB565 for C code |
| `bringInside` | after a change of board: brings widgets back onto the screen |
| `setStyle` | one look for many widgets: make it, change it for all, give it to widgets |
| `setEffects` | turn, size, blend, mask, fading edges, out of focus, glass on a widget with all that is in it |
| `addMedia`, `listMedia`, `removeMedia` | SVG, Lottie, video and 3D files, with their widgets |
| `listCode`, `readCode`, `writeCode`, `removeCode`, `checkCode` | your own C code in the design (`ui_user.c` and more files), with a quick check ([code.md](code.md)) |
| `findApi` | finds functions of zerolag-ui by words, with how to call them |
| `extensionGuide`, `addExtension`, `listExtensions`, `removeExtension` | makes extensions of the code editor; you allow their programs in Studio |
| `setLook` | gradients, shadows, outlines, borders and corners of one widget, also for pressed, checked, focused and disabled |
| `paint` | draws a picture with 11 brushes, 27 shapes, fill, gradient, text in any language and layers, and shows it |
| `groupWidgets`, `moveGroup` | several widgets as one: group them, move them together |
| `setParent` | widgets into tabs, windows, cards, menus and rows; `renderPreview` with `pages: { "tabs": 1 }` shows the second tab |
| `arrangeGrid` | widgets into equal cells |
| `setVariables`, `bindWidget` | one value for a slider, a gauge and a text; show or enable a widget by a value |
| `setAnimations` | several widgets on one time line; `playSteps` shows the result |
| `setSpacing` | padding, margins, size limits |
| `setKeyGroup`, `setMonitor` | widgets for each knob; the speed monitor |
| `setBoardFont` | a .ttf or .otf that the board reads itself |
| `listDisplays`, `addDisplay`, `openDisplay`, `deleteDisplay` | two or three displays on one board |
| `setLanguages` | **the AI translates the app**: it gets the missing texts and gives them in every language |
| `setActions` | events without code: a tap goes to a screen, a swipe goes back, a switch hides a widget; a variable goes into a chart, a log line, an alarm above 80 |
| `playSteps` | **the AI uses its own app**: taps, swipes and drags, and gets the events, the values and a picture back |
| `renderPreview` | **a PNG of a screen, drawn by zerolag-ui itself**: the AI looks at its work and fixes overlaps (returned as an MCP image) |
| `estimate`, `exportCode` | flash / RAM, and every file of an export as text |

And five that only the server has:

| Tool | What it does |
|---|---|
| `liveLink` | `{ "action": "start" }` starts the live link and returns the port and a 6-digit code to tell you; `status`, `stop` |
| `addImageFile` | `{ "path": "photos/logo.png" }`: `addImage` for a file on your computer (needs `--allow-read` or `--allow-write`) |
| `addMediaFile` | `{ "path": "art/fan.json" }`: `addMedia` for a file on your computer (needs `--allow-read` or `--allow-write`) |
| `addExtensionFile` | `{ "path": "my-extension" }`: a folder, `.zip` or `.vsix` on your computer (needs `--allow-read` or `--allow-write`) |
| `setBoardFontFile` | `{ "file": "fonts/Roboto.ttf" }`: `setBoardFont` for a file on your computer (needs `--allow-read` or `--allow-write`) |
| `saveDesign` | `{ "path": "fan.design.json" }`: saves the design (needs `--allow-write`) |
| `exportToFolder` | `{ "target": "esp-idf", "folder": "fan" }`: writes the project; an existing `ui_user.c` is kept and reported (needs `--allow-write`) |

Errors come back as tool results with `isError: true` and a message that says how to fix the call, so the AI can correct itself. For example, a lite board and a widget lite does not have:

> Widget type "arc" is not in zerolag-ui lite, the toolkit of board "uno-ssd1306-128x64". It is in zerolag-ui: switch with setBoard to a board that uses zerolag-ui (a 32-bit board, for example esp32-ili9341-240x320). Use listWidgetTypes for the full list.

## Icons and fonts

Ask for example: *"Use a robot icon from React Icons and the Orbitron font."* The AI calls:

```
addIcon {"icon":"TbRobot"}                      -> icon "robot"
addFont {"family":"Orbitron","weight":700}      -> the whole app uses it
addWidget {"type":"button","x":16,"y":40,"props":{"text":":robot: Start"}}
```

<img src="screens/mcp-react-icons-poppins.png" alt="React icons and the Poppins font added through the Command API" width="200">

With or without a linked tab, icons and letters are drawn by the same code (`editor/js/core/raster.js`), so they have the same pixels. The limits of [fonts-and-icons.md](fonts-and-icons.md) hold here too.

## Pictures

Ask for example: *"Put logo.png on the screen, without its white background, 80 pixels wide, with few colours."* The AI calls:

```
addImageFile {"path":"logo.png","x":80,"y":20,"format":"i4",
              "steps":[{"do":"effect","effect":"nobg"},{"do":"trim"},{"do":"resize","w":80}]}
convertImage {"id":"logo","to":"c","library":"tft"}        -> logo.h for TFT_eSPI
drawIcon     {"name":"up","rows":["...##...","..####..",".######.","########"]}
drawIcon     {"name":"apple","rows":["..g...",".rrrr.","rrwrrr","rrrrrr",".rrrr."],
              "colours":{"r":"tomato","g":"hsl(140 60% 45%)","w":"#fff"}}      -> a small picture in colours
convertColor {"colour":"#ff8800"}                          -> hsl, oklch, RGB565 0xFC40, HTML name...
```

`steps` are `crop`, `trim`, `resize`, `rotate` (any angle), `flip`, `adjust` and `effect` (30 effects: `enhance`, `edges`, `negative`, `nobg`...). The same code as in the [image editor](images.md) does the work. The server alone reads every type the editor reads: JPG, PNG, WebP, AVIF, HEIC, GIF, SVG, PDF (`page`, `password`), BMP, ICO, TIFF, PSD, TGA, QOI, PBM / PGM / PPM, XBM and C arrays; `convertImage` writes JPG and WebP too, with a `quality`.

**Colours:** every colour field (widget settings, `background`, effect values, `drawIcon`) takes any code of HTML and CSS: `#f80`, `#ff8800`, `rgb()`, `hsl()`, `hwb()`, `lab()`, `lch()`, `oklab()`, `oklch()`, the 148 names, and `0xFC40` (RGB565). The design keeps it as `#rrggbb`. Widget colours can not be see-through. `text_color` gives a text its own colour, `""` = the theme's: `setProps {"id":"title","props":{"text_color":"tomato"}}`.

Each widget lists its parts under `colours` in `listWidgetTypes`: `setProps {"id":"light","props":{"c_primary":"#ff8800","c_knob":"gold"}}`. `setThemeColors {"colors":{"primary":"#f59e0b"}}` changes the whole app.

`getDesign` leaves the picture data out; `saveDesign` writes the whole file.

## Tabs and live data, an example

```json
{ "name": "addWidget", "arguments": { "type": "tabview", "id": "tabs", "x": 0, "y": 0, "w": 240, "h": 320, "props": { "tabs": "Live\nLog" } } }
{ "name": "addWidget", "arguments": { "type": "chart", "id": "curve", "parent": "tabs", "page": 0, "x": 8, "y": 56, "w": 224, "h": 120, "props": { "sample": false } } }
{ "name": "addWidget", "arguments": { "type": "alarms", "id": "alarms", "parent": "tabs", "page": 0, "x": 8, "y": 184, "w": 224, "h": 120, "props": { "items": "" } } }
{ "name": "setVariables", "arguments": { "variables": [{ "id": "temp", "value": 42 }] } }
{ "name": "setActions", "arguments": { "screen": "main", "actions": [
  { "when": "every", "after": 1000, "do": "push", "to": "curve", "from": ["temp"] },
  { "when": "var", "var": "temp", "if": { "op": ">", "value": 80 }, "do": "alarm", "to": "alarms", "id": 1, "level": "error", "value": "Too hot: {temp}" }] } }
```

x and y are places on the screen, also inside a container.

## Watch it live in Studio

```mermaid
sequenceDiagram
    participant Y as You
    participant AI as AI tool
    participant S as MCP server
    participant T as Studio tab
    Y->>AI: "link my Studio tab"
    AI->>S: liveLink {action: start}
    S-->>AI: port 8787, code 482913
    AI-->>Y: "open ⋯ > AI live link, code 482913"
    Y->>T: ⋯ menu > AI live link, port + code
    T->>S: WebSocket to 127.0.0.1:8787, code
    S-->>T: ok
    AI->>S: addWidget {type: knob...}
    S->>T: run addWidget
    T->>T: command bus (undo works), canvas updates
    T-->>S: {id: knob_1}
    S-->>AI: {id: knob_1}
```

- The server listens on **127.0.0.1 only** (this computer), takes only Studio's own address (`https://araham7.github.io`, or `localhost` when you run Studio yourself), and only with the 6-digit code. A wrong code or another web site is refused.
- While a tab is linked, every command runs **in that tab**: the AI works on the design you see, and you can undo its changes there. ⋯ menu → AI live link → Unlink stops it.

## A worked example

`tools/mcp/examples/ai-fan.mjs` sends the same tool calls an AI sends for: *"Make a fan controller screen for my ESP32 with a 2.8 inch ILI9341: speed knob, on/off, mode, temperature, and a settings page."*

```
✓ newDesign {"name":"Fan controller","board":"esp32-ili9341-240x320"}
✓ listWidgetTypes {}
✓ setTheme {"theme":"zerolag"}
✓ addWidget {"id":"status","type":"statusbar",...}
✓ addWidget {"id":"speed","type":"knob","x":50,"y":70,"w":140,"h":140,"props":{"value":60}}
✗ addWidget {"id":"mode","type":"segment",...}
    Widget type "segment" is not in zerolag-ui ... Similar types here: segmented, segment_display.
✓ addWidget {"id":"mode","type":"segmented",...,"props":{"items":"Low\nMid\nHigh","selected":1}}
✓ renderPreview {}                 <- looks at the picture
✓ resize {"id":"speed","w":130,"h":130}
✓ addScreen {"id":"settings","name":"Settings"}
...
✓ saveDesign {"path":"fan-controller.design.json"}
✓ exportToFolder {"target":"esp-idf","folder":"esp-idf"}
```

What it made, as `renderPreview` returned it (the real zerolag-ui pixels):

<img src="screens/export-ai-fan-main.png" alt="Fan controller, main screen" width="240"> <img src="screens/export-ai-fan-settings.png" alt="Fan controller, settings screen" width="240">

Open it in Studio: https://araham7.github.io/zerolag-ui-studio/editor/?example=ai-fan. The design is in `editor/examples/ai-fan.design.json`; CI builds its ESP-IDF project, and the export test checks its code against the preview pixel for pixel.

![The AI-made design in Studio](screens/export-ai-fan-studio.png)

## Tests

`tests/online.test.mjs` runs the icon and font tools of the server against the real Iconify and Google Fonts (19 React Icons names, 5 fonts, export, preview). It has its own workflow (`online.yml`): when that code changes, and every Monday.

`tests/api.test.mjs` checks every command, with a stand-in internet for icons and fonts, then starts the server and checks `initialize`, `tools/list`, `tools/call`, image results, error results, `exportToFolder` keeping `ui_user.c`, a path outside the allowed folder (also through a link) being refused, for writing and for reading pictures, and the live link: another web site and a wrong code are refused, and with the right code the commands and their errors go through the tab.

---
<sub>© 2026 Araham Abeddin. Licensed under the Apache License 2.0.</sub>
