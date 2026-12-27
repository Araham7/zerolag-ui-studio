// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// Reads zerolag-ui's icon headers and writes the icon names Studio needs:
//   editor/js/core/icon-names.js  names, groups and code points (icon picker, export)
//   engine/icons_lite.h           name -> 8x8 / 16x16 picture for the lite preview
// Run after the submodule moves: node tools/make-icons.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname, ZL = root + 'third_party/zerolag-ui/';
const h = readFileSync(ZL + 'src/zl_ui_icons.h', 'utf8'), l = readFileSync(ZL + 'lite/src/zll_icons.h', 'utf8');
const cp = new Map([...h.matchAll(/#define (ZL_UI_ICON_\w+)\s+"((?:\\x[0-9A-F]{2})+)"/g)].map((m) => [m[1],
	Buffer.from(m[2].split('\\x').slice(1).map((x) => parseInt(x, 16))).toString('utf8').codePointAt(0)]));
const icons = [...h.matchAll(/X\((ZL_UI_ICON_\w+), "(\w+)", "(\w+)"\)/g)].map((m) => [m[2], m[3], cp.get(m[1])]);
const lite = (n) => [...new Set([...l.matchAll(new RegExp(`zll_i${n}_([a-z0-9_]+)`, 'g'))].map((m) => m[1]))];
const i8 = lite(8), i16 = lite(16);
const head = '/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */\n/* Made by tools/make-icons.mjs from zerolag-ui\'s icon headers. Do not edit by hand. */\n';
writeFileSync(root + 'editor/js/core/icon-names.js', `${head}/* name, group, code point */\nexport const ICONS = ${JSON.stringify(icons).replace(/\],\[/g, '],\n[')};\nexport const LITE8 = ${JSON.stringify(i8)};\nexport const LITE16 = ${JSON.stringify(i16)};\n`);
const tab = (n, list) => `static const struct { const char *n; const uint8_t *p; } lite_icon${n}[] = {\n${list.map((x) => `\t{ "${x}", zll_i${n}_${x} },`).join('\n')}\n};\n`;
writeFileSync(root + 'engine/icons_lite.h', head + tab(8, i8) + tab(16, i16));
console.log(`${icons.length} icons, lite: ${i8.length} of 8x8, ${i16.length} of 16x16`);
