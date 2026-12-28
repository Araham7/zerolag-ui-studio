/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The Command API: every thing Studio can do, as named commands with a JSON
 * Schema for their arguments. AI tools (through the MCP server in
 * tools/mcp/), scripts and tests drive Studio with it. Every change goes
 * through the command bus, so it is ONE undo step, the same as a change made
 * by hand. It works on a Studio core: { model, cmds, reg, state } (the
 * editor in a browser tab, or createHeadless() in Node).
 *
 *   const api = new StudioAPI(core);
 *   await api.call('addWidget', { type: 'slider', x: 16, y: 40 });
 *
 * Errors are thrown as ApiError with a message that says how to fix the call. */

import { THEME_COLOURS, COLOUR_NAMES, themeOf } from '../core/theme.js';
import { parseColor, toHex, colorCodes, nearestName, onDisplay, COLOR_NAMES, COLOR_HELP } from '../core/color.js';
import { check } from './schema.js';
import { createDesign, migrate, validate, normalize, isCName, toCName } from '../core/model.js';
import { addWidgets, removeWidgets, updateWidgets, moveInOrder, addScreen, removeScreen, updateScreen, updateDesign } from '../core/commands.js';
import { generate } from '../gen/generate.js';
import { fontPlan, ICON_CP, FONTS_DEFAULT, SCRIPTS } from '../core/text.js';
import { ICONS, LITE8, LITE16 } from '../core/icon-names.js';
import { reactIconsIn } from '../core/react-icons.js';
import { findOnline, addOnlineIcon, addGoogleFont, putIcon, googleFonts, packInfo } from '../core/online.js';
import { outsideWidgets, bringInside, arrangeInGrid } from '../core/shape.js';
import { buildScene } from '../render/scene.js';
import { dataProblem, bindProblem, designTexts } from '../core/data.js';
import { cleanLook } from '../core/look.js';
import { Player } from '../render/player.js';
import { WHEN, SCREEN_WHEN, DO, ANIMS, actionProblem, setKind } from '../core/actions.js';
import { encodePNG, toBase64 } from './png.js';
import { imageCommands } from './images.js';

export class ApiError extends Error {}
const fail = (m) => { throw new ApiError(m); };
const clone = (o) => JSON.parse(JSON.stringify(o));

const ID = { type: 'string', pattern: '^[A-Za-z_][A-Za-z0-9_]*$', description: 'a C name: letters, digits and _, not starting with a digit' };
const SCREEN = { type: 'string', description: 'screen id; leave out for the screen that is open' };
const NUM = (d) => ({ type: 'number', description: d });
const obj = (props, required = []) => ({ type: 'object', properties: props, required, additionalProperties: false });

function tkOf(core) { return core.reg.toolkits.get(core.model.design.toolkit); }
function screenOf(core, sid) {
	const d = core.model.design, id = sid ?? core.state.screen ?? d.screens[0].id;
	return d.screens.find((s) => s.id === id) || fail(`No screen "${id}". Screens: ${d.screens.map((s) => s.id).join(', ')}. Use listScreens.`);
}
function findWidget(core, id) {
	for (const s of core.model.design.screens) { const w = s.widgets.find((x) => x.id === id); if (w) return { s, w }; }
	return fail(`No widget "${id}". Use listWidgets to see the ids.`);
}
function defOf(core, type) {
	const tk = tkOf(core), d = tk.widgets.find((x) => x.type === type);
	if (d) return d;
	const other = [...core.reg.toolkits.values()].find((t) => t !== tk && t.widgets.some((x) => x.type === type));
	const near = tk.widgets.filter((x) => x.type.includes(type) || type.includes(x.type) || x.name.toLowerCase().includes(type.toLowerCase())).map((x) => x.type);
	fail(`Widget type "${type}" is not in ${tk.name}, the toolkit of board "${core.model.design.board}".` +
		(other ? ` It is in ${other.name}: switch with setBoard to a board that uses ${other.name}${tk.mono ? ' (a 32-bit board, for example esp32-ili9341-240x320)' : ''}.` : '') +
		(near.length ? ` Similar types here: ${near.join(', ')}.` : '') + ' Use listWidgetTypes for the full list.');
}
function checkProps(def, props, design) {
	const known = new Map((def.props || []).map((p) => [p.key, p]));
	for (const [k, v] of Object.entries(props)) {
		const p = known.get(k);
		if (!p) fail(`"${def.type}" has no setting "${k}". Its settings: ${[...known.keys()].join(', ') || 'none'}.`);
		if (p.kind === 'number' && typeof v !== 'number') fail(`${def.type}.${k} must be a number.`);
		if (p.kind === 'number' && ((p.min !== undefined && v < p.min) || (p.max !== undefined && v > p.max))) fail(`${def.type}.${k} must be between ${p.min ?? '-∞'} and ${p.max ?? '∞'}.`);
		if (p.kind === 'bool' && typeof v !== 'boolean') fail(`${def.type}.${k} must be true or false.`);
		if ((p.kind === 'text' || p.kind === 'lines' || p.kind === 'color') && typeof v !== 'string') fail(`${def.type}.${k} must be text${p.kind === 'lines' ? ' (one item per line, split with \\n)' : ''}.`);
		if (p.kind === 'color' && !(p.optional && v === '')) {   /* any colour code; the design keeps #rrggbb */
			const q = parseColor(v);
			if (!q) fail(`${def.type}.${k}: "${v}" is not a colour. ${COLOR_HELP}`);
			if (q.a < 1) fail(`${def.type}.${k} can not be see-through (${v}). Give a colour without opacity.`);
			props[k] = toHex(q);
		}
		if (p.kind === 'icon' || p.kind === 'font') {
			if (typeof v !== 'string') fail(`${def.type}.${k} must be a name.`);
			const a = design.assets || {};
			const ok = !v || (p.kind === 'font' ? a.fonts?.some((x) => x.id === v) : p.set ? (v === 'settings' || (p.set === 'lite8' ? LITE8 : LITE16).includes(v) || a.icons?.some((x) => x.id === v)) : ICON_CP.has(v) || a.icons?.some((x) => x.id === v));
			if (!ok) fail(p.kind === 'font' ? `No own font "${v}" in this design. Add it with addFont first.` : `No icon "${v}". Use listIcons, or add it with addIcon (React Icons names like LuHouse work).`);
		}
		if (p.kind === 'image' && v !== '' && !design.assets?.images?.some((x) => x.id === v)) fail(`No picture "${v}" in this design. Add it with addImage first (listImages shows the ids).`);
		if (p.kind === 'select' && !p.options.includes(v)) fail(`${def.type}.${k} must be one of: ${p.options.join(', ')}.`);
	}
}
function outside(d, w) { return w.x < 0 || w.y < 0 || w.x + w.w > d.display.w || w.y + w.h > d.display.h; }
const brief = (w) => ({ id: w.id, type: w.type, x: w.x, y: w.y, w: w.w, h: w.h, props: w.props, hidden: !!w.hidden, disabled: !!w.disabled, ...(w.look ? { look: w.look } : {}), ...(w.bind ? { bind: w.bind } : {}), ...(w.actions?.length ? { actions: w.actions } : {}) });

