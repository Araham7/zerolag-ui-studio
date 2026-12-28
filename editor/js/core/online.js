/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Own icons and fonts from the internet, the same for the panels of a Studio
 * tab and for the Command API (MCP server): React Icons and other icons from
 * Iconify, fonts from Google Fonts. Only the word, icon names or font name
 * goes out, and only when you or the AI asks for it.
 *
 * t: { design, run(command), draw: { icon(svg), font(buffer) }, useFont? }.
 * useFont: a new font becomes the app font in the same undo step. draw makes
 * the pictures the design keeps: ui/fonts.js in a browser, raster.js in Node. */

import { ICONS, LITE8, LITE16 } from './icon-names.js';
import { FONTS_DEFAULT } from './text.js';
import { updateDesign } from './commands.js';

export const assetsOf = (d) => ({ fonts: d.assets?.fonts || [], icons: d.assets?.icons || [], images: d.assets?.images || [] });
export const cId = (s, taken) => {
	let n = String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[_0-9]+|_+$/g, '').slice(0, 24) || 'item';
	for (let i = 2, b = n; taken.has(n); i++) n = b + '_' + i;
	return n;
};

/* what a design's own font holds: ASCII, Latin-1 and common signs */
export const CHARS = [...Array.from({ length: 95 }, (_, i) => 32 + i), ...Array.from({ length: 96 }, (_, i) => 0xA0 + i).filter((c) => c !== 0xAD),
	0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026, 0x20AC, 0x20B9, 0x2212];
const TEXT = CHARS.map((c) => String.fromCodePoint(c)).join('');

export async function putFont(t, name, license, buffer, extra = {}) {
	const sizes = await t.draw.font(buffer), d = t.design, A = assetsOf(d);
	const id = cId(name, new Set(A.fonts.map((f) => f.id)));
	const font = { id, name, license, ...extra, sizes };
	t.run(updateDesign({ assets: A, fonts: d.fonts || FONTS_DEFAULT }, { assets: { ...A, fonts: [...A.fonts, font] }, fonts: { ...FONTS_DEFAULT, ...d.fonts, ...(t.useFont ? { app: id } : {}) } }, 'Add font ' + name));
	return id;
}

/* -> the font's id in the design */
export async function addGoogleFont(t, name, w, note) {
	w = String(w);
	const title = w === '400' ? name : `${name} ${w}`, have = assetsOf(t.design).fonts.find((x) => x.source === 'google' && x.family === name && String(x.weight) === w);
	if (have) return have.id;
	note?.(title);
	const css = await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(name).replace(/%20/g, '+')}:wght@${w}&text=${encodeURIComponent(TEXT)}`)
		.catch(() => { throw new Error('no internet, or Google Fonts is blocked here. You can add a font file instead.'); });
	if (!css.ok) throw new Error(`Google Fonts did not send "${name}" in weight ${w}. Try another weight.`);
	const url = /url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/.exec(await css.text())?.[1];
	if (!url) throw new Error('Google Fonts gave no file.');
	const file = await fetch(url);
	if (!file.ok) throw new Error('the font file did not load');
	return await putFont(t, title,
		`Google Fonts, see the license at https://fonts.google.com/specimen/${encodeURIComponent(name).replace(/%20/g, '+')} (most are SIL Open Font License 1.1)`,
		await file.arrayBuffer(), { source: 'google', family: name, weight: Number(w) });
}

export async function putIcon(t, name, license, svg, extra = {}) {
	const px = await t.draw.icon(svg), d = t.design, A = assetsOf(d);
	const taken = new Set([...ICONS.map((i) => i[0]), ...LITE8, ...LITE16, 'settings', ...A.icons.map((i) => i.id)]);
	const id = cId(name, taken);
	t.run(updateDesign({ assets: A }, { assets: { ...A, icons: [...A.icons, { id, name, license, ...extra, px }] } }, 'Add icon ' + id));
	return id;
}

/* Icons by name or by a word, from Iconify (it has the packs of React Icons).
 * names: reactIconsIn(q). -> { icons: [{ id: 'lucide:house', img, react }], info, missing } */
