# Design file format (version 9)

A design is one JSON file (`*.design.json`). Studio saves it with **Save**, opens it with **Open**, and keeps the open design in the browser's local storage while you work. It is plain text, so it works well with git.

```mermaid
flowchart TD
    D["design.json"] --> M["meta<br/>name, dates, Studio version"]
    D --> T["toolkit + board + theme"]
    D --> DP["display<br/>w, h, color, dpi,<br/>shape (rect, rounded, circle,<br/>ellipse, polygon, custom)"]
    D --> G["grid (editor only)<br/>unit, spacing, style,<br/>major lines, colour, opacity,<br/>snap, show"]
    D --> V["variables<br/>(phase 4)"]
    D --> S["screens[]"]
    S --> W["widgets[]<br/>id, type, x, y, w, h,<br/>props, hidden, disabled"]
```

## Example

```json
{
  "format": "zerolag-ui-studio",
  "version": 9,
  "meta": { "name": "Motor panel", "created": "2026-12-27T09:00:00.000Z", "modified": "2026-12-27T09:10:00.000Z", "studio": "0.1.0" },
  "toolkit": "zerolag-ui",
  "board": "esp32-ili9341-240x320",
  "display": { "w": 240, "h": 320, "color": "rgb565", "dpi": null, "shape": { "type": "rect" } },
  "theme": "dark",
  "colors": { "primary": "#f59e0b" },
  "grid": { "show": true, "snap": true, "unit": "px", "spacing": 8, "style": "lines",
            "majorEvery": 4, "color": "#78a0ff", "opacity": 0.16 },
  "fonts": { "app": "", "urdu": "naskh", "oneSize": false },
  "assets": { "fonts": [], "icons": [], "images": [] },
  "variables": [],
  "screens": [
    {
      "id": "main",
      "name": "Main",
      "widgets": [
        { "id": "title", "type": "label", "x": 16, "y": 32, "w": 208, "h": 32,
          "props": { "text": "Motor 1", "size": "title" }, "hidden": false, "disabled": false },
        { "id": "speed", "type": "arc", "x": 56, "y": 72, "w": 128, "h": 128,
          "props": { "min": 0, "max": 100, "value": 65 }, "hidden": false, "disabled": false }
      ]
    }
  ]
}
```

## Fields

