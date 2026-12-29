# Command API

Everything Studio can do is a **command** with a name and a JSON Schema for its arguments. AI tools (through the [MCP server](mcp.md)), scripts and tests drive Studio with it. The module is `editor/js/api/commands.js`; it runs in the browser tab and in Node.js without a browser.

```mermaid
flowchart LR
    AI["AI tool, script, test"] --> API["StudioAPI.call(name, args)<br/>checks args with the<br/>command's JSON Schema"]
    API --> CMD["command<br/>(addWidget, setProps, move...)"]
    CMD --> CB["Command bus<br/>= one undo step"]
    CB --> M["Design model"]
    M --> EV["Event bus"] --> V["canvas, layers, properties<br/>(in a tab)"]
    CMD -. "exportCode, estimate" .-> GEN["Code generator"]
    CMD -. "renderPreview" .-> WASM["zerolag-ui in WebAssembly<br/>-> PNG"]
```

- **Every change goes through the command bus**, so it is one undo step, the same as a change made by hand. In a linked tab you can undo anything an AI did.
- **Arguments are checked** against the command's schema before anything runs. Errors say what to fix: `addWidget: arguments.y is missing.`, `"button" has no setting "colour". Its settings: text, kind.`, `Widget type "arc" is not in zerolag-ui lite, the toolkit of board "uno-ssd1306-128x64". It is in zerolag-ui: switch with setBoard to a board that uses zerolag-ui (a 32-bit board, for example esp32-ili9341-240x320).`
- **No files, no network:** the commands change the design in memory and return results. Only the MCP server's `saveDesign` and `exportToFolder` write files, and only when you allow it.

## Use it

In Node (no browser, no packages):

```js
import { createHeadlessStudio } from './editor/js/api/headless.js';
import { StudioAPI } from './editor/js/api/commands.js';

const api = new StudioAPI(await createHeadlessStudio());
await api.call('newDesign', { name: 'Fan', board: 'esp32-ili9341-240x320' });
await api.call('addWidget', { type: 'knob', x: 55, y: 74, w: 130, h: 130, props: { value: 60 } });
await api.call('addWidget', { type: 'switch', x: 16, y: 220 });
const png = await api.call('renderPreview', {});          // { image: base64 PNG, w, h }
const code = await api.call('exportCode', { target: 'esp-idf' });   // { files: { path: text }, estimate }
await api.call('undo');
```

In the browser tab, the same API runs on the open design (the AI live link uses it; `editor/js/ui/export.js` builds the core with `studioCore(app)`).

`api.list()` gives every command with its description and `inputSchema`, ready for an AI tool list.

## Commands

