// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// Adds ?v=<commit> to every file the editor loads, in the site folder only.
// GitHub Pages lets browsers keep files for 10 minutes; without this a tab
// opened just after an update can mix old and new files and stop with an error.
// Run: node tools/version-site.mjs _site <commit>
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const [dir, commit] = process.argv.slice(2);
if (!dir || !commit) throw new Error('node tools/version-site.mjs <site folder> <commit>');
const v = '?v=' + commit.slice(0, 10), ed = join(dir, 'editor');
let n = 0;
const edit = (f, ...rules) => { let s = readFileSync(f, 'utf8'); for (const [re, to] of rules) s = s.replace(re, (...m) => (n++, to(...m))); writeFileSync(f, s); };
for (const f of readdirSync(ed, { recursive: true })) {
	const p = join(ed, f);
	if (/\.js$/.test(f)) edit(p, [/(\bfrom |\bimport |\bimport\()'(\.[^']+\.js)'/g, (_, a, b) => `${a}'${b}${v}'`], [/(new URL\((['`])[^'`]+\.(?:wasm|json|css))\2/g, (_, a, q) => a + v + q]);
	else if (/manifest\.json$/.test(f)) edit(p, [/("entry"\s*:\s*"[^"]+\.js)"/, (_, a) => `${a}${v}"`]);
}
edit(join(ed, 'index.html'), [/((?:href|src)="(?:css|js)\/[^"]+)"/g, (_, a) => `${a}${v}"`]);
console.log(`${n} addresses with ${v}`);
