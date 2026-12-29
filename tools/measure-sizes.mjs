// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// Measures what each widget costs, with the real compilers, and writes
// editor/js/gen/sizes.js (read by editor/js/gen/estimate.js):
//   full edition: arm-none-eabi-gcc, Cortex-M4F (STM32F4 flags, -Os, gc-sections)
//                 + zerolag-ui's own pool use (zl_ui_mem_get) on the PC
//   lite edition: avr-gcc, ATmega328P (Arduino Uno flags, -Os, gc-sections)
// For each widget type: an export with 0, 1 and 2 of that widget is built and
// linked; type cost = size(1) - size(0) - each, each = size(2) - size(1).
// Run: node tools/measure-sizes.mjs   (needs arm-none-eabi-gcc, avr-gcc, cc)
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHeadless } from '../editor/js/api/headless.js';
import { generate } from '../editor/js/gen/generate.js';

const root = new URL('..', import.meta.url).pathname;
const ZL = join(root, 'third_party/zerolag-ui');
const tmp = join(tmpdir(), 'zls-measure');
mkdirSync(tmp, { recursive: true });
const studio = await createHeadless();
const ls = (d, re) => execFileSync('sh', ['-c', `ls ${d}`]).toString().trim().split('\n').filter((f) => re.test(f)).map((f) => join(d, f));
const run = (c, a) => execFileSync(c, a, { stdio: ['ignore', 'pipe', 'pipe'] }).toString();

const ARCH = {
	full: { cc: 'arm-none-eabi-gcc', size: 'arm-none-eabi-size', name: 'Cortex-M4F (STM32F4), arm-none-eabi-gcc -Os',
		flags: ['-mcpu=cortex-m4', '-mthumb', '-mfpu=fpv4-sp-d16', '-mfloat-abi=hard', '-Os', '-ffunction-sections', '-fdata-sections', '-std=c99', '-w'],
		link: ['-Wl,--gc-sections', '--specs=nano.specs', '--specs=nosys.specs', '-lm'],
		src: [...ls(join(ZL, 'src'), /^zl_ui_(core|draw|mem|shape|text|theme|thai|thai_words|unidata|webp|pic|ttf|time)\.c$|^w_.*\.c$/), ...ls(join(ZL, 'src/fonts'), /\.c$/)], inc: ['-I' + join(ZL, 'src')],
		main: '#include "ui_gen.h"\nstatic uint8_t pool[4096]; static uint16_t ln[240 * 8]; static zl_ui_display d;\nstatic void fl(zl_ui_display *x, const zl_ui_area *a, const void *p) { (void)x; (void)a; (void)p; }\nint main(void) { d.w = UI_SCREEN_W; d.h = UI_SCREEN_H; d.buf = ln; d.buf_px = 240 * 8; d.flush = fl; zl_ui_init(&d, pool, sizeof pool); ui_init(); for (;;) zl_ui_tick(0); }\n' },
	lite: { cc: 'avr-gcc', size: 'avr-size', name: 'ATmega328P (Arduino Uno), avr-gcc -Os',
		flags: ['-mmcu=atmega328p', '-Os', '-ffunction-sections', '-fdata-sections', '-std=gnu99', '-w', '-DF_CPU=16000000UL'],
		/* all widgets together are bigger than an Uno: let the linker make the size anyway */
		link: ['-Wl,--gc-sections', '-Wl,--defsym=__TEXT_REGION_LENGTH__=128K'],
		src: ls(join(ZL, 'lite/src'), /\.c$/), inc: ['-I' + join(ZL, 'lite/src')],
		main: '#include "ui_gen.h"\nstatic void snd(zll_display *d, uint8_t p, uint8_t a, uint8_t b, const uint8_t *x) { (void)d; (void)p; (void)a; (void)b; (void)x; }\nint main(void) { static zll_display d; d.w = UI_SCREEN_W; d.h = UI_SCREEN_H; d.send = snd; zll_init(&d); ui_init(); for (;;) zll_tick(0); }\n' },
};

function libObjs(ed) {
	const A = ARCH[ed];
	return A.src.map((s, i) => { const o = join(tmp, `${ed}-lib-${i}.o`); run(A.cc, [...A.flags, ...A.inc, '-c', s, '-o', o]); return o; });
}
const objs = { full: libObjs('full'), lite: libObjs('lite') };

function design(ed, widgets) {
	const full = ed === 'full';
	return { format: 'zerolag-ui-studio', version: 4, meta: { name: 'measure' }, toolkit: full ? 'zerolag-ui' : 'zerolag-ui-lite',
		board: full ? 'esp32-ili9341-240x320' : 'uno-ssd1306-128x64', display: full ? { w: 240, h: 320, color: 'rgb565' } : { w: 128, h: 64, color: 'mono' },
		theme: full ? 'dark' : 'oled_white', grid: {}, variables: [], screens: [{ id: 'main', name: 'Main', widgets }] };
}

