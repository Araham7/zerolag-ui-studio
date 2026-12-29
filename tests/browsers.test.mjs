/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Studio in Chromium, Firefox and WebKit (the engine of Safari): the same
 * pictures bit by bit, the same controls in the same places, and the work a
 * person does by hand. Needs Playwright and its browsers:
 *   npm i --no-save playwright && npx playwright install --with-deps
 *   node tests/browsers.test.mjs [folder for screenshots] [engine ...] */
import { MEDIA_FILES } from './export/assets.mjs';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';

const pw = await import(process.env.PLAYWRIGHT || 'playwright'), engines = pw.chromium ? pw : pw.default;
const root = process.env.ROOT || new URL('..', import.meta.url).pathname, shots = process.argv[2] || 'shots', want = process.argv.length > 3 ? process.argv.slice(3) : ['chromium', 'firefox', 'webkit'];
mkdirSync(shots, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
const srv = createServer((q, r) => { let f = join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; if (!existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)); });
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const URL_ = `http://127.0.0.1:${srv.address().port}/editor/`, FILES = join(new URL('.', import.meta.url).pathname, 'files');

/* every picture route of Studio -> a short number of its bytes */
const pixels = (page) => page.evaluate(async () => {
	const js = '/editor/js/', [O, C, I, F, S, R, D, X] = await Promise.all(['image/open.js', 'image/codecs.js', 'image/ops.js', 'image/formats.js', 'image/brush.js', 'core/raster.js', 'image/draw.js', 'core/color.js'].map((p) => import(js + p)));
	const sum = (u) => { let a = 0x811c9dc5; for (const v of u) a = Math.imul(a ^ v, 16777619) >>> 0; return `${u.length}:${a.toString(16)}`; }, of = (m) => `${m.w}x${m.h} ${sum(m.d)}`, out = {};
	const run = async (n, f) => { try { out[n] = await f(); } catch (e) { out[n] = 'ERROR ' + e.message; } }, file = async (n) => new Uint8Array(await (await fetch('/tests/files/' + n)).arrayBuffer());
	for (const n of ['photo.heic', 'photo.avif', 'photo.webp', 'moving.webp', 'icon.ico']) await run('open ' + n, async () => (await O.openBytes(await file(n), n)).frames.map((f) => of(f.img) + ' ' + f.ms).join());
	await run('PDF page', async () => { const d = await O.openPdf(await file('pages.pdf')), m = await d.page(1, 700); d.close(); return of(m); });
	const svg = '<svg viewBox="0 0 60 40"><defs><linearGradient id="g"><stop stop-color="tomato"/><stop offset="1" stop-color="#38bdf8"/></linearGradient></defs><rect width="60" height="40" rx="9" fill="url(#g)"/><circle cx="20" cy="20" r="9.3" fill="none" stroke="#fff" stroke-width="2.5"/><text x="32" y="24" font-size="11">Ab</text></svg>';
	await run('SVG', async () => of(await O.drawSvg(svg, 240, 160)));
	await run('text', async () => of(await C.drawText('Hello नमस्ते اردو\nবাংলা தமிழ் Привет', { size: 34, colour: '#ff8800', bold: true })));
	const photo = (await O.openBytes(await file('photo.webp'), 'a.webp')).frames[0].img;
	for (const k of ['jpg', 'webp', 'png']) await run('save ' + k, async () => sum(new Uint8Array(await (await O.pictureFile(photo, k, 75)).arrayBuffer())));
	await run('save gif', () => sum(F.encodeGIF([{ img: photo, ms: 100 }], { dither: 'floyd' })));
	await run('icon', async () => sum(Object.values(await D.DRAW.icon('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11 12 3l9 8v10H3zM9 21v-7h6v7"/></svg>')).flatMap((v) => typeof v === 'string' ? [...new TextEncoder().encode(v)] : [...v])));
	await run('pen', () => { const s = new S.Stroke(I.image(64, 64), { size: 5, smooth: true }, X.parseColor('#ff880080')); s.line([5, 9], [55, 41]); s.shape('oval', [10, 20], [50, 60]); return of(s.out); });
	for (const e of I.EFFECTS) await run('effect ' + e.id, () => of(I.effect(photo, e.id, {})));
	await run('resize, turn', () => of(I.rotate(I.resizeTo(photo, 200, 200, 'fit', 'sharp', null), 17, { grow: true, bg: null, smooth: true })));
	await run('colours', () => { let t = ''; for (const c of X.COLOR_NAMES.keys()) t += Object.values(X.colorCodes(X.parseColor(c))).join(); return sum(new TextEncoder().encode(t)); });
	for (const f of F.PIXELS) await run('pixels ' + f.id, () => sum(F.toPixels(photo, f.id, { dither: 'floyd' }).data));
	return out;
});

/* where the controls are */
const places = (page) => page.evaluate(() => [...document.querySelectorAll('button, input:not(.held), .dd, .cc, h2, h3')].filter((e) => e.checkVisibility?.() ?? e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); let sc = 0; for (let p = e.parentElement; p; p = p.parentElement) sc += p.scrollTop; /* how far the test scrolled a panel does not count */ return [(e.id || e.className || e.tagName) + ' ' + (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 24), Math.round(r.x), Math.round(r.y + sc), Math.round(r.width), Math.round(r.height)]; }));

