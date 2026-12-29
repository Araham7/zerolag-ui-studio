# Libraries kept in this folder

Copies from npm, unchanged unless the table says how they were put together. Studio loads each one only when a file needs it. They run the same on Chrome, Firefox, Safari and Node.js, so a picture has the same pixels everywhere. None of them goes into exported projects.

| Folder | What for | License |
|---|---|---|
| `fonts/` | [Inter](https://github.com/rsms/inter) (© The Inter Project Authors), [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) (© The JetBrains Mono Project Authors), [Noto](https://github.com/notofonts) Sans, Serif and Naskh Arabic (© The Noto Project Authors): Studio's letters and the Text tool | SIL OFL 1.1 |
| `resvg-2.6.2/` | [resvg](https://github.com/thx/resvg-js): draws SVG | MPL 2.0 |
| `pdfium-3.0.1/` | [PDFium](https://pdfium.googlesource.com/pdfium/) with the wrapper [@hyzyla/pdfium](https://github.com/hyzyla/pdfium): draws PDF pages | MIT; PDFium: BSD 3-Clause / Apache 2.0, see its THIRD_PARTY_NOTICES.md |
| `webp-1.5.0/`, `avif-2.1.1/`, `jpeg-1.6.0/` | [jSquash](https://github.com/jamsinclair/jSquash) (libwebp, libavif, MozJPEG): reads WebP and AVIF, writes WebP and JPG | Apache 2.0, codecs BSD-style |
| `jpeg-1.6.0/pdfjs-...` | JPG decoder of Mozilla's [pdf.js](https://github.com/mozilla/pdf.js) | Apache 2.0 |
| `libheif-1.23.7/` | [libheif](https://github.com/strukturag/libheif) and libde265 as [libheif-js](https://github.com/catdad-experiments/libheif-js): reads iPhone HEIC photos | LGPL 3.0; the folder can be replaced with your own build, or removed (then HEIC does not open) |
| `harfbuzz-1.6.4/` | [HarfBuzz](https://github.com/harfbuzz/harfbuzzjs): joins the letters of Hindi, Urdu, Bangla... in the Text tool, reads .otf fonts | MIT |
| `woff2-2.0.1/` | [wawoff2](https://github.com/fontello/wawoff2) (Google's woff2): unpacks .woff2 fonts | MIT |
| `fflate-0.8.4/` | [fflate](https://github.com/101arrowz/fflate): zlib for PNG and .woff | MIT |
| `codemirror-6/` | [CodeMirror 6](https://codemirror.net): the text field of the code window. Put together from npm with `esbuild entry.js --bundle --minify --format=esm` | MIT |
| `textmate-9/` | [vscode-textmate](https://github.com/microsoft/vscode-textmate) 9.4.1 and [vscode-oniguruma](https://github.com/microsoft/vscode-oniguruma) 2.0.1: read the TextMate grammars of extensions; `textmate.js` put together in the same way | MIT; Oniguruma: BSD 2-Clause, see ONIGURUMA-NOTICES.txt |
