# Images and the Icon Maker

The **Images** panel puts your own pictures on the screen: photos, logos, drawings, GIF animations, a page of a PDF. The picture opens in an **image editor** first, where you crop, resize, turn, repair and reduce it, and where you see the board's own pixels before you save. The same editor makes `.h` files for other libraries (TFT_eSPI, Adafruit GFX, U8g2, LVGL), so it is an image converter too.

| The panel on a phone | Effects | In the design |
|---|---|---|
| <img src="screens/images-phone.png" width="200" alt="The Images panel on a phone"> | ![Effects in the image editor](screens/images-effects.png) | ![A picture on the ESP32 screen](screens/images-in-design.png) |

```mermaid
flowchart LR
    F["File, drag and drop,<br/>paste, PDF page,<br/>SVG or C code"] --> E["Image editor<br/>js/image/editor.js"]
    N["Draw an icon<br/>(Icon Maker)"] --> E
    E --> D["Design<br/>Image widget"]
    E --> I["Icons → Yours"]
    E --> S["Picture file<br/>12 types"]
    E --> C["C code<br/>.h or .bin, 7 libraries"]
    D --> P["Preview and export:<br/>the same pixels"]
```

Everything happens **on your device**. No picture is sent anywhere.


## Paint

![Paint with brushes, shapes, layers and a Hindi text](screens/paint.png)

**Images → Paint** opens a sheet as big as your screen. The brush button on a picture card opens that picture.

| Group | What is there |
|---|---|
| **Tools** | select a box or freely (then move, size, turn, copy it), fill, text in any language, eraser, pick a colour, move the sheet |
| **Brushes** | pencil, brush, two calligraphy pens, airbrush, oil, crayon, marker, natural pencil, watercolour, highlighter |
| **Shapes** | line, curve (draw it, then pull its two bends), polygon (tap the corners, then the first one again) and 27 more. A new shape stays loose: pull its corners, turn it with the round handle, change colour and size. The next step puts it down |
| **Line and fill** | outline, fill, and *Smooth* off for hard pixels |
| **Colours** | left button or finger = colour 1, right button = colour 2. Colour 2 also fills shapes and is what the eraser leaves on the background. The last row has your own and the theme's colours |
| **Picture** | cut to the selection, size of the picture or the sheet, turn, mirror, delete |
| **Layers** | up to 16, with a name, an opacity, an eye; Merge puts one on the one below |
| **File** | new sheet, open, save as PNG, JPG, BMP or **.zlpaint** (with its layers), make an icon of it, go on in the picture editor |

**Use in design** puts it on the screen as a picture. Two fingers zoom and move the sheet; Ctrl + wheel zooms.
Keys: B brush, P pencil, E eraser, G fill, T text, I pick, S select, L free, R box, O oval, X swaps the colours, [ ] size, Shift = straight or even, Enter puts down, Esc takes back, Ctrl + Z / Y / C / X / V / A.

The pixels are made by Studio itself, so a drawing is the same in every browser. For an AI: the command `paint` draws with the same tools and shows the result.

## Open a picture

| Way | How |
|---|---|
| File | **Images → Open a picture or PDF** |
| Drag and drop | drop a file anywhere on Studio |
| Paste | **Paste** opens a box to paste into, or press Ctrl V (a screenshot, a copied picture, SVG code, a C array) |
| PDF | pick the page in the small preview; a PDF with a password asks for it |
| SVG | stays sharp: **Size** draws it again at the new size, as long as you made no other change |
| Empty | **Empty picture**, any size up to 4096 |

It reads JPG, PNG, WebP, AVIF, GIF (animated), SVG and SVGZ, PDF, BMP, ICO, TIFF, PSD (the merged picture), TGA, QOI, PBM / PGM / PPM, XBM and C arrays (`.h`, `.c`, `.ino`: 1-bit, RGB565, RGB332, RGB888, gray, palette). HEIC photos of an iPhone open too. Studio reads every type itself, so the same file gives the same pixels in Chrome, Edge, Firefox and Safari. A picture larger than 4096 pixels is made smaller.

## Change it

