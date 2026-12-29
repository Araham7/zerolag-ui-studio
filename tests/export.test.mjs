// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// Checks EXPORTED code against the preview. For example designs that use every
// widget (full: all 93 widgets in all 20 themes; lite: all 51 widgets in the 3
// OLED colors, 128x64 and 128x32), Studio's generator writes ui_gen.c /
// ui_gen.h / ui_user.c, the PC's C compiler builds them with zerolag-ui's own
// simulator ports, and every screen must have the same pixels as the
// WebAssembly preview. Also: events reach the ui_on_... hooks, values follow
// the widgets, and changing screens works.
// Needs: cc, editor/wasm/zerolag-ui.wasm.  Run: node tests/export.test.mjs [out-dir]
import { ZEROLAG_UI_REF } from '../editor/plugins/exporters/plugin.js';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildScene } from '../editor/js/render/scene.js';
import { createHeadless, loadRenderer } from '../editor/js/api/headless.js';
import { generate } from '../editor/js/gen/generate.js';
import { boxFont } from './export/box-font.mjs';
import { examples } from './export/examples.mjs';
import { nestedApp } from './export/nested.mjs';
import { fontPlan } from '../editor/js/core/text.js';
import { Player } from '../editor/js/render/player.js';
import { visibleRows } from '../editor/js/core/shape.js';

const root = new URL('..', import.meta.url).pathname;
const ZL = join(root, 'third_party/zerolag-ui');
const out = process.argv[2];
if (out) mkdirSync(out, { recursive: true });
/* one folder per zerolag-ui commit, so a new pin never meets an old build */
const tmp = join(tmpdir(), 'zls-export-test-' + ZEROLAG_UI_REF.slice(0, 7));
mkdirSync(tmp, { recursive: true });

const studio = await createHeadless();
const render = await loadRenderer();

/* zerolag-ui (full + sim port) and lite (+ sim) built once as static libraries */
const W = ['-std=c99', '-O1', '-w'];
function lib(name, srcs, inc) {
	const a = join(tmp, name + '.a');
	if (existsSync(a)) return a;
	const objs = srcs.map((s, i) => { const o = join(tmp, `${name}-${i}.o`); execFileSync('cc', [...W, ...inc, '-c', s, '-o', o]); return o; });
	execFileSync('ar', ['rcs', a, ...objs]);
	return a;
}
const ls = (d, re) => execFileSync('sh', ['-c', `ls ${d}`]).toString().trim().split('\n').filter((f) => re.test(f)).map((f) => join(d, f));
const fullSrc = [...ls(join(ZL, 'src'), /^zl_ui_(core|draw|mem|pic|shape|text|theme|thai|thai_words|time|ttf|unidata|webp)\.c$|^w_.*\.c$/), ...ls(join(ZL, 'src/fonts'), /\.c$/), join(ZL, 'ports/sim/zl_ui_sim.c')];
const liteSrc = [...ls(join(ZL, 'lite/src'), /\.c$/), join(ZL, 'lite/sim/zll_sim.c')];
const fullInc = ['-I' + join(ZL, 'src'), '-I' + join(ZL, 'ports/sim')];
const liteInc = ['-I' + join(ZL, 'lite/src'), '-I' + join(ZL, 'lite/sim')];
const libFull = lib('zlui-full', fullSrc, fullInc), libLite = lib('zlui-lite', liteSrc, liteInc);

