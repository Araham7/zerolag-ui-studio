// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// Checks the WebAssembly engine against zerolag-ui's own simulator ports:
// every widget of the full edition (all 20 themes, RGB565 and XRGB8888) and of
// lite (3 OLED colors) is drawn by both, and every pixel must be the same.
// Needs: engine/build.sh wasm  and  engine/build.sh native
// Run:   node tests/wasm.test.mjs [out-dir]   (out-dir: also write PPM pictures)
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildScene } from '../editor/js/render/scene.js';
import { engineDraw } from '../editor/js/render/wasm.js';
import { loadRenderer } from '../editor/js/api/headless.js';
import { fontPlan, assetBlob, SCRIPTS } from '../editor/js/core/text.js';
import { ICONS, LITE8, LITE16 } from '../editor/js/core/icon-names.js';
import { imageWidgets, ownAssets, TEXTS } from './export/assets.mjs';

const root = new URL('..', import.meta.url).pathname;
const out = process.argv[2];
if (out) mkdirSync(out, { recursive: true });

const toolkits = {};
for (const id of ['zerolag-ui', 'zerolag-ui-lite']) {
	const m = await import(`../editor/plugins/${id}/plugin.js`);
	m.register({ registerToolkit: (t) => { toolkits[t.id] = t; } });
}

const render = await loadRenderer();
async function wasmDraw(scene, design, plan) {
	const r = await render(scene, design, plan);
	assert.ok(r, 'the engine drew the scene');
	return r.rgba;
}

const tmp = join(tmpdir(), 'zls-wasm-test');
mkdirSync(tmp, { recursive: true });
function nativeDraw(scene, name, blob) {
	const f = join(tmp, name + '.scene'), o = join(tmp, name + '.rgba');
	writeFileSync(f, scene);
	if (blob) writeFileSync(f + '.assets', blob);
	execFileSync(join(root, 'build/compare'), blob ? [f, o, '-', f + '.assets'] : [f, o]);
	return new Uint8Array(readFileSync(o));
}

function ppm(path, px, W, H) {
	const b = Buffer.alloc(W * H * 3);
	for (let i = 0; i < W * H; i++) { b[i * 3] = px[i * 4]; b[i * 3 + 1] = px[i * 4 + 1]; b[i * 3 + 2] = px[i * 4 + 2]; }
	writeFileSync(path, Buffer.concat([Buffer.from(`P6\n${W} ${H}\n255\n`), b]));
}

/* put widgets on screens one row after another, at their default sizes */
function pack(tk, W, H, pad) {
	const screens = [];
	let ws = [], x = pad, y = pad, rowH = 0;
	for (const d of tk.widgets) {
		if (d.fullScreen) { if (ws.length) screens.push(ws); screens.push([{ id: d.type + '_1', type: d.type, x: 0, y: 0, w: W, h: H, props: {} }]); ws = []; x = pad; y = pad; rowH = 0; continue; }
		const w = Math.min(d.w, W - 2 * pad), h = Math.min(d.h, H - 2 * pad);
		if (x + w > W - pad) { x = pad; y += rowH + pad; rowH = 0; }
		if (y + h > H - pad) { screens.push(ws); ws = []; x = pad; y = pad; rowH = 0; }
		ws.push({ id: d.type + '_1', type: d.type, x, y, w, h, props: {} });
		x += w + pad; rowH = Math.max(rowH, h);
	}
	if (ws.length) screens.push(ws);
	return screens;
}

const screens0 = () => pack(toolkits['zerolag-ui'], 480, 320, 6)[0];
let n = 0, px = 0;
async function check(name, design, widgets, tk, theme) {
	const scr = { widgets }, scene = buildScene(design, scr, tk, theme), plan = fontPlan(design, tk, scr);
	const blob = assetBlob(design, plan);
	const a = await wasmDraw(scene, design, plan), b = nativeDraw(scene, name, blob);
	assert.equal(a.length, b.length, name + ': size');
	let diff = 0;
	for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) diff++;
	if (out) ppm(join(out, name + '.ppm'), a, design.display.w, design.display.h);
	assert.equal(diff, 0, `${name}: ${diff} pixels differ between WebAssembly and the native simulator`);
	n++; px += a.length / 4;
}