| Tool | What it does |
|---|---|
| **Size** | width and height, percent, *Fit this screen*, *Fill this screen*, icon sizes; 4 qualities (smooth, sharp, soft, hard pixels) |
| **Crop** | drag a box or type numbers; free, 1:1, 4:3, 16:9 or your screen's shape; *Cut empty edges* |
| **Turn** | 90°, 180°, flip ↔ and ↕, **any angle with the gauge**, slant |
| **Colour** | brightness, contrast, exposure, gamma, shadows, highlights, saturation, hue, warmth, red, green, blue, opacity |
| **Effects** | 30 of them, each with a small preview: *Enhance, Auto levels, Sharpen, Remove noise, Negative, Grayscale, Black and white, Scan to black and white, Edge lines, Soft edges, Emboss, Pencil, Cartoon, Blur, Pixelate, Round corners, Circle, Remove background, Border...* |
| **Draw** | pen, eraser, line, box, circle, fill, clear a colour, pick a colour, text in any language, mirror; every colour with the [colour wheel](editor.md#colours), also half see-through |
| **Select** | copy, cut, paste, move, make bigger or smaller, turn a part; pictures can be pasted onto each other |
| **Save** | see below |

![The gauge turns the picture to any angle](screens/images-gauge.png)

Undo and redo work for every step. An animated GIF shows its frames below the picture; a change is made on all of them.

| Keys | |
|---|---|
| Ctrl Z, Ctrl Shift Z | undo, redo |
| Ctrl C, X, V, A | copy, cut, paste, select all |
| wheel, two fingers | zoom and move |
| Enter, Esc | put the piece down, close |

*Enhance* and *Remove background* are arithmetic, not AI: Enhance spreads the light and dark parts and sharpens; Remove background takes away the plain colour that touches the edges, so it needs a plain background. Making a small picture bigger does not bring back details it never had.

## Save it

**Design** puts an Image widget on the screen. Pick a format: the picture changes to the board's own pixels at once, and the flash it needs is shown.

| Format | A 100 x 100 picture | Good for |
|---|---|---|
| RGB565 | 20,000 bytes | photos |
| RGB332 | 10,000 | photos, half the flash |
| RGB565 / Palette 256 / ARGB8888, packed | depends on the picture; Studio shows it | drawings and screenshots: often 3 to 20 times smaller; not for photos |
| Palette 256 / 16 / 4 / 2 | 11,024 / 5,064 / 2,516 / 1,308 | logos, drawings, screenshots |
| Gray 256 | 10,000 | gray photos |
| ARGB8888 | 40,000 | smooth see-through edges |
| RGB888 | 30,000 | every colour |
| One colour (8 bit or 1 bit) | 10,000 / 1,300 | shapes in one colour |

**Dithering** (Floyd-Steinberg, Atkinson, pattern) makes few colours look like more. An Arduino Uno, Nano or Mega with an OLED gets a 1-bit picture of 128 x 64 at most:

![A photo on an Arduino Uno's OLED](screens/images-uno.png)

**Icon** saves the shape into **Icons → Yours**. **File** saves PNG, JPG, WebP, GIF, BMP (1 to 32 bits), QOI, ICO, TGA, PPM, PGM, PBM or XBM; for JPG and WebP set a quality, or type *Not bigger than ... KB*.

**C code** makes a `.h` (or raw `.bin`) without using it in the design:

| Library | Formats |
|---|---|
| zerolag-ui | RGB565, ARGB8888, RGB888, RGB332, palettes, packed, gray, one colour |
| zerolag-ui lite | 1 bit in OLED pages |
| TFT_eSPI | RGB565, RGB332, 1 bit |
| Adafruit GFX | RGB565, 1 bit (both bit orders), gray |
| U8g2 | 1 bit (XBM order) |
| LVGL 9 | RGB565, ARGB8888, palettes, gray, A8, A1 |
| Plain C array | all 16, also 2- and 4-bit gray for e-paper |

The file says in a comment how to call the library. *High byte first* swaps the two bytes of RGB565 for code that sends the array straight to the display.

![C code for other libraries](screens/images-c-code.png)

## Icon Maker

**Images → Draw an icon** (also in **Icons → Yours**) opens the same editor with a pixel grid. **Icon size** has 8 x 8 to 48 x 48, and **Own size…** takes any width and height from 4 to 256, also not square (for example 40 x 20). Draw with the pen, line, box and circle, mirror the drawing, move it, swap on and off. **Save icon** makes it one of your icons: use it in every icon setting, or as `:my_icon:` in a text.

<img src="screens/icon-maker-phone.png" width="260" alt="Drawing an icon on a phone"> <img src="screens/icon-maker-own-size.png" width="260" alt="An icon with its own size, 40 x 20">

Icons in texts and buttons are kept at 16, 24, 32 and 48 pixels, so another size is fitted into those. To have your drawing on the board at exactly your size, press **Use at 40 × 20** (it becomes a picture, 16 colours, see-through), or take the C code under **Save**.

**Colours.** You can draw in any colours, but **Save icon** keeps the shape only: an icon has one colour, that of its text. When the drawing has colours, Studio says so and offers **Use as a picture**, which keeps them.

<img src="screens/icon-maker-colours.png" width="720" alt="Drawing in colours, the colour wheel, and Use as a picture">

## In the code

`ui_gen.c` holds each used picture once, as `ui_img_<id>`, however many widgets show it. zerolag-ui draws every format itself, so the export has no decoder: a JPG or PNG becomes plain pixels. A GIF plays with `zl_ui_image_set_frames()`; every frame takes flash (240 x 160 with 16 colours: about 19 KB each). See zerolag-ui's [images guide](https://github.com/Araham7/zerolag-ui/blob/main/docs/images.md) for changing a picture while the program runs.

## With an AI

The MCP server has `addImage`, `addImageFile`, `editImage`, `convertImage`, `removeImage`, `drawIcon`, `listImages` and `listImageTools`: see [mcp.md](mcp.md#pictures).

## Limits

- One picture: 4096 x 4096 in the editor, 6 MB of board pixels in a design; the preview takes 8 MB of own fonts, icons and pictures together.
- A design keeps the picture as the board has it. Until you close the tab, **Edit** goes back to the first picture; later it edits the saved one, so keep your original file.
- Pictures of the design are built into the program. An Image widget can also read a JPG, PNG or BMP file, or play a GIF, from the SD card (*File on the board*, see [editor.md](editor.md#pictures-charts-tables)).
- The **Text** tool writes Latin, Greek, Cyrillic, Hindi, Marathi, Bangla, Urdu, Arabic, Punjabi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam, Sinhala, Thai, Lao, Khmer, Burmese, Tibetan and Hebrew. Chinese, Japanese and Korean are not in it (their fonts are many megabytes): paste such a text as a picture.
- Hindi, Urdu and similar **text inside an SVG file** can have its signs in the wrong place: turn the text into paths in the drawing program first.
- Checked on the PC and in the browser, pixel for pixel; no picture test was made on a real display yet.

## Who made what

The editor, the effects, the pen and all readers and writers for PNG, BMP, GIF, QOI, TIFF, PSD, TGA, PNM, ICO, XBM and C code are Studio's own code (`editor/js/image/`). For the hard formats Studio brings open source libraries as WebAssembly, unchanged and loaded only when a file needs them: resvg (SVG), PDFium (PDF), libwebp, libavif, MozJPEG and pdf.js's JPG decoder, libheif (HEIC, LGPL-3.0), HarfBuzz (text). All of them with versions and licenses: [editor/vendor/README.md](../editor/vendor/README.md). The MCP server uses the same ones, and none of them is part of an export.

## Tests

`node tests/image.test.mjs`: every change, effect, pixel format, dithering, file writer and reader, and the C code of every library read back to the same pixels. `tests/wasm.test.mjs` and `tests/export.test.mjs` compare pictures in all formats between the preview, zerolag-ui's simulator and the exported code. `tests/browsers.test.mjs` opens, draws and saves pictures in Chromium, Firefox and WebKit and compares every byte.

---
<sub>© 2026 Araham Abeddin. Licensed under the Apache License 2.0.</sub>
