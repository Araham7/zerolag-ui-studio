# The editor

Studio's editor runs in any modern browser on a phone, tablet, laptop or PC, with mouse, touch, pen and keyboard. It is plain HTML, CSS and JavaScript with no framework (a few [libraries](../editor/vendor/README.md) for PDF, HEIC and other files are loaded only when needed), so it also works offline once loaded and can later run inside a VS Code extension.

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
        B3["Canvas"] --- S3["Bottom sheet<br/>Widgets / Icons / Images / Fonts / Layers / Properties"] --- T3["Tab bar"]
    end
```

- **PC and laptop:** widgets, icons, images and fonts as tabs on the left with the layers below, canvas in the middle, properties on the right.
- **Tablet held sideways** (768 to 1180 px wide): the same three columns, narrower; properties and layers share the right column as tabs.
- **Tablet held upright:** canvas on top at full width, widget list and properties / layers side by side below.
- **Phone:** the canvas fills the screen. The tab bar at the bottom opens a sheet with Widgets, Icons, Images, Fonts, Layers or Properties. Tap the open tab again (or the small bar on top of the sheet) to close it. Board, theme, New, Open, Save and Export are in Properties (with nothing selected) and in the ⋯ menu.

## What you can do

| Action | Mouse / keyboard | Touch |
|---|---|---|
| Add a widget | drag it from the list onto the screen, or click it (it goes in the middle) | tap it (it goes in the middle and the sheet closes), or press it a moment and drag |
| Select | click | tap |
| Select more | Shift or Ctrl + click, or drag a box on an empty spot | turn on **Select several** in the bar above the screen, then tap each widget |
| Move | drag; arrow keys move 1 px, Shift + arrow one grid step (rounded to whole pixels) | drag |
| Resize | drag one of the 8 handles | drag a handle (bigger on touch screens) |
| Free move (no snap) | hold Alt while dragging | turn snap off in the bar |
| Undo / redo | Ctrl Z / Ctrl Shift Z (or Ctrl Y), or the arrows in the top bar | the arrows in the top bar |
| Duplicate, copy, cut, paste | Ctrl D, Ctrl C, Ctrl X, Ctrl V | Duplicate button in Properties |
| Delete | the red 🗑 button next to the selection, Delete or Backspace, or Delete in Properties | one tap on the red 🗑 button next to the selected widget (or Delete in Properties) |
| Select all | Ctrl A | |
| Zoom | Ctrl + / Ctrl -, Ctrl + wheel, Ctrl 0 = fit | pinch with two fingers; the fit button |
| Pan | scroll | drag on an empty spot |
| Grid / snap | G / S, or the two buttons in the bar | the two buttons in the bar |
| Display shape | Properties with nothing selected → Display shape | Properties tab with nothing selected → Display shape |
| Custom shape points | Edit points, then click to add, drag to move, double-click to remove; Backspace = remove last, Enter / Esc = done | Edit points, then tap, drag, double-tap; the bar under the screen has Remove last, Clear, Done |
| Arrange on a circle | select 2 or more → Properties → Arrange on a circle | Select several, tap the widgets → Properties tab → Arrange on a circle |
| Grid unit, spacing, style, colour | Properties with nothing selected → Grid | Properties tab with nothing selected → Grid |
| Edit text | double-click a widget, or type in Properties | Properties tab |
| Save / open | Ctrl S / Ctrl O | ⋯ menu |

Other things:

- **Screens:** add, copy, rename (Properties with nothing selected), switch with the pills above the canvas, delete from the layers panel. Every change is one undo step.
- **Layers:** top of the list = drawn last = on top. Hide a widget with the eye, move it with Up / Down or "To front".
- **Properties:** C name (checked: letters, digits, `_`, unique, not a C keyword), X, Y, W, H, the widget's own settings (text, min, max, value, items, kind, color...), hidden and disabled. Several widgets selected: align left, centers, right, top, middles, bottom.
- **Board:** 12 boards, one of them round (ESP32 + GC9A01 1.28", 240 x 240, brings a circle shape). Arduino Uno, Nano and Mega switch to zerolag-ui lite (52 widgets, 1-bit OLED look, pixel exact size); Studio says first which widget types the lite edition does not have. "Custom screen" lets you type any size.
- **Themes:** the 20 zerolag-ui themes with their real colors, or the 3 OLED colors for lite.
- **Preview:** the canvas is drawn by the real zerolag-ui in WebAssembly, with the board's own pixels ([wasm-preview.md](wasm-preview.md)). ⋯ menu → Preview switches to the quick JS drawing and back; `editor/?renderer=js` opens with the JS drawing. If the engine can't load, the JS drawing is used.
- **Grid:** Properties with nothing selected → Grid. It is only a help for placing widgets: it is never drawn into the WebAssembly preview or the exported code, and every change is one undo step.
  - **Unit:** px, mm or inch. Changing the unit keeps the same real size (8 px at 143 dpi becomes 1.4 mm).
  - **Spacing:** distance between lines in that unit; next to it Studio shows what it is in pixels. Snap follows it and always lands on whole pixels.
  - **Pixel density (dpi):** shown for mm and inch. Each board has its panel's value (for example ESP32 + ILI9341 2.8" = 143 dpi, SSD1306 0.96" = 149 dpi, ZeroLag OS phone = 270 dpi); type your own, or leave it empty for the board value.
  - **Style:** lines, dots, crosses, or major + minor lines with "Major every N".
  - **Colour and opacity:** the [colour wheel](#colours) and a 0 to 100 % slider; the canvas changes while you move them and one undo step is made when you let go. **Reset grid** puts the defaults back.
  - Zoomed far out, Studio shows every 2nd, 4th... line so the grid stays readable and fast on phones.

  | | Lines | Dots | Crosses | Major + minor (1 mm, every 5) |
  |---|---|---|---|---|
  | Laptop | <img src="screens/grid-laptop-lines.png" width="200"> | <img src="screens/grid-laptop-dots.png" width="200"> | <img src="screens/grid-laptop-crosses.png" width="200"> | <img src="screens/grid-laptop-major-minor.png" width="200"> |
  | Phone | <img src="screens/grid-phone-lines.png" width="120"> | <img src="screens/grid-phone-dots.png" width="120"> | <img src="screens/grid-phone-crosses.png" width="120"> | <img src="screens/grid-phone-major-minor.png" width="120"> |

  Grid settings on a phone: <br><img src="screens/grid-phone-properties.png" width="200">

- **Display shape:** Properties with nothing selected → Display shape: rectangle, rounded rectangle (corner radius), circle, ellipse, regular polygon (sides 3 to 12, rotation), or custom (tap points with **Edit points**, or **Import SVG** by pasting the code or choosing a file). The part the panel does not show is dimmed on the canvas; a widget partly outside gets a dashed red box, fully outside a solid one, a ⚠ in layers and a warning in Properties. Every change is one undo step. The export writes the shape into `ui_gen.c` as a table of visible rows, so zerolag-ui on the board does not draw or send the hidden part. Full guide: [display-shapes.md](display-shapes.md).

  | Round watch | Custom shape from an SVG | Drawing points (phone) |
  |---|---|---|
  | <img src="screens/shape-laptop-circle-watch.png" width="260"> | <img src="screens/shape-laptop-svg-warning.png" width="260"> | <img src="screens/shape-phone-custom-edit.png" width="130"> |

- **Arrange on a circle:** with two or more widgets selected, Properties has centre, radius, start angle (0 = 12 o'clock, clockwise) and span (360 = full ring, less = arc). One undo step. See [display-shapes.md](display-shapes.md#circular-layout-helper).
- **Select several (touch):** the button next to Snap in the bar above the screen; while it is on, each tap on a widget (on the canvas or in layers) adds or removes it.
- **Examples:** `editor/?example=round-watch` opens the round watch example from `editor/examples/`.
- **Editor theme:** light, dark or the same as the device (⋯ menu).
- **Same in every browser:** dropdowns, sliders, boxes, messages, scrollbars and letters are Studio's own, and it reads and draws pictures itself, so Chrome, Edge, Firefox and Safari show and make the same. Three things stay the browser's: its window for choosing a file, its questions for permission, and writing straight into a folder, which only Chrome and Edge on a computer allow (**Export to folder** gives a ZIP elsewhere).
- **Autosave:** the design is saved in the browser while you work and comes back when you open Studio again. Open `editor/?fresh` to start with the example design instead.
- **About:** shows each plugin with its license and credit.

## Colours

Every colour in Studio opens the same colour wheel.

<img src="screens/colour-wheel.png" width="620" alt="The colour wheel changing a widget's colour"> <img src="screens/colour-names.png" width="230" alt="Searching the HTML colour names">

- **Ring:** turn it for the colour. **Square:** to the right stronger, up lighter. With the keyboard: arrows, Shift for bigger steps.
- **See-through** (pen and fill in the image editor) sets the opacity.
- **Before / New / On the display:** the third one is the colour your board can really show (RGB565 has 65,536 colours, an OLED two).
- **Code box:** type or paste any HTML / CSS colour: `#f80`, `#ff8800`, `#ff8800cc`, `rgb()`, `hsl()`, `hwb()`, `lab()`, `lch()`, `oklab()`, `oklch()`, a name like `tomato`, or C code like `0xFC40` (RGB565) and `0xFF8800`. The buttons below show the colour in another notation, **Copy** takes it.
- **All 148 HTML colour names** opens the list; the first letters in the code box search it. The colours you used last stay in the row above.