let k = 0;
function size(ed, widgets) { return sizeOf(ed, design(ed, widgets)); }
function sizeOf(ed, des) {
	const A = ARCH[ed], d = join(tmp, `${ed}-${k++}`);
	mkdirSync(d, { recursive: true });
	const f = generate(des, studio.reg).files;
	for (const n of ['ui_gen.c', 'ui_gen.h']) writeFileSync(join(d, n), f[n]);
	writeFileSync(join(d, 'main.c'), A.main);
	const elf = join(d, 'a.elf');
	run(A.cc, [...A.flags, ...A.inc, '-I' + d, join(d, 'main.c'), join(d, 'ui_gen.c'), ...objs[ed], ...A.link, '-o', elf]);
	const [text, data, bss] = run(A.size, [elf]).split('\n')[1].trim().split(/\s+/).map(Number);
	return { flash: text + data, ram: data + bss };
}

/* zerolag-ui's pool use on the PC (native build, the test harness) */
const ZLsrc = [...ARCH.full.src, join(ZL, 'ports/sim/zl_ui_sim.c')];
const nativeLib = join(tmp, 'native.a');
{
	const os = ZLsrc.map((s, i) => { const o = join(tmp, `n-${i}.o`); run('cc', ['-std=c99', '-O1', '-w', '-I' + join(ZL, 'src'), '-I' + join(ZL, 'ports/sim'), '-c', s, '-o', o]); return o; });
	run('ar', ['rcs', nativeLib, ...os]);
}
function poolUse(widgets) {
	const d = join(tmp, `pool-${k++}`);
	mkdirSync(d, { recursive: true });
	const f = generate(design('full', widgets), studio.reg).files;
	for (const n of ['ui_gen.c', 'ui_gen.h']) writeFileSync(join(d, n), f[n]);
	run('cc', ['-std=c99', '-O1', '-w', '-I' + join(ZL, 'src'), '-I' + join(ZL, 'ports/sim'), '-I' + d, join(d, 'ui_gen.c'), join(root, 'tests/export/harness_full.c'), nativeLib, '-lm', '-o', join(d, 'h')]);
	return Number(/pool_max_used (\d+)/.exec(run(join(d, 'h'), [join(d, 'shot')]))[1]);
}

/* --check: do not measure; build example designs for real and compare with the estimate */
if (process.argv.includes('--check')) {
	const { examples } = await import('../tests/export/examples.mjs');
	const rows = [];
	let worst = 0;
	for (const ex of examples(studio.reg)) {
		if (!['full-dark', 'full-xrgb', 'full-tricky', 'full-motor', 'full-hindi', 'full-languages', 'full-languages2', 'full-own', 'lite-oled_white', 'lite-128x32', 'lite-tricky'].includes(ex.name)) continue;
		const ed = ex.design.toolkit === 'zerolag-ui' ? 'full' : 'lite';
		const g = generate(ex.design, studio.reg);
		const real = sizeOf(ed, ex.design), est = g.ir.estimate;
		/* compare like with like: the measuring program's buffers are the same in both */
		const px = ex.design.display.color === 'xrgb8888' ? 4 : 2;
		const estRam = ed === 'full' ? est.ram - est.pool + 4096 - ex.design.display.w * 16 * px + 240 * 8 * 2 : est.ram;
		const df = (est.flash - real.flash) / real.flash, dr = (estRam - real.ram) / Math.max(real.ram, 1);
		worst = Math.max(worst, Math.abs(df));
		rows.push(`| ${ex.name} | ${real.flash} | ${est.flash} | ${(df * 100).toFixed(1)}% | ${real.ram} | ${estRam} | ${(dr * 100).toFixed(1)}% |`);
	}
	console.log('| design | real flash | estimate | diff | real RAM | estimate | diff |\n|---|---|---|---|---|---|---|\n' + rows.join('\n'));
	if (worst > 0.1) { console.error('flash estimate is off by more than 10%'); process.exit(1); }
	console.log('ok estimate within ' + (worst * 100).toFixed(1) + '% of real builds');
	process.exit(0);
}