/* the exported files, built with all warnings on */
const STRICT = ['-std=c99', '-O1', '-Wall', '-Wextra', '-Werror', '-Wno-missing-field-initializers'];
function buildExport(name, files, edition, withUser) {
	const d = join(tmp, name);
	mkdirSync(d, { recursive: true });
	for (const [k, v] of Object.entries(files)) writeFileSync(join(d, k), v);
	const inc = edition === 'lite' ? liteInc : fullInc;
	const harness = join(root, 'tests/export', edition === 'lite' ? 'harness_lite.c' : 'harness_full.c');
	const bin = join(d, 'harness');
	const more = Object.keys(files).filter((f) => /^ui\d_gen\.c$|^ui_displays\.c$/.test(f)).map((f) => join(d, f));
	const srcs = [join(d, 'ui_gen.c'), harness, ...(withUser ? [join(d, 'ui_user.c')] : [])];
	execFileSync('cc', [...STRICT, ...inc, '-I' + d, ...srcs, edition === 'lite' ? libLite : libFull, '-lm', '-o', bin]);
	/* events build: ui_user.c has its own main() (tests/export/events_*.c) */
	if (name.startsWith('events-')) execFileSync('cc', [...STRICT, ...inc, '-I' + d, join(d, 'ui_gen.c'), join(d, 'ui_user.c'), ...more, edition === 'lite' ? libLite : libFull, '-lm', '-o', join(d, 'harness_ev')]);
	return { d, bin };
}