### Text colour

Every widget with text has **Text colour** in Properties: label, button, checkbox, list, menu, table, calendar, clock, app bar, machine panels... (**Colour** for an icon, **Digit colour** for a 7-segment display). It starts with *Theme*: the text follows the design's theme. Pick a colour and it stays with this widget in every theme; the × beside it goes back to the theme. The code gets one line, `zl_ui_set_color(o, ZL_UI_C_TEXT, 0xff6347);`. Small gray texts and warnings keep the theme's colours. Your program can change it at any time: `zl_ui_set_color(ui_title, ZL_UI_C_TEXT, 0x22c55e);`. A one-colour OLED (Uno, Nano, Mega) has no text colour.

<img src="screens/text-colour.png" width="720" alt="Texts in their own colours, and the Text colour setting">

### Colours of the parts

Under the settings of a widget is a fold **Colours** with its parts by name: a slider has *Filled part*, *Empty part*, *Knob*, *Background* and *Frame*; a table has *Header*, *Lines*...; a gauge its three ranges and the needle. All 80 widgets have it but the picture and the canvas, which are pictures of your own.

<img src="screens/part-colours.png" width="720" alt="Sliders, switches, a gauge and buttons with colours of their own">

- A part marked *Theme* follows the theme; the × puts it back, **All back to the theme** all of them.
- Some parts show only in another state: *Box when off*, *Charge when low*.
- In the code: `zl_ui_set_color(o, ZL_UI_C_KNOB, 0xffe0b0);`. Each colour takes 16 bytes of RAM on the board and stays when your program switches the theme.