| Field | Type | Meaning |
|---|---|---|
| `format` | text | Always `"zerolag-ui-studio"`. Studio refuses other files. |
| `version` | number | Format version. Now `9`. |
| `meta.name` | text | Name of the design (shown in the top bar). |
| `meta.created`, `meta.modified` | text | ISO dates. `modified` changes with every edit. |
| `meta.studio` | text | Studio version that last saved the file. |
| `toolkit` | text | Toolkit plugin id: `zerolag-ui` or `zerolag-ui-lite`. |
| `board` | text | Board plugin id, for example `esp32-ili9341-240x320`, `uno-ssd1306-128x64`, or `custom`. |
| `display` | object | Screen size in pixels (`w`, `h`), color format (`rgb565`, `xrgb8888`, `mono`), `dpi`: pixels per inch of the panel, used only for a grid in mm or inches (`null` = the board's own value, Custom screen: 160), and `shape` (see below). |
| `theme` | text | Theme key of the toolkit, for example `dark` (= `ZL_UI_THEME_DARK`) or `oled_white` for lite. |
| `colors` | object | Own colours in the theme: any of `bg`, `surface`, `surface2`, `primary`, `on_primary`, `text`, `muted`, `border`, `success`, `warning`, `danger`, `shadow` as `#rrggbb`. Empty = the theme as it is. |
| `grid` | object | Editor settings only (see below). Never drawn into the preview framebuffer or the exported code. |
| `variables` | list | `{ "id": "speed", "type": "number", "value": 40, "dec": 0 }`; `{speed}` in a text shows it. |
| `languages` | object | `{ "list": ["English", "Hindi"], "show": 0, "texts": { "Speed": [null, "गति"] } }`. May be missing. |
| `screens` | list | At least one screen. |
| `screens[].id` | text | C name of the screen (letters, digits, `_`, not starting with a digit, not a C keyword). |
| `screens[].name` | text | Name shown in the editor. |
| `screens[].widgets` | list | Widgets in drawing order: the last one is on top. |
| `widgets[].id` | text | C name of the widget. Unique in the whole design, because the code generator uses it as a variable name. |
| `widgets[].type` | text | Widget type of the toolkit, for example `button`, `slider`, `arc` (zerolag-ui) or `toggle`, `seg7` (lite). |
| `widgets[].x`, `y`, `w`, `h` | number | Position and size in screen pixels. |
| `widgets[].props` | object | The widget's own settings (text, min, max, value, items...). Missing keys use the widget's default. `text_color` and the keys that start with `c_` (`c_primary`, `c_knob`...) are colours of its parts; `""` = the theme's. |
| `widgets[].bind` | object | `{ "value": "speed", "show": { "var": "speed", "op": ">", "value": 80 }, "enable": {...} }`. May be missing. |
| `widgets[].look` | object | The widget's own look: `normal`, `checked`, `focused`, `pressed`, `disabled`, and `ms`. All keys: [editor/js/core/look.js](../editor/js/core/look.js). May be missing. |
| `styles`, `widgets[].style` | list, text | One look for many widgets: `[{ "id": "danger", "name": "Danger", "look": {...} }]`, and the id on each widget that has it. `look` of the widget goes over it. May be missing. |
| `widgets[].actions`, `screens[].actions` | list | Events without code, for example `{ "when": "click", "do": "screen", "to": "settings", "anim": "move_left", "ms": 250 }`. All words: [editor/js/core/actions.js](../editor/js/core/actions.js). May be missing. |
| `widgets[].parent`, `page` | text, number | The container it is in (same screen) and its tab, tile or menu link (0 = the first). `x` and `y` stay places on the screen. In a container with the layout `row` or `column` they are not used; the order of the list counts. May be missing. |
| `widgets[].space` | object | Spacing in px: `pad`, `pad_v`, `gap`, `left`, `top`, `right`, `bottom`, `min_w`, `min_h`, `max_w`, `max_h`. May be missing. |
| `widgets[].group` | number | Knob group, 1 to 9. May be missing. |
| `screens[].films` | list | Animations: `{ "id": "intro", "repeat": true, "steps": [{ "widget": "title", "what": "x", "from": -200, "to": 0, "at": 0, "ms": 400, "ease": "out" }] }`. All words: [editor/js/core/films.js](../editor/js/core/films.js). May be missing. |
| `monitor` | true | Show the speed monitor. May be missing. |
| `fonts.ttf`, `assets.ttf` | object, list | A .ttf or .otf font the board reads itself: `{ "id": "mine", "from": "flash" or "file", "path": "/sdcard/font.ttf", "letters": "basic", "latin" or "own", "own": "0123" }`, and the file as base64. May be missing. |
| `displays` | list | Display 2 and 3: each is a whole design of its own, without `displays`. May be missing. |
| `widgets[].hidden`, `disabled` | true / false | Start state of the widget. |

### Fonts, icons, own pictures

| Field | Type | Meaning |
|---|---|---|
| `fonts.app` | text | Id of the own font used for the whole app, `""` = zerolag-ui's. |
| `fonts.urdu` | text | `naskh` or `nastaliq`. |
| `fonts.oneSize` | true / false | Only one font size per language (less flash). |
| `assets.fonts[]` | list | Own fonts: `id`, `name`, `license`, and `sizes`: for 12, 14, 16, 20, 28 and 40 px a glyph set `{ px, line_h, base, count, data }`. |
| `assets.icons[]` | list | Own icons: `id`, `name`, `license`, `src` (where it came from, for example `lucide:house`), and `px`: the 16, 24, 32 and 48 px pictures as base64. |
| `assets.images[]` | list | Own pictures: `id`, `name`, `fmt` (pixel format on the board: `rgb565`, `i4`, `mono_page`...), `w`, `h`, `frames` (one or more pictures with the board's own colours, as [QOI](https://qoiformat.org) in base64) and `ms` (how long each frame shows). An Image widget holds the id in its `src` setting. See [images.md](images.md). |
| `assets.media[]` | list | Files the board draws or plays itself: `id`, `name`, `kind` (`svg`, `lottie`, `video`, `mesh`), `w`, `h`, `info`, `data` (base64 of the file; a mesh as points, triangles and colours). |
| `code.files` | object | Your code files: name and text ([code.md](code.md)). `ui_user.c` is here only when you changed it. |
| `code.extensions[]` | list | Extensions of the code editor that go with the design: `{ files: { "package.json": "..." } }`. |
| `widgets[].fx` | object | Effects: `turn` (degrees), `zoom` (%), `px`, `py` (the point that stays, %), `blend`, `mask` (picture id), `fade` (px), `sides`, `blur`, `glass` (px). |

`data` is base64 of `count` code points (32-bit), `count` glyphs of 12 bytes (offset, advance, width, height, x, y) and the 4-bit pixels, two in a byte: zerolag-ui's own `zl_ui_font` layout (`editor/js/core/text.js`). Icon settings hold the icon's name (`"pump"`); texts hold it as `:pump:`.

### The grid

| Field | Type | Meaning |
|---|---|---|
| `grid.show` | true / false | Show the grid on the canvas. |
| `grid.snap` | true / false | Move and resize in grid steps. |
| `grid.unit` | text | `px`, `mm` or `in`. |
| `grid.spacing` | number | Distance between grid lines in that unit: px 1 to 256 (whole numbers), mm 0.1 to 100 (0.1 steps), in 0.01 to 4 (0.01 steps). mm and in are turned into pixels with `display.dpi`; a step below 1 px becomes 1 px. Snap lands on whole pixels. |
| `grid.style` | text | Grid style plugin id: `lines`, `dots`, `crosses` or `major-minor`. An unknown id is drawn as lines. |
| `grid.majorEvery` | number | For `major-minor`: a strong line every N lines (2 to 20). |
| `grid.color` | text | Colour as `#rrggbb`. |
| `grid.opacity` | number | 0 to 1. Dots and crosses are drawn twice as strong and major lines 2.5 times, so they show as clearly. |

### The display shape

The framebuffer is always `w` × `h`; `display.shape` says which of its pixels the panel shows (for example a round watch). Studio dims the rest and warns about widgets outside it. The export writes it into the code. Full guide: [display-shapes.md](display-shapes.md).

| Field | Type | Meaning |
|---|---|---|
| `shape.type` | text | Shape plugin id: `rect`, `rounded`, `circle`, `ellipse`, `polygon` or `custom`. An unknown id counts as `rect`. |
| `shape.radius` | number | `rounded`: corner radius in pixels (default 24; cut to half the shorter side). |
| `shape.sides` | number | `polygon`: 3 to 12 (default 6). |
| `shape.rotation` | number | `polygon`: degrees, 0 = a corner straight up (default 0). |
| `shape.points` | list | `custom`: `[x, y]` pairs as fractions of the screen, 0 to 1 (`[0.5, 0]` = middle of the top edge), at least 3. |
| `shape.source` | text | `custom`: `"svg"` when the points came from an SVG import (for information only). |

`circle` is the biggest circle that fits in the middle, `ellipse` touches all four sides. Examples: `{ "type": "circle" }`, `{ "type": "rounded", "radius": 40 }`, `{ "type": "polygon", "sides": 8, "rotation": 22.5 }`, `{ "type": "custom", "points": [[0.5, 0], [1, 1], [0, 1]] }`.

Lists of items (dropdown, list, roller, tabs, segmented...) are one text with a new line between items, the same way zerolag-ui takes them (`"Red\nGreen\nBlue"`). In a button grid an empty line starts a new row.

## Versions and old files

- Every file has a `version`. When the format changes, the version goes up and Studio gets a migration step in `editor/js/core/model.js` that turns the old file into the new one. So old designs always open.
- Version `8` → `9` (December 2026): `parent` and `page` (widgets), the setting `target` (keyboard, scroll bar), and events with `every`, `var`, `from`, `series`, `id`, `level` can be there. Nothing else changes.
- Version `7` → `8` (December 2026): `space` and `group` (widgets), `films` (screens), `monitor`, `fonts.ttf` and `displays` can be there. Nothing else changes.
- Version `6` → `7` (December 2026): `actions` (widgets, screens), `look` and `bind` (widgets) and `languages` can be there. Nothing else changes.
- Version `5` → `6` (December 2026): `colors` is added, empty. Nothing else changes.
- Version `4` → `5` (December 2026): `assets.images` is added, empty. Nothing else changes.
- Version `3` → `4` (December 2026): `fonts` and `assets` are added, empty. Nothing else changes.
- Version `2` → `3` (December 2026): `display` gets `shape: { "type": "rect" }`, so old designs look the same. Nothing else changes.
- Version `1` → `2` (December 2026): `grid.size` (pixels) becomes `grid.spacing` with `grid.unit: "px"`; the grid gets `style: "lines"`, `majorEvery: 4`, `color: "#78a0ff"`, `opacity: 0.16` (the old look), and `display` gets `dpi: null`. Widgets do not move.
- Version `0` is the sketch from the first architecture doc (`"format": "zerolag-ui-studio/1"`, screens with `children`). Studio opens it and places the widgets one under the other.
- A file from a newer Studio (higher version) is refused with a message to update Studio, so nothing gets lost.
- Before a file is opened it is checked: valid C names, no name used twice, numbers for position and size. The first problems are shown in a message.

## Who owns a design

A design file and the code that Studio makes from it belong to you. Studio's license (Apache 2.0) puts no condition on them.

---
<sub>© 2026 Araham Abeddin. Licensed under the Apache License 2.0.</sub>
