// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// Paint without a window: brushes, shapes, fill, layers, steps, and the API command. Run: node tests/paint.test.mjs
import assert from 'node:assert/strict';
import { newDoc, runSteps, flatten, flattenBox, BRUSHES, SHAPES, PaintStroke, shapePoints, freeSel, cutOut, wipe, whole, drawShape } from '../editor/js/paint/core.js';
import { image } from '../editor/js/image/ops.js';
import { createHeadlessStudio } from '../editor/js/api/headless.js';
import { StudioAPI } from '../editor/js/api/commands.js';

const px = (m, x, y) => [...m.d.slice((y * m.w + x) * 4, (y * m.w + x) * 4 + 4)], ink = (m) => { let n = 0; for (let i = 3; i < m.d.length; i += 4) n += m.d[i] > 127; return n; };
let n = 0; const ok = (t) => { n++; void t; };
/* every brush leaves something, twice the same, and only near its way */
for (const k of Object.keys(BRUSHES)) { const go = () => { const s = new PaintStroke(image(60, 40), k, 10, [200, 30, 30, 255]); s.add([15, 20]).add([30, 18]).add([45, 20]); return s.out; }, a = go(), b = go(); assert.deepEqual(a.d, b.d, k); assert.ok(a.d.some((v, i) => i % 4 === 3 && v > 20), k); for (let x = 0; x < 60; x++) assert.equal(px(a, x, 2)[3], 0, k); ok(k); }
/* a stroke over itself is not darker; the eraser takes away */
{ const s = new PaintStroke(image(40, 20), 'marker', 8, [0, 0, 255, 255]); for (const x of [10, 30, 10, 30, 10]) s.add([x, 10]); assert.ok(Math.abs(px(s.out, 20, 10)[3] - 140) < 3); const e = new PaintStroke(newDoc(20, 20, '#ff0000').layers[0].img, 'brush', 8, null, { erase: true }); e.add([10, 10]); assert.equal(px(e.out, 10, 10)[3], 0); assert.equal(px(e.out, 1, 1)[3], 255); assert.deepEqual(e.take().map((v) => v > 4 && v < 16), [true, true, true, true]); ok('stroke'); }
/* every shape fills its box and stays in it */
for (const k of Object.keys(SHAPES)) { const p = shapePoints(k, 5, 5, 40, 30), X = p.map((q) => q[0]), Y = p.map((q) => q[1]); assert.ok(Math.min(...X) > 4.4 && Math.max(...X) < 45.6 && Math.min(...Y) > 4.4 && Math.max(...Y) < 35.6, k); assert.ok(Math.max(...X) - Math.min(...X) > 34 && Math.max(...Y) - Math.min(...Y) > 24, k); assert.ok(ink(drawShape(image(50, 40), { kind: k, x: 5, y: 5, w: 40, h: 30, fill: '#000', line: '#f00', size: 2 })) > 200, k); ok(k); }
/* free selection, layers in a box are as the whole */
{ const s = freeSel([[2, 2], [18, 2], [2, 18]], 20, 20), m = newDoc(20, 20, '#00ff00').layers[0].img; assert.equal(px(cutOut(m, s), 1, 1)[3], 255); assert.equal(px(cutOut(m, s), 14, 14)[3], 0); assert.equal(px(wipe(m, s), 3, 3)[3], 0); assert.equal(px(wipe(m, s), 17, 17)[3], 255); ok('free'); }
const d = newDoc(80, 60);
await runSteps(d, [{ tool: 'shape', kind: 'oval', x: 10, y: 10, w: 40, h: 40, line: '#000000' }, { tool: 'fill', x: 30, y: 30, colour: 'gold' }, { tool: 'layer', add: 'Top' }, { tool: 'line', points: [[0, 0], [79, 59]], colour: '#0000ff', size: 4 }, { tool: 'layer', opacity: 50 }]);
{ const f = flatten(d.layers), part = image(80, 60); flattenBox(d.layers, part, [0, 0, 79, 59]); assert.deepEqual(part.d, f.d); assert.deepEqual(px(f, 30, 40).slice(0, 3), [255, 215, 0]); assert.equal(d.layers.length, 2); assert.deepEqual(px(f, 1, 1), [128, 128, 255, 255].map((v, i) => px(f, 1, 1)[i] && Math.abs(px(f, 1, 1)[i] - v) < 3 ? px(f, 1, 1)[i] : v)); }
await runSteps(d, [{ tool: 'layer', merge: true }, { tool: 'move', x: 0, y: 0, w: 20, h: 20, dx: 40, dy: 0, copy: true }, { tool: 'rotate' }, { tool: 'crop', x: 0, y: 0, w: 30, h: 30 }, { tool: 'canvas', w: 40, h: 40, colour: '#ff0000' }]); assert.deepEqual([d.w, d.h, d.layers.length], [40, 40, 1]); assert.deepEqual(px(flatten(d.layers), 39, 39), [255, 0, 0, 255]);
whole(d, 'invert'); assert.deepEqual(px(flatten(d.layers), 39, 39), [0, 255, 255, 255]);
for (const [s, re] of [[{ tool: 'spray' }, /no tool "spray"/], [{ tool: 'shape', kind: 'x', x: 0, y: 0, w: 1, h: 1 }, /no shape/], [{ tool: 'brush' }, /points must be/], [{ tool: 'fill' }, /x is missing/], [{ tool: 'line', points: [[0, 0], [1, 1]], colour: 'blurple' }, /not a colour/], [{ tool: 'layer', use: 'nope' }, /no layer/]]) await assert.rejects(runSteps(newDoc(9, 9), [s]), re);
ok('steps');
/* the command: new sheet, then on the same picture, errors change nothing */
const core = await createHeadlessStudio(), api = new StudioAPI(core);
await api.call('newDesign', { name: 'p', board: 'esp32-ili9341-240x320' });
const r = await api.call('paint', { name: 'Sky', w: 64, h: 48, steps: [{ tool: 'gradient', from: '#0ea5e9', to: '#ffffff', angle: 90 }, { tool: 'text', x: 4, y: 4, text: 'नमस्ते', size: 16, colour: '#ffffff' }] });
assert.equal(r.w, 64); assert.ok(r.widget && r.image.length > 100); assert.equal(core.model.design.assets.images[0].id, r.id);
const r2 = await api.call('paint', { id: r.id, steps: [{ tool: 'eraser', points: [[30, 30]], size: 10 }] }); assert.equal(r2.format, 'argb8888'); assert.equal(core.model.design.assets.images.length, 1); const was = JSON.stringify(core.model.root.assets);
await assert.rejects(api.call('paint', { id: r.id, steps: [{ tool: 'nope' }] })); assert.equal(JSON.stringify(core.model.root.assets), was);
console.log(`ok Paint: ${Object.keys(BRUSHES).length} brushes, ${Object.keys(SHAPES).length} shapes, layers, steps, API`);