### Your own theme

With nothing selected, **Theme colours** has the 12 colours of the theme: screen, cards, buttons, main colour, text... Change one and the whole app follows, also widgets you add later. This is the quick way to your brand's colours; use the colours of the parts for single widgets. When you pick another theme, your own colours stay on top of it.

<img src="screens/theme-colours.png" width="720" alt="An own theme made from eight colours">

The code starts with the theme and puts your colours in (`zl_ui_theme_preset`, then `zl_ui_set_theme`).

### In the wheel

The widget changes while you turn; **Done** makes one undo step, **Cancel** puts the old colour back.

## A look of its own

![A slider with a gradient, an outline and a shadow](screens/look-laptop.png)

**Look** in Properties gives one widget its own background (a colour, or a gradient: straight at any angle, from the middle, or around, with up to 4 colours), a picture behind it, shadow, outline, border sides, corners, text colour and opacity. Start with one of the six **Ready looks** (Sunset, Ocean, Neon, Metal, Block, Ring) and change it.

**State** chooses what you change: Normal, On / checked, Focused, Pressed, Disabled, or Mouse over it. A state holds only what is different. **Soft change** is the time from one state to the next. See it with **Play**.

A label also has letter spacing, line spacing, underline, line through and coloured pieces: switch on **Coloured pieces** and write `Speed [#ff8800]1450[/] rpm`.

