# Display shapes

A display does not have to be a rectangle. Studio lets you design for a **round** watch screen, a **rounded** phone panel, an **ellipse**, a **regular polygon** (3 to 12 sides, any rotation) or **any shape you draw** (tap the points, or import an SVG).

| Round watch (GC9A01 240 x 240) | Octagon | Custom shape from an SVG, with warnings |
|---|---|---|
| ![Round watch](screens/shape-laptop-circle-watch.png) | ![Octagon](screens/shape-laptop-polygon.png) | ![SVG shape](screens/shape-laptop-svg-warning.png) |

| Rounded rectangle, radius 60 | Drawing a custom shape | Phone: round watch | Phone: hexagon + warnings | Phone: drawing points |
|---|---|---|---|---|
| ![Rounded](screens/shape-laptop-rounded.png) | ![Edit points](screens/shape-laptop-custom-edit.png) | <img src="screens/shape-phone-circle-watch.png" width="150"> | <img src="screens/shape-phone-polygon-warning.png" width="150"> | <img src="screens/shape-phone-custom-edit.png" width="150"> |

Try it: **https://araham7.github.io/zerolag-ui-studio/editor/?example=round-watch** opens the round watch example.

## How it works

The memory of a display (its framebuffer) is always a rectangle of W × H pixels. A round 240 × 240 panel still has 240 × 240 pixels in memory; the panel just does not show the corners. So the shape is a **mask**: it says which pixels the panel shows.

```mermaid
flowchart LR
    S["display.shape<br/>(design file)"] --> P["Shape plugin<br/>rect, rounded, circle,<br/>ellipse, polygon, custom"]
    P --> O["Outline<br/>(polygon in screen pixels)"]
    O --> M["Mask on the canvas<br/>outside dimmed,<br/>dashed edge"]
    O --> C["Check every widget<br/>in / partly out / out"]
    C --> R["Red box on the canvas,<br/>⚠ in layers,<br/>warning in Properties"]
    O --> H["Circular layout helper<br/>(centre + radius)"]
    O --> B["Exported code:<br/>ui_visible_rows table<br/>(x0, x1 per row)"]
    B --> Z["zerolag-ui<br/>disp.visible: draws and sends<br/>only what the glass shows"]
```

- The mask is drawn **on top of** the preview, for both the WebAssembly preview (real zerolag-ui pixels) and the quick JS drawing. Nothing about the shape goes into the preview pixels, so the pixel test against zerolag-ui's own simulator stays exact.
- The part outside the shape is drawn in the colour of the device frame, so the screen looks like the real panel. A dashed line marks the edge.
- **Exported code knows the shape** (option B, below). The shape is saved in the design, helps you place widgets, and goes into `ui_gen.c` as a table, so zerolag-ui on the board does not draw or send the hidden part.

## The shapes

Properties with nothing selected → **Display shape**.

| Shape | Settings | Outline |
|---|---|---|
| Rectangle | none | the whole screen (as before) |
| Rounded rectangle | Corner radius (px) | four quarter circles; the radius is cut to half the shorter side |
| Circle | none | the biggest circle that fits, in the middle (240 × 240 = diameter 240) |
| Ellipse | none | touches all four sides (for example 320 × 240) |
| Regular polygon | Sides (3 to 12), Rotation (°) | corners on the biggest circle that fits; rotation 0 = one corner straight up |
| Custom (points or SVG) | your points | the points you tapped, or the outline of an SVG |

Curves (circle, ellipse, rounded corners) are turned into many short straight lines, enough that the error is under one pixel.

### Custom shape: tap the points

1. Pick **Custom (points or SVG)**. If a round or polygon shape was set before, Studio starts from its outline (up to 48 points), so you can change it instead of starting from nothing.
2. Press **Edit points**. On a phone the Properties sheet closes so the whole screen is free.
3. **Tap** to add a point. A tap close to an edge puts the new point into that edge; anywhere else it is added after the last point. **Drag** a point to move it. **Double-tap** (double-click) a point to take it away.
4. The bar under the screen shows how many points there are, with **Remove last**, **Clear** and **Done**. Keys: Backspace / Delete takes the last point away, Enter or Esc is Done.
5. A shape needs at least 3 points. Until then the whole screen counts.

