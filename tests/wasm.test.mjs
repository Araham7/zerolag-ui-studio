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

const root = new URL('..', import.meta.url).pathname;
const out = process.argv[2];
if (out) mkdirSync(out, { recursive: true });

const toolkits = {};
for (const id of ['zerolag-ui', 'zerolag-ui-lite']) {
	const m = await import(`../editor/plugins/${id}/plugin.js`);
	m.register({ registerToolkit: (t) => { toolkits[t.id] = t; } });
}

const { instance } = await WebAssembly.instantiate(readFileSync(join(root, 'editor/wasm/zerolag-ui.wasm')), {});
const x = instance.exports;
x._initialize?.();
const enc = new TextEncoder();

function wasmDraw(scene) {
	const buf = new Uint8Array(x.memory.buffer, x.zs_scene_buf(), x.zs_scene_max() + 1);
	const { written } = enc.encodeInto(scene, buf);
	const r = x.zs_render(written);
	assert.equal(r, 0, 'zs_render returned ' + r);
	return new Uint8Array(x.memory.buffer, x.zs_pixels(), x.zs_width() * x.zs_height() * 4).slice();
}

const tmp = join(tmpdir(), 'zls-wasm-test');
mkdirSync(tmp, { recursive: true });
function nativeDraw(scene, name) {
	const f = join(tmp, name + '.scene'), o = join(tmp, name + '.rgba');
	writeFileSync(f, scene);
	execFileSync(join(root, 'build/compare'), [f, o]);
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
		const w = Math.min(d.w, W - 2 * pad), h = Math.min(d.h, H - 2 * pad);
		if (x + w > W - pad) { x = pad; y += rowH + pad; rowH = 0; }
		if (y + h > H - pad) { screens.push(ws); ws = []; x = pad; y = pad; rowH = 0; }
		ws.push({ id: d.type + '_1', type: d.type, x, y, w, h, props: {} });
		x += w + pad; rowH = Math.max(rowH, h);
	}
	if (ws.length) screens.push(ws);
	return screens;
}

let n = 0, px = 0;
function check(name, design, widgets, tk, theme) {
	const scene = buildScene(design, { widgets }, tk, theme);
	const a = wasmDraw(scene), b = nativeDraw(scene, name);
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
		screens.forEach((ws, i) => check(`full-${th.key}-${i}`, { display: { w: W, h: H, color: 'rgb565' } }, ws, full, th));
	}
	/* XRGB8888 (Raspberry Pi / Linux size), dark theme */
	const big = pack(full, 1024, 600, 10);
	big.forEach((ws, i) => check(`full-xrgb-${i}`, { display: { w: 1024, h: 600, color: 'xrgb8888' } }, ws, full, full.themes[1]));
	/* hidden and disabled */
	const ws = screens[0].map((w, i) => ({ ...w, hidden: i % 3 === 1, disabled: i % 3 === 2 }));
	check('full-hidden-disabled', { display: { w: W, h: H, color: 'rgb565' } }, ws, full, full.themes[1]);
	console.log('ok full edition: 60 widgets, 20 themes, RGB565 + XRGB8888');
}

/* lite: every widget on 128x64 OLED screens, 3 OLED colors, also 128x32 */
const lite = toolkits['zerolag-ui-lite'];
{
	const screens = pack(lite, 128, 64, 1);
	assert.equal(new Set(screens.flat().map((w) => w.type)).size, lite.widgets.length, 'all lite widgets placed');
	for (const th of lite.themes) screens.forEach((ws, i) => check(`lite-${th.key}-${i}`, { display: { w: 128, h: 64, color: 'mono' } }, ws, lite, th));
	pack(lite, 128, 32, 1).forEach((ws, i) => check(`lite-128x32-${i}`, { display: { w: 128, h: 32, color: 'mono' } }, ws, lite, lite.themes[0]));
	console.log('ok lite edition: 46 widgets, 3 OLED colors, 128x64 + 128x32');
}

/* hit test: the toolkit finds the widget under a point */
{
	const ws = [{ id: 'b', type: 'button', x: 20, y: 30, w: 100, h: 40, props: {} }, { id: 's', type: 'slider', x: 20, y: 100, w: 160, h: 24, props: {} }];
	wasmDraw(buildScene({ display: { w: 240, h: 320, color: 'rgb565' } }, { widgets: ws }, full, full.themes[1]));
	assert.equal(x.zs_hit(50, 50), 0); assert.equal(x.zs_hit(60, 110), 1); assert.equal(x.zs_hit(5, 5), -1);
	console.log('ok hit test');
}
console.log(`all ${n} screens the same pixel for pixel (${(px / 1e6).toFixed(2)} million pixels)`);