**Style: one look for many widgets.** Give one widget a look, press **Save as new style** and a name. Then select other widgets and choose the style in **Style**. Changing one widget's own look changes only that one; **Change … for all** puts it into the style and every widget with it follows. In the exported code a style is `ui_style_<id>` (`zl_ui_style_create`, `zl_ui_add_style`), so your code can change all of them at once too.

## Arrange in a grid

Select several widgets: **Arrange in a grid** puts them into equal cells, row by row in the order you selected them. Choose columns, the space between, the area, and whether they fill their cells.

## Pictures, charts, tables

![Turned pictures, text on a circle, dashed lines, charts, table, calendar](screens/more-widgets.png)

- **Image**: turn, zoom, or as big as the widget; two fingers can zoom and turn it in the app. **File on the board** reads a PNG, JPG, BMP or GIF from the SD card when the app runs, and plays an animated `.gif`; the picture you chose is shown in Studio, and when there is no such file. These pictures need heap: 4 bytes a pixel for a GIF, so a board with PSRAM for big ones (`UI_MALLOC`). An animated `.gif` from a file is shown in its own size: turn, zoom and colour are for the other pictures. **Picture button**: other pictures while it is pressed or on.
- **Text on a circle**: at any place, also Hindi and other scripts.
- **Line**: five shapes, and dashes.
- **Chart**: line, curve, area, bars, stacked bars, dots; write your own values, one line for each series.
- **Table**: write the rows (`Pump|4.2|bar`), put cells together, colour single cells, make columns wider, let cells be tapped.
- **Calendar**: mark days with a coloured dot.

## Events without code, and Play

![A slider with an event](screens/events-laptop.png)

Select a widget, or click beside all widgets for the screen, and open **Events** in Properties: **Add event**, then choose **When** and **Do**.

| When (widget) | When (screen) | Do |
|---|---|---|
| tapped, double-tapped, held, while held | swiped left, right, up, down | go to a screen (14 movements: move, over, leave, fade) |
| its value changes | it opens, or some time after (a splash screen) | go back |
| input finished (PIN, swipe to unlock, Enter) | | show, hide, show or hide a widget |
| swiped left, right, up, down | | set a value, add to a value, set a text, change the theme |

**Play** (the button above the screen, or P) runs the design in the canvas: zerolag-ui itself gets your finger, mouse and keys, and the events do what they will do on the board. The blue bar says what happened. **Stop** or Esc ends it; the design does not change.

<img src="screens/play-phone.png" alt="Play on a phone" height="480">

The exported code has the same events, so the app works before you write a line. Your `ui_on_...` functions still run, after the events. A widget can only change widgets of its own screen. Values stay when you leave a screen; after a theme change the screen is made again. zerolag-ui lite (Uno, Nano, Mega) has no events without code.

More things an event can do: play an animation (also backwards) or stop it; select, copy, cut or paste the text of a text area; choose the group that a knob moves in; take a picture of the screen; show or hide the speed monitor.

**Take a picture** writes a `.bmp` on the board's SD card (`/sdcard/shot{n}.bmp`, `{n}` counts 1, 2, 3...) and calls `ui_on_picture(px, w, h)` in your code. It needs 2 bytes of heap for each pixel, 150 KB for 240 x 320. In Play you get a PNG download.

## Several widgets at once

![Three widgets in a box, drawn with the right mouse button](screens/group.png)

| To do this | Do that |
|---|---|
| choose several | hold the **right mouse button** and draw a box around them (also when you start on a widget). With the left button it works from an empty place. On a phone: keep a finger on an empty place for a moment, then draw |
| move them | **click one of them: they all follow the mouse. Click again to put them down**; Esc or the right button takes them back. Dragging works too |
| keep them together | **Group** in Properties (Ctrl + G): from then on one click chooses all of them. Alt + click takes a single one. **Ungroup**: Ctrl + Shift + G |
| add or take away one | Shift + click |