const API = 'https://api.iconify.design/';
const getJSON = async (path) => { const r = await fetch(API + path); if (!r.ok) throw new Error('no answer from Iconify'); return r.json(); };
const picture = (id) => `${API}${id.replace(':', '/')}.svg?height=24`;

export async function findOnline(q, names) {
	const icons = [], info = {}, missing = [];
	if (names.length) {
		/* ask each pack once for every spelling of every name */
		const want = new Map();
		for (const n of names.slice(0, 40)) for (const t of n.tries) { const [p, i] = t.split(':'); if (!want.has(p)) want.set(p, new Set()); want.get(p).add(i); }
		const got = new Map(await Promise.all([...want].map(async ([p, set]) => [p, await getJSON(`${p}.json?icons=${[...set].join(',')}`).catch(() => null)])));
		if (![...got.values()].some(Boolean)) throw new Error('no answer');
		for (const n of names) {
			const id = n.tries.find((t) => { const [p, i] = t.split(':'), j = got.get(p); return j?.icons?.[i] || j?.aliases?.[i]; });
			if (id) icons.push({ id, img: picture(id), react: n.name }); else missing.push(n.name);
		}
		if (icons.length) Object.assign(info, await getJSON('collections?prefixes=' + [...new Set(icons.map((x) => x.id.split(':')[0]))].join(',')).catch(() => ({})));
	}
	const word = missing.length ? names.find((n) => n.name === missing[0]).word : names.length ? '' : q;
	if (word) {
		const j = await getJSON(`search?query=${encodeURIComponent(word)}&limit=96`);
		Object.assign(info, j.collections || {});
		for (const id of j.icons || []) if (!icons.some((x) => x.id === id)) icons.push({ id, img: picture(id) });
	}
	return { icons, info, missing };
}

/* pack -> { pack: name, author, license } */
export const packInfo = (pack) => getJSON('collections?prefixes=' + pack);

/* puts an icon of findOnline() into the design -> its name */
export async function addOnlineIcon(t, it, info) {
	const have = assetsOf(t.design).icons.find((x) => x.src === it.id);
	if (have) return have.id;
	const [pack, name] = it.id.split(':');
	/* the JSON answer, the same way the search works: some networks refuse a script that reads the .svg file */
	const j = await getJSON(`${pack}.json?icons=${name}`).catch(() => null);
	const real = j?.icons?.[name] ? name : j?.aliases?.[name]?.parent, ic = j?.icons?.[real], al = j?.aliases?.[name] || {};
	if (!ic) throw new Error('it did not load. Try again, or add its SVG');
	const x = ic.left ?? j.left ?? 0, y = ic.top ?? j.top ?? 0, w = ic.width ?? j.width ?? 16, h = ic.height ?? j.height ?? 16;
	const turn = (al.rotate || 0) * 90, flip = `${al.hFlip ? -1 : 1} ${al.vFlip ? -1 : 1}`, cx = x + w / 2, cy = y + h / 2;
	const body = turn || al.hFlip || al.vFlip ? `<g transform="translate(${cx} ${cy}) rotate(${turn}) scale(${flip}) translate(${-cx} ${-cy})">${ic.body}</g>` : ic.body;
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}">${body}</svg>`, c = info[pack], lic = c?.license;
	return putIcon(t, name, `${c?.name || pack} "${name}"${c?.author?.name ? ' by ' + c.author.name : ''}, license ${lic?.title || 'see iconify.design'}${lic?.url ? ' ' + lic.url : ''}`, svg, { src: it.id });
}

/* [[family, kind, weights], ...]: all of Google Fonts (tools/make-font-list.mjs) */
let LIST = null;
export async function googleFonts() {
	if (LIST) return LIST;
	const url = new URL('../../data/google-fonts.json', import.meta.url);
	if (url.protocol === 'file:') { const { readFile } = await import('node:fs/promises'); return (LIST = JSON.parse(await readFile(url, 'utf8'))); }
	return (LIST = await (await fetch(url)).json());
}
