# Fonts, languages and icons

Studio has an **Icons** and a **Fonts** panel. On a phone they are in the bar at the bottom, on a tablet or a computer they are tabs next to **Widgets**.

| Icons | React icons | Fonts | Icons on an Arduino Uno |
|---|---|---|---|
| <img src="screens/panel-icons-phone.png" width="200" alt="The Icons panel with zerolag-ui's icons"> | <img src="screens/panel-react-phone.png" width="200" alt="Icons found from a React Icons import line"> | <img src="screens/panel-fonts-phone.png" width="200" alt="The Fonts panel, each font in its own letters"> | <img src="screens/panel-icons-uno.png" width="200" alt="A React icon as 16 by 16 dots on an OLED"> |

## Import a React icon

1. Open **Icons → React icons**.
2. Type the name from [react-icons](https://react-icons.github.io/react-icons/), for example `LuHouse`. Or paste a whole import line: `import { LuHouse, FaGear } from "react-icons/lu"`. A plain word like `pump` works too. In the line that the React Icons page shows, `import { IconName } from "react-icons/bi"`, `IconName` stands for the icon's own name: use the name written under the icon, for example `BiAnchor`.
3. Press **Find** and tap the icon. It is on the screen now. If a widget with an icon setting is selected (tile, app bar, settings row...), that widget gets the icon.

The icon is also in **Yours** now. In any text write its name between colons: `:house: Home`.

```mermaid
flowchart LR
    N["LuHouse"] --> R["react-icons.js<br/>pack + name:<br/>lucide:house"]
    R --> I["Iconify<br/>the SVG of that icon"]
    I --> D["Studio draws it<br/>16, 24, 32, 48 px"]
    D --> P["Preview"]
    D --> E["Export: C array<br/>UI_ICON_HOUSE"]
```

A microcontroller has no React, so Studio does not import the `react-icons` package. It finds the same drawing in [Iconify](https://iconify.design) and makes a small picture for your C code. This finds about 99 of 100 names. Not found: Themify (`Tfi...`), and some names that a pack has changed since; then Studio shows icons with a similar name. You can also paste the SVG yourself: **Yours → Add an SVG**, or draw an icon yourself: **Yours → Draw an icon** ([Icon Maker](images.md#icon-maker)).

## Import a Google Font

1. Open **Fonts**. The list has all 1891 fonts of Google Fonts; each name is drawn in its own letters. Search, or pick a kind (Sans, Serif, Display, Handwriting, Code).
2. Tap a font, then tap a weight (Regular, Bold...).
3. The whole app uses it now. For one text only, select that label or marquee first.

**Font file** takes a `.ttf`, `.otf`, `.woff` or `.woff2` from your device. The first row (zerolag-ui) goes back to the built-in font.

Google Fonts need a colour screen (ESP32, STM32, RP2040, Raspberry Pi). An Arduino Uno, Nano or Mega with an OLED has one 5 x 7 font, and the panel says so.

## In a design

| A design in Hindi | The icon picker of a widget | On a phone |
|---|---|---|
| ![Pump station in Hindi](screens/pump-hindi-laptop.png) | ![Icon picker](screens/icon-picker.png) | <img src="screens/pump-hindi-phone.png" width="220" alt="Studio on a phone"> |

Try it: https://araham7.github.io/zerolag-ui-studio/editor/?example=pump-hindi

## Languages

Write Hindi, Urdu, Bangla or another language in **any text**. There is nothing to switch on: Studio sees which letters you use, draws them with zerolag-ui's own shaper (conjuncts, matras, joined Urdu letters, right to left), and the export adds the fonts.

```mermaid
flowchart LR
    T["Your texts"] --> S["Which scripts?<br/>core/text.js"]
    S --> P["Preview:<br/>loads the engine that has<br/>those fonts (only then)"]
    S --> C["Export: ui_init() calls<br/>zl_ui_font_add() for each"]
    S --> F["Flash estimate<br/>counts them"]
```

| Languages | zerolag-ui font | Sizes |
|---|---|---|
| Hindi, Marathi, Nepali | `deva` | 14, 16, 20, 28 px |
| Bangla, Assamese | `beng` | 14, 16, 20, 28 px |
| Urdu, Arabic, Persian | `arab` (Naskh) or `nast` (Nastaliq, 20 px) | 14, 16, 20, 28 px |
| Punjabi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam, Hebrew, Amharic | `guru` `gujr` `orya` `taml` `telu` `knda` `mlym` `hebr` `ethi` | 16 px |
| Thai (lines break between words) | `thai` | 16, 20, 28 px |
| Lao, Khmer, Burmese, Sinhala, Tibetan and Dzongkha | `lao` `khmr` `mymr` `sinh` `tibt` | 16 px |
| Russian, Greek, Vietnamese, more Latin | `latn` | 14, 16, 20 px |
| Chinese, Japanese, Korean (common sets) | `hans` `jpan` `kore` | 16 px |

- **Urdu style** (shown when a text has Urdu): Naskh or Nastaliq.
- **One size only**: one font size per language. Saves a lot of flash; big titles in that language are then drawn smaller.
- **A .ttf or .otf that the board reads itself.** *Font file on the board (.ttf, .otf)* in Properties: the program carries the file, or the board opens it from the SD card at the start, and makes the letters. You can change the font without a new program. It needs RAM: about 45 KB for A-Z, digits and signs in the five sizes of a 240 x 320 screen (and from the SD card, for a moment, room for the whole file), so a board with PSRAM is better (`UI_MALLOC`). TrueType outlines only, no `.otf` or `.woff`. The fonts above cost no RAM.
- **Flash.** Hindi in four sizes needs about 420 KB, with one size about 140 KB. The meter in the export dialog counts it. On an ESP32 with Arduino you may need **Tools → Partition Scheme → Huge APP**.
- Arduino Uno, Nano and Mega (zerolag-ui lite) have ASCII letters only.

## Icons

- The **194 icons of zerolag-ui** are in the picker of every widget that takes an icon (icon, app bar, tile, settings row...). Search by name.
- In **any other text**, write the name between colons: `:save: Save`, `:pump: Pump 1`. The ☺ button next to a text field puts one in. A word that is not an icon name stays as you typed it.
- Lists, menus and bottom navigation: start a line with the icon, `:home: Home`.
- **zerolag-ui lite** has its own 192 icons of 16x16 and 67 of 8x8 pixels.

### Your own icon

**Icons → Yours → Add an SVG**: paste SVG code or choose a file. Studio draws it at 16, 24, 32 and 48 px and keeps the pictures in your design. Use it like the others: `:my_logo:`. In your own C code it is `UI_ICON_MY_LOGO`.

An icon takes the colour of its text, so a picture with several colours becomes one shape.

**On an Arduino Uno, Nano or Mega** your own icons and React icons work too: they become 16x16 or 8x8 dots (setting **Size**), in the icon, tile, big icon and icon bar widgets, and `PROGMEM` arrays `ui_icon_1`, `ui_icon_2`... in the code. Thin line icons (Lucide, Tabler) lose detail at that size; filled ones (`FaGear`, `MdWifi`) look better.

## Your own font

The new font becomes the **app font**: every widget uses it. A label or a marquee can also have its own font (setting **Own font**).

Studio draws the letters itself, once, at the sizes that zerolag-ui's themes use (12, 14, 16, 20, 28 and 40 px, 4 bits per pixel). The design keeps these pictures, and the export writes them into `ui_gen.c` as `zl_ui_font` tables, only the sizes your screen needs. So the board needs no font file and shows the same pixels as the preview.

**Limits**

- An own font holds Latin letters (ASCII, Western European), digits and common signs. Hindi, Urdu, Bangla and other scripts keep zerolag-ui's fonts, because a font table on the board has no joining rules. For Poppins or another Google Font in those scripts use zerolag-ui's tool on your PC: [tools/google-font.py](https://github.com/Araham7/zerolag-ui/blob/main/docs/google-fonts.md).
- **Rupee sign.** A few fonts, Orbitron for example, have no ₹. Studio then draws one in the height and weight of that font, so `₹250` always works. Other signs a font lacks come from zerolag-ui's own font.
- Every browser gives the same letters and icons, pixel for pixel, because Studio draws them and not the browser (`editor/js/core/raster.js`).
- A font adds about 200 KB to the `.design.json` file.

## What goes over the internet

Your design never leaves your device. Only these go out:

- **Fonts panel open:** Google gets the names of the fonts you scroll past, to draw them in their own letters.
- **React icons:** Iconify gets the word or the icon names when you press Find.

The pictures are then saved in the design, so the export and the board need no internet.

## Licenses

Fonts and icons keep the license of the people who made them. Studio writes what it knows (the font's page, the icon pack and its license) into `ui_gen.c` and `THIRD_PARTY_NOTICES.md` of the export. For a file of your own, check its license yourself. An icon in the online search can also be a company's trademark.

---
<sub>© 2026 Araham Abeddin. Licensed under the Apache License 2.0.</sub>
