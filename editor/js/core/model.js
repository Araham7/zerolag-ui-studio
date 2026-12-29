/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Design model. The whole UI is one JSON object (see docs/design-format.md).
 * It has a format name and a version number. migrate() brings older files
 * up to the current version, so old designs always open. */

import { cleanFx } from './fx.js';
import { codeProblems } from './code.js';
import { isTeam } from './team.js';
import { dataProblem } from './data.js';
import { cleanLook } from './look.js';
import { spaceProblem } from './space.js';
import { parentProblem } from './nest.js';
import { THEME_COLOURS } from './theme.js';
import { GRID_DEFAULTS, normalizeGrid } from './grid.js';
import { SHAPE_DEFAULT, normalizeShape, shapeProblems } from './shape.js';
import { FONTS_DEFAULT, ASSETS_DEFAULT, assetProblems } from './text.js';

export const FORMAT = 'zerolag-ui-studio';
export const VERSION = 9;
export const STUDIO_VERSION = '0.1.0';

const C_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/;
const C_WORDS = new Set(('auto break case char const continue default do double else enum extern float for goto if ' +
	'inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void ' +
	'volatile while bool true false').split(' '));

export const isCName = (s) => typeof s === 'string' && C_NAME.test(s) && !C_WORDS.has(s);

export function toCName(s, fallback = 'item') {
	let n = String(s || '').trim().replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase();
	if (!n) n = fallback;
	if (/^[0-9]/.test(n)) n = '_' + n;
	if (C_WORDS.has(n)) n += '_';
	return n.slice(0, 63);
}

export class Model {
	constructor(bus) {
		this.bus = bus;
		this.design = null;
	}

	/* design = what is worked on: display 1 is the design itself (root), display 2 and 3 are
	 * designs of their own inside it (root.displays). at = 0, 1, 2: which one. */
	set(design) {
		this.root = this.design = design;
		this.at = 0;
		this.bus.emit('design:loaded', design);
	}
	openDisplay(at) {
		const d = at ? this.root.displays?.[at - 1] : this.root;
		if (!d || at === this.at) return !!d;
		this.at = at; this.design = d;
		this.bus.emit('display:changed', at);
		this.bus.emit('design:loaded', d);
		return true;
	}

	touch() {
		if (this.design) this.design.meta.modified = this.root.meta.modified = new Date().toISOString();
	}

	screen(id) { return this.design.screens.find((s) => s.id === id); }

	allIds() {
		const ids = new Set();
		for (const s of this.design.screens) {
			ids.add(s.id);
			for (const w of s.widgets) ids.add(w.id);
		}
		return ids;
	}

	/* A free C name: base_1, base_2 ... */
	uniqueId(base, taken = this.allIds()) {
		base = toCName(base);
		for (let i = 1; ; i++) {
			const id = base + '_' + i;
			if (!taken.has(id)) return id;
		}
	}
}

export function createDesign({ name = 'My UI', board, toolkit = 'zerolag-ui', screen = { w: 240, h: 320, color: 'rgb565' }, theme = 'dark', shape } = {}) {
	const now = new Date().toISOString();
	return {
		format: FORMAT,
		version: VERSION,
		meta: { name, created: now, modified: now, studio: STUDIO_VERSION },
		toolkit,
		board: board || 'custom',
		display: { dpi: null, ...screen, shape: normalizeShape(shape || screen.shape || SHAPE_DEFAULT) },
		theme,
		colors: {},
		grid: { ...GRID_DEFAULTS },
		fonts: { ...FONTS_DEFAULT },
		assets: ASSETS_DEFAULT(),
		variables: [],
		screens: [{ id: 'main', name: 'Main', widgets: [] }],
	};
}

/* ------------------------------------------------------------ migrations
 * Each entry upgrades a design from version n to n + 1.
 * Version 0 is the sketch from the first architecture doc
 * ("format": "zerolag-ui-studio/1", screens with "children" in a column). */
