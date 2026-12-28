// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// Writes example projects for every export target into a folder, for CI to
// build with the real toolchains (.github/workflows/export.yml).
//   node tools/export-examples.mjs out
// Folders: out/<target>-<design>/ (and out/list.json: what was written)
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHeadless } from '../editor/js/api/headless.js';
import { generate } from '../editor/js/gen/generate.js';
import { examples } from '../tests/export/examples.mjs';

const out = process.argv[2] || 'build/exports';
rmSync(out, { recursive: true, force: true });
const studio = await createHeadless();
const ex = Object.fromEntries(examples(studio.reg).map((e) => [e.name, e.design]));
/* the same 76-widget design on the ESP32-S3 board and on the Discovery board */
const onBoard = (d, board) => { const b = studio.reg.boards.get(board); return { ...JSON.parse(JSON.stringify(d)), board, display: { w: b.w, h: b.h, color: b.color, dpi: null } }; };
const jobs = [
	['plain-c', 'motor', ex['full-motor']], ['plain-c', 'lite', ex['lite-panel']], ['plain-c', 'hex', ex['full-hex-watch']],
	['arduino', 'motor', ex['full-motor']], ['arduino', 'all', onBoard(ex['full-dark'], 'esp32s3-st7796-320x480')],
	['arduino-lite', 'uno', ex['lite-panel']], ['arduino-lite', 'nano', onBoard(ex['lite-tricky'], 'nano-ssd1306-128x32')],
	['arduino-lite', 'mega', onBoard(ex['lite-oled_white'], 'mega-sh1106-128x64')], ['arduino-lite', 'mega-tricky', ex['lite-tricky']],
	['esp-idf', 'esp32', ex['full-motor']], ['arduino', 'round', ex['full-round-watch']], ['esp-idf', 'ai-fan', ex['full-ai-fan']], ['esp-idf', 'esp32s3', onBoard(ex['full-dark'], 'esp32s3-st7796-320x480')],
	['stm32', 'motor', onBoard(ex['full-motor'], 'stm32f429-disco-240x320')], ['stm32', 'all', onBoard(ex['full-dark'], 'stm32f429-disco-240x320')],
	['arduino', 'hindi', ex['full-hindi']], ['esp-idf', 'own', onBoard(ex['full-own'], 'esp32-ili9341-240x320')], ['stm32', 'languages', onBoard(ex['full-languages2'], 'stm32f429-disco-240x320')],
	['linux-fb', 'motor', ex['full-motor']],
	...['arduino', 'esp-idf', 'linux-fb'].map((t) => [t, 'live', ex['full-live-tabs']]), ['stm32', 'live', onBoard(ex['full-live-tabs'], 'stm32f429-disco-240x320')], ['esp-idf', 'nested', ex.nested],
	...['plain-c', 'arduino', 'esp-idf', 'linux-fb'].map((t) => [t, 'two', ex['full-two-displays']]), ['stm32', 'two', onBoard(ex['full-two-displays'], 'stm32f429-disco-240x320')], ['linux-fb', 'xrgb', ex['full-xrgb']],
];
const list = [];
for (const [target, name, design] of jobs) {
	const r = generate(design, studio.reg, target);
	const dir = join(out, `${target}-${name}`);
	for (const [p, t] of Object.entries(r.files)) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), t); }
	list.push({ target, name, dir, board: design.board, estimate: r.ir.estimate, sketch: r.main });
}
writeFileSync(join(out, 'list.json'), JSON.stringify(list, null, 1));
console.log(`wrote ${list.length} projects into ${out}`);