A group is only for the editor; the board does not know it. For an AI: `groupWidgets`, `moveGroup`.

**From the lists:** drag a widget, an icon or a picture onto the screen, you see it in its real size on the way, and the container it would go into lights up. Or just tap it. On a phone hold it for a moment, or pull it sideways; the list goes down and the screen is free.

## Widgets inside widgets

![A chart in a card, the card in a tab](screens/containers.png)

![The group Hold other widgets](screens/boxes.png)

The first group of the list, **Hold other widgets**, has the fifteen boxes for other widgets:

| | |
|---|---|
| **Container, Card, Group box** | one room; the container can put them in a row or a column |
| **Grid box** | columns; what you drop into it takes the next free place |
| **Split view** | two sides and a divider that is dragged on the board |
| **Tab view, Side tabs, Tile view, Carousel, Menu** | pages: choose the one you see with *Show here* |
| **Step by step** | pages with Back, Next and Done; the event *Input finished* comes with Done |
| **Drawer / bottom sheet, Popup box** | over the screen. Give a button the event *Tapped*, *Show a widget*, and the drawer slides in. While you design, it is open as long as it, or something in it, is chosen; find it in **Layers** |
| **Window, Accordion** | a title and a room below it |

A **chart, scope, gauge, tank, pie, heatmap, progress ring, clock, compass or sparkline** can hold a widget as well: drop a button all onto a chart and it belongs to the chart. For a picture or a canvas choose it at *Inside*. Try all: `editor/?example=boxes`.

![Drawer, bottom sheet, split view, carousel, steps, side tabs in Play](screens/boxes-play.png)

They can be in each other: a button in a row, the row in a tab.

| To do this | Do that |
|---|---|
| put a widget inside | drag it onto the container (its frame lights up), or choose the container and tap a widget in the list |
| take it out | drag it out of the container |
| choose the tab, tile or menu page | tap the tab in the editor, or **Show here** in Properties. Then drop the widget |
| see where it is | **Container** in Properties (Inside, On page), and **Layers**, where it stands under its container |

- Moving, copying or deleting a container does the same with everything in it.
- X and Y are always places on the screen, also inside a container.
- What is lower than the end of a page can be scrolled to on the board.
- A **container** with the layout **row** or **column** gives its widgets their places; drag one to change the order. Padding and gap are in **Spacing**.
- **Menu**: a link with widgets on its page opens that page, with a back arrow.
- **Accordion**: closed it is only its title; the widgets under it on the screen do not move up, except in a column.
- Message box, toast, tooltip and the notification shade are always over the whole screen, so they can not be inside.

**Keyboard**, *Types into*: a text area, or *The text area you tap*, so one keyboard is enough for a whole form. **Scroll bar**, *Follows*: a list, menu, window, alarm list, roller, card or container.

<img src="screens/containers-phone.png" alt="A keyboard in a tab, on a phone" height="480">

## Live data without code

A **joystick** puts its X and Y, a **range slider** its low and high end into two variables (*Variables* in Properties). The joystick is 0, 0 the moment it is let go.

![A chart, an alarm and a log that follow a variable](screens/live-play.png)

Your code (or a button) changes a variable; the screen does the rest. Click beside all widgets, open **Events** of the screen:

| When | What it is for |
|---|---|
| **Variable changes** | `temp` got a new value; *Only if* `> 80` makes it an alarm limit |
| **Every few ms** | again and again while the screen is shown, for example each second |

| Do | |
|---|---|
| **Add a value to a chart** | chart, sparkline or scope; a variable for each line, or a number |
| **Write a line in a log** | `heat {temp} C`, in five kinds |
| **Raise an alarm**, **An alarm is over**, **Alarms are seen** | each alarm has a number: the same one raises and ends it |
| **Empty a chart or log** | |
| **Colour a picture** | also as the setting *Colour over it*: 1-bit and alpha pictures get this colour, others are mixed half with it |