const out = { measured: new Date().toISOString().slice(0, 10), zerolagUi: readFileSync(join(root, '.git/modules/third_party/zerolag-ui/HEAD'), 'utf8').trim().slice(0, 7) };
/* fonts and the text shaper: each file alone (text + data) */
{
	const A = ARCH.full, one = (files) => files.reduce((a, f) => {
		const o = join(tmp, 'font.o');
		run(A.cc, [...A.flags, ...A.inc, '-c', join(ZL, 'src', f), '-o', o]);
		const [t, d] = run(A.size, [o]).split('\n')[1].trim().split(/\s+/).map(Number);
		return a + t + d;
	}, 0);
	const F = { shaper: one(['zl_ui_shape.c', 'zl_ui_unidata.c']), thai_words: one(['zl_ui_thai.c', 'zl_ui_thai_words.c']) };
	for (const f of execFileSync('ls', [join(ZL, 'src/fonts')]).toString().split('\n')) {
		const m = /^(?:script_)?((?:icons_)?[a-z0-9_]+)\.c$/.exec(f);
		if (m && !f.includes('demo') && !f.startsWith('font_')) F[m[1]] = one(['fonts/' + f]);
	}
	/* the shaper's own working memory (.bss), used only when a language needs it */
	run(A.cc, [...A.flags, ...A.inc, '-c', join(ZL, 'src/zl_ui_shape.c'), '-o', join(tmp, 'shape.o')]);
	F.shaper_ram = Number(run(A.size, [join(tmp, 'shape.o')]).split('\n')[1].trim().split(/\s+/)[2]);
	out.fonts = F;
}
for (const ed of ['full', 'lite']) {
	const tk = studio.reg.toolkits.get(ed === 'full' ? 'zerolag-ui' : 'zerolag-ui-lite');
	const b = size(ed, []);
	const R = { arch: ARCH[ed].name, measured: out.measured, base: b, harnessRam: ed === 'full' ? 4096 + 240 * 8 * 2 : 0, type: {}, each: {}, unknownType: { flash: 0 }, unknownEach: { flash: 0, ram: 0 } };
	let pb = 0;
	if (ed === 'full') { R.pool = {}; pb = poolUse([]); R.poolBase = pb; }
	/* Code that many widgets share (text drawing, fonts, input) would be counted
	 * again and again if each type were measured alone. So: unique cost of a
	 * type = size(all types) - size(all types but this one); shared = what is
	 * left of size(all) - base. Each extra widget = size(2) - size(1). */
	const W = (d, i) => ({ id: `${d.type}_${i}`, type: d.type, x: 0, y: 0, w: d.w, h: d.h,
		/* without icons: their fonts are measured apart (out.fonts) */
		props: ed !== 'full' ? {} : Object.fromEntries((d.props || []).filter((p) => p.kind === 'icon' || /:[a-z_]+:/.test(p.default)).map((p) => [p.key, p.kind === 'icon' ? '' : p.default.replace(/:[a-z_]+:/g, 'x')])) });
	const allSize = size(ed, tk.widgets.map((d) => W(d, 1)));
	let sumF = 0, sumR = 0;
	for (const d of tk.widgets) {
		const s1 = size(ed, [W(d, 1)]), s2 = size(ed, [W(d, 1), W(d, 2)]);
		const without = size(ed, tk.widgets.filter((x) => x !== d).map((x) => W(x, 1)));
		const each = { flash: Math.max(0, s2.flash - s1.flash), ram: Math.max(0, s2.ram - s1.ram) };
		const uniq = { flash: Math.max(0, allSize.flash - without.flash - each.flash), ram: Math.max(0, allSize.ram - without.ram - each.ram) };
		R.each[d.type] = each;
		R.type[d.type] = { ...uniq, alone: Math.max(0, s1.flash - b.flash - each.flash) };
		sumF += uniq.flash + each.flash; sumR += uniq.ram + each.ram;
		if (ed === 'full') R.pool[d.type] = Math.max(0, poolUse([W(d, 1)]) - pb);
		process.stdout.write('.');
	}
	/* the icon widget names zl_ui_icons_24, which the estimate adds with the icons */
	if (ed === 'full') for (const k of ['flash', 'alone']) R.type.icon[k] = Math.max(0, R.type.icon[k] - out.fonts.icons_24);
	R.shared = { flash: Math.max(0, allSize.flash - b.flash - sumF), ram: Math.max(0, allSize.ram - b.ram - sumR) };
	R.all = allSize;
	const m = (o) => Math.round(Object.values(o).reduce((a, v) => a + (v.flash ?? v), 0) / Object.keys(o).length);
	R.unknownType.flash = m(R.type); R.unknownEach.flash = m(R.each);
	if (ed === 'full') R.poolUnknown = Math.round(Object.values(R.pool).reduce((a, v) => a + v, 0) / Object.keys(R.pool).length);
	out[ed] = R;
	console.log(`\n${ed}: base ${b.flash} B flash, ${b.ram} B RAM (${ARCH[ed].name})`);
}
writeFileSync(join(root, 'editor/js/gen/sizes.js'), `/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* MEASURED by tools/measure-sizes.mjs on ${out.measured} with zerolag-ui ${out.zerolagUi}. Do not edit by hand. */
export default ${JSON.stringify(out, null, 1)};
`);
console.log('wrote editor/js/gen/sizes.js');
