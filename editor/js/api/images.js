/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The Command API's picture commands. The work is done by the same code as
 * the image editor (editor/js/image/), in a browser tab and in Node.js. */

import { lookImages } from '../core/look.js';
import { parseColor, toHex, COLOR_HELP } from '../core/color.js';
import * as O from '../image/ops.js';
import * as F from '../image/formats.js';
import { imageFrames, imageBytes, findImage } from '../image/store.js';
import { putImage, putDrawnIcon, dropImage } from '../image/design.js';
import { openBytes, openPdf } from '../image/open.js';
import { encodeJPG, encodeWebP, drawText } from '../image/codecs.js';
import { newDoc, runSteps, flatten, TOOLS } from '../paint/core.js';
import { unb64 } from '../core/text.js';
import { encodePNG, toBase64 } from './png.js';

const obj = (props, required = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
const N = (d, minimum, maximum) => ({ type: 'number', description: d, ...(minimum !== undefined ? { minimum } : {}), ...(maximum !== undefined ? { maximum } : {}) });
const zl = F.LIBS.zerolag.takes, FILES = ['png', 'jpg', 'webp', 'gif', 'bmp', 'qoi', 'tga', 'ppm', 'pgm', 'pbm', 'xbm'];

/* one change of a picture: what each "do" takes, and how it is done */
const COLOUR = { type: 'string', description: 'any HTML / CSS colour code or name' };
/* any colour code -> #rrggbb */
const solid = (v, where) => { const c = parseColor(v); if (!c) throw new Error(`${where}: "${v}" is not a colour. ${COLOR_HELP}`); return toHex({ ...c, a: 1 }); };
const STEPS = {
	crop: { text: 'x, y, w, h: keep this part', need: ['x', 'y', 'w', 'h'], run: (m, a) => O.crop(m, a.x, a.y, a.w, a.h) },
	trim: { text: 'cut empty edges; tolerance (12)', need: [], opt: ['tolerance'], run: (m, a) => O.trim(m, a.tolerance ?? 12) },
	resize: { text: 'w and / or h (one alone keeps the shape); mode: stretch, fit (whole picture, empty edges), fill (edges cut); how: smooth, sharp, soft, pixel (icons, pixel art); background', need: [], opt: ['w', 'h', 'mode', 'how', 'background'],
		run(m, a) { if (!a.w && !a.h) throw new Error('resize needs w or h'); const w = a.w || (m.w * a.h) / m.h, h = a.h || (m.h * a.w) / m.w; return O.resizeTo(m, Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), a.mode || 'stretch', a.how || 'smooth', a.background || null); } },
	rotate: { text: 'angle in degrees, clockwise, any number; keepSize: true cuts the corners; background', need: ['angle'], opt: ['keepSize', 'background', 'how'], run: (m, a) => O.rotate(m, a.angle, { grow: !a.keepSize, bg: a.background || null, smooth: a.how !== 'pixel' }) },
	flip: { text: 'way: horizontal (left / right) or vertical (up / down)', need: ['way'], run: (m, a) => (a.way === 'vertical' ? O.flipV(m) : O.flipH(m)) },
	adjust: { text: 'values: ' + O.ADJUST.map((p) => `${p.key} ${p.min}..${p.max}`).join(', '), need: ['values'], run: (m, a) => { const bad = Object.keys(a.values).find((k) => !O.ADJUST.some((p) => p.key === k)); if (bad) throw new Error(`adjust has no "${bad}" (it has: ${O.ADJUST.map((p) => p.key).join(', ')})`); return O.adjust(m, a.values); } },
	effect: { text: 'effect: an id from listImageTools; values: its settings', need: ['effect'], opt: ['values'], run(m, a) { const e = O.EFFECTS.find((x) => x.id === a.effect); if (!e) throw new Error(`no effect "${a.effect}". Effects: ${O.EFFECTS.map((x) => x.id).join(', ')}`); const bad = Object.keys(a.values || {}).find((k) => !e.params.some((p) => p.key === k)); if (bad) throw new Error(`${e.id} has no setting "${bad}" (it has: ${e.params.map((p) => p.key).join(', ') || 'none'})`); return O.effect(m, e.id, Object.fromEntries(Object.entries(a.values || {}).map(([k, v]) => [k, e.params.find((p) => p.key === k).colour ? solid(v, k) : v]))); } },
};
const STEP = obj({ do: { type: 'string', enum: Object.keys(STEPS) }, x: N('crop'), y: N('crop'), w: N('crop, resize', 1, O.MAX_SIDE), h: N('crop, resize', 1, O.MAX_SIDE), mode: { type: 'string', enum: ['stretch', 'fit', 'fill'] }, how: { type: 'string', enum: ['smooth', 'sharp', 'soft', 'pixel'] },
	angle: N('rotate'), keepSize: { type: 'boolean' }, background: COLOUR, way: { type: 'string', enum: ['horizontal', 'vertical'] }, tolerance: N('trim', 0, 255), values: { type: 'object' }, effect: { type: 'string' } }, ['do']);