/* ------------------------------------------------ icons and fonts */
const FONT_KINDS = { sans: 's', serif: 'e', display: 'd', handwriting: 'h', code: 'm' };
const targetOf = (c) => ({ get design() { return c.model.design; }, run: (x) => c.cmds.run(x), draw: c.draw || fail('This Studio can not draw icons and fonts.') });
const near = (list, q) => { const w = q.toLowerCase().split(/\s+/)[0], l = list.filter((f) => f[0].toLowerCase().startsWith(w.slice(0, 4))).slice(0, 6).map((f) => f[0]); return l.length ? ` Similar: ${l.join(', ')}.` : ''; };
async function net(run, what) {
	try { return await run(); } catch (e) { if (e instanceof ApiError) throw e; return fail(`${what}: ${e.message === 'fetch failed' || e.message === 'Failed to fetch' ? 'no internet, or the address is blocked here' : e.message}.`.replace(/\.\.$/, '.')); }
}

export const COMMANDS = {
	/* ------------------------------------------------ look */
	getDesign: {
		description: 'The whole design as JSON (docs/design-format.md): board, display, theme, screens and widgets.',
		input: obj({}), run: (c) => clone(c.model.design),
	},
	listBoards: {
		description: 'Boards Studio knows, with screen size, colour format, chip, flash / RAM (KB) and which toolkit they use. Arduino Uno / Nano / Mega use zerolag-ui lite (1-bit OLED, fewer widgets).',
		input: obj({}),
		run: (c) => [...c.reg.boards.values()].map((b) => ({ id: b.id, name: b.name, w: b.w, h: b.h, color: b.color, chip: b.chip, flashKB: b.flash, ramKB: b.ram, touch: b.touch, toolkit: b.toolkit, lite: c.reg.toolkits.get(b.toolkit)?.mono || false, custom: !!b.custom })),
	},
	listWidgetTypes: {
		description: 'Widget types of the design\'s toolkit (or of the toolkit given): type, name, group, default size and every setting with its kind, default and allowed values. colours: settings for the colour of one part (any colour code, empty text = the theme\'s). lite: true means zerolag-ui lite (Uno / Nano / Mega).',
		input: obj({ toolkit: { type: 'string', enum: ['zerolag-ui', 'zerolag-ui-lite'], description: 'leave out for the design\'s toolkit' } }),
		run(c, a) {
			const tk = a.toolkit ? c.reg.toolkits.get(a.toolkit) : tkOf(c);
			return { toolkit: tk.id, lite: !!tk.mono, themes: tk.themes.map((t) => t.key), groups: tk.groups,
				widgets: tk.widgets.map((d) => ({ type: d.type, name: d.name, group: d.group, w: d.w, h: d.h,
					...(d.props?.some((p) => p.part) ? { colours: Object.fromEntries(d.props.filter((p) => p.part).map((p) => [p.key, p.label])) } : {}), props: (d.props || []).filter((p) => !p.part).map((p) => ({ key: p.key, label: p.label, kind: p.kind, default: p.default, ...(p.optional ? { note: 'empty text = the colour of the theme' } : {}), ...(p.options ? { options: p.options } : {}), ...(p.min !== undefined ? { min: p.min } : {}), ...(p.max !== undefined ? { max: p.max } : {}) })) })) };
		},
	},
	listIcons: {
		description: 'Icon names, by group. Icon settings take a name ("pump"); in any other text of zerolag-ui (full edition) write it between colons: ":save: Save". own: icons added to this design (addIcon, or by the user). For an icon that is not here use findIcons and addIcon.',
		input: obj({}),
		run(c) {
			if (tkOf(c).mono) return { lite: true, icons16: LITE16, icons8: LITE8, own: (c.model.design.assets?.icons || []).map((i) => i.id) };
			const groups = {};
			for (const [n, g] of ICONS) (groups[g] ||= []).push(n);
			return { groups, own: (c.model.design.assets?.icons || []).map((i) => i.id) };
		},
	},
	findIcons: {
		description: 'Look for icons on the internet (Iconify: Lucide, Font Awesome, Material, Tabler and 200 more packs). query: a word ("pump"), React Icons names ("LuHouse FaGear"), or a React import line. Returns icon ids for addIcon, and missing: React names that were not found.',
		input: obj({ query: { type: 'string', minLength: 2 }, limit: { type: 'integer', minimum: 1, maximum: 96, description: 'default 24' } }, ['query']),
		async run(c, a) {
			const r = await net(() => findOnline(a.query.trim(), reactIconsIn(a.query)), 'Iconify');
			return { icons: r.icons.slice(0, a.limit || 24).map((x) => ({ icon: x.id, ...(x.react ? { react: x.react } : {}), pack: r.info[x.id.split(':')[0]]?.name, license: r.info[x.id.split(':')[0]]?.license?.title })), missing: r.missing };
		},
	},
	addIcon: {
		description: 'Add an own icon to the design. icon: a React Icons name ("LuHouse"), or an id from findIcons ("lucide:house"). Or svg: SVG code of your own drawing (one colour, square, paths and basic shapes), with a name. Returns the icon\'s name: use it in icon settings ("house") and, except on zerolag-ui lite, in any text (":house: Home"). On an OLED (lite) filled icons look better than thin lines. Undo removes it.',
		input: obj({ icon: { type: 'string' }, svg: { type: 'string' }, name: { type: 'string', description: 'for svg: the name, for example my_logo' } }),
		async run(c, a) {
			if (!a.icon === !a.svg) fail('Give icon (a name) or svg (the code), one of them.');
			const t = targetOf(c);
			let id;
			if (a.svg) id = await net(() => putIcon(t, a.name || 'icon', 'own SVG', a.svg), 'The icon');
			else {
				let it = { id: a.icon }, info = {};
				if (!/^[a-z0-9-]+:[a-z0-9-]+$/.test(a.icon)) {
					const names = reactIconsIn(a.icon);
					if (names.length !== 1) fail(`"${a.icon}" is not a React Icons name (like LuHouse) or an id (like lucide:house). Search with findIcons.`);
					const r = await net(() => findOnline('', names), 'Iconify');
					if (r.missing.length) fail(`No icon "${a.icon}" was found. Similar: ${r.icons.slice(0, 12).map((x) => x.id).join(', ') || 'none'}.`);
					[it] = r.icons; info = r.info;
				} else info = (await net(() => packInfo(a.icon.split(':')[0]), 'Iconify'));
				id = await net(() => addOnlineIcon(t, it, info), `Icon ${it.id}`);
			}
			const ic = c.model.design.assets.icons.find((x) => x.id === id);
			return { icon: id, license: ic.license, use: tkOf(c).mono ? `icon settings: "${id}"` : `icon settings: "${id}"; in a text: ":${id}: ..."` };
		},
	},
	findFonts: {
		description: 'Search the list of all Google Fonts by name and kind. Returns family, kind and weights for addFont.',
		input: obj({ query: { type: 'string', description: 'part of the name; leave out for all' }, kind: { type: 'string', enum: Object.keys(FONT_KINDS) }, limit: { type: 'integer', minimum: 1, maximum: 200, description: 'default 30' } }),
		async run(c, a) {
			const q = (a.query || '').trim().toLowerCase(), k = a.kind && FONT_KINDS[a.kind];
			const hits = (await googleFonts()).filter((f) => f[0].toLowerCase().includes(q) && (!k || f[1] === k));
			return { found: hits.length, fonts: hits.slice(0, a.limit || 30).map(([family, kd, weights]) => ({ family, kind: Object.keys(FONT_KINDS).find((x) => FONT_KINDS[x] === kd), weights })) };
		},
	},
	addFont: {
		description: 'Add a Google Font to the design (Latin letters; Hindi, Urdu and other scripts keep zerolag-ui\'s fonts). It becomes the font of the whole app, or with app: false only an own font for the "font" setting of a label or marquee. Not on Arduino Uno / Nano / Mega (zerolag-ui lite has one small font).',
		input: obj({ family: { type: 'string', minLength: 1, description: 'for example Poppins' }, weight: { type: 'integer', minimum: 100, maximum: 900, description: 'default 400' }, app: { type: 'boolean', description: 'use it for the whole app (default true)' } }, ['family']),
		async run(c, a) {
			if (tkOf(c).mono) fail(`The board "${c.model.design.board}" uses zerolag-ui lite, which has one small font. Google Fonts need a colour screen: setBoard, for example esp32-ili9341-240x320.`);
			const list = await googleFonts(), f = list.find((x) => x[0].toLowerCase() === a.family.trim().toLowerCase());
			if (!f) fail(`No Google Font "${a.family}". Search with findFonts.${near(list, a.family)}`);
			const w = a.weight || (f[2].includes(400) ? 400 : f[2][0]);
			if (!f[2].includes(w)) fail(`${f[0]} has the weights ${f[2].join(', ')}, not ${w}.`);
			const id = await net(() => addGoogleFont(Object.assign(targetOf(c), { useFont: a.app !== false }), f[0], w), 'The font');
			const fonts = { ...FONTS_DEFAULT, ...c.model.design.fonts };   /* it was in the design already */
			if (a.app !== false && fonts.app !== id) c.cmds.run(updateDesign({ fonts }, { fonts: { ...fonts, app: id } }, 'App font'));
			return { font: id, family: f[0], weight: w, app: c.model.design.fonts.app === id };
		},
	},
	setFonts: {
		description: 'Fonts of the design. Languages (Hindi, Urdu, Bangla, 20+ scripts, Chinese, Japanese, Korean) need no setting: write the text, Studio adds the fonts. app: an own font of this design for the whole app ("" = zerolag-ui\'s). urdu: naskh or nastaliq. oneSize: only one size per language (less flash).',
		input: obj({ app: { type: 'string' }, urdu: { type: 'string', enum: ['naskh', 'nastaliq'] }, oneSize: { type: 'boolean' } }),
		run(c, a) {
			const d = c.model.design, own = (d.assets?.fonts || []).map((f) => f.id);
			if (a.app && !own.includes(a.app)) fail(`No own font "${a.app}" in this design${own.length ? ' (it has: ' + own.join(', ') + ')' : ''}. Add it with addFont first.`);
			c.cmds.run(updateDesign({ fonts: { ...FONTS_DEFAULT, ...d.fonts } }, { fonts: { ...FONTS_DEFAULT, ...d.fonts, ...a } }, 'Fonts'));
			const plan = fontPlan(d, tkOf(c));
			return { fonts: d.fonts, ownFonts: own, languages: plan.scripts.map((k) => SCRIPTS[k].name) };
		},
	},
	...imageCommands({ fail, tkOf, screenOf, outside }),
	listScreens: {
		description: 'Screens of the design: id, name and how many widgets. "current" is the screen that new widgets go on.',
		input: obj({}), run: (c) => ({ current: screenOf(c).id, screens: c.model.design.screens.map((s) => ({ id: s.id, name: s.name, widgets: s.widgets.length, ...(s.actions?.length ? { actions: s.actions } : {}) })) }),
	},
	listWidgets: {
		description: 'Widgets of one screen in drawing order (the last is on top), with position, size and settings.',
		input: obj({ screen: SCREEN }), run: (c, a) => screenOf(c, a.screen).widgets.map(brief),
	},
	/* ------------------------------------------------ design */
	newDesign: {
		description: 'Start a new, empty design for a board (clears undo). Use listBoards for the ids.',
		input: obj({ name: { type: 'string' }, board: { type: 'string', description: 'board id, for example esp32-ili9341-240x320 or uno-ssd1306-128x64' } }, ['board']),
		run(c, a) {
			const b = c.reg.boards.get(a.board) || fail(`No board "${a.board}". Boards: ${[...c.reg.boards.keys()].join(', ')}.`);
			const tk = c.reg.toolkits.get(b.toolkit);
			const d = createDesign({ name: a.name || 'My UI', board: b.id, toolkit: tk.id, screen: { w: b.w, h: b.h, color: b.color }, theme: tk.defaultTheme, shape: b.shape });
			if (tk.mono) d.grid.spacing = 2;
			c.load(d);
			return { board: b.id, toolkit: tk.id, display: d.display, screen: d.screens[0].id };
		},
	},
	loadDesign: {
		description: 'Open a design from its JSON (older versions are upgraded). Clears undo.',
		input: obj({ design: { type: 'object' } }, ['design']),
		run(c, a) {
			let d;
			try { d = normalize(migrate(clone(a.design))); } catch (e) { fail(e.message); }
			const bad = validate(d);
			if (bad.length) fail('The design has problems: ' + bad.slice(0, 5).join(' '));
			if (!c.reg.toolkits.get(d.toolkit)) fail(`Unknown toolkit "${d.toolkit}".`);
			c.load(d);
			return { name: d.meta.name, screens: d.screens.length };
		},
	},
	setBoard: {
		description: 'Change the board (and with it the screen size and maybe the toolkit). Widgets the new toolkit does not have stay in the design but are left out of the code until you change them.',
		input: obj({ board: { type: 'string' } }, ['board']),
		run(c, a) {
			const d = c.model.design, b = c.reg.boards.get(a.board) || fail(`No board "${a.board}". Use listBoards.`);
			const tk = c.reg.toolkits.get(b.toolkit);
			const before = { board: d.board, toolkit: d.toolkit, display: clone(d.display), theme: d.theme };
			const after = { board: b.id, toolkit: tk.id, display: b.custom ? clone(d.display) : { w: b.w, h: b.h, color: b.color, dpi: null, shape: clone(b.shape || { type: 'rect' }) }, theme: tk.id !== d.toolkit ? tk.defaultTheme : d.theme };
			c.cmds.run(updateDesign(before, after, 'Board'));
			const missing = [], off = [];
			for (const s of d.screens) for (const w of s.widgets) { if (!tk.widgets.some((x) => x.type === w.type)) missing.push(w.id); if (outside(d, w)) off.push(w.id); }
			return { board: b.id, toolkit: tk.id, display: d.display, theme: d.theme, notInToolkit: missing, outsideScreen: off };
		},
	},
	setTheme: {
		description: 'Change the theme (colours). Use listWidgetTypes for the theme keys of the toolkit.',
		input: obj({ theme: { type: 'string' } }, ['theme']),
		run(c, a) {
			const d = c.model.design, tk = tkOf(c);
			if (!tk.themes.some((t) => t.key === a.theme)) fail(`No theme "${a.theme}" in ${tk.name}. Themes: ${tk.themes.map((t) => t.key).join(', ')}.`);
			if (a.theme !== d.theme) c.cmds.run(updateDesign({ theme: d.theme }, { theme: a.theme }, 'Theme'));
			return { theme: a.theme };
		},
	},
	setThemeColors: {
		description: 'Your own theme: change colours of the design\'s theme for the whole app. Give only the ones to change, in any colour code; an empty text puts the theme\'s own back. Nothing given = all back. For one widget use its colour settings (setProps) instead. Not on 1-bit boards.',
		input: obj({ colors: obj(Object.fromEntries(THEME_COLOURS.map((k) => [k, { type: 'string', description: COLOUR_NAMES[k] }]))) }),
		run(c, a) {
			const d = c.model.design, tk = tkOf(c);
			if (tk.mono) fail('This board has a 1-bit display: its themes have no colours.');
			const after = a.colors ? { ...d.colors } : {};
			for (const [k, v] of Object.entries(a.colors || {})) {
				if (v === '') { delete after[k]; continue; }
				const q = parseColor(v); if (!q || q.a < 1) fail(`${k}: "${v}" is not a colour without opacity. ${COLOR_HELP}`);
				after[k] = toHex(q);
			}
			c.cmds.run(updateDesign({ colors: d.colors || {} }, { colors: after }, 'Theme colours'));
			return { theme: d.theme, own: after, colors: themeOf(c.model.design, tk).c };
		},
	},
	setScreenSize: {
		description: 'Screen size in pixels, only for the "custom" board.',
		input: obj({ w: { type: 'integer', minimum: 8, maximum: 4096 }, h: { type: 'integer', minimum: 8, maximum: 4096 } }, ['w', 'h']),
		run(c, a) {
			const d = c.model.design;
			if (d.board !== 'custom') fail(`The board "${d.board}" has a fixed screen. Use setBoard with "custom" first.`);
			c.cmds.run(updateDesign({ 'display.w': d.display.w, 'display.h': d.display.h }, { 'display.w': a.w, 'display.h': a.h }, 'Screen size'));
			return { display: d.display };
		},
	},
	renameDesign: { description: 'Change the design name.', input: obj({ name: { type: 'string', minLength: 1 } }, ['name']),
		run(c, a) { const o = c.model.design.meta.name; c.cmds.run(updateDesign({ 'meta.name': o }, { 'meta.name': a.name }, 'Rename design')); return { name: a.name }; } },
	/* ------------------------------------------------ screens */
	addScreen: {
		description: 'Add a screen and make it the current one.',
		input: obj({ id: ID, name: { type: 'string' } }),
		run(c, a) {
			const taken = c.model.allIds();
			const id = a.id || c.model.uniqueId(a.name || 'screen', taken);
			if (!isCName(id)) fail(`"${id}" is not a C name.`);
			if (taken.has(id)) fail(`The id "${id}" is already used.`);
			c.cmds.run(addScreen({ id, name: a.name || id, widgets: [] }));
			c.state.screen = id;
			return { id };
		},
	},
	openScreen: { description: 'Make a screen the current one (where new widgets go).', input: obj({ screen: { type: 'string' } }, ['screen']),
		run(c, a) { c.state.screen = screenOf(c, a.screen).id; c.bus.emit('screen:changed', c.state.screen); return { current: c.state.screen }; } },
	renameScreen: {
		description: 'Change a screen\'s name (and optionally its C id).',
		input: obj({ screen: { type: 'string' }, name: { type: 'string' }, id: ID }, ['screen']),
		run(c, a) {
			const s = screenOf(c, a.screen);
			if (a.id && a.id !== s.id && c.model.allIds().has(a.id)) fail(`The id "${a.id}" is already used.`);
			const after = { ...(a.name ? { name: a.name } : {}), ...(a.id ? { id: a.id } : {}) };
			c.cmds.run(updateScreen(s.id, { name: s.name, id: s.id }, after, 'Rename screen'));
			if (a.id && c.state.screen === a.screen) c.state.screen = a.id;
			return { id: a.id || s.id, name: a.name || s.name };
		},
	},
	deleteScreen: {
		description: 'Delete a screen and its widgets (undo brings it back). The last screen can\'t be deleted.',
		input: obj({ screen: { type: 'string' } }, ['screen']),
		run(c, a) {
			const d = c.model.design, s = screenOf(c, a.screen);
			if (d.screens.length < 2) fail('A design needs at least one screen.');
			c.cmds.run(removeScreen(s.id));
			if (c.state.screen === s.id) c.state.screen = d.screens[0].id;
			return { deleted: s.id };
		},
	},
	/* ------------------------------------------------ widgets */
	addWidget: {
		description: 'Add a widget to a screen. Leave out w / h for the default size and id for an automatic one. props: the widget\'s settings (listWidgetTypes shows them); missing ones keep their defaults.',
		input: obj({ type: { type: 'string' }, x: NUM('left, pixels'), y: NUM('top, pixels'), w: { type: 'number', minimum: 1 }, h: { type: 'number', minimum: 1 },
			id: ID, screen: SCREEN, props: { type: 'object' }, hidden: { type: 'boolean' }, disabled: { type: 'boolean' } }, ['type', 'x', 'y']),
		run(c, a) {
			const def = defOf(c, a.type), s = screenOf(c, a.screen), d = c.model.design;
			const props = a.props || {};
			checkProps(def, props, c.model.design);
			const k = def.scales ? tkOf(c).metrics(d.display.w, d.display.h).scale : 1;
			const taken = c.model.allIds();
			const id = a.id || c.model.uniqueId(a.type, taken);
			if (taken.has(id)) fail(`The id "${id}" is already used. Pick another or leave id out.`);
			const full = Object.fromEntries((def.props || []).map((p) => [p.key, p.default]));
			const w = { id, type: a.type, x: Math.round(a.x), y: Math.round(a.y), w: Math.round(a.w ?? Math.min(def.w * k, d.display.w)), h: Math.round(a.h ?? Math.min(def.h * k, d.display.h)),
				props: { ...full, ...clone(props) }, hidden: !!a.hidden, disabled: !!a.disabled };
			c.cmds.run(addWidgets(s.id, [w]));
			return { id, screen: s.id, ...(outside(d, w) ? { warning: `"${id}" is partly outside the ${d.display.w} x ${d.display.h} screen.` } : {}), ...(tkOf(c).mono ? { note: 'zerolag-ui lite widgets size themselves; x and y are used, w and h only by some.' } : {}) };
		},
	},
	setProps: {
		description: 'Change settings of a widget. Only the keys you give change.',
		input: obj({ id: { type: 'string' }, props: { type: 'object' } }, ['id', 'props']),
		run(c, a) {
			const { s, w } = findWidget(c, a.id), def = defOf(c, w.type);
			checkProps(def, a.props, c.model.design);
			const before = {}, after = {};
			for (const [k, v] of Object.entries(a.props)) { before['props.' + k] = w.props[k]; after['props.' + k] = v; }
			c.cmds.run(updateWidgets(s.id, [{ id: w.id, before, after }], 'Change ' + w.id));
			return brief(w);
		},
	},
	move: {
		description: 'Move a widget to x, y (pixels, top left corner).',
		input: obj({ id: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' } }, ['id', 'x', 'y']),
		run(c, a) {
			const { s, w } = findWidget(c, a.id);
			c.cmds.run(updateWidgets(s.id, [{ id: w.id, before: { x: w.x, y: w.y }, after: { x: Math.round(a.x), y: Math.round(a.y) } }], 'Move'));
			return { ...brief(w), ...(outside(c.model.design, w) ? { warning: 'partly outside the screen' } : {}) };
		},
	},
	resize: {
		description: 'Change a widget\'s width and height (pixels).',
		input: obj({ id: { type: 'string' }, w: { type: 'number', minimum: 1 }, h: { type: 'number', minimum: 1 } }, ['id', 'w', 'h']),
		run(c, a) {
			const { s, w } = findWidget(c, a.id);
			c.cmds.run(updateWidgets(s.id, [{ id: w.id, before: { w: w.w, h: w.h }, after: { w: Math.round(a.w), h: Math.round(a.h) } }], 'Resize'));
			return { ...brief(w), ...(outside(c.model.design, w) ? { warning: 'partly outside the screen' } : {}) };
		},
	},
	setState: {
		description: 'Start state of a widget: hidden and / or disabled.',
		input: obj({ id: { type: 'string' }, hidden: { type: 'boolean' }, disabled: { type: 'boolean' } }, ['id']),
		run(c, a) {
			const { s, w } = findWidget(c, a.id), before = {}, after = {};
			for (const k of ['hidden', 'disabled']) if (k in a) { before[k] = !!w[k]; after[k] = a[k]; }
			c.cmds.run(updateWidgets(s.id, [{ id: w.id, before, after }], 'State'));
			return brief(w);
		},
	},
	setLook: {
		description: 'The look of one widget: background, shadow, outline, border, corners, text colour, opacity, for each state. look: { normal: {...}, pressed: {...}, checked: {...}, focused: {...}, disabled: {...}, ms: time of the soft change between states }. ' +
			'Keys of a state: fill (color, linear, radial, conic), colors (1 to 4, any colour code), at (where each colour is, 0 to 100), angle (0 to the right, 90 down), image (id of a picture of the design), tile; shadow (size), shadow_color, shadow_opa (%), shadow_x, shadow_y; outline (width), outline_color, outline_gap; border (width), border_color, sides (left, top, right, bottom); radius; text (colour); opacity (%). ' +
			'It replaces the whole look; {} takes it away. Labels also have the settings letter, line, underline, strike and markup (setProps). Not for zerolag-ui lite.',
		input: obj({ id: { type: 'string' }, look: { type: 'object' } }, ['id', 'look']),
		run(c, a) {
			if (tkOf(c).mono) fail('Looks are for zerolag-ui (color screens), not for zerolag-ui lite.');
			const { s, w } = findWidget(c, a.id), look = cleanLook(a.look, c.model.design, fail);
			c.cmds.run(updateWidgets(s.id, [{ id: w.id, before: { look: w.look }, after: { look } }], 'Look of ' + w.id));
			return { id: w.id, look: look || null };
		},
	},
	setVariables: {
		description: 'Variables of the app that widgets follow. The list replaces the old one: [{ id, type: "number" | "text", value (start value), dec: decimals of a number (235 with dec 1 is 23.5) }]. Then: bindWidget for values, showing and enabling; write {id} in the text of a label, button, marquee, app bar, 7-segment display, QR code or text on a circle; actions setvar and addvar. In the C code: zl_ui_var_set(&ui_var_id, n).',
		input: obj({ variables: { type: 'array', items: obj({ id: ID, type: { type: 'string', enum: ['number', 'text'] }, value: { type: ['number', 'string'] }, dec: { type: 'integer', minimum: 0, maximum: 6 } }, ['id']) } }, ['variables']),
		run(c, a) {
			if (tkOf(c).mono) fail('Variables are for zerolag-ui (color screens), not for zerolag-ui lite.');
			const d = c.model.design, list = a.variables.map((v) => { const type = v.type || (typeof v.value === 'string' ? 'text' : 'number'); return { id: v.id, type, value: v.value ?? (type === 'text' ? '' : 0), ...(v.dec ? { dec: v.dec } : {}) }; });
			const bad = dataProblem({ variables: list }, isCName); if (bad) fail(bad + '.');
			c.cmds.run(updateDesign({ variables: d.variables || [] }, { variables: list }, 'Variables'));
			return { variables: list };
		},
	},
	bindWidget: {
		description: 'Let a widget follow variables (setVariables). value: id of a number variable that is the widget\'s value, on / off state or chosen item, both ways. show, enable: { var, op: "=" "!=" "<" ">" "<=" ">=", value }: only then the widget is shown or enabled. What you leave out is not bound; nothing given = no binding.',
		input: obj({ id: { type: 'string' }, value: { type: 'string' }, show: { type: 'object' }, enable: { type: 'object' } }, ['id']),
		run(c, a) {
			const { s, w } = findWidget(c, a.id), b = {};
			for (const k of ['value', 'show', 'enable']) if (a[k]) b[k] = clone(a[k]);
			const bad = bindProblem(c.model.design, w, b); if (bad) fail(bad + '.');
			c.cmds.run(updateWidgets(s.id, [{ id: w.id, before: { bind: w.bind }, after: { bind: Object.keys(b).length ? b : undefined } }], 'Data of ' + w.id));
			return { id: w.id, bind: b };
		},
	},
	setLanguages: {
		description: 'The app in several languages. list: names, first the language the design is written in ("English", "Hindi"). texts: { "text of the design": ["", "translation to the 2nd language", ...] } adds to what is there; use {variable} and :icon: in translations too. show: number of the language in the preview and at the start (0 = first). Returns the texts that still need a translation. The action language changes it in the app. Fonts for the scripts are added by themselves. list [] = one language again.',
		input: obj({ list: { type: 'array', items: { type: 'string' } }, texts: { type: 'object' }, show: { type: 'integer', minimum: 0 } }),
		run(c, a) {
			if (tkOf(c).mono) fail('Languages are for zerolag-ui (color screens), not for zerolag-ui lite.');
			const d = c.model.design, old = d.languages || { list: [], show: 0, texts: {} };
			const next = { list: a.list || old.list, show: a.show ?? (a.list && old.show >= a.list.length ? 0 : old.show), texts: { ...old.texts } };
			for (const [k, v] of Object.entries(a.texts || {})) { if (!Array.isArray(v) || v.some((x) => x !== null && typeof x !== 'string')) fail(`texts["${k}"] must be a list of texts, one for each language.`); next.texts[k] = v.map((x, i) => (i && x ? x : null)); }
			const bad = next.list.length ? dataProblem({ languages: next }, isCName) : ''; if (bad) fail(bad + '.');
			c.cmds.run(updateDesign({ languages: d.languages }, { languages: next.list.length ? next : undefined }, 'Languages'));
			const all = designTexts(d, tkOf(c));
			return { list: next.list, show: next.show, missing: Object.fromEntries(next.list.slice(1).map((l, i) => [l, all.filter((t) => !next.texts[t.text]?.[i + 1]).map((t) => t.text)])) };
		},
	},
	setActions: {
		description: 'Events without code: what a widget (id) or a screen (screen) does when something happens. The list replaces the old one; [] removes all. The exported C code and playSteps do them. Not for zerolag-ui lite. ' +
			`when, widget: ${Object.keys(WHEN).join(', ')}. when, screen: ${Object.keys(SCREEN_WHEN).join(', ')} (open: with after = ms later, for a splash screen). ` +
			`do: ${Object.entries(DO).map(([k, [, to]]) => k + (to ? ` (to: ${to === 'value' || to === 'text' ? 'widget id, value' : to === 'widget' ? 'widget id on the same screen' : to === 'theme' ? 'theme key' : to === 'variable' ? 'variable id, value' : to === 'language' ? 'name of the language' : 'screen id'})` : '')).join(', ')}. ` +
			'Going to a screen can move: anim and ms (default 250).',
		input: obj({ id: { type: 'string', description: 'widget id' }, screen: { type: 'string', description: 'screen id, for what the screen itself does' },
			actions: { type: 'array', items: obj({ when: { type: 'string' }, do: { type: 'string', enum: Object.keys(DO) }, to: { type: 'string' }, value: { type: ['number', 'string'] }, anim: { type: 'string', enum: Object.keys(ANIMS) }, ms: { type: 'number' }, after: { type: 'number' } }, ['when', 'do']) } }, ['actions']),
		run(c, a) {
			if (tkOf(c).mono) fail('Events without code are for zerolag-ui (color screens). On zerolag-ui lite write them in ui_user.c.');
			if (!a.id === !a.screen) fail('Give id (a widget) or screen, one of them.');
			const d = c.model.design, { s, w } = a.id ? findWidget(c, a.id) : { s: screenOf(c, a.screen), w: null };
			a.actions.forEach((x, i) => { const p = actionProblem(d, s, w, x, tkOf(c).themes.map((t) => t.key)); if (p) fail(`actions[${i}]: ${p}.`); });
			const before = { actions: (w || s).actions }, after = { actions: clone(a.actions) };
			c.cmds.run(w ? updateWidgets(s.id, [{ id: w.id, before, after }], 'Events of ' + w.id) : updateScreen(s.id, before, after, 'Events of ' + s.id));
			return { ...(w ? { id: w.id } : { screen: s.id }), actions: after.actions };
		},
	},
	playSteps: {
		description: 'Try the design as a running app: zerolag-ui gets your touches and the actions (setActions) are done as on the board. steps: { tap: "widget id" or [x, y] }, { hold: id or [x, y], ms }, { double: ... }, { swipe: "left" | "right" | "up" | "down", on: id or [x, y] }, { drag: [x0, y0, x1, y1] }, { wait: ms }. Returns every event, the screen at the end, the values, and a picture. Changes nothing in the design.',
		input: obj({ screen: { type: 'string', description: 'start screen (default: the first)' }, steps: { type: 'array', items: { type: 'object' } }, picture: { type: 'boolean', description: 'default true' } }, ['steps']),
		async run(c, a) {
			const d = c.model.design, tk = tkOf(c);
			if (tk.mono) fail('Play works with zerolag-ui (color screens), not with zerolag-ui lite.');
			if (!c.engine) fail('This Studio has no preview engine loaded.');
			const log = [], sid = a.screen ? screenOf(c, a.screen).id : d.screens[0].id;
			const p = new Player(await c.engine(fontPlan(d, tk).level || 0), clone(d), tk, { onEvent: (e) => log.push({ t, ...e }), onScreen: (s) => log.push({ t, screen: s, shown: true }) });
			let t = 0;
			const wait = (ms) => { for (const end = t + ms; t < end;) { t = Math.min(end, t + 16); p.tick(t); } };
			const at = (v, i) => {
				if (Array.isArray(v) && v.length === 2) return v;
				const w = p.screen.widgets.find((x) => x.id === v) || fail(`steps[${i}]: no widget "${v}" on screen "${p.screen.id}", which is shown then.`);
				return [w.x + w.w / 2, w.y + w.h / 2];
			};
			const tap = ([x, y], ms = 60) => { p.pointer(x, y, true); wait(ms); p.pointer(x, y, false); wait(40); };
			const drag = (x0, y0, x1, y1) => { p.pointer(x0, y0, true); for (let k = 1; k <= 8; k++) { wait(16); p.pointer(x0 + (x1 - x0) * k / 8, y0 + (y1 - y0) * k / 8, true); } wait(16); p.pointer(x1, y1, false); wait(40); };
			p.start(sid); wait(500);
			a.steps.forEach((s, i) => {
				if (s.tap !== undefined) tap(at(s.tap, i));
				else if (s.double !== undefined) { const q = at(s.double, i); tap(q); tap(q); }
				else if (s.hold !== undefined) tap(at(s.hold, i), Math.min(10000, s.ms || 800));
				else if (s.swipe) {
					const D = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[s.swipe] || fail(`steps[${i}]: swipe is left, right, up or down.`);
					const [x, y] = s.on !== undefined ? at(s.on, i) : [d.display.w / 2, d.display.h / 2], n = Math.min(d.display.w, d.display.h) * 0.35;
					drag(x - D[0] * n / 2, y - D[1] * n / 2, x + D[0] * n / 2, y + D[1] * n / 2);
				} else if (Array.isArray(s.drag) && s.drag.length === 4) drag(...s.drag);
				else if (s.wait > 0) wait(Math.min(60000, s.wait));
				else fail(`steps[${i}] must be one of tap, double, hold, swipe, drag, wait.`);
			});
			while (p.moving()) wait(50);
			wait(300);
			const vars = Object.fromEntries((p.design.variables || []).map((v) => [v.id, v.value]));
			const values = Object.fromEntries(p.screen.widgets.filter((w) => setKind(w.type)).map((w) => [w.id, p.value(w.id)])), { w, h } = d.display;
			return { screen: p.screen.id, events: log, values, ...(Object.keys(vars).length ? { variables: vars } : {}), ...(a.picture === false ? {} : { image: toBase64(await encodePNG(new Uint8Array(p.pixels()), w, h, c.deflate)), mimeType: 'image/png', w, h }) };
		},
	},
	renameWidget: {
		description: 'Change a widget\'s id (its C name in the code: ui_<id>).',
		input: obj({ id: { type: 'string' }, newId: ID }, ['id', 'newId']),
		run(c, a) {
			const { s, w } = findWidget(c, a.id);
			if (c.model.allIds().has(a.newId)) fail(`The id "${a.newId}" is already used.`);
			c.cmds.run(updateWidgets(s.id, [{ id: w.id, before: { id: w.id }, after: { id: a.newId } }], 'Rename'));
			return { id: a.newId };
		},
	},
	arrangeGrid: {
		description: 'Put widgets of one screen into equal cells, row by row in the order given (one undo step). Default area: the whole screen inside the gap. stretch false: they keep their size in the middle of their cell.',
		input: obj({ ids: { type: 'array', items: { type: 'string' } }, cols: { type: 'integer', minimum: 1, maximum: 24 }, gap: NUM('px between cells, default 8'), x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number', minimum: 1 }, h: { type: 'number', minimum: 1 }, stretch: { type: 'boolean' } }, ['ids', 'cols']),
		run(c, a) {
			if (!a.ids.length) fail('Give ids.');
			const all = a.ids.map((id) => findWidget(c, id)), s = all[0].s, D = c.model.design.display, gap = a.gap ?? 8, x = a.x ?? gap, y = a.y ?? gap;
			if (all.some((q) => q.s !== s)) fail('Arrange widgets of one screen at a time.');
			const of = (w) => ({ x: w.x, y: w.y, w: w.w, h: w.h }), to = arrangeInGrid(all.map((q) => q.w), { cols: a.cols, gap, x, y, w: a.w ?? D.w - x - gap, h: a.h ?? D.h - y - gap, stretch: a.stretch ?? true });
			c.cmds.run(updateWidgets(s.id, to.map((p, i) => ({ id: p.id, before: of(all[i].w), after: of(p) })), 'Arrange in a grid'));
			return { widgets: to };
		},
	},
	bringInside: {
		description: 'Bring widgets that are outside the display (or outside a round screen) back in; when the design is much bigger than the screen, the whole layout gets smaller. Use it after setBoard. Widgets can overlap after it: check with renderPreview.',
		input: obj({ screen: SCREEN }),
		run(c, a) {
			const s = screenOf(c, a.screen), ch = bringInside(c.model.design.display, s, c.reg.shapes);
			if (ch.length) c.cmds.run(updateWidgets(s.id, ch, 'Bring inside'));
			return { screen: s.id, moved: ch.map((x) => x.id), stillOutside: [...outsideWidgets(c.model.design.display, s, c.reg.shapes).keys()] };
		},
	},
	deleteWidget: {
		description: 'Delete widgets by id (one undo step).',
		input: obj({ ids: { type: 'array', items: { type: 'string' } } }, ['ids']),
		run(c, a) {
			const by = new Map();
			for (const id of a.ids) { const { s } = findWidget(c, id); by.set(s.id, [...(by.get(s.id) || []), id]); }
			if (by.size > 1) fail('Delete widgets of one screen at a time.');
			const [[sid, ids]] = [...by];
			c.cmds.run(removeWidgets(sid, ids));
			return { deleted: ids };
		},
	},
	reorder: {
		description: 'Put a widget at a place in the drawing order (0 = at the back).',
		input: obj({ id: { type: 'string' }, index: { type: 'integer', minimum: 0 } }, ['id', 'index']),
		run(c, a) { const { s, w } = findWidget(c, a.id); c.cmds.run(moveInOrder(s.id, w.id, a.index)); return { id: w.id, index: s.widgets.indexOf(w) }; },
	},
	convertColor: {
		description: 'One colour in every notation: hex, rgb, hsl, hwb, lab, lch, oklab, oklch, its HTML name, RGB565 and RGB888 for C code, and what a 16-bit or 1-bit display shows. Every colour field of the other commands takes any of these too. Give nothing to get all HTML colour names.',
		input: obj({ colour: { type: 'string', description: '#f80, tomato, hsl(32 100% 50%), 0xFC40...' } }),
		run(c, a) {
			if (!a.colour) return { names: Object.fromEntries(COLOR_NAMES) };
			const q = parseColor(a.colour); if (!q) fail(`"${a.colour}" is not a colour. ${COLOR_HELP}`);
			const s = colorCodes(q); return { ...s, opacity: q.a, nearestName: nearestName(q), onDisplay: { rgb565: toHex(onDisplay(q, 'rgb565')), mono: toHex(onDisplay(q, 'mono')) } };
		},
	},
	undo: { description: 'Undo the last change (also one made by hand in Studio).', input: obj({}), run(c) { const l = c.cmds.state().undoLabel; c.cmds.undo(); return { undone: l || null }; } },
	redo: { description: 'Redo.', input: obj({}), run(c) { const l = c.cmds.state().redoLabel; c.cmds.redo(); return { redone: l || null }; } },
	/* ------------------------------------------------ code */
	listExportTargets: {
		description: 'Code export targets (exporter plugins) and which toolkit edition each is for.',
		input: obj({}),
		run: (c) => [...c.reg.exporters.values()].map((e) => ({ id: e.id, name: e.name, editions: e.editions, description: e.description, forThisDesign: !e.editions || e.editions.includes(tkOf(c).edition) })),
	},
	exportCode: {
		description: 'Generate code for the design. target: an export target id (listExportTargets), or "c" for ui_gen.c, ui_gen.h and ui_user.c only. Returns every file as text, the flash / RAM estimate and notes. Writes nothing to disk.',
		input: obj({ target: { type: 'string' }, files: { type: 'array', items: { type: 'string' }, description: 'only these paths (for example ["ui_gen.c"])' } }),
		run(c, a) {
			let r;
			try { r = generate(c.model.design, c.reg, a.target || 'c'); } catch (e) { fail(e.message + (/No exporter/.test(e.message) ? ' Use listExportTargets.' : '')); }
			const files = a.files ? Object.fromEntries(Object.entries(r.files).filter(([k]) => a.files.includes(k))) : r.files;
			return { target: r.target, estimate: r.ir.estimate, files, notes: r.notes };
		},
	},
	estimate: {
		description: 'Flash and RAM estimate of the design on its toolkit\'s reference chip (measured per widget with the real compiler).',
		input: obj({}), run(c) { const r = generate(c.model.design, c.reg); const b = c.reg.boards.get(c.model.design.board); return { ...r.ir.estimate, board: b ? { flashKB: b.flash, ramKB: b.ram } : null }; },
	},
	renderPreview: {
		description: 'A PNG picture of a screen as zerolag-ui draws it (the same pixels as on the board). Use it to check your work.',
		input: obj({ screen: SCREEN, scale: { type: 'integer', minimum: 1, maximum: 4, description: 'pixel size (default 1; 2 for small OLED screens)' } }),
		async run(c, a) {
			if (!c.render) fail('This Studio has no preview engine loaded.');
			const s = screenOf(c, a.screen), d = c.model.design;
			const tk = tkOf(c), th = tk.themes.find((t) => t.key === d.theme) || tk.themes[0];
			const img = await c.render(buildScene(d, s, tk, th), d, fontPlan(d, tk, s));
			if (!img) fail('The preview engine could not draw this screen (too big, or lite bigger than 128 x 64).');
			const k = a.scale || (img.w <= 128 ? 2 : 1);
			let px = img.rgba, W = img.w, H = img.h;
			if (k > 1) {
				const o = new Uint8Array(W * k * H * k * 4);
				for (let y = 0; y < H * k; y++) for (let x = 0; x < W * k; x++) { const i = ((y / k | 0) * W + (x / k | 0)) * 4, j = (y * W * k + x) * 4; o[j] = px[i]; o[j + 1] = px[i + 1]; o[j + 2] = px[i + 2]; o[j + 3] = 255; }
				px = o; W *= k; H *= k;
			}
			return { image: toBase64(await encodePNG(px, W, H, c.deflate)), mimeType: 'image/png', w: img.w, h: img.h, screen: s.id };
		},
	},
};

export class StudioAPI {
	/* core: { model, cmds, reg, bus, state, load(design), render?(scene), deflate? } */
	constructor(core) { this.core = core; }
	list() { return Object.entries(COMMANDS).map(([name, c]) => ({ name, description: c.description, inputSchema: c.input })); }
	async call(name, args = {}) {
		const c = COMMANDS[name];
		if (!c) throw new ApiError(`No command "${name}". Commands: ${Object.keys(COMMANDS).join(', ')}.`);
		if (args === null || typeof args !== 'object') throw new ApiError('arguments must be an object.');
		const bad = check(c.input, args);
		if (bad.length) throw new ApiError(`${name}: ${bad.join(' ')}`);
		if (!this.core.model.design && name !== 'newDesign' && name !== 'loadDesign' && name !== 'listBoards') throw new ApiError('No design is open. Use newDesign or loadDesign first.');
		return await c.run(this.core, args);
	}
}

export { toCName };
