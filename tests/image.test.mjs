// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// Tests the image editor's engine (editor/js/image/): changes, pixel formats,
// file readers and writers, C code, and pictures inside a design.
// Run: node tests/image.test.mjs
import assert from 'node:assert/strict';
import * as O from '../editor/js/image/ops.js';
import { readFileSync } from 'node:fs';
import * as F from '../editor/js/image/formats.js';
import { openBytes, openPdf, drawSvg, pictureFile } from '../editor/js/image/open.js';
import { drawText } from '../editor/js/image/codecs.js';
import { Stroke } from '../editor/js/image/brush.js';
import { packImage, imageFrames, imageData, imageBytes, liteImage, imageProblems } from '../editor/js/image/store.js';
import { iconPictures } from '../editor/js/image/design.js';
import { createDesign, migrate, validate, VERSION } from '../editor/js/core/model.js';
import { unb64 } from '../editor/js/core/text.js';

/* a JPG that says "turn me 90 degrees" (EXIF 6), red left and blue right; and a palette PNG */
const JPG = '/9j/4AAQSkZJRgABAQAAAQABAAD/4QAiRXhpZgAATU0AKgAAAAgAAQESAAMAAAABAAYAAAAAAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAIABADAREAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDn68Y/STCr9iPyo//Z';
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAIAQMAAADKuO3UAAAABlBMVEX/AAAAAP9sof2OAAAAD0lEQVR4XmNg+M/EwICJABaqAQ5LbsIhAAAAAElFTkSuQmCC';
let done = 0;
const test = async (name, fn) => { await fn(); done++; console.log('ok ' + name); };
const px = (m, x, y) => [...m.d.subarray((y * m.w + x) * 4, (y * m.w + x) * 4 + 4)];
const same = (a, b, msg) => { assert.equal(a.w, b.w, msg); assert.equal(a.h, b.h, msg); assert.deepEqual([...a.d], [...b.d], msg); };
const photo = (w = 23, h = 17) => O.mapPixels(O.image(w, h), (r, g, b, a, x, y) => [x * 11, y * 15, (x * y * 7) & 255, 255]);
const shape = () => O.mapPixels(O.image(16, 16), (r, g, b, a, x, y) => [200, 40, 90, (x - 8) ** 2 + (y - 8) ** 2 < 36 ? 255 : 0]);