let screens = 0, pixels = 0, builds = 0, shaped = 0, seen = 0, area = 0, hidden = 0, hiddenPx = 0;
const pool = {};
for (const ex of examples(studio.reg)) {
	const files = generate(ex.design, studio.reg).files;
	const tk = studio.reg.toolkits.get(ex.design.toolkit);
	const theme = tk.themes.find((t) => t.key === ex.design.theme);
	const { d, bin } = buildExport(ex.name, files, tk.edition, true);
	builds++;
	const args = tk.edition === 'lite' ? [join(d, 'shot'), theme.ink.slice(1), theme.top ? theme.top.slice(1) : '-'] : [join(d, 'shot')];
	const log = execFileSync(bin, args).toString();
	const m = /pool_max_used (\d+)/.exec(log);
	if (m) pool[ex.name] = Number(m[1]);
	for (const [i, s] of ex.design.screens.entries()) {
		const pic = await render(buildScene(ex.design, s, tk, theme), ex.design, fontPlan(ex.design, tk, s));
		assert.ok(pic, ex.name + ': the preview drew it');
		const a = pic.rgba;
		const b = new Uint8Array(readFileSync(join(d, `shot.${i}.rgba`)));
		assert.equal(a.length, b.length, ex.name + ': size');
		/* a shaped screen: compare the pixels the glass shows; rows it hides must never be sent */
		const rows = visibleRows(ex.design.display, studio.reg.shapes), Wd = ex.design.display.w;
		let diff = 0;
		for (let k = 0; k < a.length; k += 4) {
			const p = k / 4, X = p % Wd, Y = (p - X) / Wd;
			if (rows && (X < rows[2 * Y] || X >= rows[2 * Y + 1])) {
				if (rows[2 * Y] >= rows[2 * Y + 1]) { hiddenPx++; if (b[k] | b[k + 1] | b[k + 2]) hidden++; }
				continue;
			}
			if (a[k] !== b[k] || a[k + 1] !== b[k + 1] || a[k + 2] !== b[k + 2]) diff++;
		}
		if (rows) { shaped++; area += a.length / 4; for (let y = 0; y < rows.length / 2; y++) seen += rows[2 * y + 1] - rows[2 * y]; }
		if (out && diff) writeFileSync(join(out, `${ex.name}-${i}.diff.txt`), String(diff));
		assert.equal(diff, 0, `${ex.name} screen ${s.id}: ${diff} pixels differ between the exported code and the preview`);
		screens++; pixels += a.length / 4;
	}
}
/* events: taps, drags and keys reach the ui_on_... hooks (tests/export/events_*.c is the ui_user.c) */
{
	const mk = (toolkit, board, w, h, color, theme, s1, s2) => ({ format: 'zerolag-ui-studio', version: 4, meta: { name: 'Events' }, toolkit, board,
		display: { w, h, color, dpi: null }, theme, grid: {}, variables: [], screens: [{ id: 'main', name: 'Main', widgets: s1 }, { id: 'second', name: 'Second', widgets: s2 }] });
	const W = (id, type, x, y, w, h, props = {}) => ({ id, type, x, y, w, h, props });
	const full = mk('zerolag-ui', 'esp32-ili9341-240x320', 240, 320, 'rgb565', 'dark',
		[W('btn_go', 'button', 20, 40, 100, 40), W('sp', 'slider', 20, 100, 200, 24, { value: 10 }), W('sw', 'switch', 170, 150, 52, 28, { checked: false })],
		[W('title2', 'label', 10, 10, 200, 30, { text: 'Second' })]);
	const f = generate(full, studio.reg).files;
	delete f['ui_user.c'];
	f['ui_user.c'] = readFileSync(join(root, 'tests/export/events_full.c'), 'utf8');
	let r = buildExport('events-full', f, 'full', false);
	const lr = execFileSync(join(r.d, 'harness_ev'), []).toString().trim();
	assert.equal(lr, 'events ok', 'full events: ' + lr);
	const lite = mk('zerolag-ui-lite', 'uno-ssd1306-128x64', 128, 64, 'mono', 'oled_white',
		[W('btn_ok', 'button', 0, 0, 50, 14, { text: 'Go' }), W('sl', 'slider', 0, 20, 80, 10, { value: 40 })],
		[W('lbl', 'label', 0, 0, 60, 10, { text: 'Second' })]);
	const g = generate(lite, studio.reg).files;
	g['ui_user.c'] = readFileSync(join(root, 'tests/export/events_lite.c'), 'utf8');
	r = buildExport('events-lite', g, 'lite', false);
	const ll = execFileSync(join(r.d, 'harness_ev'), []).toString().trim();
	assert.equal(ll, 'events ok', 'lite events: ' + ll);
	/* events without code: the exported code and the Play mode do the same */
	const act = mk('zerolag-ui', 'esp32-ili9341-240x320', 240, 320, 'rgb565', 'dark',
		[{ ...W('plus', 'button', 20, 40, 100, 40, { text: '+5' }), actions: [{ when: 'click', do: 'add', to: 'sp', value: 5 }] }, W('sp', 'slider', 20, 100, 200, 24, { value: 10 }),
			{ ...W('sw', 'switch', 170, 150, 52, 28, { checked: false }), actions: [{ when: 'change', do: 'toggle', to: 'note' }] }, W('note', 'label', 20, 150, 120, 24, { text: 'Note', size: 'title' }), { ...W('led', 'led', 180, 200, 24, 24), actions: [{ when: 'double', do: 'theme', to: 'light' }] },
			{ ...W('off', 'label', 20, 190, 90, 24, { text: 'All off' }), actions: [{ when: 'click', do: 'set', to: 'sw', value: 0 }] }],
		[{ ...W('back', 'button', 10, 10, 100, 40, { text: 'Back' }), actions: [{ when: 'click', do: 'back', anim: 'move_right', ms: 200 }] }]);
	act.screens[0].actions = [{ when: 'swipe_left', do: 'screen', to: 'more', anim: 'move_left', ms: 200 }];
	act.screens[1].id = 'more';
	act.screens.unshift({ id: 'splash', name: 'Splash', widgets: [W('logo', 'label', 60, 100, 100, 30, { text: 'Logo' })], actions: [{ when: 'open', after: 800, do: 'screen', to: 'main', anim: 'fade', ms: 200 }] });
	const af = generate(act, studio.reg).files;
	af['ui_user.c'] = readFileSync(join(root, 'tests/export/events_actions.c'), 'utf8');
	r = buildExport('events-actions', af, 'full', false);
	const al = execFileSync(join(r.d, 'harness_ev'), [join(r.d, 'end.raw')]).toString().trim();
	assert.equal(al, 'events ok', 'actions: ' + al);
	const p = new Player(await render.fresh(0), act, studio.reg.toolkits.get('zerolag-ui')); let t = 0;
	const tick = (ms) => { for (let i = 0; i < ms; i += 10) p.tick(t += 10); }, tap = (x, y) => { p.pointer(x, y, true); tick(60); p.pointer(x, y, false); tick(40); };
	p.start(); tick(1100); assert.equal(p.screen.id, 'main'); tap(70, 60); tap(70, 60); tap(190, 164); tap(40, 200);
	p.pointer(200, 280, true); for (let k = 1; k <= 8; k++) { tick(10); p.pointer(200 - 15 * k, 280, true); } p.pointer(80, 284, false); tick(420); assert.equal(p.screen.id, 'more');
	tap(60, 30); tick(1900); tap(192, 212); tap(192, 212); tick(1500); assert.equal(p.value('sp'), 20);
	const A = p.pixels(), B = new Uint32Array(new Uint8Array(readFileSync(join(r.d, 'end.raw'))).buffer);
	for (let i = 0; i < B.length; i++) if (B[i] !== (A[4 * i] << 16 | A[4 * i + 1] << 8 | A[4 * i + 2])) assert.fail('play and board differ at pixel ' + i);
	console.log('ok events without code: splash, swipe, back, add, set, toggle; the board and the Play mode end with the same pixels');
	/* variables and languages */
	const dat = mk('zerolag-ui', 'esp32-ili9341-240x320', 240, 320, 'rgb565', 'light', [
		{ ...W('plus', 'button', 10, 10, 110, 40, { text: 'Faster' }), actions: [{ when: 'click', do: 'addvar', to: 'speed', value: 15 }] }, { ...W('hin', 'button', 130, 10, 100, 40, { text: 'हिन्दी' }), actions: [{ when: 'click', do: 'language', to: 'Hindi' }] },
		W('txt', 'label', 10, 60, 220, 28, { text: 'Speed {speed} of {who}' }), { ...W('sl', 'slider', 10, 100, 220, 24), bind: { value: 'speed' } }, { ...W('ar', 'arc', 10, 140, 100, 100), bind: { value: 'speed' } },
		{ ...W('warn', 'alert', 10, 250, 220, 44, { text: 'Too fast' }), bind: { show: { var: 'speed', op: '>', value: 80 } } }, { ...W('sw', 'switch', 130, 150, 52, 28), bind: { enable: { var: 'speed', op: '<', value: 50 } } }, W('tabs', 'segmented', 120, 200, 110, 30, { items: 'Day\nWeek' })], [W('t2', 'label', 0, 0, 90, 20, { text: 'Day' })]);
	dat.variables = [{ id: 'speed', type: 'number', value: 40 }, { id: 'who', type: 'text', value: 'Fan' }];
	dat.languages = { list: ['English', 'Hindi'], show: 0, texts: { 'Speed {speed} of {who}': [null, 'गति {speed}, {who}'], Faster: [null, 'और तेज़'], 'Too fast': [null, 'बहुत तेज़'], 'Day\nWeek': [null, 'दिन\nहफ़्ता'] } };
	const df = generate(dat, studio.reg).files; df['ui_user.c'] = readFileSync(join(root, 'tests/export/events_data.c'), 'utf8');
	r = buildExport('events-data', df, 'full', false);
	const dl = execFileSync(join(r.d, 'harness_ev'), [join(r.d, 'end.raw')]).toString().trim(); assert.equal(dl, 'events ok', 'data: ' + dl);
	{
		const p = new Player(await render.fresh(1), dat, studio.reg.toolkits.get('zerolag-ui')); let t = 0;
		const tick = (ms) => { for (let i = 0; i < ms; i += 10) p.tick(t += 10); }, tap = (x, y) => { p.pointer(x, y, true); tick(60); p.pointer(x, y, false); tick(40); };
		p.start(); tick(500); tap(60, 30); tap(60, 30); tap(60, 30); assert.equal(p.design.variables[0].value, 85); tap(180, 30); tick(500); assert.equal(p.design.languages.show, 1); tap(100, 112); tick(1500);
		const A = p.pixels(), B = new Uint32Array(new Uint8Array(readFileSync(join(r.d, 'end.raw'))).buffer); let n = 0;
		for (let i = 0; i < B.length; i++) n += B[i] !== (A[4 * i] << 16 | A[4 * i + 1] << 8 | A[4 * i + 2]);
		assert.equal(n, 0, 'data: play and board differ at ' + n + ' pixels');
	}
	{	/* Urdu: the app is mirrored */
		const u = JSON.parse(JSON.stringify(dat)); u.languages.list[1] = 'Urdu'; u.languages.show = 1; u.screens[0].widgets[1].actions = []; const p = new Player(await render.fresh(1), u, studio.reg.toolkits.get('zerolag-ui')); p.start(); for (let t = 0; t < 1500; t += 10) p.tick(t);
		const uf = generate(u, studio.reg).files; uf['ui_user.c'] = '#include "zl_ui_sim.h"\n#include "ui_gen.h"\n#include <stdio.h>\nstatic uint8_t pool[UI_POOL_SIZE];\nint main(int c, char **v) { zl_ui_sim s; (void)c; zl_ui_sim_open(&s, UI_SCREEN_W, UI_SCREEN_H, ZL_UI_FMT_RGB565, 40, pool, sizeof pool); ui_init(); for (int t = 0; t < 1500; t += 10) zl_ui_tick((uint32_t)t); FILE *f = fopen(v[1], "wb"); if (!f) return 1; fwrite(s.fb, 4, (size_t)UI_SCREEN_W * UI_SCREEN_H, f); fclose(f); return ui_plus->a.x0 == 120 ? 0 : 2; }\n';
		r = buildExport('events-urdu', uf, 'full', false); execFileSync(join(r.d, 'harness_ev'), [join(r.d, 'end.raw')]); const A = p.pixels(), B = new Uint32Array(new Uint8Array(readFileSync(join(r.d, 'end.raw'))).buffer); let n = 0; for (let i = 0; i < B.length; i++) n += B[i] !== (A[4 * i] << 16 | A[4 * i + 1] << 8 | A[4 * i + 2]); assert.equal(n, 0, 'mirrored: ' + n + ' pixels differ');
	}
	console.log('ok variables and languages: text, slider, arc, alert and switch follow one variable; Hindi while running; the same pixels in Play');
	/* spacing, animations, knobs, copy and paste, pictures */
	const mo = mk('zerolag-ui', 'esp32-ili9341-240x320', 240, 320, 'rgb565', 'dark', [
		W('title', 'label', 10, 8, 180, 28, { text: 'Hello', size: 'title' }), { ...W('boxed', 'label', 10, 40, 220, 50, { text: 'In a box' }), space: { pad: 20, pad_v: 4, left: 10, top: 8, right: 10, bottom: 8, max_w: 90 }, look: { normal: { fill: 'color', colors: ['#224466'] } } },
		W('ba', 'bar', 10, 96, 220, 12, { value: 10 }), { ...W('s1', 'slider', 20, 112, 200, 24, { value: 10 }), group: 1 }, { ...W('s2', 'slider', 20, 138, 200, 24, { value: 20 }), group: 2 }, { ...W('s3', 'slider', 20, 164, 200, 24, { value: 30 }), group: 1 },
		{ ...W('bc', 'button', 10, 200, 56, 40, { text: 'Copy' }), actions: [{ when: 'click', do: 'copy', to: 'ta' }] }, { ...W('bp', 'button', 70, 200, 56, 40, { text: 'Paste' }), actions: [{ when: 'click', do: 'paste', to: 'tb' }] },
		{ ...W('bs', 'button', 130, 200, 50, 40, { text: 'Pic' }), actions: [{ when: 'click', do: 'snapshot', to: 's1' }] }, { ...W('bb', 'button', 184, 200, 50, 40, { text: 'Back' }), actions: [{ when: 'click', do: 'film_back', to: 'intro' }] },
		W('ta', 'textarea', 10, 250, 105, 36, { text: 'Hello' }), W('tb', 'textarea', 125, 250, 105, 36, { text: '' })], [W('t2', 'label', 0, 0, 90, 20)]);
	mo.version = 8;
	mo.screens[0].films = [{ id: 'intro', steps: [{ widget: 'title', what: 'x', from: -200, to: 0, at: 0, ms: 500, ease: 'curve', curve: [0.2, 0.8, 0.2, 1] }, { widget: 'title', what: 'opacity', from: 0, to: 100, at: 0, ms: 500 }, { widget: 'ba', what: 'value', from: 0, to: 80, at: 400, ms: 700, ease: 'bounce' }, { widget: 'title', what: 'turn', from: -90, to: 8, at: 0, ms: 600 }, { widget: 'boxed', what: 'grow', from: 10, to: 90, at: 100, ms: 500 }, { widget: 'ta', what: 'blur', from: 20, to: 1, at: 0, ms: 700 }] }];
	mo.screens[0].actions = [{ when: 'open', do: 'film', to: 'intro', after: 100 }];
	const mf = generate(mo, studio.reg).files; mf['ui_user.c'] = readFileSync(join(root, 'tests/export/events_more.c'), 'utf8');
	r = buildExport('events-more', mf, 'full', false);
	const ml = execFileSync(join(r.d, 'harness_ev'), [join(r.d, 'end.raw')]).toString().trim(); assert.equal(ml, 'events ok', 'more: ' + ml);
	{
		const pics = [], p = new Player(await render.fresh(0), mo, studio.reg.toolkits.get('zerolag-ui'), { onPicture: (q) => pics.push(q) }); let t = 0;
		const tick = (ms) => { for (let i = 0; i < ms; i += 10) p.tick(t += 10); }, tap = (x, y) => { p.pointer(x, y, true); tick(60); p.pointer(x, y, false); tick(40); };
		p.start(); p.tick(0); tick(1500);
		p.key(9, 1); p.key(0x13, 1); p.key(9, 2); p.key(0x13, 2); p.key(9, 1); p.key(9, 1); assert.deepEqual([p.value('s1'), p.value('s2'), p.value('s3')], [15, 25, 30]);
		tap(40, 220); tap(100, 220); tap(160, 220); assert.equal(pics.length, 1); assert.deepEqual([pics[0].w, pics[0].h, pics[0].name], [200, 24, 'picture1.bmp']); tap(210, 220); tick(1500);
		const A = p.pixels(), B = new Uint32Array(new Uint8Array(readFileSync(join(r.d, 'end.raw'))).buffer); let n = 0;
		for (let i = 0; i < B.length; i++) n += B[i] !== (A[4 * i] << 16 | A[4 * i + 1] << 8 | A[4 * i + 2]);
		if (process.env.DBG) { writeFileSync('/tmp/a.raw', A); writeFileSync('/tmp/b.raw', readFileSync(join(r.d, 'end.raw'))); }
		assert.equal(n, 0, 'more: play and board differ at ' + n + ' pixels');
	}
	console.log('ok spacing, animations, two knobs, copy and paste, pictures: the board and the Play mode end with the same pixels');
	/* a .ttf made into letters by the board: the same letters as in the preview */
	{
		const ttf = [process.env.TTF, '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'].find((x) => x && existsSync(x)), data = ttf ? readFileSync(ttf) : Buffer.from(boxFont());
		const q = mk('zerolag-ui', 'esp32-ili9341-240x320', 240, 320, 'rgb565', 'dark', ['small', 'normal', 'large', 'title', 'huge'].map((size, i) => W('l' + i, 'label', 8, 8 + i * 40, 224, 48, { text: 'Speed 12.5', size })), [W('z', 'button', 10, 10, 120, 40, { text: 'Größe' })]);
		q.version = 8; q.fonts = { ttf: { id: 'mine', from: 'flash', letters: 'basic' } }; q.assets = { fonts: [], icons: [], images: [], ttf: [{ id: 'mine', name: 'Mine', license: 'x', data: data.toString('base64') }] };
		for (const from of ['flash', 'file']) {
			q.fonts.ttf.from = from; q.fonts.ttf.path = join(tmp, 'mine.ttf'); writeFileSync(join(tmp, 'mine.ttf'), data);
			const b = buildExport('ttf-' + from, generate(q, studio.reg).files, 'full', true), tk = studio.reg.toolkits.get('zerolag-ui'); execFileSync(b.bin, [join(b.d, 'shot')]);
			for (const [i, s] of q.screens.entries()) {
				const pic = await render(buildScene(q, s, tk, tk.themes.find((x) => x.key === 'dark')), q, fontPlan(q, tk, s)), B = readFileSync(join(b.d, `shot.${i}.rgba`)); let n = 0;
				for (let k = 0; k < B.length; k++) n += B[k] !== pic.rgba[k]; assert.equal(n, 0, `ttf from ${from}, screen ${i}: ${n} bytes differ`);
			}
		}
		console.log(`ok a .ttf font (${ttf ? ttf.split('/').pop() : 'test font'}), in flash and as a file: the board makes the letters of the preview`);
	}
	/* two displays */
	const two = mk('zerolag-ui', 'esp32-ili9341-240x320', 240, 320, 'rgb565', 'dark', [{ ...W('plus', 'button', 10, 10, 110, 40, { text: 'ui_go + "10"' }), actions: [{ when: 'click', do: 'addvar', to: 'speed', value: 10 }] }, { ...W('hi', 'button', 130, 10, 90, 40, { text: 'Hindi' }), actions: [{ when: 'click', do: 'language', to: 'Hindi' }] },
		W('t', 'label', 10, 70, 200, 28, { text: 'Speed' }), { ...W('sl', 'slider', 10, 110, 220, 24), bind: { value: 'speed' } }], [W('t2', 'label', 0, 0, 90, 20)]);
	two.version = 8; two.variables = [{ id: 'speed', type: 'number', value: 40 }]; two.languages = { list: ['English', 'Hindi'], show: 0, texts: { Speed: [null, 'गति'] } };
	const d2 = mk('zerolag-ui', 'esp32-gc9a01-240x240-round', 160, 160, 'rgb565', 'light', [{ ...W('ar', 'arc', 40, 10, 80, 80), bind: { value: 'speed' } }, W('t', 'label', 20, 95, 120, 24, { text: 'Speed' }), { ...W('stop', 'button', 10, 120, 80, 36, { text: 'Stop' }), actions: [{ when: 'click', do: 'setvar', to: 'speed', value: 0 }] }], [W('x2', 'label', 0, 0, 90, 20)]);
	d2.version = 8; d2.variables = [{ id: 'speed', type: 'number', value: 40 }]; two.displays = [d2];
	const tf = generate(two, studio.reg).files; tf['ui_user.c'] = readFileSync(join(root, 'tests/export/events_displays.c'), 'utf8');
	assert.deepEqual(Object.keys(tf).sort(), ['ui2_gen.c', 'ui2_gen.h', 'ui2_user.c', 'ui_displays.c', 'ui_displays.h', 'ui_gen.c', 'ui_gen.h', 'ui_user.c']); assert.match(tf['ui_gen.c'], /"ui_go \+/);
	r = buildExport('events-displays', tf, 'full', false);
	const tl = execFileSync(join(r.d, 'harness_ev'), [r.d]).toString().trim(); assert.equal(tl, 'events ok', 'displays: ' + tl);
	for (const [i, q] of [two, d2].entries()) {
		const tk = studio.reg.toolkits.get('zerolag-ui'), pic = await render(buildScene(q, q.screens[0], tk, tk.themes.find((x) => x.key === q.theme)), q, fontPlan(q, tk)), B = new Uint32Array(new Uint8Array(readFileSync(join(r.d, `d${i + 1}.raw`))).buffer); let n = 0;
		for (let k = 0; k < B.length; k++) n += B[k] !== (pic.rgba[4 * k] << 16 | pic.rgba[4 * k + 1] << 8 | pic.rgba[4 * k + 2]);
		assert.equal(n, 0, `display ${i + 1}: ${n} pixels differ from the preview`);
	}
	console.log('ok two displays in one program: each the same as its preview, touch on both, one shared variable, a language of its own');
	/* widgets in tabs, links, live data, PIN: the same in Play, screen by screen */
	{
		const q = nestedApp(), f = generate(q, studio.reg).files; f['ui_user.c'] = readFileSync(join(root, 'tests/export/events_nest.c'), 'utf8');
		r = buildExport('events-nest', f, 'full', false);
		const l = execFileSync(join(r.d, 'harness_ev'), [join(r.d, 'end')]).toString().trim(); assert.equal(l, 'events ok', 'nested: ' + l);
		const x = await render.fresh(0), p = new Player(x, q, studio.reg.toolkits.get('zerolag-ui')); let t = 0;
		const tick = (ms) => { for (let i = 0; i < ms; i += 10) p.tick(t += 10); }, tap = (x, y) => { p.pointer(x, y, true); tick(60); p.pointer(x, y, false); tick(40); };
		const same = (i) => { const A = p.pixels(), B = new Uint32Array(new Uint8Array(readFileSync(join(r.d, 'end.' + i))).buffer); let n = 0; for (let k = 0; k < B.length; k++) n += B[k] !== (A[4 * k] << 16 | A[4 * k + 1] << 8 | A[4 * k + 2]);
			if (process.env.DBG && n) { writeFileSync('/tmp/a.raw', A); writeFileSync('/tmp/b.raw', new Uint8Array(B.buffer)); } assert.equal(n, 0, `nested, screen ${i}: play and board differ at ${n} pixels`); };
		const v = (id) => p.design.variables.find((z) => z.id === id).value;
		p.start(); p.tick(0); tick(500); tap(50, 68); assert.equal(v('temp'), 55); tap(50, 68); tick(1500); assert.ok(v('load') > 126); same(0);
		tap(180, 298); tick(300); assert.equal(p.screen.id, 'lock'); tap(120, 65); tap(120, 65); tap(47, 205); tick(700); tap(47, 65); tap(120, 65); tap(47, 205); tick(700); same(1);
		p.go('keys', 'none', 0); tick(300); tap(170, 22); tap(20, 180); tap(60, 22); tap(20, 180); tap(20, 180); tick(3000); same(2);
		console.log('ok widgets in tabs, chart, log, alarm and scope from variables, PIN, one keyboard for two text areas, scroll bar: the same pixels in Play');
	}
	/* names the generated code needs itself are refused with a clear message */
	full.screens[0].widgets[0].id = 'go';
	assert.throws(() => generate(full, studio.reg), /Widget id "go" gives the C name ui_go/);
	console.log('ok events: tap, drag and keys reach the hooks; values follow the widgets; screens change from callbacks; values kept');
}

assert.ok(hiddenPx > 0, 'a shaped example has rows the glass hides');
assert.equal(hidden, 0, `${hidden} pixels were sent in rows the glass hides`);
console.log(`ok shaped screens (circle, hexagon): ${shaped} screens the same as the preview inside the shape; ${hiddenPx} pixels in hidden rows never sent; the table covers ${(100 * seen / area).toFixed(1)}% of the pixels`);
console.log(`ok ${builds} exports built with -Wall -Wextra -Werror; ${screens} screens the same as the preview pixel for pixel (${(pixels / 1e6).toFixed(2)} million pixels)`);
if (out) writeFileSync(join(out, 'pool.json'), JSON.stringify(pool, null, 1));
export { buildExport, studio };