**PIN entry**: the ✓ button left of the 0 (setting *OK button*) lights up with the first digit and hands the PIN in; without it the last digit does. Write the right PIN in its settings; it then shakes on a wrong one, and the events *The PIN is right* and *The PIN is wrong* go on. Leave it empty when your code checks it (*Say: the PIN is right / wrong*). The PIN is readable in the program file, so it keeps children out, not a thief.

A chart starts with sample values; switch **Sample values** off for one that starts empty. In your code you only write `zl_ui_var_set(&ui_var_temp, 87);`. Try it: `editor/?example=live-tabs` (PIN 2580).

## Keyboards in other languages

![A keyboard with ten languages in Studio](screens/keyboards.png)

Choose a **Keyboard**, then **Languages**, *Add a language*. There are 77: Hindi, Bangla, Urdu, Tamil and nine more of India, Arabic, Russian, French, Thai, Lao, Khmer, Burmese, Sinhala, Tibetan, Dzongkha, Korean, Japanese (kana, or with kanji), Chinese (Pinyin)... With several, the blue key goes to the next one. Studio adds the fonts by itself. Chinese needs about 550 KB of flash, Japanese with kanji about 600 KB and Tibetan 405 KB, so they want an ESP32 or a bigger chip.

![Japanese with kanji: type the kana, tap the word](screens/keyboards-kanji.png)

![Hindi, Bangla, Urdu and Pinyin in Play](screens/keyboards-play.png)

Try it: `editor/?example=keyboards`. For an AI: the setting `langs`, for example `"en, hi, bn, ur"`.

## A pad to draw on

