# zerolag-ui Studio icon

![zerolag-ui Studio icon](../assets/icon/zerolag-ui-studio-128.png)

The icon is the **zl** monogram of the zerolag family inside a pair of **C braces** `{ }`. It says what Studio does: you draw a UI, and Studio turns it into C code for zerolag-ui.

It was drawn from scratch as a plain SVG for this project. It uses no icon library, font or other logo.

## Parts

```mermaid
flowchart LR
    B["{ } amber braces<br/>generated C code"] --> I["zerolag-ui Studio icon"]
    Z["z cyan<br/>zerolag family"] --> I
    L["l white<br/>zerolag-ui"] --> I
    T["navy rounded tile<br/>works on light and dark"] --> I
```

## Colors

| Part | Color |
| --- | --- |
| Tile (gradient) | `#0B1222` to `#172554` |
| z | `#22D3EE` |
| l | `#F8FAFC` |
| Braces | `#FBBF24` |
| Tile edge (12% white, for dark backgrounds) | `#FFFFFF` |

## Files

All in [`assets/icon/`](../assets/icon/):

| File | Use |
| --- | --- |
| `zerolag-ui-studio.svg` | Master file, 512 x 512 viewBox. Edit this one. |
| `zerolag-ui-studio-512.png`, `-256.png` | README, social preview, app stores |
| `zerolag-ui-studio-192.png`, `-180.png` | Web app manifest and Apple touch icon for the Pages site |
| `zerolag-ui-studio-128.png`, `-64.png`, `-48.png`, `-32.png`, `-16.png` | Docs, toolbar, small sizes |
| `favicon.ico` | Browser tab (16, 32 and 48 px inside one file) |

The editor (`editor/index.html`) uses:

```html
<link rel="icon" href="../assets/icon/favicon.ico" sizes="any">
<link rel="icon" href="../assets/icon/zerolag-ui-studio.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="../assets/icon/zerolag-ui-studio-180.png">
```

The PNG and ICO files are made from the SVG, so change the SVG first and then make the other sizes again (any SVG to PNG tool, for example `rsvg-convert -w 256 -h 256`).

---
<sub>© 2026 Araham Abeddin. Licensed under the Apache License 2.0.</sub>