await test('flip and quarter turns: twice / four times is the same picture', () => {
	const m = photo();
	same(O.flipH(O.flipH(m)), m); same(O.flipV(O.flipV(m)), m); same(O.turn(O.turn(m, 1), 3), m); same(O.rotate(O.rotate(m, 180), 180), m);
	assert.deepEqual(px(O.turn(m, 1), m.h - 1, 0), px(m, 0, 0), 'clockwise: the left top corner goes to the right top');
	assert.deepEqual(px(O.flipH(m), 0, 3), px(m, m.w - 1, 3));
});
await test('any angle: grows so nothing is cut, corners are see-through or filled', () => {
	const m = O.background(O.image(40, 20), '#ff0000'), r = O.rotate(m, 30);
	assert.ok(r.w === 45 && r.h === 38, r.w + 'x' + r.h); assert.equal(px(r, 0, 0)[3], 0); assert.deepEqual(px(r, 22, 19), [255, 0, 0, 255]);
	assert.deepEqual(px(O.rotate(m, 30, { bg: '#0000ff' }), 0, 0), [0, 0, 255, 255]);
	const k = O.rotate(m, 30, { grow: false }); assert.ok(k.w === 40 && k.h === 20);
});
await test('crop, resize (4 ways), fit, fill, trim, border', () => {
	const m = photo();
	assert.deepEqual(px(O.crop(m, 5, 4, 6, 6), 0, 0), px(m, 5, 4));
	for (const how of ['smooth', 'sharp', 'soft', 'pixel']) { const r = O.resize(m, 46, 9, how); assert.ok(r.w === 46 && r.h === 9, how); const flat = O.resize(O.background(O.image(9, 9), '#336699'), 31, 5, how); assert.deepEqual(px(flat, 30, 4), [0x33, 0x66, 0x99, 255], how + ' keeps a flat colour'); }
	same(O.resize(O.resize(m, 46, 34, 'pixel'), 23, 17, 'pixel'), m);
	const fit = O.resizeTo(m, 40, 40, 'fit'); assert.equal(px(fit, 20, 0)[3], 0); const fill = O.resizeTo(m, 40, 40, 'fill'); assert.equal(px(fill, 20, 0)[3], 255);
	const t = O.trim(shape()); assert.ok(t.w === 11 && t.h === 11, t.w + 'x' + t.h);
	assert.equal(O.border(m, 3).w, 29);
});
await test('every effect and colour change keeps its promise', () => {
	const m = photo(40, 30);
	for (const e of O.EFFECTS) { const r = O.effect(m, e.id); assert.ok(r.w >= m.w && r.d.length === r.w * r.h * 4, e.id); }
	assert.deepEqual(px(O.effect(m, 'negative'), 3, 3), [255 - px(m, 3, 3)[0], 255 - px(m, 3, 3)[1], 255 - px(m, 3, 3)[2], 255]);
	same(O.effect(O.effect(m, 'negative'), 'negative'), m); same(O.adjust(m, {}), m);
	const two = O.mapPixels(O.image(40, 40), (r, g, b, a, x) => (x < 20 ? [0, 0, 0, 255] : [255, 255, 255, 255])), e = O.edgesOf(two, 50, 1); let on = [];
	for (let x = 0; x < 40; x++) if (e[20 * 40 + x]) on.push(x);
	assert.ok(on.length >= 1 && on.length <= 2 && on.every((x) => x >= 18 && x <= 21), 'the edge is found where it is: ' + on);
	const cut = O.effect(O.paste(O.background(O.image(20, 20), '#ffffff'), O.background(O.image(6, 6), '#ff0000'), 7, 7), 'nobg');
	assert.equal(px(cut, 0, 0)[3], 0); assert.deepEqual(px(cut, 9, 9), [255, 0, 0, 255]);
	assert.throws(() => O.effect(m, 'nope'), /No effect/);
});
await test('pixel formats: size, and the bytes read back give the picture on the screen', () => {
	for (const m of [photo(), shape()]) for (const f of F.PIXELS) for (const dither of Object.keys(F.DITHER)) {
		const r = F.toPixels(m, f.id, { dither });
		assert.equal(r.data.length, f.rle ? F.realSize(m, f.id, { dither }) : F.byteSize(f, m.w, m.h), f.id);
		if (!f.mask) same(F.fromPixels(r.data, f.id, m.w, m.h), r.view, f.id + ' ' + dither);
	}
	const p = F.toPixels(O.background(O.image(1, 1), '#ff8000'), 'rgb565').data; assert.deepEqual([...p], [0x00, 0xfc], 'RGB565, low byte first');
	assert.deepEqual([...F.toPixels(O.background(O.image(1, 1), '#ff8000'), 'rgb565', { swap: true }).data], [0xfc, 0x00]);
	const one = O.mapPixels(O.image(8, 8), (r, g, b, a, x, y) => (x === 0 && y === 2 ? [255, 255, 255, 255] : [0, 0, 0, 255]));
	assert.equal(F.toPixels(one, 'mono').data[2], 0x80); assert.equal(F.toPixels(one, 'mono_lsb').data[2], 0x01); assert.equal(F.toPixels(one, 'mono_page').data[0], 0x04);
});
await test('files: written and read again', async () => {
	const m = photo(), s = shape(), read = async (u, n) => (await F.decode(u, n)).frames[0].img;
	same(await read(F.encodeQOI(s)), F.readQOI(F.encodeQOI(s))); same(F.readQOI(F.encodeQOI(m)), m);
	same(await read(F.encodeBMP(m, 24)), m); same(await read(F.encodePNM(m, 'ppm')), m); same(await read(F.encodeTGA(s), 'a.tga'), s);
	for (const b of [1, 4, 8, 16, 32]) { const r = await read(F.encodeBMP(m, b)); assert.ok(r.w === m.w && r.h === m.h, 'BMP ' + b); }
	const few = O.effect(m, 'posterize', { levels: 3 }), g = await F.decode(F.encodeGIF([{ img: few, ms: 120 }, { img: O.flipH(few), ms: 250 }]));
	assert.equal(g.frames.length, 2); assert.deepEqual(g.frames.map((f) => f.ms), [120, 250]); same(g.frames[0].img, few); same(g.frames[1].img, O.flipH(few));
	const x = F.toPixels(m, 'mono').view; same(await read(F.encodeXBM(m, 'x'), 'x.xbm'), x);
	await assert.rejects(() => F.decode(new Uint8Array([0x42, 0x4d, 9, 9])), undefined, 'a broken file is an error, not a crash');
});
await test('JPG (turned by its EXIF note) and PNG without a browser', async () => {
	const j = await F.readJPG(unb64(JPG)); assert.ok(j.w === 8 && j.h === 16); const a = px(j, 4, 2), b = px(j, 4, 13); assert.ok(a[0] > 230 && a[2] < 30 && b[2] > 230 && b[0] < 30, 'red on top, blue below');
	const p = await F.readPNG(unb64(PNG)); assert.deepEqual([p.w, p.h, ...px(p, 2, 2), ...px(p, 12, 2)], [16, 8, 255, 0, 0, 255, 0, 0, 255, 255]);
});
await test('C code for every library is read back with the same pixels', () => {
	const m = photo();
	for (const [lib, L] of Object.entries(F.LIBS)) for (const id of L.takes) {
		if (F.pixelFormat(id).mask) continue;
		for (const swap of id === 'rgb565' ? [false, true] : [false]) {
			const r = F.toPixels(m, id, { swap }), t = F.cHeader({ name: 'my pic', id, w: m.w, h: m.h, lib, swap, frames: [{ ms: 100, data: r.data }] });
			assert.ok(/my_pic/.test(t)); const back = F.readC(t); assert.ok(back, lib + ' ' + id); same(back, r.view, lib + ' ' + id + (swap ? ' swapped' : ''));
		}
	}
});
await test('pictures in a design: packed, checked, for the OLED, as an icon', () => {
	const m = photo(), r = packImage('pic', 'Pic', 'i4', [{ img: m, ms: 80 }, { img: O.flipV(m), ms: 90 }]);
	assert.equal(imageFrames(r).length, 2); assert.equal(imageBytes(r), 2 * (64 + 12 * 17)); assert.equal(imageData(r)[0].length, 64 + 12 * 17); assert.deepEqual(r.ms, [80, 90]);
	const d = createDesign({ name: 'x', board: 'custom', toolkit: 'zerolag-ui', screen: { w: 100, h: 100, color: 'rgb565' }, theme: 'dark' });
	d.assets.images = [r]; assert.deepEqual(imageProblems(d), []); assert.deepEqual(validate(d), []);
	d.assets.images = [{ ...r, w: 99 }]; assert.match(imageProblems(d)[0], /damaged/); d.assets.images = [r, r]; assert.match(imageProblems(d)[0], /not usable/);
	d.assets.images = [packImage('o', 'o', 'mono_page', [{ img: m, ms: 0 }])]; assert.match(liteImage('o', d), /^#1711[0-9a-f]{138}$/); assert.equal(liteImage('none', d), '');
	assert.ok(Object.keys(iconPictures(shape())).length >= 4); assert.throws(() => iconPictures(O.image(8, 8)), /empty/);
	const old = createDesign({ name: 'x', board: 'custom', toolkit: 'zerolag-ui', screen: { w: 9, h: 9, color: 'rgb565' }, theme: 'dark' }); old.version = 4; delete old.assets.images;
	const n = migrate(old); assert.equal(n.version, VERSION); assert.deepEqual(n.assets.images, []);
});

await test('phone photos (HEIC, AVIF, WebP), PDF, ICO, SVG and text without a browser', async () => {
	const file = (n) => new Uint8Array(readFileSync(new URL('files/' + n, import.meta.url))), diff = (a, b) => { assert.deepEqual([a.w, a.h], [b.w, b.h]); let s = 0; a.d.forEach((v, i) => { s += Math.abs(v - b.d[i]); }); return s / a.d.length; };
	const ref = (await openBytes(file('photo.heic'), 'a.heic')).frames[0].img;
	for (const n of ['photo.avif', 'photo.webp']) assert.ok(diff((await openBytes(file(n), n)).frames[0].img, ref) < 6, n);
	const mv = await openBytes(file('moving.webp'), 'm.webp'); assert.deepEqual(mv.frames.map((f) => f.ms), [80, 90, 100]);
	assert.ok((await openBytes(file('icon.ico'), 'i.ico')).frames[0].img.w >= 16);
	const pdf = await openPdf(file('pages.pdf')); assert.ok(pdf.pages >= 2); assert.equal((await pdf.page(2, 300)).w >= 100, true); pdf.close();
	const svg = await drawSvg('<svg viewBox="0 0 10 10"><rect width="5" height="10" fill="tomato"/></svg>', 20, 20); assert.deepEqual([...svg.d.slice(0, 4)], [255, 99, 71, 255]); assert.equal(svg.d[15 * 4 + 3], 0);
	for (const k of ['jpg', 'webp', 'png']) { const u = new Uint8Array(await (await pictureFile(ref, k, 90)).arrayBuffer()), d = diff((await openBytes(u, 'x.' + k)).frames[0].img, ref); assert.ok(k === 'png' ? d === 0 : d < 4, `${k} ${d}`); }
	assert.ok((await drawText('नमस्ते دنیا Hello', { size: 30, colour: '#ff0000' })).w > 100); await assert.rejects(async () => drawText('漢字', { size: 20, colour: '#000000' }));
});
await test('packed formats: the same pixels, smaller for drawings', () => {
	const m = O.image(70, 20); for (let i = 0; i < 1400; i++) m.d.set(i % 70 < 40 ? [200, 30, 30, 255] : [(i * 37) & 255, i & 255, 9, i % 3 ? 255 : 120], i * 4);
	for (const [k, plain] of [['rle565', 'rgb565'], ['rle_i8', 'i8'], ['rle8888', 'argb8888']]) { const a = F.toPixels(m, k), b = F.toPixels(m, plain); assert.deepEqual(F.fromPixels(a.data, k, 70, 20).d, F.fromPixels(b.data, plain, 70, 20).d, k); assert.deepEqual(a.view.d, b.view.d); assert.ok(a.data.length < b.data.length, k); }
});
await test('pen, eraser and shapes: the same pixels everywhere', () => {
	const red = { r: 255, g: 0, b: 0, a: 1 }, on = (s) => { let n = 0; for (let i = 3; i < s.out.d.length; i += 4) n += s.out.d[i] > 127; return n; };
	let s = new Stroke(O.image(16, 16), { size: 1 }, red); s.line([2.5, 3.5], [9.5, 3.5]); assert.equal(on(s), 8); assert.deepEqual([...s.out.d.slice((3 * 16 + 2) * 4, (3 * 16 + 2) * 4 + 4)], [255, 0, 0, 255]);
	s = new Stroke(O.image(16, 16), { size: 2 }, red); s.shape('rect', [2, 2], [12, 10]); assert.equal(on(s), 10 * 8 - 6 * 4); s = new Stroke(O.image(16, 16), { size: 2, solid: true }, red); s.shape('rect', [12, 10], [2, 2]); assert.equal(on(s), 80);
	s = new Stroke(O.image(40, 40), { size: 1, solid: true, smooth: true }, red); s.shape('oval', [4, 4], [36, 36]); assert.ok(Math.abs(on(s) - Math.PI * 256) < 12, String(on(s)));
	const full = O.image(8, 8); full.d.fill(255); s = new Stroke(full, { size: 4 }, null); s.line([4, 4], [4, 4]); assert.equal(on(s), 48);
	/* half see-through colour, painted twice in one stroke: not darker */
	s = new Stroke(O.image(8, 8), { size: 3 }, { ...red, a: 0.5 }); s.line([4.5, 4.5], [4.5, 4.5]); s.line([4.5, 4.5], [4.5, 4.5]); assert.equal(s.out.d[(4 * 8 + 4) * 4 + 3], 128);
});
console.log(`${done} image tests passed`);