const migrations = {
	0(old) {
		const d = createDesign({
			name: old.name || 'Imported design',
			board: old.board,
			theme: old.theme || 'dark',
		});
		d.variables = Array.isArray(old.variables) ? old.variables : [];
		d.screens = (old.screens || []).map((s, si) => {
			let y = 8;
			const widgets = (s.children || []).map((c, i) => {
				const w = { id: isCName(c.id) ? c.id : 'w_' + si + '_' + i, type: c.type || 'container', x: 8, y, w: 160, h: 36, props: {} };
				for (const [k, v] of Object.entries(c)) if (!['id', 'type', 'children'].includes(k)) w.props[k] = v;
				y += 44;
				return w;
			});
			return { id: isCName(s.name) ? s.name : 'screen_' + si, name: s.name || 'Screen ' + (si + 1), widgets };
		});
		if (!d.screens.length) d.screens = [{ id: 'main', name: 'Main', widgets: [] }];
		return d;
	},
	/* 1 -> 2: the grid gets a unit, a style, a colour and an opacity
	 * ("grid.size" becomes "grid.spacing" in px), and the display gets a
	 * pixel density (null = the board's own). Nothing else changes. */
	1(old) {
		const d = JSON.parse(JSON.stringify(old));
		const g = old.grid || {};
		d.grid = { ...GRID_DEFAULTS, show: g.show ?? true, snap: g.snap ?? true, unit: 'px', spacing: g.size ?? GRID_DEFAULTS.spacing };
		d.display = { dpi: null, ...(d.display || {}) };
		d.version = 2;
		return d;
	},
	/* 2 -> 3: the display gets a shape (see docs/display-shapes.md). Old
	 * designs are rectangles, so they look the same. */
	2(old) {
		const d = JSON.parse(JSON.stringify(old));
		d.display = { ...(d.display || {}), shape: { ...SHAPE_DEFAULT } };
		d.version = 3;
		return d;
	},
	/* 3 -> 4: own fonts and icons, and how languages get their fonts (see
	 * docs/fonts-and-icons.md). Old designs have none. */
	3(old) {
		const d = JSON.parse(JSON.stringify(old));
		d.fonts = { ...FONTS_DEFAULT };
		d.assets = ASSETS_DEFAULT();
		d.version = 4;
		return d;
	},
	/* 4 -> 5: own pictures (see docs/images.md). Old designs have none. */
	4(old) {
		const d = JSON.parse(JSON.stringify(old));
		d.assets = { ...ASSETS_DEFAULT(), ...(d.assets || {}) };
		d.version = 5;
		return d;
	},
	/* 5 -> 6: own colours in the theme (docs/editor.md). Old designs have none. */
	5(old) {
		const d = JSON.parse(JSON.stringify(old));
		d.colors = {};
		d.version = 6;
		return d;
	},
	/* 6 -> 7: widgets and screens can have actions (events without code, see
	 * core/actions.js). Old designs have none. */
	/* also in 7: widget.look, see core/look.js */
	6(old) { return { ...JSON.parse(JSON.stringify(old)), version: 7 }; },
	/* 7 -> 8: widget.space and widget.group, screen.films, design.monitor, fonts.ttf and
	 * more displays (design.displays). Old designs have none. */
	7(old) { return { ...JSON.parse(JSON.stringify(old)), version: 8 }; },
	/* 8 -> 9: widget.parent and widget.page (widgets inside widgets, core/nest.js), keyboard and
	 * scroll bar targets, live data events. Old designs have none. */
	8(old) { return { ...JSON.parse(JSON.stringify(old)), version: 9 }; },
};

function versionOf(obj) {
	if (obj && obj.format === FORMAT && Number.isInteger(obj.version)) return obj.version;
	if (obj && typeof obj.format === 'string' && obj.format.startsWith('zerolag-ui-studio/')) return 0;
	return -1;
}

export const MAX_DISPLAYS = 3;
export function migrate(obj) {
	let v = versionOf(obj);
	if (v < 0) throw new Error('This is not a zerolag-ui Studio design file.');
	if (v > VERSION) throw new Error('This design was made with a newer Studio (format version ' + v + '). Please update Studio.');
	let d = obj;
	while (v < VERSION) { d = migrations[v](d); v = versionOf(d); }
	if (Array.isArray(d.displays)) d = { ...d, displays: d.displays.map((q) => migrate(q)) };
	return d;
}

const actionProblems = (l, who) => (l === undefined ? [] : !Array.isArray(l) || l.some((a) => !a || typeof a !== 'object' || typeof a.when !== 'string' || typeof a.do !== 'string') ? [`${who}: actions must be a list of { when, do, to }.`] : []);