/* full edition: every widget, in every theme, RGB565 (ESP32 size) */
const full = toolkits['zerolag-ui'];
{
	const W = 480, H = 320, screens = pack(full, W, H, 6);
	const used = new Set(screens.flat().map((w) => w.type));
	assert.equal(used.size, full.widgets.length, 'all full widgets placed');
	for (const th of full.themes) {
		for (const [i, ws] of screens.entries()) await check(`full-${th.key}-${i}`, { display: { w: W, h: H, color: 'rgb565' } }, ws, full, th);
	}
	/* XRGB8888 (Raspberry Pi / Linux size), dark theme */
	const big = pack(full, 1024, 600, 10);
	for (const [i, ws] of big.entries()) await check(`full-xrgb-${i}`, { display: { w: 1024, h: 600, color: 'xrgb8888' } }, ws, full, full.themes[1]);
	/* hidden and disabled */
	const ws = screens[0].map((w, i) => ({ ...w, hidden: i % 3 === 1, disabled: i % 3 === 2 }));
	await check('full-hidden-disabled', { display: { w: W, h: H, color: 'rgb565' } }, ws, full, full.themes[1]);
	/* every widget that has a text colour, in that colour; and it must change the picture */
	const colored = pack({ widgets: full.widgets.filter((d) => d.props.some((p) => p.key === 'text_color')) }, W, H, 6), tint = (c) => colored.map((ws) => ws.map((w) => ({ ...w, props: { ...w.props, text_color: c } })));
	for (const th of [full.themes[0], full.themes[1]]) for (const [i, ws] of tint('#ff00ff').entries()) await check(`full-textcolor-${th.key}-${i}`, { display: { w: W, h: H, color: 'rgb565' } }, ws, full, th);
	/* every part colour of every widget, one after the other in a bright colour, must change the picture; all at once: same as native */
	const TINT = ['#ff00ff', '#00e5ff', '#ffe000', '#ff6a00', '#7cff00', '#8f5bff', '#ff2d6f'], all = pack({ widgets: full.widgets.filter((d) => d.props.some((p) => p.part)) }, W, H, 6).map((ws) => ws.map((w) => ({ ...w, props: Object.fromEntries(full.widgets.find((d) => d.type === w.type).props.filter((p) => p.part).map((p, i) => [p.key, TINT[i % 7]])) })));
	for (const th of [full.themes[0], full.themes[1]]) for (const [i, ws] of all.entries()) await check(`full-parts-${th.key}-${i}`, { display: { w: W, h: H, color: 'rgb565' } }, ws, full, th);
	await check('own-theme', { display: { w: W, h: H, color: 'rgb565' }, colors: { bg: '#20102a', surface: '#3a1f4d', primary: '#ff8a00', on_primary: '#201000', text: '#ffe9c9', shadow: '' } }, screens[0], full, full.themes[1]);
	console.log('ok full edition: 80 widgets, 20 themes, RGB565 + XRGB8888');
}

/* lite: every widget on 128x64 OLED screens, 3 OLED colors, also 128x32 */
const lite = toolkits['zerolag-ui-lite'];
{
	const screens = pack(lite, 128, 64, 1);
	assert.equal(new Set(screens.flat().map((w) => w.type)).size, lite.widgets.length, 'all lite widgets placed');
	for (const th of lite.themes) for (const [i, ws] of screens.entries()) await check(`lite-${th.key}-${i}`, { display: { w: 128, h: 64, color: 'mono' } }, ws, lite, th);
	for (const [i, ws] of pack(lite, 128, 32, 1).entries()) await check(`lite-128x32-${i}`, { display: { w: 128, h: 32, color: 'mono' } }, ws, lite, lite.themes[0]);
	console.log('ok lite edition: 51 widgets, 3 OLED colors, 128x64 + 128x32');
}