Every add, move and remove is one undo step. Snap to grid works for points too (hold Alt for free placing). Points can sit on the screen edge but not outside it.

### Custom shape: import an SVG

Press **Import SVG**. Paste the SVG code into the box (handy on a phone), or press **Choose file** for a `.svg` file (at most 2 MB).

- Studio takes the **first** `path`, `polygon`, `polyline`, `circle`, `ellipse` or `rect` in the file. A path with several parts uses its first part only.
- It follows the outline with the browser's own SVG geometry, so curves (`C`, `Q`, `A`...) work. A `transform` on that element is applied.
- The outline is **fitted into the screen** (aspect kept, centred) and simplified to at most 128 points, with an error under about half a pixel. Then you can change it with Edit points.
- Nothing in the file is run: only the geometry of that one element is copied into a hidden SVG to measure it. Scripts, styles and links are never added to the page.

The points are saved as **fractions of the screen** (0 to 1), so the shape keeps its look when you change the screen size.

## Widgets outside the shape

A widget that is not fully inside the shape gets a **red box** on the canvas: dashed = partly outside, solid = fully outside. It also gets a ⚠ in the layers list, and Properties says how much is outside ("the cut part will not show on the board"). The Display shape section counts them. Studio also tells you in a short message when a new shape or a new board leaves widgets outside.

The same goes for a normal rectangular screen, for example when a design for 240 x 320 moves to a 128 x 64 OLED. A bar above the canvas then says how many widgets are outside, with **Bring inside**: it moves them in, and when the design is much bigger than the screen it makes the whole layout smaller. It is one undo step. Widgets can lie on each other after that; a 128 x 64 screen has no room for a big layout.

The check looks at points every 2 pixels along the widget's edges and at the outline's corners inside the widget, so it also finds a thin part of a custom shape that cuts into a widget. A pixel counts by its centre, so a widget that ends exactly on the edge is inside.

## Circular layout helper

Select two or more widgets (Shift or Ctrl + click, a box with the mouse, Ctrl A, or on a touch screen the **Select several** button in the bar above the screen, then tap each widget). Properties shows **Arrange on a circle**:

| Field | Meaning |
|---|---|
| Centre X, Centre Y | centre of the circle, in screen pixels (starts at the middle of the screen) |
| Radius | distance from the centre to the middle of each widget (starts so that the biggest widget just fits inside the screen) |
| Start angle ° | where the first widget goes. 0 = top (12 o'clock), angles go clockwise like a watch |
| Span ° | 360 = a full ring (n widgets 360 / n apart). Less = an arc: the first and last widget sit on its two ends. A minus span goes the other way. |

**Arrange** moves the widgets in the order you selected them; it is one undo step. **Fit to screen** puts the starting values back. Example: 12 labels "1" to "12", radius 98, start 30°, span 360 = a watch dial (the round watch example).

## Boards with a shape

A board can bring its own shape. **ESP32 + GC9A01 1.28" round** (240 × 240, 188 dpi: 240 pixels over 1.28") brings a circle. Picking a board sets its shape (a board with no shape = rectangle); **Custom screen** keeps the shape you made. A board plugin adds a shape like this:

```js
api.registerBoard({ id: 'my-round-466', name: 'My 1.43" AMOLED', w: 466, h: 466, dpi: 326,
	color: 'rgb565', touch: true, toolkit: 'zerolag-ui', shape: { type: 'circle' } });
```

## Add a shape type

A shape type comes from a plugin of kind `display-shape` (or any plugin that calls `registerShape`). It only has to turn its settings into an outline; the mask, the warnings and the editor work for it at once. Example: a "stadium" (a rectangle with fully round ends).

```js
// © 2026 Your Name. Your license.
export function register(api) {
	api.registerShape({
		id: 'stadium',
		name: 'Stadium',
		params: [],                       // or [{ key, label, kind: 'number', min, max, step, default, unit }]
		// s = shape settings with defaults, W x H = screen, k = helpers: arc(), steps(), regular()
		outline: (s, W, H, k) => {
			const r = Math.min(W, H) / 2, n = k.steps(r, 180);
			return W >= H
				? [...k.arc(W - r, r, r, r, -90, 90, n), ...k.arc(r, r, r, r, 90, 270, n)]
				: [...k.arc(r, H - r, r, r, 0, 180, n), ...k.arc(r, r, r, r, 180, 360, n)];
		},
	});
}
```

