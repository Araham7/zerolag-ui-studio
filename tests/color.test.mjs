/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Colour codes: reading, writing, the wheel's numbers, displays. */
import assert from 'node:assert/strict';
import { parseColor as p, colorCodes, toHSV, fromHSV, toHex, onDisplay, nearestName, COLOR_NAMES } from '../editor/js/core/color.js';

const same = { '#ff8800': ['#f80', '#F80', 'ff8800', 'rgb(255,136,0)', 'rgb(255 136 0)', 'RGB(255 136 0 / 100%)', 'hsl(32,100%,50%)', 'hsl(32deg 100% 50%)', 'hsl(-328 100% 50%)', 'hwb(32 0% 0%)', '0xFF8800', '0xFFFF8800'], '#ff6347': ['tomato', ' Tomato; '], '#663399': ['rebeccapurple'], '#808080': ['gray', 'grey', 'hwb(90 80% 80%)'], '#ff880080': ['#f808'.replace('f808', 'ff880080'), 'rgba(255, 136, 0, 0.502)'], '#ff8a00': ['0xFC40'], '#000000': ['lab(0 0 0)', 'oklch(0 0 0)'], '#ffffff': ['lab(100 0 0)', 'oklab(1 0 0)', 'color(srgb 1 1 1)'] };
for (const [hex, list] of Object.entries(same)) for (const t of list) assert.equal(toHex(p(t)), hex, t);
for (const t of ['', 'hello', '12', '#12', 'rgb(1,2)', 'rgb(a b c)', 'hsl(', '0x12', null, undefined]) assert.equal(p(t), null, String(t));
assert.equal(COLOR_NAMES.size, 148); for (const [n, h] of COLOR_NAMES) { assert.equal(toHex(p(n)), h); }
console.log('ok colour codes and all 148 names are read');

for (let i = 0; i < 4000; i++) {
	const q = { r: (i * 7919) % 256, g: (i * 104729) % 256, b: (i * 1299709) % 256, a: 1 }, k = colorCodes(q);
	for (const f of ['hex', 'rgb', 'hsl', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'rgb888']) { const v = p(k[f]); assert.ok(Math.max(Math.abs(v.r - q.r), Math.abs(v.g - q.g), Math.abs(v.b - q.b)) <= 1, `${toHex(q)} ${k[f]}`); }
	const h = toHSV(q); assert.equal(toHex(fromHSV(h.h, h.s, h.v)), toHex(q));
}
console.log('ok every notation gives the same colour back');
assert.equal(colorCodes(p('#ff8800')).rgb565, '0xFC40'); assert.equal(toHex(onDisplay(p('#ff8800'), 'rgb565')), '#ff8a00'); assert.equal(toHex(onDisplay(p('#ff8800'), 'mono')), '#ffffff'); assert.equal(nearestName(p('#ff6346')), 'tomato');
console.log('ok RGB565 and what a display shows');
