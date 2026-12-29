// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// Widgets inside widgets: the engine puts each one exactly where the design says.
// Run: node tests/nest.test.mjs   (needs engine/build.sh wasm)
import assert from 'node:assert/strict';
import { createHeadless, loadRenderer } from '../editor/js/api/headless.js';
import { buildScene } from '../editor/js/render/scene.js';
import { engineDraw } from '../editor/js/render/wasm.js';
import { fontPlan } from '../editor/js/core/text.js';
import { validate } from '../editor/js/core/model.js';
import { parentOf, pagesFor, flows, isSeen, buildOrder, family, containerAt, parentProblem, openChosen } from '../editor/js/core/nest.js';
import { nested } from './export/nested.mjs';

const studio = await createHeadless(), render = await loadRenderer(), tk = studio.reg.toolkits.get('zerolag-ui'), th = tk.themes.find((t) => t.key === 'dark');
const x = await render.fresh(0), d = nested();
assert.deepEqual(validate(d), []);
let n = 0;
for (const theme of [th, tk.themes[0]]) for (const s of d.screens) for (const [i, w] of s.widgets.entries()) {
	const p = parentOf(s, w); if (!p) continue;
	const pages = pagesFor(s, w);
	assert.ok(isSeen(s, w, pages), w.id);
	assert.ok(engineDraw(x, buildScene(d, s, tk, theme, false, pages), d, fontPlan(d, tk, s)), 'drawn');
	const at = [0, 1, 2, 3].map((k) => x.zs_area(i, k)), sp = w.space || {};
	assert.equal(x.zs_area(i, 4), 1);
	if (flows(p)) { if (p.type !== 'gridbox') assert.equal(at[2] - at[0], w.w - (sp.left || 0)); assert.ok(at[0] >= p.x && at[2] <= p.x + p.w, w.id + ' in its row'); }
	else assert.deepEqual(at, [w.x, w.y, w.x + w.w, w.y + w.h], `${w.id} in ${p.id}`);
	const hit = x.zs_hit((at[0] + at[2]) >> 1, (at[1] + at[3]) >> 1);
	if (w.id !== 'low' && (s.id !== 'hold2' || w.parent === 'po')) assert.ok(hit === i || family(s, [w.id]).includes(s.widgets[hit]), `${w.id} is hit, not ${s.widgets[hit]?.id}`);
	n++;
}
const S = d.screens[0], m = tk.metrics(240, 320);
assert.equal(buildOrder(S)[0].id, 'tv'); assert.deepEqual(family(S, ['tv']).map((w) => w.id), ['early', 'tv', 'ch', 'cd', 'sw', 'll', 'low']);
assert.deepEqual(containerAt(S, 100, 170, { metrics: m }), { parent: 'cd', page: 0 }); assert.deepEqual(containerAt(S, 100, 90, { metrics: m }), { parent: 'tv', page: 1 }); assert.equal(containerAt(S, 100, 20, { metrics: m }), null);
assert.match(parentProblem(S, S.widgets[1], 'cd'), /inside itself/); assert.match(parentProblem(S, S.widgets[0], 'sw'), /can not hold/); assert.match(parentProblem(S, S.widgets[0], 'tv', 5), /0 to 2/);
{
	const H = d.screens.find((q) => q.id === 'hold'), q = { metrics: m };
	assert.deepEqual(containerAt(H, 130, 60, q), { parent: 'sp', page: 0 }); assert.deepEqual(containerAt(H, 220, 60, q), { parent: 'sp', page: 1 }); assert.deepEqual(containerAt(H, 170, 150, q), { parent: 'ca', page: 1 });
	assert.equal(containerAt(H, 100, 290, q), null); assert.deepEqual(containerAt(H, 100, 290, { ...q, size: [40, 20] }), { parent: 'cv', page: 0 }); assert.equal(containerAt(H, 100, 310, { ...q, size: [40, 30] }), null);
	assert.deepEqual(containerAt(H, 100, 290, { ...q, pages: { dr: 0 } }), { parent: 'dr', page: 0 });
	const pages = {}; assert.ok(openChosen(H, ['db'], pages)); assert.deepEqual(pages, { dr: 0 }); assert.ok(!openChosen(H, ['dr'], pages)); assert.ok(openChosen(H, ['gr'], pages)); assert.deepEqual(pages, {});
}
console.log(`ok widgets inside widgets: ${n} places in ${d.screens.length} screens are where the design says`);