The built-in shapes are in `editor/plugins/display-shapes/plugin.js`, the geometry (outline, inside test, widget check, circular layout, SVG point fitting and simplifying) in `editor/js/core/shape.js`, tested in `tests/core.test.mjs`.

## In the design file

```json
"display": { "w": 240, "h": 240, "color": "rgb565", "dpi": null,
             "shape": { "type": "circle" } }
```

Other examples: `{ "type": "rounded", "radius": 24 }`, `{ "type": "polygon", "sides": 8, "rotation": 22.5 }`, `{ "type": "custom", "points": [[0.5, 0], [1, 0.4], [0.8, 1], [0.2, 1], [0, 0.4]] }` (fractions of the screen; `"source": "svg"` marks a shape from an SVG). Format version 3; older files open as rectangles. See [design-format.md](design-format.md).

## Option B: the shape in exported code

When the display is not a rectangle, the export writes the shape into the code, and zerolag-ui uses it: it does not draw, and does not send to the panel, the rows and pixels the glass does not show. On a round 240 × 240 panel that is about 22% less work.

```mermaid
flowchart LR
    D["display.shape"] --> T["Studio: visible span of each row<br/>(pixel centres inside the outline)"]
    T --> G["ui_gen.c<br/>const uint16_t ui_visible_rows[2 * H]"]
    G --> H["ui_gen.h<br/>#define UI_VISIBLE_ROWS ui_visible_rows"]
    H --> M["main program<br/>disp.visible = UI_VISIBLE_ROWS;<br/>zl_ui_init(&disp, ...)"]
    M --> Z["zerolag-ui: dirty areas cut to the rows,<br/>hidden rows never sent"]
```

What the export writes:

```c
/* ui_gen.h */
extern const uint16_t ui_visible_rows[2 * UI_SCREEN_H];   /* x0, x1 (x1 not included) per row */
#define UI_VISIBLE_ROWS ui_visible_rows                    /* a rectangle: #define UI_VISIBLE_ROWS NULL */

/* ui_gen.c: 2 x 240 numbers = 960 bytes of flash for a 240 x 240 circle */
const uint16_t ui_visible_rows[2 * UI_SCREEN_H] = {
	110, 130, 101, 139, 96, 144, 91, 149, ...
};

/* every main program Studio writes (Arduino, ESP-IDF, STM32, plain C, Linux) */
disp.visible = UI_VISIBLE_ROWS;   /* before zl_ui_init() */
```

- **One span per row.** Each row has one `x0, x1` pair: the first and the last pixel whose centre is inside the outline. A shape with a hole, or with two parts on one row (a custom shape like a C), gets the outer bounds of that row: the gap is drawn too. A row with nothing visible is `0, 0`.
- **Screen coordinates**, after rotation, the same as `UI_SCREEN_W` × `UI_SCREEN_H`.
- **A rectangle** gets no table: `UI_VISIBLE_ROWS` is `NULL` and nothing changes.
- **Flash** for the table (2 × H × 2 bytes) is in Studio's size estimate.
- Your own code can change it at run time with `zl_ui_display_set_visible(rows)` (another shape, a new rotation; `NULL` = all).

### Checked

`tests/export.test.mjs` exports the round watch example (circle) and the same watch on a flat-top hexagon, builds `ui_gen.c` with the C compiler of the PC and zerolag-ui's own simulator port, sets the table as a board would, and checks:

| What | Result |
|---|---|
| Pixels inside the shape, exported code vs the preview | 0 differ (circle and hexagon) |
| Rows the glass hides (hexagon: 16 at the top, 16 at the bottom = 7,680 pixels) | never sent |
| Without the table (the test was run once with it removed) | the check fails: 7,680 pixels sent |
| Arduino sketch for the round board (GC9A01 driver + table) | built by arduino-cli for ESP32 in CI |

Some pixels just outside the edge, inside a row's area, can still be written (text, images, the buffer of a strip). They are outside the glass, so they are never seen. Not tested on a real panel yet.

---
<sub>© 2026 Araham Abeddin. Licensed under the Apache License 2.0.</sub>
