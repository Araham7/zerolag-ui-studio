# Fonts, languages and icons

Everything on this page is under **Properties → Fonts, languages, icons** (tap an empty place on the screen first) and in the settings of each widget.

| A design in Hindi | The icon picker | On a phone |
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
| Russian, Greek, Vietnamese, more Latin | `latn` | 14, 16, 20 px |
| Chinese, Japanese, Korean (common sets) | `hans` `jpan` `kore` | 16 px |

- **Urdu style** (shown when a text has Urdu): Naskh or Nastaliq.
- **One size only**: one font size per language. Saves a lot of flash; big titles in that language are then drawn smaller.
- **Flash.** Hindi in four sizes needs about 420 KB, with one size about 140 KB. The meter in the export dialog counts it. On an ESP32 with Arduino you may need **Tools → Partition Scheme → Huge APP**.
- Arduino Uno, Nano and Mega (zerolag-ui lite) have ASCII letters only.

## Icons

- The **194 icons of zerolag-ui** are in the picker of every widget that takes an icon (icon, app bar, tile, settings row...). Search by name.
- In **any other text**, write the name between colons: `:save: Save`, `:pump: Pump 1`. The ☺ button next to a text field puts one in. A word that is not an icon name stays as you typed it.
- Lists, menus and bottom navigation: start a line with the icon, `:home: Home`.
- **zerolag-ui lite** has its own 192 icons of 16x16 and 67 of 8x8 pixels.

### Your own icon

**Add icon (SVG)**: paste SVG code, choose a file, or **Search online** for an icon by a word (Material Design, Lucide, Tabler, Font Awesome, Bootstrap and more, through [Iconify](https://iconify.design)). Studio draws it at 16, 24, 32 and 48 px and keeps the pictures in your design. Use it like the others: `:my_logo:`. In your own C code it is `UI_ICON_MY_LOGO`.

An icon takes the colour of its text, so a picture with several colours becomes one shape.

## Your own font

- **Google Font**: type the name from [fonts.google.com](https://fonts.google.com) and pick a weight.
- **Font file**: a `.ttf`, `.otf`, `.woff` or `.woff2` file from your device.

The new font becomes the **app font**: every widget uses it. A label or a marquee can also have its own font (setting **Own font**).

Your browser draws the letters once at the sizes that zerolag-ui's themes use (12, 14, 16, 20, 28 and 40 px, 4 bits per pixel). The design keeps these pictures, and the export writes them into `ui_gen.c` as `zl_ui_font` tables, only the sizes your screen needs. So the board needs no font file and shows the same pixels as the preview.

**Limits**

- An own font holds Latin letters (ASCII, Western European), digits and common signs. Hindi, Urdu, Bangla and other scripts keep zerolag-ui's fonts, because their joining rules can't be read in the browser. For Poppins or another Google Font in those scripts use zerolag-ui's tool on your PC: [tools/google-font.py](https://github.com/Araham7/zerolag-ui/blob/main/docs/google-fonts.md).
- Two browsers can smooth the letters a little differently. The pictures are made once and saved, so a design looks the same everywhere after that.
- A font adds about 200 KB to the `.design.json` file.

## What goes over the internet

Only when you ask for it: the font name goes to Google Fonts, or your search word to Iconify. Your design never leaves your device.

## Licenses

Fonts and icons keep the license of the people who made them. Studio writes what it knows (the font's page, the icon pack and its license) into `ui_gen.c` and `THIRD_PARTY_NOTICES.md` of the export. For a file of your own, check its license yourself. An icon in the online search can also be a company's trademark.

---
<sub>© 2026 Araham Abeddin. Licensed under the Apache License 2.0.</sub>