const STEPS_IN = { type: 'array', items: STEP, description: 'changes, done in this order: ' + Object.entries(STEPS).map(([k, s]) => `${k} (${s.text})`).join('; ') + '. Example: [{"do":"effect","effect":"nobg"},{"do":"resize","w":64},{"do":"rotate","angle":17}]' };
const LOOK = { dither: { type: 'string', enum: Object.keys(F.DITHER), description: 'default none; floyd looks best for photos in few colours' }, level: { type: 'integer', minimum: 0, maximum: 255, description: '1-bit formats: brighter than this is on (128)' }, invert: { type: 'boolean' }, palette: { type: 'string', enum: Object.keys(F.PALETTES), description: 'palette formats; auto = the best colours of this picture' }, background: { ...COLOUR, description: 'colour under see-through parts, for formats without them' } };

const SOURCE = { data: { type: 'string', description: 'the picture file as base64 (JPG, PNG, WebP, GIF, SVG, PDF, HEIC, AVIF, BMP, ICO, TIFF, PSD, TGA, QOI, PBM / PGM / PPM). With the MCP server, addImageFile reads a file for you' }, code: { type: 'string', description: 'or: C code of a picture array (drawBitmap, XBM, RGB565...); its size is read from names like logo_W 64 or from 64x64' }, page: { type: 'integer', minimum: 1, description: 'PDF: which page (1)' }, password: { type: 'string', description: 'PDF with a password' } };

