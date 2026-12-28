/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Puts pictures and drawn icons into a design. The Images panel and the
 * Command API both use it, so a picture is the same from either.
 * t: { design, run(command) } */

import { updateDesign } from '../core/commands.js';
import { ICONS, LITE8, LITE16 } from '../core/icon-names.js';
import { OWN_SIZES, pack4, b64 } from '../core/text.js';
import { cId, assetsOf } from '../core/online.js';
import { resizeTo, mapPixels, hasAlpha, luma } from './ops.js';
import { packImage, imageBytes } from './store.js';

const clone = (o) => JSON.parse(JSON.stringify(o));

/* the shape of a picture as an icon: 4-bit pictures at every icon size. No
 * see-through parts: the dark parts are the shape. */
export function iconPictures(m) {
	const s = hasAlpha(m) ? m : mapPixels(m, (r, g, b) => [255, 255, 255, 255 - luma(r, g, b)]), px = {};
	for (const n of OWN_SIZES) {
		const k = n / Math.max(s.w, s.h), hard = s.w <= 48 && s.h <= 48 && Number.isInteger(k), f = resizeTo(s, n, n, 'fit', hard ? 'pixel' : k > 1 ? 'soft' : 'smooth'), a = new Uint8Array(n * n);
		for (let i = 0; i < a.length; i++) a[i] = f.d[i * 4 + 3];
		px[n] = b64(pack4(a, n, n));
	}
	if (!Object.values(px).some((p) => /[^A=]/.test(p))) throw new Error('the picture is empty');
	return px;
}
export function putDrawnIcon(t, name, m) {
	const px = iconPictures(m), A = assetsOf(t.design), id = cId(name, new Set([...ICONS.map((i) => i[0]), ...LITE8, ...LITE16, 'settings', ...A.icons.map((i) => i.id)]));
	t.run(updateDesign({ assets: A }, { assets: { ...A, icons: [...A.icons, { id, name, license: 'your own drawing', px }] } }, 'Add icon ' + id));
	return id;
}

/* p: { id (change this one) or null, name, fmt, frames, opts, place: { screen, widget } }
 * -> the picture as it is in the design. One undo step, the widget too. */
export function putImage(t, p) {
	const d = t.design, A = assetsOf(d), nid = p.id || cId(p.name, new Set(A.images.map((x) => x.id))), rec = packImage(nid, String(p.name).slice(0, 80) || nid, p.fmt, p.frames, p.opts), old = A.images.find((x) => x.id === nid);
	if (imageBytes(rec) > 6e6) throw new Error('it is too big for a design (6 MB at most). Make it smaller, or pick a smaller format');
	const before = { assets: A }, after = { assets: { ...A, images: old ? A.images.map((x) => (x.id === nid ? rec : x)) : [...A.images, rec] } }, s = clone(d.screens);
	let any = false;
	/* widgets that had the picture's size keep having it */
	if (old && (old.w !== rec.w || old.h !== rec.h)) for (const x of s) for (const w of x.widgets) if (w.type === 'image' && w.props.src === nid && w.w === old.w && w.h === old.h) { w.w = rec.w; w.h = rec.h; any = true; }
	if (p.place) { s.find((x) => x.id === p.place.screen).widgets.push({ ...p.place.widget, w: rec.w, h: rec.h, props: { ...p.place.widget.props, src: nid } }); any = true; }
	if (any) { before.screens = d.screens; after.screens = s; }
	t.run(updateDesign(before, after, old ? 'Change picture' : 'Add picture'));
	return rec;
}
export function dropImage(t, id) { const A = assetsOf(t.design); t.run(updateDesign({ assets: A }, { assets: { ...A, images: A.images.filter((x) => x.id !== id) } }, 'Remove picture')); }