The widget **Drawing pad** lets the person at the board draw with a finger: pen, spray, eraser, bucket, line, box, circle, colours, size, undo, clear. Without its tool bar you set the pen in Properties and give buttons the events *Undo in a drawing pad* and *Empty a chart, log or drawing*; *Take a picture* of the pad saves the drawing on the SD card. It needs 2 bytes of heap for each pixel, twice with undo: 240 x 200 is 188 KB, so PSRAM (define `UI_MALLOC`). To draw pictures for your design yourself, see [Paint](images.md#paint).

## Spacing

![Padding and margins of a card](screens/spacing.png)

Select a widget and open **Spacing** in Properties.

| | What it is |
|---|---|
| **Padding** | room inside, from the edge to the text: at the sides, and at top and bottom |
| **Gap** | room between the things inside (tabs, lists, tiles) |
| **Margin** | room outside, to the neighbours. X, Y, W, H are with the margins, so the widget keeps its place and gets smaller |
| **Limits** | the smallest and biggest width and height |

Empty = as the theme has it. In a button, a switch or a gauge padding changes little: they keep their text in the middle or draw their own inside.

## Animations

![An animation with several steps](screens/animations.png)

Click beside all widgets, open **Animations**, **Add animation**. Each step moves one widget: sideways, up or down (px from its own place, so 0 is where you put it), its opacity, its value, and for pictures the angle and the size. **Start** is when the step begins, the second number how long it takes. **How** has six movements and a curve of your own (as `cubic-bezier` in CSS). **Try it** plays it at once.

Start it in the app with an event: on the screen, *It opens* → *Play an animation* (the widgets then wait at their start), or on a button. In C: `zl_ui_timeline_play(&ui_film_intro, false, false)`.

## SVG, Lottie, video and 3D

![An SVG, a Lottie animation, a video and a 3D shape on one screen, and the Effects of the chosen widget](screens/media-effects.png)

Four widgets in **SVG, Lottie, video, 3D**. Drop a file on the screen, or add the widget and **Choose a file**.

| Widget | Files | On the board |
|---|---|---|
| **SVG drawing** | `.svg` | drawn at the size of the widget, always sharp; parts in `currentColor` take the colour you choose |
| **Lottie animation** | `.json` | drawn picture by picture; speed, once or again and again |
| **Video** | any video your browser can play, `.avi`, `.mjpeg` | Studio makes it into JPEG pictures with 16 bit sound (Motion JPEG `.avi`): choose the width, pictures a second, quality and which part. The board reads it from its SD card |
| **3D shape** | `.obj`, `.stl`, or box, sphere, cylinder, cone, pyramid, ring | turned with the finger, or by itself |

With an SVG that you drop you get a **picture** (a fixed size, less work for the board); with the SVG widget the drawing itself. A path in **Read it from the SD card** keeps a file out of the program; the export has it in the folder `sdcard/`. The files are in your design, one file up to 8 MB, all assets together at most 16 MB. Events: *Play*, *Stop* and *Play it from its start*.

## Effects

**Effects** in the properties work on any widget with all that is in it: turn, size, blend with what is behind (add, multiply, screen...), out of focus, glass (what is behind is out of focus), fading edges, and a picture as the shape. A turned slider still works with the finger. In **Animations** the steps *Turn*, *Size* and *Out of focus* move them. An effect needs 4 bytes of RAM for each pixel of the widget: on a small board use it on small widgets.

## Several knobs

![Play with two knobs](screens/play-knobs.png)

A board with two rotary encoders: give the widgets of the first one **Knob group** 1 and of the second one 2. Each group has a focus of its own. In your code call `ui_key(1, ZL_UI_KEY_NEXT)` for a step of the first knob and `ui_key(2, ...)` for the second. In Play the blue bar has a small knob for each group. With one knob, the event *Knob or keys move in a group* changes the group, for example for each page.

## More than one display

![A round gauge as the second display](screens/displays.png)

Click beside all widgets, open **Displays**, **Add display**. Display 2 (and 3) has its own size, theme, screens, variables and languages; the buttons above the screen switch between them, and undo works for all of them together. A number variable with the same name on two displays is one value: a slider on the first moves the gauge on the second. Play runs the display that is open.

In the C code the names of display 2 start with `ui2_`. [export.md](export.md#more-than-one-display) has the details. All displays need a color screen (zerolag-ui, not lite).

## Speed monitor

**Speed monitor** (under *When the app runs*) shows pictures a second, pixels, draw time and memory in the corner, in Play and on the board. The draw time needs a microsecond clock: `zl_ui_set_clock_us()`.

## Variables and languages

![A variable in a Hindi text, two languages](screens/data-laptop.png)

Click beside all widgets to see the design's form, then **Data**.

**Variables**: one value for many widgets. Add `speed`, choose it as **Its value** for a slider and a gauge, and write `Speed {speed} rpm` in a label: move the slider and all three change. A widget can be **Shown** or **Enabled** only while a variable is more than, less than... a number. Events can set a variable or add to it. In your code: `zl_ui_var_set(&ui_var_speed, 1450)`, and `ui_on_var_speed()` is called after every change.

**Languages**: add Hindi, Urdu or any other language, press **Texts** and write the translations. **Shown** is the language of the preview and the one the app starts in; the event **Change the language** switches it while the app runs (`ui_set_language(UI_LANG_HINDI)` in C). Studio adds the fonts of every language.

For Urdu, Arabic, Hebrew and Persian the running app is **mirrored**: everything goes from right to left. Play shows it; in the editor the places stay as you put them.

<img src="screens/texts-phone.png" alt="Texts in every language, on a phone" height="480">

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
| `editor/js/core/shape.js` | display shapes: outline, inside test, widget check, visible rows table for the export, circular layout, SVG point fitting and simplifying |
| `editor/js/ui/svg-import.js` | SVG import for a custom display shape (geometry only, nothing in the file is run) |
| `editor/js/core/grid.js` | grid units, dpi, spacing, snap, and the grid picture (one SVG tile used as a CSS background) |
| `editor/js/render/wasm.js` | the WebAssembly renderer: real zerolag-ui pixels, falls back to the JS renderer |
| `editor/js/render/scene.js` | turns a screen into the small scene text that the engine reads |
| `editor/wasm/zerolag-ui.wasm` | zerolag-ui (full + lite) and the Studio bridge from `engine/`; `-world` and `-cjk` are the same with more fonts, loaded when a design needs them |
| `editor/js/render/renderer.js` | renderer interface + the JS canvas renderer (fallback) |
| `editor/js/render/draw.js` | how each widget is drawn by the JS renderer |
| `editor/js/ui/canvas.js` | canvas: select, move, resize, box select, pan, pinch zoom |
| `editor/js/ui/palette.js`, `layers.js`, `props.js` | the three panels |
| `editor/js/storage.js` | save, open, autosave |
| `editor/plugins/` | built-in plugins: `zerolag-ui`, `zerolag-ui-lite`, `boards`, `grid-styles`, `display-shapes` (each with `manifest.json`) |
| `editor/examples/` | example designs, listed in `index.json`, opened with `?example=<id>` |
| `tests/core.test.mjs` | tests for the model and undo / redo (`node tests/core.test.mjs`) |
| `tests/wasm.test.mjs` | WebAssembly engine vs zerolag-ui's own simulator, pixel for pixel |
| `tests/nest.test.mjs` | widgets inside widgets: every one is where the design says |
| `tools/devices.html` | shows the editor at phone, tablet, laptop and PC size in one window |

## Add a grid style

A grid style is a plugin of kind `grid-style` (or any plugin that calls `registerGridStyle`). It draws one tile of the grid as SVG; the browser repeats the tile, so it costs almost nothing, also on a phone. Example: a style with a small square at every grid point.

```js
// © 2026 Your Name. Your license.
export function register(api) {
	api.registerGridStyle({
		id: 'squares',
		name: 'Squares',
		// o.cell = grid step on screen in CSS px, o.opacity = the user's opacity
		// k = helpers: rect, vline, hline, corners, circle (see editor/js/core/grid.js)
		tile: (o, k) => ({ w: o.cell, h: o.cell, body: k.corners(o.cell, o.cell, (x, y) => k.rect(x - 1.5, y - 1.5, 3, 3)) }),
	});
}
```

Add `major: true` to get `o.major` (lines per major line) and `o.minor` (false when minor lines would be too close). The built-in styles are in `editor/plugins/grid-styles/plugin.js`.

## Add a display shape type

See [display-shapes.md](display-shapes.md#add-a-shape-type): a plugin calls `registerShape({ id, name, params, outline })`, and `outline` returns the shape as a polygon in screen pixels.

## Export code

**Export** (top bar, or ⋯ → Export code…) opens the export dialog:

- **Target:** plain C, Arduino sketch (ESP32, RP2040), Arduino sketch for Uno / Nano / Mega, ESP-IDF, STM32 (CMake) or Linux framebuffer. Only the targets for the design's toolkit are shown.
- **Flash and RAM** of the design next to the board's, from sizes measured with the real compiler (red when it does not fit).
- **Every file**, to read before you download. `ui_user.c` is marked *yours*.
- **Download project .zip** (the first time), **Update (ui_gen only)** (later: only `ui_gen.c` and `ui_gen.h`, so your `ui_user.c` stays), or **Export to folder…** (Chrome, Edge: writes into your project folder and never writes over `ui_user.c`).

![Export dialog](screens/export-laptop-esp-idf.png)

What the code looks like and how it is checked: [export.md](export.md).

## AI live link

⋯ → **AI live link…** links this tab to the [MCP server](mcp.md) on your computer: type the port and the 6-digit code the server (or the AI) gives you. Then an AI tool's commands run here, in this tab: you see each change, and **Undo** takes it back. Open the menu item again to unlink. The link only goes to 127.0.0.1, and no API key is asked for.

## Icons, languages and fonts

See [fonts-and-icons.md](fonts-and-icons.md): the **Icons** panel (zerolag-ui's icons, React icons by name, your own SVG), the **Fonts** panel (all Google Fonts, font files), `:save: Save` in any text, Hindi / Urdu / Bangla and more.

![The Icons panel on a laptop](screens/panel-icons-laptop.png)

![Widgets for app screens and machines, on a 240 x 320 and a 320 x 480 screen](screens/new-widgets.png)

## Not yet (next phases)

- Phase 2 (WebAssembly preview) and phase 3 (code export, Command API, MCP server) are done.
- Phase 4 (events without code, variables, languages, animations, several displays) is done. See [architecture.md](architecture.md).

---
<sub>© 2026 Araham Abeddin. Licensed under the Apache License 2.0.</sub>