export function imageCommands({ fail, tkOf, screenOf, outside }) {
	const target = (c) => ({ design: c.model.design, run: (x) => c.cmds.run(x) });
	const say = (what, run) => { try { return run(); } catch (e) { return fail(`${what}: ${e.message}.`.replace(/\.\.$/, '.')); } };
	const recOf = (c, id) => findImage(c.model.design, id) || fail(`No picture "${id}" in this design. Pictures: ${(c.model.design.assets?.images || []).map((x) => x.id).join(', ') || 'none'}. Use listImages.`);
	const look = (a) => ({ dither: a.dither, level: a.level, invert: a.invert, palette: a.palette, bg: a.background && say('background', () => solid(a.background, 'The colour')) });
	const brief = (r) => ({ id: r.id, name: r.name, w: r.w, h: r.h, format: r.fmt, frames: r.frames.length, flashBytes: imageBytes(r) });
	const framesOf = (r) => imageFrames(r).map((img, i) => ({ img, ms: r.ms[i] || 100 }));
	async function read(c, a) {
		if (!a.data === !a.code) fail('Give data (a file as base64) or code (C code), one of them.');
		if (a.code) { const m = say('The code', () => F.readC(a.code)); return { frames: [{ img: m || fail('No picture was found in this code. It needs its size, for example "#define logo_W 64" and "#define logo_H 32", or 64x32 in a comment.'), ms: 100 }] }; }
		let u; try { u = unb64(a.data.replace(/^data:[^,]*,/, '').replace(/\s+/g, '')); } catch { fail('data is not base64.'); }
		if (!u.length) fail('data is empty.');
		try {
			const r = await openBytes(u, a.name || 'picture'); if (!r.pdf) return r;
			const doc = await openPdf(r.pdf, a.password);
			try { const n = a.page || 1; if (n > doc.pages) throw new Error(`this PDF has ${doc.pages} page${doc.pages === 1 ? '' : 's'}`); return { frames: [{ img: await doc.page(n), ms: 100 }] }; } finally { doc.close(); }
		} catch (e) { return fail(`The picture was not read: ${e.message}.`); }
	}
	function steps(frames, list = []) {
		list.forEach((s, i) => {
			const S = STEPS[s.do], miss = S.need.find((k) => !(k in s)), known = ['do', ...S.need, ...(S.opt || [])], odd = Object.keys(s).find((k) => !known.includes(k));
			if (miss) fail(`steps[${i}] (${s.do}) needs "${miss}": ${S.text}.`);
			if (odd) fail(`steps[${i}] (${s.do}) has no "${odd}". It takes ${S.text}.`);
			if (s.background) s = { ...s, background: say(`steps[${i}] (${s.do})`, () => solid(s.background, 'background')) };
			frames = say(`steps[${i}] (${s.do})`, () => frames.map((f) => ({ ...f, img: S.run(f.img, s) })));
		});
		return frames;
	}
	/* the board's format, checked */
	function format(c, want, frames) {
		const mono = tkOf(c).mono;
		if (!mono) return want ? (zl.includes(want) ? want : fail(`zerolag-ui can not draw "${want}". Formats for the screen: ${zl.join(', ')}. For other formats use convertImage.`)) : O.hasAlpha(frames[0].img) ? 'argb8888' : 'rgb565';
		if (want && want !== 'mono_page') fail('This board uses zerolag-ui lite: pictures are 1 bit (mono_page). Leave format out.');
		return 'mono_page';
	}
	/* not bigger than the screen, unless asked for */
	function fit(c, frames, off) {
		const D = c.model.design.display, mono = tkOf(c).mono, W = mono ? Math.min(128, D.w) : D.w, H = mono ? Math.min(64, D.h) : D.h, m = frames[0].img, k = Math.min(1, W / m.w, H / m.h);
		if (k === 1) return [frames];
		if (off) return mono ? fail(`zerolag-ui lite takes pictures up to 128 x 64, this one is ${m.w} x ${m.h}. Add a resize step or leave fit out.`) : [frames];
		const w = Math.max(1, Math.round(m.w * k)), h = Math.max(1, Math.round(m.h * k));
		return [frames.map((f) => ({ ...f, img: O.resize(f.img, w, h) })), `made smaller to fit the screen (it was ${m.w} x ${m.h})`];
	}

	return {
		listImages: {
			description: 'Pictures of the design: id (for the "src" setting of an image widget), size, format, frames, flash bytes and which widgets show them.',
			input: obj({}),
			run(c) { const d = c.model.design; return { images: (d.assets?.images || []).map((r) => ({ ...brief(r), usedBy: d.screens.flatMap((s) => s.widgets.filter((w) => (w.type === 'image' && w.props.src === r.id) || lookImages(w.look).includes(r.id)).map((w) => w.id)) })) }; },
		},
		listImageTools: {
			description: 'What the image editor can do: the steps, all effects with their settings (enhance, edges, negative, remove background...), pixel formats, palettes, dithering, C libraries and file types.',
			input: obj({}),
			run: () => ({ steps: Object.fromEntries(Object.entries(STEPS).map(([k, s]) => [k, s.text])), effects: O.EFFECTS.map((e) => ({ id: e.id, name: e.name, group: e.group, values: Object.fromEntries(e.params.map((p) => [p.key, p.options ? p.options : p.min !== undefined ? `${p.min}..${p.max} (${p.default})` : `colour (${p.default})`])) })),
				formats: F.PIXELS.map((p) => ({ id: p.id, name: p.name, bitsPerPixel: p.bits, onScreen: zl.includes(p.id) || p.id === 'mono_page', seeThrough: !!p.alpha, note: p.note })), palettes: Object.keys(F.PALETTES), dither: Object.keys(F.DITHER), libraries: Object.fromEntries(Object.entries(F.LIBS).map(([k, l]) => [k, { name: l.name, formats: l.takes }])), files: FILES }),
		},
		addImage: {
			description: 'Add a picture to the design and (unless place is false) an image widget that shows it, as one undo step. A picture bigger than the screen is made smaller. An animated GIF plays. format: how the board keeps it (default rgb565, argb8888 with see-through parts; i4 / i8 palettes need much less flash). On zerolag-ui lite (Uno) it becomes 1 bit, up to 128 x 64.',
			input: obj({ ...SOURCE, name: { type: 'string', description: 'file name or name; the id is made from it' }, steps: STEPS_IN, format: { type: 'string', enum: [...zl, 'mono_page'] }, ...LOOK, fit: { type: 'boolean', description: 'false: keep it bigger than the screen' }, place: { type: 'boolean', description: 'false: only add the picture' }, x: N('left of the widget (0)'), y: N('top (0)'), screen: { type: 'string', description: 'screen id; leave out for the open one' } }),
			async run(c, a) {
				const s = screenOf(c, a.screen), [frames, note] = fit(c, steps((await read(c, a)).frames, a.steps), a.fit === false), d = c.model.design, def = tkOf(c).widgets.find((x) => x.type === 'image');
				const widget = a.place === false ? null : { id: c.model.uniqueId('image', c.model.allIds()), type: 'image', x: Math.round(a.x || 0), y: Math.round(a.y || 0), props: Object.fromEntries(def.props.map((p) => [p.key, p.default])), hidden: false, disabled: false };
				const rec = say('Not added', () => putImage(target(c), { name: (a.name || 'picture').replace(/\.[a-z0-9]{1,5}$/i, ''), fmt: format(c, a.format, frames), frames, opts: look(a), place: widget && { screen: s.id, widget } }));
				return { ...brief(rec), ...(widget ? { widget: widget.id, screen: s.id, ...(outside(d, { ...widget, w: rec.w, h: rec.h }) ? { warning: 'the widget is partly outside the screen' } : {}) } : {}), ...(note ? { note } : {}) };
			},
		},
		editImage: {
			description: 'Change a picture of the design with steps, and / or give it another format. Widgets that show it at its own size follow. It works on the picture as the board has it: for the best quality do big changes in addImage, from the first file.',
			input: obj({ id: { type: 'string' }, steps: STEPS_IN, format: { type: 'string', enum: [...zl, 'mono_page'] }, ...LOOK, name: { type: 'string' } }, ['id']),
			run(c, a) {
				const r = recOf(c, a.id), frames = steps(framesOf(r), a.steps), mono = tkOf(c).mono;
				if (mono && (frames[0].img.w > 128 || frames[0].img.h > 64)) fail(`zerolag-ui lite takes pictures up to 128 x 64, this would be ${frames[0].img.w} x ${frames[0].img.h}.`);
				let fmt = a.format ? format(c, a.format, frames) : mono ? 'mono_page' : r.fmt;
				if (!a.format && !F.pixelFormat(fmt).alpha && !mono && O.hasAlpha(frames[0].img)) fmt = 'argb8888';   /* the step made see-through parts */
				return brief(say('Not changed', () => putImage(target(c), { id: r.id, name: a.name || r.name, fmt, frames, opts: look(a) })));
			},
		},
		paint: {
			description: 'Draw a picture with the brushes, shapes, text and layers of Paint, on a new sheet or on a picture of the design (id). steps run in order, places are pixels from the top left corner. Tools: ' + Object.entries(TOOLS).map(([k, t]) => `${k}${t ? ` (${t})` : ''}`).join('; ') + '. colour: any colour code, "none" for no line or fill. opacity 0..100, smooth: false = hard pixels. Example: [{"tool":"gradient","from":"#0ea5e9","to":"#e0f2fe","angle":90},{"tool":"shape","kind":"oval","x":20,"y":20,"w":60,"h":60,"fill":"gold","line":"none"},{"tool":"brush","points":[[0,90],[80,70],[160,95]],"size":12,"colour":"seagreen"}]. The answer has the picture, look at it. Unless place is false, a new picture comes on the screen in an image widget.',
			input: obj({ id: { type: 'string', description: 'draw on this picture; leave out for a new sheet' }, name: { type: 'string' }, w: N('new sheet: width (the screen)', 1, O.MAX_SIDE), h: N('height', 1, O.MAX_SIDE), background: { type: 'string', description: 'colour of a new sheet, or "none" = see-through (default white)' },
				steps: { type: 'array', items: { type: 'object', properties: { tool: { type: 'string', enum: Object.keys(TOOLS) } }, required: ['tool'] } }, format: { type: 'string', enum: [...zl, 'mono_page'] }, place: { type: 'boolean' }, x: N('left of the widget (0)'), y: N('top (0)'), screen: { type: 'string', description: 'screen id' } }, ['steps']),
			async run(c, a) {
				const D = c.model.design, d = D.display, r = a.id && recOf(c, a.id), mono = tkOf(c).mono, img = r && framesOf(r)[0].img;
				let doc = r ? { w: r.w, h: r.h, layers: [{ name: 'Background', img, on: true, opa: 100 }], at: 0 } : null;
				try { doc ||= newDoc(Math.round(a.w || (mono ? Math.min(128, d.w) : d.w)), Math.round(a.h || (mono ? Math.min(64, d.h) : d.h)), a.background ?? '#ffffff'); await runSteps(doc, a.steps, drawText); } catch (e) { fail(e.message + '.'); }
				const m = flatten(doc.layers); if (m.w > O.MAX_SIDE || m.h > O.MAX_SIDE) fail(`The picture is ${m.w} x ${m.h}; ${O.MAX_SIDE} is the most.`); if (mono && (m.w > 128 || m.h > 64)) fail(`zerolag-ui lite takes pictures up to 128 x 64, this is ${m.w} x ${m.h}.`);
				const frames = [{ img: m, ms: 100 }], fmt = a.format ? format(c, a.format, frames) : r && !(O.hasAlpha(m) && !F.pixelFormat(r.fmt).alpha) ? r.fmt : format(c, undefined, frames), s = screenOf(c, a.screen), def = tkOf(c).widgets.find((x) => x.type === 'image');
				const widget = r || a.place === false || !def ? null : { id: c.model.uniqueId('image', c.model.allIds()), type: 'image', x: Math.round(a.x || 0), y: Math.round(a.y || 0), props: Object.fromEntries(def.props.map((p) => [p.key, p.default])), hidden: false, disabled: false };
				const rec = say('Not drawn', () => putImage(target(c), { ...(r ? { id: r.id } : {}), name: a.name || r?.name || 'drawing', fmt, frames, opts: {}, ...(widget ? { place: { screen: s.id, widget } } : {}) })), seen = imageFrames(rec)[0];
				return { ...brief(rec), layers: doc.layers.length, ...(widget ? { widget: widget.id, screen: s.id } : {}), image: toBase64(await encodePNG(new Uint8Array(seen.d.buffer, seen.d.byteOffset, seen.d.length), seen.w, seen.h, c.deflate)), mimeType: 'image/png' };
			},
		},
		removeImage: {
			description: 'Remove a picture from the design. Widgets that show it stay, empty.',
			input: obj({ id: { type: 'string' } }, ['id']), run(c, a) { recOf(c, a.id); dropImage(target(c), a.id); return { removed: a.id }; },
		},
		convertImage: {
			description: 'Convert a picture (of the design: id; or a file: data; or C code: code) without changing the design. to: "c" gives a .h file for a library (TFT_eSPI, Adafruit GFX, U8g2, LVGL, zerolag-ui, plain C) in a pixel format; or a file type, as base64.',
			input: obj({ id: { type: 'string' }, ...SOURCE, name: { type: 'string' }, steps: STEPS_IN, to: { type: 'string', enum: ['c', ...FILES] }, library: { type: 'string', enum: Object.keys(F.LIBS), description: 'for c (default plain)' }, format: { type: 'string', enum: F.PIXELS.map((p) => p.id), description: 'for c (default: the first one the library takes)' }, highByteFirst: { type: 'boolean', description: 'rgb565 with the bytes swapped' }, quality: { type: 'integer', minimum: 1, maximum: 100, description: 'jpg, webp (80)' }, bmpBits: { type: 'integer', enum: [1, 4, 8, 16, 24, 32] }, ...LOOK }, ['to']),
			async run(c, a) {
				const r = a.id ? recOf(c, a.id) : null; if (r && (a.data || a.code)) fail('Give id, data or code, one of them.');
				const frames = steps(r ? framesOf(r) : (await read(c, a)).frames, a.steps), m = frames[0].img, name = (a.name || r?.id || 'picture').replace(/\.[a-z0-9]{1,5}$/i, ''), o = look(a);
				if (a.to === 'c') {
					const lib = F.LIBS[a.library || 'plain'], id = a.format || lib.takes[0];
					if (!lib.takes.includes(id)) fail(`${lib.name} does not take "${id}". It takes: ${lib.takes.join(', ')}.`);
					const f = F.pixelFormat(id), swap = !!a.highByteFirst && id === 'rgb565', data = frames.map((x) => ({ ms: x.ms, data: F.toPixels(x.img, id, { ...o, swap }).data }));
					return { file: name.replace(/[^\w-]+/g, '_') + '.h', w: m.w, h: m.h, format: id, frames: frames.length, flashBytes: F.byteSize(f, m.w, m.h) * frames.length, text: F.cHeader({ name, id, w: m.w, h: m.h, lib: a.library || 'plain', swap, frames: data }) };
				}
				const u = a.to === 'png' ? await encodePNG(m.d, m.w, m.h, c.deflate) : a.to === 'jpg' ? await encodeJPG(O.background(m, o.bg || '#ffffff'), a.quality || 80) : a.to === 'webp' ? await encodeWebP(m, a.quality || 80) : a.to === 'gif' ? F.encodeGIF(frames, o) : a.to === 'bmp' ? F.encodeBMP(m, a.bmpBits || 24, o) : a.to === 'qoi' ? F.encodeQOI(m) : a.to === 'tga' ? F.encodeTGA(m) : a.to === 'xbm' ? F.encodeXBM(m, name, o) : F.encodePNM(m, a.to, o);
				return { file: `${name}.${a.to}`, w: m.w, h: m.h, bytes: u.length, base64: toBase64(u) };
			},
		},
		drawIcon: {
			description: 'Draw an own icon pixel by pixel. rows: one text per row, "#" (or X, 1) is on, "." (or space, 0) is off, "+" is half; all rows equally long, 4 to 48 pixels. Square 16 (OLED) or 24 looks best. Use it like any icon: icon settings, or ":name:" in a text. An icon like this has one colour, that of its text. For more colours give colours: which letter is which colour ("#" may be one of them); it becomes a small picture then, for the src setting of an image widget. One undo step.',
			input: obj({ name: { type: 'string', minLength: 1 }, rows: { type: 'array', items: { type: 'string' } }, colours: { type: 'object', additionalProperties: COLOUR, description: 'one letter -> any colour code, for example {"r":"tomato","y":"#fc0","g":"hsl(140 60% 45%)"}; "." and space stay see-through' } }, ['name', 'rows']),
			run(c, a) {
				const h = a.rows.length, w = a.rows[0]?.length || 0;
				if (w < 4 || h < 4 || w > 48 || h > 48) fail(`The icon is ${w} x ${h}; it must be 4 to 48 pixels each way.`);
				const i = a.rows.findIndex((r) => r.length !== w); if (i >= 0) fail(`rows[${i}] has ${a.rows[i].length} pixels, the first row has ${w}.`);
				if (a.colours) {
					if (tkOf(c).mono) fail('This board has a 1-bit display. Leave colours out.');
					const map = new Map([['.', [0, 0, 0, 0]], [' ', [0, 0, 0, 0]]]);
					for (const [k, v] of Object.entries(a.colours)) { const q = parseColor(v); if ([...k].length !== 1) fail(`colours: "${k}" must be one letter.`); if (!q) fail(`colours.${k}: "${v}" is not a colour. ${COLOR_HELP}`); map.set(k, [q.r, q.g, q.b, Math.round(q.a * 255)]); }
					const img = O.image(w, h);
					a.rows.forEach((r, y) => [...r].forEach((ch, x) => img.d.set(map.get(ch) || fail(`rows[${y}] has "${ch}", but colours has no "${ch}". It has: ${Object.keys(a.colours).join(', ')}.`), (y * w + x) * 4)));
					const n = new Set([...map.values()].map(String)).size, rec = say('The icon', () => putImage(target(c), { name: a.name, fmt: n <= 4 ? 'i2' : n <= 16 ? 'i4' : 'i8', frames: [{ img, ms: 100 }], opts: {} }));
					return { picture: rec.id, ...brief(rec), use: `addWidget type "image", props {"src":"${rec.id}"}` };
				}
				const id = say('The icon', () => putDrawnIcon(target(c), a.name, O.mapPixels(O.image(w, h), (r, g, b, al, x, y) => [255, 255, 255, /[#Xx1]/.test(a.rows[y][x]) ? 255 : a.rows[y][x] === '+' ? 128 : 0])));
				return { icon: id, use: tkOf(c).mono ? `icon settings: "${id}"` : `icon settings: "${id}"; in a text: ":${id}: ..."` };
			},
		},
	};
}
