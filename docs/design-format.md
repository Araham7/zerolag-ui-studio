# Design file format (version 1)

A design is one JSON file (`*.design.json`). Studio saves it with **Save**, opens it with **Open**, and keeps the open design in the browser's local storage while you work. It is plain text, so it works well with git.

```mermaid
flowchart TD
    D["design.json"] --> M["meta<br/>name, dates, Studio version"]
    D --> T["toolkit + board + display + theme"]
    D --> G["grid<br/>size, snap, show"]
    D --> V["variables<br/>(phase 4)"]
    D --> S["screens[]"]
    S --> W["widgets[]<br/>id, type, x, y, w, h,<br/>props, hidden, disabled"]
```

## Example

```json
{
  "format": "zerolag-ui-studio",
  "version": 1,
  "meta": { "name": "Motor panel", "created": "2026-12-27T09:00:00.000Z", "modified": "2026-12-27T09:10:00.000Z", "studio": "0.1.0" },
  "toolkit": "zerolag-ui",
  "board": "esp32-ili9341-240x320",
  "display": { "w": 240, "h": 320, "color": "rgb565" },
  "theme": "dark",
  "grid": { "size": 8, "snap": true, "show": true },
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
| `version` | number | Format version. Now `1`. |
| `meta.name` | text | Name of the design (shown in the top bar). |
| `meta.created`, `meta.modified` | text | ISO dates. `modified` changes with every edit. |
| `meta.studio` | text | Studio version that last saved the file. |
| `toolkit` | text | Toolkit plugin id: `zerolag-ui` or `zerolag-ui-lite`. |
| `board` | text | Board plugin id, for example `esp32-ili9341-240x320`, `uno-ssd1306-128x64`, or `custom`. |
| `display` | object | Screen size in pixels (`w`, `h`) and color format (`rgb565`, `xrgb8888`, `mono`). |
| `theme` | text | Theme key of the toolkit, for example `dark` (= `ZL_UI_THEME_DARK`) or `oled_white` for lite. |
| `grid` | object | `size` in pixels, `snap` and `show` (true / false). Editor settings only. |
| `variables` | list | Reserved for phase 4 (variables and no-code events). Empty for now. |
| `screens` | list | At least one screen. |
| `screens[].id` | text | C name of the screen (letters, digits, `_`, not starting with a digit, not a C keyword). |
| `screens[].name` | text | Name shown in the editor. |
| `screens[].widgets` | list | Widgets in drawing order: the last one is on top. |
| `widgets[].id` | text | C name of the widget. Unique in the whole design, because the code generator uses it as a variable name. |
| `widgets[].type` | text | Widget type of the toolkit, for example `button`, `slider`, `arc` (zerolag-ui) or `toggle`, `seg7` (lite). |
| `widgets[].x`, `y`, `w`, `h` | number | Position and size in screen pixels. |
| `widgets[].props` | object | The widget's own settings (text, min, max, value, items...). Missing keys use the widget's default. |
| `widgets[].hidden`, `disabled` | true / false | Start state of the widget. |

Lists of items (dropdown, list, roller, tabs, segmented...) are one text with a new line between items, the same way zerolag-ui takes them (`"Red\nGreen\nBlue"`). In a button grid an empty line starts a new row.

## Versions and old files

- Every file has a `version`. When the format changes, the version goes up and Studio gets a migration step in `editor/js/core/model.js` that turns the old file into the new one. So old designs always open.
- Version `0` is the sketch from the first architecture doc (`"format": "zerolag-ui-studio/1"`, screens with `children`). Studio opens it and places the widgets one under the other.
- A file from a newer Studio (higher version) is refused with a message to update Studio, so nothing gets lost.
- Before a file is opened it is checked: valid C names, no name used twice, numbers for position and size. The first problems are shown in a message.

## Who owns a design

A design file and the code that Studio makes from it belong to you. Studio's license (Apache 2.0) puts no condition on them.

---
<sub>© 2026 Araham Abeddin. Licensed under the Apache License 2.0.</sub>