/* Returns a list of problems; empty list = the design is fine. */
export function validate(d, sub = false) {
	const err = [];
	if (!d || typeof d !== 'object') return ['Not a JSON object.'];
	if (d.format !== FORMAT) err.push('format must be "' + FORMAT + '".');
	if (d.version !== VERSION) err.push('version must be ' + VERSION + '.');
	if (!d.display || !(d.display.w > 0) || !(d.display.h > 0)) err.push('display.w and display.h must be positive numbers.');
	if (d.display && d.display.dpi != null && !(d.display.dpi > 0)) err.push('display.dpi must be a positive number or null.');
	if (d.display && d.display.shape !== undefined) err.push(...shapeProblems(d.display.shape));
	for (const [k, v] of Object.entries(d.colors || {})) if (!THEME_COLOURS.includes(k) || !/^(#[0-9a-fA-F]{6})?$/.test(v)) err.push(`colors.${k} must be one of ${THEME_COLOURS.join(', ')} with a value like "#22c55e".`);
	if (d.displays !== undefined) {
		if (sub || !Array.isArray(d.displays) || d.displays.length >= MAX_DISPLAYS) err.push(`displays must be a list of at most ${MAX_DISPLAYS - 1} more displays, only in the design itself.`);
		else d.displays.forEach((q, i) => { err.push(...validate(q, true).map((m) => `Display ${i + 2}: ${m}`)); if (q?.toolkit !== 'zerolag-ui' || d.toolkit !== 'zerolag-ui') err.push(`Display ${i + 2}: several displays need zerolag-ui (color screens) on all of them.`); });
	}
	const dp = dataProblem(d, isCName); if (dp) err.push(dp + '.');
	err.push(...assetProblems(d), ...codeProblems(d));
	if (!Array.isArray(d.screens) || !d.screens.length) err.push('screens must be a list with at least one screen.');
	const ids = new Set();
	for (const s of d.screens || []) {
		if (!isCName(s.id)) err.push('Screen id "' + s.id + '" is not a valid C name.');
		if (ids.has(s.id)) err.push('Id "' + s.id + '" is used twice.');
		ids.add(s.id);
		err.push(...actionProblems(s.actions, `Screen "${s.id}"`));
		if (s.films !== undefined && (!Array.isArray(s.films) || s.films.some((f) => !f || !isCName(f.id) || !Array.isArray(f.steps) || f.steps.some((q) => !q || typeof q !== 'object' || typeof q.widget !== 'string' || !Number.isFinite(q.from) || !Number.isFinite(q.to))))) err.push(`Screen "${s.id}": films must be a list of { id, steps }.`);
		if (!Array.isArray(s.widgets)) { err.push('Screen "' + s.id + '" has no widgets list.'); continue; }
		for (const w of s.widgets) {
			if (!isCName(w.id)) err.push('Widget id "' + w.id + '" is not a valid C name.');
			if (ids.has(w.id)) err.push('Id "' + w.id + '" is used twice.');
			ids.add(w.id);
			if (typeof w.type !== 'string') err.push('Widget "' + w.id + '" has no type.');
			for (const k of ['x', 'y', 'w', 'h']) if (typeof w[k] !== 'number') err.push('Widget "' + w.id + '" needs a number ' + k + '.');
			err.push(...actionProblems(w.actions, `Widget "${w.id}"`));
			if (w.bind !== undefined && (!w.bind || typeof w.bind !== 'object')) err.push(`Widget "${w.id}": bind must be an object.`);
			if (w.look !== undefined) { try { cleanLook(w.look, null, (m) => { throw new Error(m); }); } catch (e) { err.push(`Widget "${w.id}": ${e.message}`); } }
			if (w.style !== undefined && typeof w.style !== 'string') err.push(`Widget "${w.id}": style must be the id of a style.`);
			if (w.fx !== undefined) { try { cleanFx(w.fx, null, (m) => { throw new Error(m); }); } catch (e) { err.push(`Widget "${w.id}": ${e.message}`); } }
			if (w.space !== undefined) { const p = spaceProblem(w.space); if (p) err.push(`Widget "${w.id}": ${p}.`); }
			if (w.page !== undefined && !(Number.isInteger(w.page) && w.page >= 0)) err.push(`Widget "${w.id}": page must be 0 or more.`);
			if (w.parent !== undefined) { const p = parentProblem(s, w, w.parent, 0); if (p && !/pages/.test(p)) err.push(`Widget "${w.id}", parent: ${p}.`); }
			if (w.team !== undefined && !isTeam(w.team)) err.push(`Widget "${w.id}": team must be the name of a group.`);
			if (w.group !== undefined && !(Number.isInteger(w.group) && w.group >= 1 && w.group <= 9)) err.push(`Widget "${w.id}": group must be 1 to 9.`);
			if (w.props && typeof w.props !== 'object') err.push('Widget "' + w.id + '" props must be an object.');
		}
	}
	if (d.styles !== undefined) {
		const have = new Set();
		if (!Array.isArray(d.styles)) err.push('styles must be a list.');
		else for (const s of d.styles) { if (!s || !isCName(s.id) || have.has(s.id)) { err.push(`Style id "${s?.id}" is not usable.`); continue; } have.add(s.id); try { cleanLook(s.look, null, (m) => { throw new Error(m); }); } catch (e) { err.push(`Style "${s.id}": ${e.message}`); } }
	}
	return err;
}

/* Fill in fields a hand-written file may leave out. */
export function normalize(d) {
	d.meta = { name: 'My UI', studio: STUDIO_VERSION, ...(d.meta || {}) };
	d.grid = normalizeGrid(d.grid);
	if (d.display && d.display.dpi === undefined) d.display.dpi = null;
	if (d.display) d.display.shape = normalizeShape(d.display.shape);
	d.fonts = { ...FONTS_DEFAULT, ...(d.fonts || {}) };
	d.assets = { ...ASSETS_DEFAULT(), ...(d.assets || {}) };
	d.variables = d.variables || [];
	d.toolkit = d.toolkit || 'zerolag-ui';
	for (const q of d.displays || []) normalize(q);
	for (const s of d.screens) {
		s.name = s.name || s.id;
		for (const w of s.widgets) { w.props = w.props || {}; w.hidden = !!w.hidden; w.disabled = !!w.disabled; }
	}
	return d;
}
