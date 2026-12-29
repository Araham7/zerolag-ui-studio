// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// Makes editor/data/api.json from the headers of zerolag-ui: every function, type and constant with
// its explanation, for the code editor (complete, hover, check) and the command findApi.
import { readFileSync, writeFileSync } from 'node:fs'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
import { parseHeader } from '../editor/js/core/code.js';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), ZL = join(root, 'third_party/zerolag-ui'), get = (...f) => f.flatMap((x) => parseHeader(readFileSync(join(ZL, x), 'utf8')));
const pack = (L) => [...new Map(L.filter((x) => /^(zl|ZL|zerolag)/i.test(x.name)).map((x) => [x.name, x])).values()].map((x) => [x.name, x.kind[0], x.sig, (x.doc || '').slice(0, 400), x.args ?? null]);
const o = { full: pack(get('src/zl_ui_conf.h', 'src/zl_ui.h', 'src/zl_ui_vec.h', 'src/zl_ui_icons.h')), lite: pack(get('lite/src/zl_lite.h', 'lite/src/zll_icons.h')) };
writeFileSync(join(root, 'editor/data/api.json'), JSON.stringify(o).replace(/\],\[/g, '],\n[') + '\n'); console.log(o.full.length, 'names (full),', o.lite.length, '(lite)');