async function work(name, page, shot, phone) {
	const st = (f, a) => page.evaluate(f, a), tap = (s) => page.locator(s).first().click(), wait = (ms) => page.waitForTimeout(ms);
	const rows = {}; rows.start = await places(page); await shot('1-start');
	if (!phone) {
		/* Studio's own scrollbar: shown under the mouse, can be dragged */
		const pal = await page.locator('.item').nth(5).boundingBox(); await page.mouse.move(pal.x + 20, pal.y + 20); await wait(60); const sb = await page.locator('.sb').first().boundingBox(); assert.equal(Math.round(sb.width), 7);
		await page.mouse.move(sb.x + 3, sb.y + 10); await page.mouse.down(); await page.mouse.move(sb.x + 3, sb.y + 90, { steps: 4 }); await page.mouse.up(); assert.ok((await page.locator('.item').nth(5).boundingBox()).y < pal.y - 100, 'dragging the bar scrolls'); await st(() => { for (const e of document.querySelectorAll('*')) if (e.scrollTop) e.scrollTop = 0; }); await page.mouse.move(700, 400);
		/* dropdown by keyboard: theme */
		await page.locator('button#none, .dd[aria-label="Theme"]').first().focus(); await page.keyboard.press('Enter'); await wait(80); await shot('2-dropdown');
		await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await wait(150);
		assert.notEqual(await st(() => String(zlStudio.model.design.theme)), 'dark', 'the dropdown changes the theme'); await st(() => zlStudio.cmds.undo());
	}
	/* a widget's colour with the wheel: live, and one undo step */
	await st(async () => { const a = zlStudio, { addWidgets } = await import('/editor/js/core/commands.js'); a.run(addWidgets(a.screen().id, [{ id: 'lamp', type: 'led', x: 100, y: 40, w: 60, h: 60, props: { color: '#ff6347', brightness: 255 }, hidden: false, disabled: false }])); a.select(['lamp']); }); await wait(200);
	if (phone) { await st(() => [...document.querySelectorAll('.tabbar button')].find((b) => /propert|edit/i.test(b.textContent))?.click()); await wait(300); }
	const color = () => st(() => zlStudio.model.design.screens.flatMap((s) => s.widgets).find((w) => w.id === 'lamp').props.color);
	await page.locator('.cc:visible').first().scrollIntoViewIfNeeded(); await tap('.cc:visible'); await wait(200);
	const b = await page.locator('.cw-wheel').boundingBox(), at = (x, y) => [b.x + b.width * x, b.y + b.height * y];
	await page.mouse.move(...at(0.94, 0.5)); await page.mouse.down(); await page.mouse.move(...at(0.5, 0.94), { steps: 6 }); await page.mouse.up(); await wait(120);
	assert.match(await color(), /^#[0-9a-f]{6}$/); assert.notEqual(await color(), '#ff6347', 'turning the ring colours the widget at once'); rows.wheel = await places(page); await shot('3-wheel');
	const box = page.locator('.cw-code input'); await box.fill('hsl(32 100% 50%)'); assert.equal(await color(), '#ff8800'); await page.locator('.cw-kinds button', { hasText: 'RGB565' }).click(); assert.equal(await box.inputValue(), '0xFC40');
	await box.fill('gold'); assert.equal(await color(), '#ffd700'); await page.keyboard.press('Enter'); await wait(100); assert.equal(await page.locator('.cw').count(), 0);
	await st(() => zlStudio.cmds.undo()); assert.equal(await color(), '#ff6347', 'one undo step for the whole choice');
	/* a label's own text colour: the theme's until one is chosen, and back again */
	await st(async () => { const a = zlStudio, { addWidgets } = await import('/editor/js/core/commands.js'); a.run(addWidgets(a.screen().id, [{ id: 'note', type: 'label', x: 20, y: 4, w: 90, h: 24, props: { text: 'Note' }, hidden: false, disabled: false }])); a.select(['note']); }); await wait(200);
	const tc = () => st(() => zlStudio.model.design.screens.flatMap((s) => s.widgets).find((w) => w.id === 'note').props.text_color || ''), field = page.locator('.own-color .cc[data-key="props.text_color"]');
	await field.scrollIntoViewIfNeeded(); await field.click(); await wait(100); await page.keyboard.press('Enter'); await wait(100); assert.equal(await tc(), '', 'opened and closed: still the colour of the theme');
	await field.click(); await wait(100); await page.locator('.cw-code input').fill('tomato'); assert.equal(await tc(), '#ff6347'); await page.keyboard.press('Enter'); await wait(150); await shot('3b-text-colour');
	await page.locator('[data-theme-color]').click(); await wait(100); assert.equal(await tc(), ''); await st(() => { zlStudio.cmds.undo(); }); assert.equal(await tc(), '#ff6347');
	/* the colours of the parts: the fold stays open from widget to widget, one undo step, all back at once */
	await st(async () => { const a = zlStudio, { addWidgets } = await import('/editor/js/core/commands.js'); a.run(addWidgets(a.screen().id, [{ id: 'sli', type: 'slider', x: 20, y: 200, w: 190, h: 26, props: {}, hidden: false, disabled: false }])); a.select(['sli']); }); await wait(150);
	await page.locator('details[data-fold=parts] > summary').click(); const part = (k) => page.locator(`details[data-fold=parts] .own-color:has([data-key="props.${k}"]) .cc`), pv = (k) => st((x) => zlStudio.model.design.screens.flatMap((s) => s.widgets).find((w) => w.id === 'sli').props[x] || '', k);
	for (const [k, c] of [['c_primary', '#ff8800'], ['c_knob', '#ffe0b0']]) { await part(k).scrollIntoViewIfNeeded(); await part(k).click(); await wait(80); await page.locator('.cw-code input').fill(c); await page.keyboard.press('Enter'); await wait(120); assert.equal(await pv(k), c); }
	rows.parts = await places(page); await shot('3c-parts'); await page.locator('[data-parts-back]').click(); await wait(120); assert.equal(await pv('c_primary') + await pv('c_knob'), ''); await st(() => { zlStudio.cmds.undo(); }); assert.equal(await pv('c_knob'), '#ffe0b0');
	/* own theme colour */
	await st(() => zlStudio.select([])); await wait(150); const th = page.locator('details[data-fold=theme]'); await th.locator('summary').click(); const tcc = th.locator('.own-color:has([data-tc=primary]) .cc'); await tcc.scrollIntoViewIfNeeded(); await tcc.click(); await wait(80); await page.locator('.cw-code input').fill('#22c55e'); await page.keyboard.press('Enter'); await wait(150); assert.deepEqual(await st(() => zlStudio.model.design.colors), { primary: '#22c55e' }); await shot('3d-theme'); await st(() => { zlStudio.cmds.undo(); }); assert.deepEqual(await st(() => zlStudio.model.design.colors), {}); await st(() => zlStudio.select(['sli']));
	/* a look of its own */
	await st(() => zlStudio.select(['sli'])); await wait(150); const was0 = await st(() => JSON.stringify(zlStudio.model.design.screens));
	const lk = page.locator('details[data-fold-look]'), choose = (q, v) => page.evaluate(([a, b]) => { const e = document.querySelector(a); e.value = b; e.dispatchEvent(new Event('change', { bubbles: true })); }, [q, v]);
	await lk.locator('summary').first().click(); await choose('[data-l-ready]', 'ocean'); await wait(150); await choose('[data-l-state]', 'pressed'); await wait(100); assert.ok(await page.locator('[data-l=fill]').count()); await choose('[data-l-state]', 'normal'); await wait(100);
	await page.locator('[data-l-on=outline]').click(); await wait(100); assert.equal(await st(() => { const l = zlStudio.screen().widgets.find((w) => w.id === 'sli').look; return l.normal.fill + l.normal.outline + l.ms; }), 'linear2150');
	await lk.locator('summary').first().scrollIntoViewIfNeeded(); rows.look = await places(page); await shot('3g-look'); await st(() => { zlStudio.cmds.undo(); zlStudio.cmds.undo(); }); assert.equal(await st(() => JSON.stringify(zlStudio.model.design.screens)), was0, 'the look is undone'); await wait(100); await lk.locator('summary').first().click(); await wait(150);
	/* variables and languages */
	await st(() => zlStudio.select([])); await wait(150); const was1 = await st(() => JSON.stringify([zlStudio.model.design.screens, zlStudio.model.design.variables, zlStudio.model.design.languages])), n0 = await st(() => zlStudio.cmds.undoList.length);
	await page.locator('[data-fd=vars] > summary').click(); await page.locator('[data-v-add]').click(); await wait(100); await page.locator('[data-v="0"] [data-k=id]').fill('speed'); await page.keyboard.press('Tab'); await wait(100); await page.locator('[data-v="0"] [data-k=value]').fill('42'); await page.keyboard.press('Tab'); await wait(100);
	await page.locator('[data-fd=langs] > summary').click(); await choose('[data-l-add]', 'Hindi'); await wait(150); await st(() => { zlStudio.run({ label: 'x', do(d) { d.screens[0].widgets.find((w) => w.id === 'title').props.text = 'Speed {speed}'; }, undo(d) { d.screens[0].widgets.find((w) => w.id === 'title').props.text = 'Motor 1'; } }); }); await st(() => zlStudio.select([])); await wait(100);
	await page.locator('[data-l-texts]').click(); await wait(200); await page.locator('.tr-list .act', { hasText: 'Speed {speed}' }).locator('textarea').fill('गति {speed}'); await shot('3h-texts'); await page.locator('dialog[open] button', { hasText: 'Save' }).click(); await wait(200); await choose('[data-l-show]', '1'); await wait(900);
	await page.locator('[data-fd=vars]').scrollIntoViewIfNeeded(); rows.data = await places(page); await shot('3i-data'); assert.equal(await st(() => zlStudio.model.design.languages.texts['Speed {speed}'][1]), 'गति {speed}');
	await st((n) => { while (zlStudio.cmds.undoList.length > n) zlStudio.cmds.undo(); }, n0); assert.equal(await st(() => JSON.stringify([zlStudio.model.design.screens, zlStudio.model.design.variables, zlStudio.model.design.languages])), was1, 'variables and languages are undone'); await wait(100); await page.locator('[data-fd=vars] > summary').click(); await page.locator('[data-fd=langs] > summary').click(); await wait(100);
	/* events without code, and Play: the design runs in the canvas */
	await st(() => zlStudio.select(['sli'])); await wait(150); const before = await st(() => JSON.stringify(zlStudio.model.design.screens));
	await page.locator('[data-a-add]').scrollIntoViewIfNeeded(); await page.locator('[data-a-add]').click(); await wait(150); await st(() => { const A = document.querySelector('.act[data-act-i] select[data-a=do]'); A.value = 'theme'; A.dispatchEvent(new Event('change', { bubbles: true })); }); await wait(150);
	assert.deepEqual(await st(() => zlStudio.model.design.screens.find((q) => q.id === zlStudio.state.screen).widgets.find((w) => w.id === 'sli').actions.map((a) => [a.when, a.do])), [['click', 'theme']]);
	await page.locator('.act[data-act-i]').first().scrollIntoViewIfNeeded(); rows.events = await places(page); await shot('3e-events');
	if (phone) await st(() => zlStudio.sheetOpen?.('props', false)); await wait(300);
	await st(() => zlStudio.play.start()); await page.waitForFunction(() => zlStudio.play.on); await wait(500);
	const lay = await page.locator('.play-layer').boundingBox(), sl = await st(() => { const d = zlStudio.model.design, w = zlStudio.screen().widgets.find((x) => x.id === 'sli'); return [w.x / d.display.w, (w.y + w.h / 2) / d.display.h, w.w / d.display.w]; });
	await page.mouse.move(lay.x + (sl[0] + sl[2] * 0.2) * lay.width, lay.y + sl[1] * lay.height); await page.mouse.down(); await page.mouse.move(lay.x + (sl[0] + sl[2] * 0.8) * lay.width, lay.y + sl[1] * lay.height, { steps: 6 }); await page.mouse.up(); await wait(400);
	assert.match(await page.locator('.play-bar [role=status]').textContent(), /^sli: its value changes to \d+|^sli: /); assert.ok(await st(() => zlStudio.play.p.value('sli')) > 60, 'the slider follows the finger in Play'); await shot('3f-play');
	/* what turns or slides under the finger is seen to move, while it is held */
	{
		const n0 = await st(() => zlStudio.cmds.undoList.length);
		await page.locator('.play-bar .btn').click(); await wait(100);
		for (const t of ['knob', 'joystick', 'colorpicker', 'arc', 'range']) {
			const w = await st(async (t) => { zlStudio.addScreen(); zlStudio.addWidget(t); const w = zlStudio.selected()[0]; await zlStudio.play.start(); return [w.x, w.y, w.w, w.h, w.id]; }, t); await wait(250);
			const f = await page.locator('.play-layer').boundingBox(), k = f.width / await st(() => zlStudio.model.design.display.w), at = (a, b) => [f.x + (w[0] + w[2] * a) * k, f.y + (w[1] + w[3] * b) * k], pic = () => st(() => zlStudio.canvas.cv.toDataURL());
			const seen = [await pic()]; await page.mouse.move(...at(.85, .4)); await page.mouse.down(); await wait(80); seen.push(await pic()); await page.mouse.move(...at(.6, .85), { steps: 3 }); await wait(80); seen.push(await pic());
			assert.equal(new Set(seen).size, 3, t + ' moves with the finger'); if (t === 'joystick') { assert.match(await page.locator('.play-bar [role=status]').textContent(), /to -?\d+, -?\d+$/); await shot('3p-joystick'); } await page.mouse.up(); await wait(200);
			if (t === 'joystick') assert.deepEqual(await st((id) => zlStudio.play.p.two(id), w[4]), [0, 0], 'let go: 0, 0'); await st(() => zlStudio.play.stop());
		}
		await st((n) => { while (zlStudio.cmds.undoList.length > n) zlStudio.cmds.undo(); zlStudio.setScreen(zlStudio.model.design.screens[0].id); }, n0); await st(() => zlStudio.play.start()); await wait(200);
	}
	await page.locator('.play-bar .btn').click(); await wait(200); assert.equal(await st(() => zlStudio.play.on), false);
	await st(() => { while (zlStudio.screen().widgets.find((w) => w.id === 'sli').actions?.length) zlStudio.cmds.undo(); }); assert.equal(await st(() => JSON.stringify(zlStudio.model.design.screens)), before, 'Play changes nothing'); if (phone) await st(() => zlStudio.openPanel?.('props')); await wait(200);
	/* spacing, a knob group, an animation, the monitor, two displays; then all undone */
	{
		const D = () => st(() => JSON.stringify(zlStudio.model.root, (k, v) => (k === 'modified' ? undefined : v))), was = await D(), n1 = await st(() => zlStudio.cmds.undoList.length), fill = async (q, v) => { const f = page.locator(q); await f.scrollIntoViewIfNeeded(); await f.fill(v); await page.keyboard.press('Tab'); await wait(120); };
		await st(() => zlStudio.select(['title'])); await wait(150); await page.locator('[data-fm=space] > summary').click(); await fill('[data-sp=pad]', '12'); await fill('[data-sp=left]', '6'); await fill('[data-sp=max_w]', '150');
		assert.deepEqual(await st(() => zlStudio.selected()[0].space), { pad: 12, left: 6, max_w: 150 }); await page.locator('[data-fm=space]').scrollIntoViewIfNeeded(); rows.space = await places(page); await shot('3j-spacing');
		await st(() => zlStudio.select(['sli'])); await wait(120); await choose('[data-group]', '1'); await wait(120); await st(() => zlStudio.select(['speed'])); await wait(120); await choose('[data-group]', '2'); await wait(120);
		await st(() => zlStudio.select([])); await wait(150); await page.locator('[data-fm=films] > summary').click(); await page.locator('[data-f-add]').click(); await wait(150); await choose('[data-step="0"] [data-q=widget]', 'title'); await wait(120); await fill('[data-step="0"] [data-q=from]', '-150'); await page.locator('[data-q-add]').click(); await wait(120);
		await choose('[data-step="1"] [data-q=what]', 'opacity'); await wait(120); await choose('[data-step="1"] [data-q=ease]', 'curve'); await wait(120); await fill('[data-film="0"] [data-f=id]', 'intro');
		assert.deepEqual(await st(() => zlStudio.screen().films), [{ id: 'intro', steps: [{ widget: 'title', what: 'x', from: -150, to: 0, at: 0, ms: 400, ease: 'out' }, { widget: 'title', what: 'opacity', from: 0, to: 100, at: 400, ms: 400, ease: 'curve', curve: [0.4, 0, 0.2, 1] }] }]);
		await page.locator('[data-film="0"]').scrollIntoViewIfNeeded(); rows.films = await places(page); await shot('3k-animations');
		await page.locator('[data-f-try]').click(); await page.waitForFunction(() => zlStudio.play.on); await wait(300); await page.locator('.knob').nth(0).locator('[data-k="9"]').click(); await wait(80); const v0 = await st(() => zlStudio.play.p.value('sli')); await page.locator('.knob').nth(0).locator('[data-k="19"]').click(); await wait(80);
		assert.ok(await st(() => zlStudio.play.p.value('sli')) > v0, 'the knob moves the slider'); await page.locator('.knob').nth(1).locator('[data-k="9"]').click(); await wait(900); await st(() => zlStudio.play.p.run({ do: 'monitor' })); await wait(700); await shot('3l-knobs');
		const [dl] = await Promise.all([page.waitForEvent('download'), st(() => zlStudio.play.p.run({ do: 'snapshot', value: '/sdcard/shot{n}.bmp' }))]); assert.equal(dl.suggestedFilename(), 'shot1.png'); await page.locator('.play-bar .btn').click(); await wait(200);
		if (phone) await st(() => zlStudio.openPanel?.('props')); await wait(200);
		await page.locator('[data-fm=displays] > summary').click(); await page.locator('[data-d-add]').click(); await wait(200); await page.locator('dialog[open] button', { hasText: 'Add' }).last().click(); await wait(400);
		assert.deepEqual(await st(() => [zlStudio.model.at, zlStudio.model.design.display.w, document.querySelectorAll('#display-tabs button').length]), [1, 240, 2]); await st(() => zlStudio.addWidget('gauge')); await wait(200); await st(() => zlStudio.select([])); await wait(150); rows.displays = await places(page); await shot('3m-displays');
		assert.match(await st(async () => { const { generate } = await import('/editor/js/gen/generate.js'); return Object.keys(generate(zlStudio.model.root, zlStudio.reg, 'esp-idf').files).join(); }), /main\/ui2_gen\.c.*main\/ui_displays\.c/); await st(() => zlStudio.storage.now()); assert.match(await st(() => localStorage.getItem('zls.autosave.v1')), /"displays":\[\{/);
		await page.locator('#display-tabs button').first().click(); await wait(200); assert.equal(await st(() => zlStudio.model.at), 0);
		await st((n) => { while (zlStudio.cmds.undoList.length > n) zlStudio.cmds.undo(); }, n1); assert.deepEqual(JSON.parse(await D()), JSON.parse(was), 'spacing, animations and displays are undone'); assert.equal(await st(() => zlStudio.model.at), 0); await wait(200);
		for (const k of ['films', 'displays']) if (await page.locator(`[data-fm=${k}][open]`).count()) await page.locator(`[data-fm=${k}] > summary`).click();
	}
	/* Paint: a stroke, a loose shape that is moved, a second layer, undo to nothing, then into the design */
	{
		const n1 = await st(() => zlStudio.cmds.undoList.length); await st(() => zlStudio.paint.open({ w: 100, h: 80 })); await wait(300);
		const g = () => st(() => { const p = zlStudio.paint, r = p.cv.getBoundingClientRect(); return { x: r.x + p.px, y: r.y + p.py, z: p.z, n: p.hist.length, l: p.doc.layers.length, obj: p.obj && [Math.round(p.obj.x), Math.round(p.obj.y)] }; }), G = await g(), at = (x, y) => [G.x + x * G.z, G.y + y * G.z];
		const pull = async (...l) => { await page.mouse.move(...at(...l[0])); await page.mouse.down(); for (const q of l.slice(1)) await page.mouse.move(...at(...q), { steps: 4 }); await page.mouse.up(); await wait(80); };
		await page.locator('.pnt [data-t="brush"]').click(); await pull([10, 10], [50, 40], [90, 12]); assert.equal((await g()).n, 1);
		await st(() => { zlStudio.paint.solid = true; zlStudio.paint.shape = 'heart'; zlStudio.paint.setTool('shape'); }); await pull([20, 30], [50, 60]); assert.deepEqual((await g()).obj, [20, 30]); await pull([35, 45], [55, 50]); assert.deepEqual((await g()).obj, [40, 35]); await shot('3p-paint');
		await page.keyboard.press('Enter'); assert.deepEqual([(await g()).n, (await g()).obj], [2, null]); await st(() => zlStudio.paint.showLayers || zlStudio.paint.root.querySelector('[data-a=layers]').click()); await page.locator('.pnt [data-l=add]').click(); assert.equal((await g()).l, 2);
		for (let i = 0; i < 3; i++) await page.locator('.pnt [data-a=undo]').click(); assert.ok(await st(() => zlStudio.paint.doc.layers.length === 1 && zlStudio.paint.comp.d.every((v) => v === 255)), 'undone to white'); await page.locator('.pnt [data-a=redo]').click();
		await page.locator('.pnt [data-a=done]').click(); await wait(200); assert.deepEqual(await st(() => { const r = zlStudio.model.design.assets.images.at(-1); return [r.w, r.h, zlStudio.screen().widgets.at(-1).props.src === r.id, !!document.querySelector('.pnt')]; }), [100, 80, true, false]);
		while (await st(() => zlStudio.cmds.undoList.length) > n1) await st(() => zlStudio.cmds.undo()); await wait(150);
	}
	/* several at once: the right button draws a box, a click takes them along, a click puts them down; Ctrl+G; from the list onto the screen */
	{
		const n1 = await st(() => zlStudio.cmds.undoList.length); if (phone) await st(() => zlStudio.sheetOpen?.('props', false));
		await st(() => { const s = zlStudio; s.addScreen(); s.addWidget('button', { x: 60, y: 60 }); s.addWidget('switch', { x: 60, y: 110 }); s.addWidget('knob', { x: 180, y: 200 }); s.select([]); s.canvas.fit = true; s.canvas.render(); }); await wait(400);
		const box = await page.locator('#frame').boundingBox(), Z = await st(() => zlStudio.canvas.zoom), p = (x, y) => [box.x + x * Z, box.y + y * Z], pos = () => st(() => zlStudio.screen().widgets.map((w) => [w.x, w.y])), a = await pos();
		await page.mouse.move(...p(3, 10)); await page.mouse.down({ button: 'right' }); await page.mouse.move(...p(130, 140), { steps: 5 }); await page.mouse.up({ button: 'right' }); assert.equal(await st(() => zlStudio.state.sel.length), 2, 'the box takes two');
		await page.mouse.click(...p(60, 60)); await page.mouse.move(...p(76, 156), { steps: 4 }); await page.mouse.click(...p(76, 156)); await page.mouse.move(...p(20, 20)); const c = await pos();
		assert.ok(c[0][1] > a[0][1] + 60 && c[0][0] - a[0][0] === c[1][0] - a[1][0] && c[0][1] - a[0][1] === c[1][1] - a[1][1] && c[2][1] === a[2][1], 'both went along');
		await page.mouse.click(...p(76, 156)); await page.mouse.move(...p(60, 60), { steps: 3 }); await page.keyboard.press('Escape'); assert.deepEqual(await pos(), c, 'Escape takes them back');
		await page.keyboard.press('Control+g'); await st(() => zlStudio.select([])); await page.mouse.click(...p(76, 156)); await page.keyboard.press('Escape'); assert.equal(await st(() => zlStudio.state.sel.length), 2, 'one click takes the group');
		if (!phone) { await st(() => zlStudio.select([])); const it = page.locator('#palette .item[data-type=button]'); await it.scrollIntoViewIfNeeded(); const q = await it.boundingBox(); await page.mouse.move(q.x + 20, q.y + 20); await page.mouse.down(); await page.mouse.move(...p(120, 30), { steps: 4 }); await page.mouse.up(); assert.deepEqual(await st(() => { const w = zlStudio.screen().widgets.at(-1); return [w.type, zlStudio.screen().widgets.length, Math.abs(w.x + w.w / 2 - 120) < 9]; }), ['button', 4, true], 'dragged out of the list'); }
		while (await st(() => zlStudio.cmds.undoList.length) > n1) await st(() => zlStudio.cmds.undo()); await wait(150);
	}
	/* containers: drop into a tab, a row changes the order, out again, layers, keyboard target, live data; then all undone */
	{
		const D = () => st(() => JSON.stringify(zlStudio.model.root, (k, v) => (k === 'modified' ? undefined : v))), was = await D(), n1 = await st(() => zlStudio.cmds.undoList.length), W = (id) => st((i) => { const w = zlStudio.widget(i); return w && { x: w.x, y: w.y, parent: w.parent, page: w.page }; }, id);
		if (phone) await st(() => zlStudio.sheetOpen?.('props', false)); await wait(200);
		await st(() => { const A = zlStudio.api || zlStudio; zlStudio.addScreen(); const { model } = zlStudio, s = zlStudio.screen(), mk = (id, type, x, y, w, h, props = {}) => ({ id, type, x, y, w, h, props, hidden: false, disabled: false }), H = model.design.display.h, V = model.design.display.w;
			s.widgets.push(mk('tv9', 'tabview', 0, 0, V, 150, { tabs: 'Home\nStats' }), mk('btn9', 'button', 20, 170, 90, 36, { text: 'Push' }), mk('row9', 'container', 0, 215, V, 60, { layout: 'row' }), mk('r1', 'button', 5, 220, 60, 34, { text: 'One' }), mk('r2', 'button', 90, 220, 60, 34, { text: 'Two' }), mk('ta9', 'textarea', 5, 280, 90, 34)); zlStudio.canvas.fit = true; zlStudio.canvas.render(); }); await wait(300);
		const box = await page.locator('#frame').boundingBox(), Z = await st(() => zlStudio.canvas.zoom), drag = async (x0, y0, x1, y1, pic) => { const p = (x, y) => [box.x + x * Z, box.y + y * Z]; await page.mouse.move(...p(x0, y0)); await page.mouse.down(); await page.mouse.move(...p((x0 + x1) / 2, (y0 + y1) / 2), { steps: 4 }); await page.mouse.move(...p(x1, y1), { steps: 4 }); if (pic) await shot(pic); await page.mouse.up(); await wait(150); };
		const tap = async (x, y) => { await page.mouse.click(box.x + x * Z, box.y + y * Z); await wait(150); };
		await st(() => zlStudio.select([])); await tap(180, 20); assert.equal(await st(() => zlStudio.state.pages.tv9), 1, 'a tap on a tab shows it');
		await drag(65, 188, 100, 100, '3m-drop'); let b = await W('btn9'); assert.deepEqual([b.parent, b.page], ['tv9', 1]); await tap(60, 20); assert.equal(await st(() => zlStudio.state.pages.tv9), 0); await st(() => zlStudio.select(['btn9'])); await wait(100); assert.equal(await st(() => zlStudio.state.pages.tv9), 1, 'choosing a widget opens its tab');
		await drag(35, 237, 40, 240); await drag(120, 237, 160, 240); assert.deepEqual([(await W('r1')).parent, (await W('r2')).parent], ['row9', 'row9']); assert.ok((await W('r2')).x < 80, 'the row gives it its place');
		await drag((await W('r1')).x + 20, 225, 200, 240); assert.deepEqual(await st(() => zlStudio.screen().widgets.filter((w) => w.parent === 'row9').map((w) => w.id)), ['r2', 'r1'], 'another order in the row'); await drag((await W('r1')).x + 20, 225, 180, 295); assert.equal((await W('r1')).parent, undefined, 'out of the row');
		await drag(120, 140, 120, 145); assert.equal((await W('btn9')).y, b.y + ((await W('tv9')).y), 'the button goes along with its tabs');
		await st(() => { zlStudio.select(['tv9']); zlStudio.addWidget('chart'); }); await wait(200); assert.deepEqual(await st(() => { const w = zlStudio.selected()[0]; return [w.type, w.parent, w.page]; }), ['chart', 'tv9', 1]); await shot('3n-inside');
		if (phone) await st(() => zlStudio.openPanel?.('props')); await wait(600); rows.nest = await places(page); const choose = async (q, v) => { await st(([a, x]) => { const f = document.querySelector(a); f.value = x; f.dispatchEvent(new Event('change', { bubbles: true })); }, [q, v]); await wait(150); };
		await choose('[data-nest=page]', '0'); assert.equal(await st(() => zlStudio.selected()[0].page), undefined); await choose('[data-nest=parent]', ''); assert.equal(await st(() => zlStudio.selected()[0].parent), undefined);
		await st(() => { zlStudio.model.design.variables = [{ id: 'temp9', type: 'number', value: 5 }]; zlStudio.select([]); }); await wait(150); await page.locator('[data-a-add]').click(); await wait(150); await choose('[data-act-i="0"] [data-a=when]', 'var'); await choose('[data-act-i="0"] [data-a=do]', 'push'); await choose('[data-act-i="0"] [data-a=if_op]', '>');
		const act = await st(() => zlStudio.screen().actions[0]); assert.deepEqual([act.when, act.var, act.do, act.from, act.if], ['var', 'temp9', 'push', ['temp9'], { op: '>', value: 80 }]); await page.locator('[data-act-i="0"]').scrollIntoViewIfNeeded(); await shot('3o-live-event'); rows.live = await places(page);
		await st(() => zlStudio.addWidget('keyboard')); await wait(150); await choose('select[data-key="props.target"]', '*'); assert.equal(await st(() => zlStudio.selected()[0].props.target), '*');
		await st(() => { zlStudio.model.design.variables = []; }); await st((n) => { while (zlStudio.cmds.undoList.length > n) zlStudio.cmds.undo(); }, n1);
		await st((o) => { zlStudio.setScreen(zlStudio.model.design.screens[0].id); }); assert.deepEqual(JSON.parse(await D()).screens.length, JSON.parse(was).screens.length); await wait(200);
	}
	/* Icon Maker: draw in colour, close asks in Studio's own box */
	await st(() => zlStudio.images.drawIcon()); await wait(500);
	const ink = () => st(() => { const m = zlStudio.images.editor.frame; let n = 0; for (let i = 3; i < m.d.length; i += 4) n += m.d[i] > 0; return n; });
	const c = await page.locator('.ied canvas').first().boundingBox(), cx = c.x + c.width / 2, cy = c.y + c.height / 2;
	await page.mouse.move(cx - 60, cy - 30); await page.mouse.down(); await page.mouse.move(cx + 60, cy + 30, { steps: 5 }); await page.mouse.up(); await wait(150);
	const drawn = await ink(); assert.ok(drawn > 5, `the pen draws (${drawn} pixels)`); rows.icons = await places(page); await shot('4-icon-maker');
	await st(() => { zlStudio.images.editor.close(); }); await wait(200); assert.ok(await page.locator('dialog[open]').isVisible()); await shot('5-close'); await page.locator('dialog[open] button', { hasText: 'Close without saving' }).click(); await wait(200); assert.equal(await st(() => !!zlStudio.images.editor.root), false);
	/* a HEIC photo of a phone */
	const u8 = readFileSync(join(FILES, 'photo.heic')).toString('base64');
	await st((d) => { zlStudio.images.openFile(new File([Uint8Array.from(atob(d), (x) => x.charCodeAt(0))], 'photo.heic')); }, u8); await page.waitForFunction(() => zlStudio.images.editor.root && zlStudio.images.editor.frame?.w > 100, null, { timeout: 60000 }); await wait(400); await shot('6-heic');
	await st(() => zlStudio.images.editor.setTool('save')); await wait(900); rows.save = await places(page); await shot('7-save'); await st(() => zlStudio.images.editor.close(true));
	/* paste box: SVG code */
	await st(() => { zlStudio.images.paste(); }); await wait(200); await shot('8-paste');
	await st(() => { const d = new DataTransfer(); d.setData('text/plain', '<svg viewBox="0 0 24 24"><path fill="#f59e0b" d="M12 2 2 22h20z"/></svg>'); const e = new Event('paste', { bubbles: true, cancelable: true }); Object.defineProperty(e, 'clipboardData', { value: d }); document.querySelector('.paste-box').dispatchEvent(e); });
	await page.waitForFunction(() => zlStudio.images.editor.root, null, { timeout: 20000 }); await st(() => zlStudio.images.editor.close(true));
	/* SVG, Lottie, video: dropped files are files, and are still there after a reload */
	const files = await page.evaluate(async (L) => {
		const s = zlStudio, { addMediaFile } = await import('/editor/js/ui/media.js'), o = []; s.addScreen();
		for (const [n, d] of L) { await addMediaFile(s, new File([Uint8Array.from(atob(d), (c) => c.charCodeAt(0))], n)); await new Promise((r) => setTimeout(r, 400)); const w = s.selected()[0], c = s.canvas.cv, k = c.width / s.model.design.display.w, p = c.getContext('2d').getImageData(Math.round((w.x + w.w * .3) * k), Math.round((w.y + w.h / 2) * k), 1, 1).data; o.push(w.type + ' ' + (p[0] + p[1] + p[2] > 150)); s.deleteSelected(); }
		await new Promise((r) => setTimeout(r, 700)); return o;
	}, [['tick.svg', MEDIA_FILES[0].data], ['box.json', MEDIA_FILES[1].data], ['film.avi', MEDIA_FILES[3].data]]);
	assert.deepEqual(files, ['svg true', 'lottie true', 'video true']);
	await page.reload(); await page.waitForFunction(() => window.zlStudio?.model?.design && window.zlStudio.images); assert.equal(await st(() => zlStudio.model.design.assets.media.length), 3, 'media after a reload');
	/* the code window: complete, check, save in the design, extensions in their closed box */
	await st(() => zlStudio.openCode()); await page.waitForSelector('.ide .cm-content'); await wait(500); rows.code = await places(page); await shot('9-code');
	await st(() => { const v = zlStudio.code.view, s = v.state.doc.toString(); v.focus(); v.dispatch({ selection: { anchor: s.indexOf('/* runs once') } }); });
	await page.keyboard.type('zl_ui_set_val', { delay: 30 }); await page.waitForSelector('.cm-tooltip-autocomplete li[aria-selected]'); await wait(200); await page.keyboard.press('Enter'); await wait(200); await page.keyboard.press('Escape'); await wait(900);
	assert.match(await st(() => zlStudio.model.root.code.files['ui_user.c']), /zl_ui_set_value\(o, v, anim\)\/\*/); assert.ok(await st(() => zlStudio.code.problems.some((p) => p.fix === ';')), 'a ; is missing');
	const ext = (files) => st(async (f) => { await zlStudio.code.addOwn(f); }, files), P = (id, more) => JSON.stringify({ name: id, version: '1.0.0', main: 'extension.js', ...more });
	await ext({ 'package.json': P('asks', { permissions: ['design.read'], contributes: { commands: [{ command: 'asks.go', title: 'Go' }] } }), 'extension.js': `studio.commands.register('asks.go', async () => { const d = await studio.design.run('getDesign'); let no = ''; try { await studio.design.run('undo'); } catch (e) { no = 'refused'; } let db = 'open'; try { indexedDB.open('zls-ide').onerror = () => {}; } catch (e) { db = 'closed'; } return [typeof document, d.format, no, db]; });` });
	assert.deepEqual(await st(() => zlStudio.code.command('asks.go')), ['undefined', 'zerolag-ui-studio', 'refused', 'closed']);
	await ext({ 'package.json': P('loops'), 'extension.js': `studio.languages.hover('*', () => { for (;;); });` }); await st(async () => { for (let i = 0; i < 3; i++) await zlStudio.code.askAll('hover', 'c', 300, {}); }); assert.deepEqual(await st(() => [...zlStudio.code.hosts.keys()]), ['asks']);
	const lang = await st(async () => { const m = await import('/editor/js/core/ext.js'); await zlStudio.code.addOwn(m.newExtension('language', 'lang')); await zlStudio.code.write('note.txt', 'set 5\n'); await zlStudio.code.openFile('note.txt'); await new Promise((r) => setTimeout(r, 300)); return document.querySelectorAll('.cm-content span[style*="color"]').length; }); assert.ok(lang >= 2, 'colours of a grammar');
	await st(async () => { const m = await import('/editor/js/core/ext.js'); await zlStudio.code.addOwn(m.newExtension('panel', 'pan')); await zlStudio.code.command('pan.open'); }); await wait(500); await page.frameLocator('.ide-frame').locator('#b').click(); await wait(400); assert.match(await page.frameLocator('.ide-frame').locator('#p').textContent(), /\d+ widgets/);
	await st(() => zlStudio.code.side('ext')); await wait(300); await shot('10-extensions'); await st(() => zlStudio.code.close()); assert.equal(await page.locator('.ide').count(), 0);
	return rows;
}

const all = {};
for (const name of want) {
	const b = await engines[name].launch(), errors = []; all[name] = {};
	for (const [kind, o] of [['laptop', { viewport: { width: 1366, height: 800 } }], ['phone', { viewport: { width: 390, height: 780 }, hasTouch: true, deviceScaleFactor: 2 }]]) {
		const page = await (await b.newContext(o)).newPage(); page.setDefaultTimeout(15000);
		page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
		await page.goto(URL_); await page.waitForFunction(() => window.zlStudio?.model?.design && window.zlStudio.images, null, { timeout: 60000 }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(1500);
		if (kind === 'laptop') all[name].pixels = await pixels(page);
		try { all[name][kind] = await work(name, page, (n) => page.screenshot({ path: join(shots, `${name}-${kind}-${n}.png`) }), kind === 'phone'); } catch (e) { await page.screenshot({ path: join(shots, `${name}-${kind}-failed.png`) }); throw new Error(`${name}, ${kind}: ${e.message}\n${errors.join('\n')}`); }
		await page.context().close();
	}
	const failed = Object.entries(all[name].pixels).filter(([, v]) => /^ERROR/.test(v)); assert.deepEqual(failed, [], name);
	assert.deepEqual(errors, [], name + ': errors in the console'); await b.close();
	console.log(`ok ${name}: ${Object.keys(all[name].pixels).length} picture routes, laptop and phone`);
}
srv.close();
const [first, ...rest] = want; let bad = 0;
for (const n of rest) {
	for (const [k, v] of Object.entries(all[first].pixels)) if (all[n].pixels[k] !== v) { bad++; console.log(`DIFFERENT pixels, ${k}: ${first} ${v} / ${n} ${all[n].pixels[k]}`); }
	for (const kind of ['laptop', 'phone']) for (const [k, l] of Object.entries(all[first][kind])) {
		const m = all[n][kind][k]; if (l.length !== m.length) { bad++; console.log(`DIFFERENT controls, ${kind} ${k}: ${l.length} / ${m.length} (${n})`); continue; }
		let far = [0, '']; l.forEach((x, i) => { const d = Math.max(...[1, 2, 3, 4].map((j) => Math.abs(x[j] - m[i][j]))); if (d > far[0]) far = [d, `${x.join(' ')} / ${m[i].join(' ')}`]; }); if (far[0] > 3) { bad++; console.log(`DIFFERENT place, ${kind} ${k}, ${n}: ${far[0]} px, ${far[1]}`); }
	}
}
if (bad) process.exit(1);
if (rest.length) console.log(`ok ${want.join(', ')}: the same pixels, the same controls in the same places (within 3 pixels)`);
