/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Makes editor/data/google-fonts.json, the list in the Fonts panel: every
 * Google Font with Latin letters, its kind and its weights. Only names and
 * numbers, no font. Source: api-response.json of the npm package
 * google-font-metadata (MIT), a copy of the Google Fonts API's answer.
 *   npm pack google-font-metadata && tar xzf google-font-metadata-*.tgz
 *   node tools/make-font-list.mjs package/data/api-response.json */
import { readFileSync, writeFileSync } from 'node:fs';
const KIND = { 'sans-serif': 's', serif: 'e', display: 'd', handwriting: 'h', monospace: 'm' };
const list = JSON.parse(readFileSync(process.argv[2], 'utf8')).filter((f) => f.subsets.includes('latin') && KIND[f.category])
	.map((f) => [f.family, KIND[f.category], [...new Set(f.variants.filter((v) => !v.includes('italic')).map((v) => (v === 'regular' ? 400 : Number(v))))].filter(Boolean)])
	.filter((f) => f[2].length).sort((a, b) => (a[0] < b[0] ? -1 : 1));
writeFileSync(new URL('../editor/data/google-fonts.json', import.meta.url), '[\n' + list.map((f) => JSON.stringify(f)).join(',\n') + '\n]\n');
console.log(list.length + ' fonts');