| Command | Arguments (`?` = optional) | What it does |
|---|---|---|
| `getDesign` | none | The whole design as JSON (docs/design-format.md): board, display, theme, screens and widgets. |
| `listBoards` | none | Boards Studio knows, with screen size, colour format, chip, flash / RAM (KB) and which toolkit they use. Arduino Uno / Nano / Mega use zerolag-ui lite (1-bit OLED, fewer widgets). |
| `listWidgetTypes` | `toolkit`? | Widget types of the design's toolkit (or of the toolkit given): type, name, group, default size and every setting with its kind, default and allowed values. lite: true means zerolag-ui lite (Uno / Nano / Mega). |
| `listIcons` | none | Icon names by group, and the design's own icons. |
| `findIcons` | `query`, `limit`? | Look for icons on the internet: a word, or React Icons names. |
| `addIcon` | `icon`? or `svg`?, `name`? | Add an own icon: a React Icons name (`LuHouse`), an id from `findIcons` (`lucide:house`), or SVG code. |
| `findFonts` | `query`?, `kind`?, `limit`? | Search the list of all Google Fonts. |
| `addFont` | `family`, `weight`?, `app`? | Add a Google Font and use it for the whole app (`app: false`: only add it). |
| `setFonts` | `app`?, `urdu`?, `oneSize`? | App font (an own font of the design), Urdu style, one size per language. |
| `listImages` | none | Pictures of the design: id, size, format, frames, flash, which widgets show them. |
| `listImageTools` | none | The steps, effects with their settings, pixel formats, palettes, libraries and file types. |
| `addImage` | `data` or `code`, `name`?, `steps`?, `format`?, `dither`?, `palette`?, `x`?, `y`?, `place`?, `page`?... | Add a picture (a file as base64, or C code) and an Image widget, as one undo step. |
| `editImage` | `id`, `steps`?, `format`?... | Change a picture of the design. |
| `convertImage` | `id`, `data` or `code`, `to`, `library`?, `format`?, `steps`?... | A picture as C code (7 libraries) or as a PNG, GIF, BMP, QOI, TGA, PPM, PGM, PBM or XBM file. The design does not change. |
| `paint` | `steps`, `id`? or `w`, `h`, `background`, `name`, `format`?, `place`?, `x`, `y`, `screen`? | Draw with the brushes, shapes, texts and layers of Paint, on a new sheet or on a picture. The answer shows the picture. |
| `removeImage` | `id` | Remove a picture. |
| `addMedia` | `name`, `data` or `code`, `id`?, `place`?, `sd`?, `x`?, `y`?, `w`?, `h`? | An SVG, Lottie, video (Motion JPEG .avi) or 3D file (.obj, .stl), and a widget that shows it. |
| `listMedia` | | Those files, and who uses them. |
| `removeMedia` | `ids` | Remove some. |
| `listCode` | | Your code files, the functions still to add, problems. |
| `readCode` | `file`, `from`?, `to`? | The text of one file. |
| `writeCode` | `file`, and `text`, `edits` or `functions` | Write a file, change places in it, or add empty functions of widgets. |
| `removeCode` | `file` | Remove one of your files. |
| `checkCode` | `text`? | Look for mistakes without a compiler. |
| `findApi` | `query`, `limit`? | Find functions, types and constants of zerolag-ui. |
| `listExtensions`, `addExtension`, `removeExtension`, `extensionGuide` | `files`, or `kind` and `name`; `id` | Extensions of the [code editor](code.md) that are kept with the design. |
| `drawIcon` | `name`, `rows`, `colours`? | An own icon from rows of `#` and `.`, 4 to 48 pixels. With `colours` (letter -> any colour code) a small picture in these colours. |
| `convertColor` | `colour`? | A colour in every notation (hex, rgb, hsl, hwb, lab, lch, oklab, oklch, name, RGB565, RGB888) and what the display shows. Without `colour`: all HTML names. |
| `listScreens` | none | Screens of the design: id, name and how many widgets. "current" is the screen that new widgets go on. |
| `listWidgets` | `screen`? | Widgets of one screen in drawing order (the last is on top), with position, size and settings. |
| `newDesign` | `name`?, `board` | Start a new, empty design for a board (clears undo). Use listBoards for the ids. |
| `loadDesign` | `design` | Open a design from its JSON (older versions are upgraded). Clears undo. |
| `setBoard` | `board` | Change the board (and with it the screen size and maybe the toolkit). Widgets the new toolkit does not have stay in the design but are left out of the code until you change them. |
| `setTheme` | `theme` | Change the theme (colours). Use listWidgetTypes for the theme keys of the toolkit. |
| `setThemeColors` | `colors`? | Your own theme: change any of the theme's 12 colours for the whole app; `""` puts one back, no `colors` puts all back. |
| `setScreenSize` | `w`, `h` | Screen size in pixels, only for the "custom" board. |
| `renameDesign` | `name` | Change the design name. |
| `addScreen` | `id`?, `name`? | Add a screen and make it the current one. |
| `openScreen` | `screen` | Make a screen the current one (where new widgets go). |
| `renameScreen` | `screen`, `name`?, `id`? | Change a screen's name (and optionally its C id). |
| `deleteScreen` | `screen` | Delete a screen and its widgets (undo brings it back). The last screen can't be deleted. |
| `addWidget` | `type`, `x`, `y`, `parent`?, `page`?, `w`?, `h`?, `id`?, `screen`?, `props`?, `hidden`?, `disabled`? | Add a widget to a screen. Leave out w / h for the default size and id for an automatic one. props: the widget's settings (listWidgetTypes shows them); missing ones keep their defaults. |
| `groupWidgets` | `ids`, `group`? | Make widgets a group that is chosen and moved together in the editor; `group: ""` ends it. |
| `moveGroup` | `group` or `ids`, `dx`, `dy` or `x`, `y`, `keep`? | Move all of them in one step; they stay on the screen unless `keep: false`. |
| `setParent` | `ids`, `parent`, `page`?, `x`?, `y`? | Widgets into a container or out of it (`parent: ""`). Containers: container, card, window, accordion, tabview, tileview, menu, groupbox, gridbox, splitview, drawer, popup, carousel, wizard, sidetabs; a chart, gauge or picture can hold a button too. `page`: tab, tile, step, side or menu link. |
| `setProps` | `id`, `props` | Change settings of a widget. Only the keys you give change. |
| `move` | `id`, `x`, `y` | Move a widget to x, y (pixels, top left corner). |
| `resize` | `id`, `w`, `h` | Change a widget's width and height (pixels). |
| `setLook` | `id`, `look` | The look of one widget for each state: `{ normal: { fill, colors, angle, shadow... }, pressed: {...}, ms }`. `{}` takes it away. |
| `arrangeGrid` | `ids`, `cols`, `gap`?, `x`? `y`? `w`? `h`?, `stretch`? | Widgets into equal cells, row by row. |
| `setVariables` | `variables` | The variables of the app: `[{ id, type, value, dec }]`. |
| `bindWidget` | `id`, `value`?, `show`?, `enable`? | What a widget follows. |
| `setStyle` | `id`, `look` or `from`, `name`?, `widgets`?, `remove`? | One look for many widgets: make it, change it for all, give it to widgets. |
| `setEffects` | `id`, `fx` or `clear` | Turn, size, blend, mask, fading edges, out of focus, glass. |
| `setSpacing` | `id`, `space` | Padding, gap, margins, size limits; `null` puts one back. |
| `setKeyGroup` | `ids`, `group` | Widgets of one knob (1 to 9, 0 = none). |
| `setAnimations` | `animations`, `screen`? | Animations of a screen: steps on a time line. |
| `setMonitor` | `on` | Speed monitor in the running app. |
| `setBoardFont` | `data`?, `name`?, `from`?, `path`?, `letters`?, `own`?, `remove`? | A .ttf or .otf that the board reads itself. |
| `listDisplays`, `addDisplay`, `openDisplay`, `deleteDisplay` | `display`; `board` or `w`, `h` | Several displays on one board; the other commands work on the open one. |
| `setLanguages` | `list`?, `texts`?, `show`? | Languages and translations; returns the texts that are missing. |
| `setActions` | `id` or `screen`, `actions` | Events without code: a list of `{ when, do, to, value, anim, ms, after }`. Live data: `when` `every` (`after` = ms) and `var` (`var`, `if`), `do` `push` (`from` or `value`, `series`), `log`, `alarm` (`id`, `level`), `clear`, `tint`. The list replaces the old one. |
| `playSteps` | `steps`, `screen`?, `picture`? | Runs the design: `{tap}`, `{double}`, `{hold, ms}`, `{swipe, on}`, `{drag}`, `{wait}`; returns the events, the screen at the end, the values and a PNG. |
| `setState` | `id`, `hidden`?, `disabled`? | Start state of a widget: hidden and / or disabled. |
| `renameWidget` | `id`, `newId` | Change a widget's id (its C name in the code: ui_<id>). |
| `bringInside` | `screen`? | Bring widgets that are outside the display back in (one undo step). |
| `deleteWidget` | `ids` | Delete widgets by id (one undo step). |
| `reorder` | `id`, `index` | Put a widget at a place in the drawing order (0 = at the back). |
| `undo` | none | Undo the last change (also one made by hand in Studio). |
| `redo` | none | Redo. |
| `listExportTargets` | none | Code export targets (exporter plugins) and which toolkit edition each is for. |
| `exportCode` | `target`?, `files`? | Generate code for the design. target: an export target id (listExportTargets), or "c" for ui_gen.c, ui_gen.h and ui_user.c only. Returns every file as text, the flash / RAM estimate and notes. Writes nothing to disk. |
| `estimate` | none | Flash and RAM estimate of the design on its toolkit's reference chip (measured per widget with the real compiler). |
| `renderPreview` | `screen`?, `scale`?, `pages`? or `show`? | A PNG picture of a screen as zerolag-ui draws it (the same pixels as on the board). Use it to check your work. |

Widget settings (`props`) are checked against the widget's own settings from `listWidgetTypes`: numbers in their range, `true` / `false`, a colour in any HTML / CSS notation (kept as `#rrggbb`; for `text_color` and the part colours in `colours`, `c_primary`, `c_knob`..., an empty text means the theme's), one of the listed choices, and lists as text with one item per line (`"Low\nMid\nHigh"`).

## Tests

`tests/api.test.mjs` runs every command (the test fails if a command has no test), checks undo / redo, the error messages, the MCP server over stdio, and the live link.

```sh
node tests/api.test.mjs
```

---
<sub>© 2026 Araham Abeddin. Licensed under the Apache License 2.0.</sub>