/* icons, languages, own fonts and icons */
{
	const D = (more = {}) => ({ display: { w: 480, h: 320, color: 'rgb565' }, ...more });
	const ic = ICONS.map(([n], i) => ({ id: 'i' + i, type: 'icon', x: (i % 16) * 30, y: Math.floor(i / 16) * 24, w: 28, h: i % 2 ? 24 : 20, props: { symbol: n } }));
	await check('icons', D(), ic, full, full.themes[1]);
	for (const [k, t] of Object.entries(TEXTS)) {
		const ws = ['small', 'normal', 'large', 'title', 'huge'].map((size, i) => ({ id: 't' + i, type: 'label', x: 6, y: 4 + i * 62, w: 468, h: 60, props: { text: t + ' 12 :home: ok', size } }));
		const plan = fontPlan(D(), full, { widgets: ws });
		if (SCRIPTS[k]) assert.ok(plan.scripts.includes(k), k + ' is found in its text');
		await check('lang-' + k, D(k === 'nast' ? { fonts: { urdu: 'nastaliq' } } : {}), ws, full, full.themes[k.length % 2]);
	}
	const own = D({ assets: ownAssets(), fonts: { app: 'blocks' } });
	await check('own-font', own, screens0(), full, full.themes[1]);
	await check('own-icons', own, [{ id: 'a', type: 'icon', x: 4, y: 4, w: 60, h: 60, props: { symbol: 'my_logo' } }, { id: 'b', type: 'button', x: 80, y: 4, w: 160, h: 44, props: { text: ':my_logo: Go :save:' } }], full, full.themes[0]);
	const l16 = LITE16.map((n, i) => ({ id: 'l' + i, type: 'icon', x: (i % 8) * 16, y: (Math.floor(i / 8) % 4) * 16, w: 16, h: 16, props: { symbol: n } }));
	for (let i = 0; i < l16.length; i += 32) await check('lite-icons-' + i, { display: { w: 128, h: 64, color: 'mono' } }, l16.slice(i, i + 32), lite, lite.themes[0]);
	await check('lite-icons8', { display: { w: 128, h: 64, color: 'mono' } }, [0, 1, 2, 3, 4].map((r) => ({ id: 'b' + r, type: 'iconbar', x: 0, y: r * 12, w: 128, h: 12, props: { icons: LITE8.slice(r * 10, r * 10 + 10).join('\n'), selected: r } })), lite, lite.themes[0]);
	for (const color of ['rgb565', 'xrgb8888']) await check('pictures-' + color, { display: { w: 240, h: 320, color }, assets: ownAssets() }, imageWidgets(), full, full.themes[0]);
	await check('lite-own-icons', { display: { w: 128, h: 64, color: 'mono' }, assets: ownAssets() }, [{ id: 'o1', type: 'icon', x: 2, y: 2, w: 16, h: 16, props: { symbol: 'my_logo' } }, { id: 'o2', type: 'icon', x: 22, y: 2, w: 8, h: 8, props: { symbol: 'my_logo', px: '8' } }, { id: 'o3', type: 'icon', x: 34, y: 2, w: 8, h: 8, props: { symbol: 'wifi', px: '8' } },
		{ id: 'o4', type: 'icon_big', x: 50, y: 2, w: 32, h: 32, props: { symbol: 'my_logo' } }, { id: 'o5', type: 'tile', x: 86, y: 2, w: 40, h: 31, props: { icon: 'my_logo' } }, { id: 'o7', type: 'image', x: 2, y: 20, w: 45, h: 30, props: { src: 'img_mono' } }, { id: 'o6', type: 'iconbar', x: 0, y: 50, w: 128, h: 12, props: { icons: 'home\nmy_logo\nfan' } }], lite, lite.themes[0]);
	console.log(`ok ${ICONS.length} icons, ${LITE16.length} + ${LITE8.length} lite icons, ${Object.keys(TEXTS).length} languages in 5 sizes, own fonts and icons`);
}

/* hit test: the toolkit finds the widget under a point */
{
	const ws = [{ id: 'b', type: 'button', x: 20, y: 30, w: 100, h: 40, props: {} }, { id: 's', type: 'slider', x: 20, y: 100, w: 160, h: 24, props: {} }];
	const { instance } = await WebAssembly.instantiate(readFileSync(join(root, 'editor/wasm/zerolag-ui.wasm')), {});
	const x = instance.exports, d = { display: { w: 240, h: 320, color: 'rgb565' } };
	x._initialize?.();
	assert.ok(engineDraw(x, buildScene(d, { widgets: ws }, full, full.themes[1])));
	assert.equal(x.zs_hit(50, 50), 0); assert.equal(x.zs_hit(60, 110), 1); assert.equal(x.zs_hit(5, 5), -1);
	console.log('ok hit test');
}
console.log(`all ${n} screens the same pixel for pixel (${(px / 1e6).toFixed(2)} million pixels)`);
