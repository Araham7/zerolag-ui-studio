// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// Tests for the core: design model, migrations, validation, command bus
// (undo / redo). Run: node tests/core.test.mjs  (no packages needed)
import assert from 'node:assert/strict';
import { EventBus } from '../editor/js/core/events.js';
import { rupee } from '../editor/js/core/raster.js';
import { reactIcon, reactIconsIn } from '../editor/js/core/react-icons.js';
import * as TX from '../editor/js/core/text.js';
import { Model, createDesign, migrate, validate, normalize, isCName, VERSION } from '../editor/js/core/model.js';
import * as C from '../editor/js/core/commands.js';
import * as G from '../editor/js/core/grid.js';
import { register as registerGridStyles } from '../editor/plugins/grid-styles/plugin.js';
import * as S from '../editor/js/core/shape.js';
import { register as registerShapes } from '../editor/plugins/display-shapes/plugin.js';
import { register as registerBoards } from '../editor/plugins/boards/plugin.js';

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok', n, name); };
const fresh = () => {
	const bus = new EventBus(), m = new Model(bus), cb = new C.CommandBus(m, bus);
	m.set(createDesign());
	return { bus, m, cb, w: () => m.design.screens[0].widgets };
};
const btn = (id = 'b_1') => ({ id, type: 'button', x: 0, y: 0, w: 10, h: 10, props: {} });

test('new design is valid', () => assert.deepEqual(validate(createDesign()), []));

test('add, undo, redo', () => {
	const { cb, w } = fresh();
	cb.run(C.addWidgets('main', [btn()]));
	assert.equal(w().length, 1);
	cb.undo(); assert.equal(w().length, 0);
	cb.redo(); assert.equal(w().length, 1);
});

test('update keeps undo of a property that was not set', () => {
	const { cb, w } = fresh();
	cb.run(C.addWidgets('main', [btn()]));
	cb.run(C.updateWidgets('main', [{ id: 'b_1', before: { x: 0, 'props.text': undefined }, after: { x: 5, 'props.text': 'Hi' } }]));
	assert.equal(w()[0].props.text, 'Hi');
	cb.undo();
	assert.equal(w()[0].x, 0);
	assert.ok(!('text' in w()[0].props));
});

test('rename then undo finds the widget again', () => {
	const { cb, w } = fresh();
	cb.run(C.addWidgets('main', [btn()]));
	cb.run(C.updateWidgets('main', [{ id: 'b_1', before: { id: 'b_1' }, after: { id: 'go' } }]));
	assert.equal(w()[0].id, 'go');
	cb.undo(); assert.equal(w()[0].id, 'b_1');
	cb.redo(); assert.equal(w()[0].id, 'go');
});

test('delete puts widgets back in the same order', () => {
	const { cb, w } = fresh();
	cb.run(C.addWidgets('main', [btn('a'), btn('b'), btn('c')]));
	cb.run(C.removeWidgets('main', ['a', 'c']));
	assert.deepEqual(w().map((x) => x.id), ['b']);
	cb.undo();
	assert.deepEqual(w().map((x) => x.id), ['a', 'b', 'c']);
});

test('reorder and undo', () => {
	const { cb, w } = fresh();
	cb.run(C.addWidgets('main', [btn('a'), btn('b'), btn('c')]));
	cb.run(C.moveInOrder('main', 'a', 2));
	assert.deepEqual(w().map((x) => x.id), ['b', 'c', 'a']);
	cb.undo();
	assert.deepEqual(w().map((x) => x.id), ['a', 'b', 'c']);
});

test('screens and design settings', () => {
	const { cb, m } = fresh();
	cb.run(C.addScreen({ id: 'two', name: 'Two', widgets: [] }));
	cb.run(C.updateDesign({ 'grid.spacing': 8 }, { 'grid.spacing': 4 }));
	assert.equal(m.design.grid.spacing, 4);
	cb.undo(); assert.equal(m.design.grid.spacing, 8);
	cb.run(C.removeScreen('two')); assert.equal(m.design.screens.length, 1);
	cb.undo(); assert.equal(m.design.screens[1].id, 'two');
});

test('a new command clears redo', () => {
	const { cb } = fresh();
	cb.run(C.addWidgets('main', [btn('a')]));
	cb.undo();
	cb.run(C.addWidgets('main', [btn('b')]));
	assert.equal(cb.state().canRedo, false);
});

test('migrate the first sketch format (version 0)', () => {
	const old = { format: 'zerolag-ui-studio/1', theme: 'dark', screens: [{ name: 'main', children: [{ id: 'title', type: 'label', text: 'Motor' }] }] };
	const d = normalize(migrate(old));
	assert.equal(d.version, VERSION);
	assert.deepEqual(validate(d), []);
	assert.equal(d.screens[0].widgets[0].props.text, 'Motor');
});

test('refuse files from a newer Studio and non Studio files', () => {
	assert.throws(() => migrate({ format: 'zerolag-ui-studio', version: VERSION + 1 }), /newer Studio/);
	assert.throws(() => migrate({ hello: 1 }), /not a zerolag-ui Studio/);
});

test('C names', () => {
	assert.ok(isCName('motor_on'));
	assert.ok(!isCName('1abc'));
	assert.ok(!isCName('int'));
	assert.ok(!isCName('a-b'));
	const { m } = fresh();
	assert.equal(m.uniqueId('Slider'), 'slider_1');
});

test('validate finds broken widgets', () => {
	const errs = validate({ format: 'zerolag-ui-studio', version: VERSION, display: { w: 1, h: 1 }, screens: [{ id: 'a', widgets: [{ id: '1a', type: 'x', x: 0, y: 0, w: 1, h: '2' }, { id: 'a', type: 'x', x: 0, y: 0, w: 1, h: 1 }] }] });
	assert.equal(errs.length, 3);
});

test('migrate a version 1 design: grid.size becomes spacing in px', () => {
	const v1 = { format: 'zerolag-ui-studio', version: 1, meta: { name: 'x' }, board: 'custom', display: { w: 240, h: 320, color: 'rgb565' },
		theme: 'dark', grid: { size: 4, snap: false, show: true }, variables: [], screens: [{ id: 'main', name: 'Main', widgets: [] }] };
	const d = normalize(migrate(v1));
	assert.equal(d.version, VERSION);
	assert.deepEqual(d.grid, { ...G.GRID_DEFAULTS, snap: false, spacing: 4 });
	assert.equal(d.display.dpi, null);
	assert.deepEqual(validate(d), []);
	assert.equal(v1.grid.size, 4, 'the old object is not changed');
});

test('grid units: px, mm and inch at a given dpi', () => {
	assert.equal(G.toPx(8, 'px', 143), 8);
	assert.equal(G.toPx(1, 'in', 143), 143);
	assert.ok(Math.abs(G.toPx(25.4, 'mm', 160) - 160) < 1e-9);
	assert.equal(G.convertSpacing(8, 'px', 'mm', 143), 1.4); /* 1.42 mm, 0.1 mm steps */
	assert.equal(G.convertSpacing(1, 'mm', 'px', 254), 10);
	assert.equal(G.clampSpacing(0, 'mm'), 0.1);
	assert.equal(G.clampSpacing(999, 'px'), 256);
	const d = createDesign();
	assert.equal(G.dpiOf(d, { dpi: 143 }), 143, 'board value');
	d.display.dpi = 200;
	assert.equal(G.dpiOf(d, { dpi: 143 }), 200, 'own value wins');
	assert.equal(G.dpiOf(createDesign(), null), G.DEFAULT_DPI);
});

test('snap follows the grid step and lands on whole pixels', () => {
	const d = createDesign();
	d.grid.unit = 'mm'; d.grid.spacing = 1; d.display.dpi = 160; /* 6.3 px */
	const step = G.gridStep(d, null);
	assert.ok(Math.abs(step - 160 / 25.4) < 1e-9);
	assert.equal(G.snapTo(20, step), 19); /* 3 x 6.3 = 18.9 */
	assert.ok(Number.isInteger(G.snapTo(33.3, step)));
	d.grid.unit = 'mm'; d.grid.spacing = 0.1; /* 0.63 px is less than 1 px */
	assert.equal(G.gridStep(d, null), 1);
	assert.equal(G.snapTo(7.4, 1), 7);
});

test('normalizeGrid fixes bad values', () => {
	const g = G.normalizeGrid({ unit: 'cm', spacing: -3, color: 'red', opacity: 5, majorEvery: 99, size: 4 });
	assert.equal(g.unit, 'px');
	assert.equal(g.spacing, 1);
	assert.equal(g.color, G.GRID_DEFAULTS.color);
	assert.equal(g.opacity, 1);
	assert.equal(g.majorEvery, 20);
	assert.ok(!('size' in g));
});

test('grid styles plugin: every style makes a tile in the grid colour', () => {
	const styles = new Map();
	registerGridStyles({ registerGridStyle: (s) => styles.set(s.id, s) });
	assert.deepEqual([...styles.keys()], ['lines', 'dots', 'crosses', 'major-minor']);
	const g = { ...G.GRID_DEFAULTS, color: '#ff8800', opacity: 0.3, majorEvery: 5 };
	for (const s of styles.values()) {
		const bg = G.gridBackground(g, 8, 2, s);
		assert.match(bg.svg, /fill="#ff8800"/);
		assert.match(bg.svg, /<(rect|circle) /);
		assert.ok(bg.image.startsWith('url("data:image/svg+xml,'));
	}
	assert.equal(G.gridBackground(g, 8, 2, styles.get('lines')).size, '16px 16px');
	assert.equal(G.gridBackground(g, 8, 2, styles.get('major-minor')).size, '80px 80px');
	/* zoomed far out: lines 1 px apart on screen are thinned out to >= 5 px */
	assert.equal(G.gridBackground(g, 1, 1, styles.get('lines')).size, '8px 8px');
	assert.doesNotMatch(G.gridBackground(g, 1, 0.5, styles.get('major-minor')).svg, /<rect x="0.5/);
});

/* ------------------------------------------------------ display shapes */
const shapes = new Map();
registerShapes({ registerShape: (s) => shapes.set(s.id, { params: [], ...s }) });
const disp = (shape, w = 240, h = 240) => ({ w, h, shape });

test('display shapes plugin: every type makes a closed outline', () => {
	assert.deepEqual([...shapes.keys()], ['rect', 'rounded', 'circle', 'ellipse', 'polygon', 'custom']);
	for (const id of ['rect', 'rounded', 'circle', 'ellipse', 'polygon']) {
		const pts = S.outlineOf(disp({ type: id }), shapes);
		assert.ok(pts.length >= 3, id);
		for (const [x, y] of pts) assert.ok(x >= -1e-9 && x <= 240 + 1e-9 && y >= -1e-9 && y <= 240 + 1e-9, id + ' stays on the screen');
	}
	assert.equal(S.outlineOf(disp({ type: 'polygon', sides: 5 }), shapes).length, 5);
	assert.equal(S.outlineOf(disp({ type: 'polygon', sides: 99 }), shapes).length, 12, 'at most 12 sides');
	/* rotation 0 = a corner straight up */
	const [top] = S.outlineOf(disp({ type: 'polygon', sides: 6, rotation: 0 }), shapes);
	assert.ok(Math.abs(top[0] - 120) < 1e-9 && Math.abs(top[1]) < 1e-9);
	/* unknown type or a custom shape with 2 points = the whole rectangle */
	assert.equal(S.outlineOf(disp({ type: 'star' }), shapes).length, 4);
	assert.equal(S.outlineOf(disp({ type: 'custom', points: [[0, 0], [1, 1]] }), shapes).length, 4);
});

test('inside / outside a round display', () => {
	const pts = S.outlineOf(disp({ type: 'circle' }), shapes);
	assert.equal(S.classify(pts, { x: 100, y: 100, w: 40, h: 40 }), 'in');
	assert.equal(S.classify(pts, { x: 0, y: 0, w: 30, h: 30 }), 'out', 'top-left corner of a round panel is hidden');
	assert.equal(S.classify(pts, { x: 0, y: 100, w: 60, h: 40 }), 'partial');
	assert.equal(S.classify(pts, { x: 0, y: 0, w: 240, h: 240 }), 'partial', 'a box around the whole circle');
	/* a concave custom shape (an L): the notch is outside */
	const L = S.outlineOf(disp({ type: 'custom', points: [[0, 0], [0.5, 0], [0.5, 0.5], [1, 0.5], [1, 1], [0, 1]] }), shapes);
	assert.equal(S.classify(L, { x: 10, y: 10, w: 20, h: 20 }), 'in');
	assert.equal(S.classify(L, { x: 180, y: 20, w: 20, h: 20 }), 'out');
	assert.equal(S.classify(L, { x: 100, y: 100, w: 60, h: 60 }), 'partial');
	const d = createDesign({ screen: { w: 240, h: 240, color: 'rgb565' }, shape: { type: 'circle' } });
	d.screens[0].widgets = [btn('a'), { ...btn('b'), x: 110, y: 110 }];
	assert.deepEqual([...S.outsideWidgets(d.display, d.screens[0], shapes)], [['a', 'out']]);
	assert.equal(S.outsideWidgets(createDesign().display, d.screens[0], shapes).size, 0, 'a rectangle warns about nothing');
});

test('circular layout: 4 widgets on a full ring, 3 on an arc', () => {
	const ws = ['a', 'b', 'c', 'd'].map((id) => ({ id, w: 20, h: 20 }));
	const ring = S.arrangeOnCircle(ws, { cx: 120, cy: 120, r: 100 });
	assert.deepEqual(ring.map((p) => [p.x, p.y]), [[110, 10], [210, 110], [110, 210], [10, 110]], '12, 3, 6 and 9 o\'clock');
	const arc = S.arrangeOnCircle(ws.slice(0, 3), { cx: 120, cy: 120, r: 100, start: -90, span: 180 });
	assert.deepEqual(arc.map((p) => [p.x, p.y]), [[10, 110], [110, 10], [210, 110]], 'first and last on the ends of the arc');
	assert.deepEqual(S.arrangeOnCircle([], { cx: 0, cy: 0, r: 1 }), []);
});

test('custom points: fractions, fit and simplify', () => {
	assert.deepEqual(S.toFraction(60, 120, 240, 240), [0.25, 0.5]);
	assert.deepEqual(S.fromFraction([0.25, 0.5], 480, 480), [120, 240]);
	/* a 10 x 10 square fitted into 240 x 120 keeps its aspect and is centred */
	const f = S.fitPoints([[0, 0], [10, 0], [10, 10], [0, 10]], 240, 120);
	assert.deepEqual(f, [[0.25, 0], [0.75, 0], [0.75, 1], [0.25, 1]]);
	assert.equal(S.simplify([[0, 0], [0, 0.1], [5, 0], [5, 5], [0, 0.2]], 0.5).length, 3);
	assert.equal(S.simplify(Array.from({ length: 2000 }, (_, i) => [i, i % 7]), 0.5, 100).length, 100);
	assert.deepEqual(S.shapeProblems({ type: 'custom', points: [[0, 0], [5, 0]] }).length, 1);
	assert.deepEqual(S.shapeProblems({ type: 'circle' }), []);
	/* a 360-point circle of radius 100 needs far fewer points within 0.5 px */
	const ring = Array.from({ length: 360 }, (_, i) => [100 * Math.cos(i * Math.PI / 180), 100 * Math.sin(i * Math.PI / 180)]);
	const few = S.simplifyClosed(ring, 0.5, 128);
	assert.ok(few.length > 12 && few.length < 80, 'got ' + few.length);
	assert.ok(S.simplifyClosed(ring, 0.01, 20).length <= 20, 'max is kept');
	/* corners of a square with many points on each side: 4 points left */
	const sq = [];
	for (let i = 0; i < 10; i++) sq.push([i, 0]); for (let i = 0; i < 10; i++) sq.push([10, i]);
	for (let i = 10; i > 0; i--) sq.push([i, 10]); for (let i = 10; i > 0; i--) sq.push([0, i]);
	assert.equal(S.simplifyClosed(sq, 0.1).length, 4);
});

test('migrate a version 2 design: the display becomes a rectangle shape', () => {
	const v2 = JSON.parse(JSON.stringify(createDesign()));
	v2.version = 2; delete v2.display.shape;
	const d = normalize(migrate(v2));
	assert.equal(d.version, VERSION);
	assert.deepEqual(d.display.shape, { type: 'rect' });
	assert.deepEqual(validate(d), []);
	assert.ok(!('shape' in v2.display), 'the old object is not changed');
});

test('round board preset brings a circle shape; shape change undoes', () => {
	const boards = new Map();
	registerBoards({ registerBoard: (b) => boards.set(b.id, b) });
	const b = boards.get('esp32-gc9a01-240x240-round');
	assert.ok(b && b.w === 240 && b.h === 240 && b.shape.type === 'circle');
	const { m, cb } = fresh();
	const before = m.design.display.shape;
	cb.run(C.updateDesign({ 'display.shape': before }, { 'display.shape': { type: 'polygon', sides: 8, rotation: 22.5 } }, 'Display shape'));
	assert.equal(m.design.display.shape.sides, 8);
	cb.undo(); assert.deepEqual(m.design.display.shape, { type: 'rect' });
	cb.redo(); assert.equal(m.design.display.shape.type, 'polygon');
});

test('visible rows table for zerolag-ui (option B): circle, flat hexagon, rect', () => {
	const W = 240, H = 240;
	assert.equal(S.visibleRows({ w: W, h: H, shape: { type: 'rect' } }, shapes), null);
	const c = S.visibleRows({ w: W, h: H, shape: { type: 'circle' } }, shapes);
	assert.equal(c.length, 2 * H);
	assert.deepEqual([c[2 * 119], c[2 * 119 + 1]], [0, 240], 'middle row: all of it');
	assert.ok(c[0] > 100 && c[1] < 140 && c[0] < c[1], 'top row: a short span in the middle');
	for (let y = 0; y < H; y++) {                    /* symmetric, and close to the true circle */
		assert.equal(c[2 * y] + c[2 * y + 1], W, 'centred row ' + y);
		const r = W / 2, dy = y + 0.5 - r, half = Math.sqrt(r * r - dy * dy);
		assert.ok(Math.abs(c[2 * y] - Math.ceil(r - half - 0.5)) <= 1, 'row ' + y);   /* the outline is a polygon: within 1 px */
	}
	const h = S.visibleRows({ w: W, h: H, shape: { type: 'polygon', sides: 6, rotation: 30 } }, shapes);
	assert.deepEqual([h[0], h[1]], [0, 0], 'flat top: the first rows show nothing');
	assert.deepEqual([h[2 * 120], h[2 * 120 + 1]], [0, 240]);
	assert.equal(S.visibleRows({ w: W, h: H, shape: { type: 'nope' } }, shapes), null, 'unknown shape: no table');
});

test('icons, languages and own fonts (core/text.js)', () => {
	const X = TX, d = { assets: { fonts: [], icons: [{ id: 'my_logo' }] } };
	assert.equal(X.expandIcons(':home: Home 12:45:30 :nope:', d), '\uE000 Home 12:45:30 :nope:');
	assert.equal(X.expandIcons(':my_logo:', d), '\uF000');
	assert.equal(X.iconChar('settings'), X.iconChar('gear'));
	assert.deepEqual(X.scriptsOf('Hello 23°C'), []);
	assert.deepEqual(X.scriptsOf('नमस्ते سلام'), ['deva', 'arab']);
	assert.deepEqual(X.scriptsOf('日本のポンプ'), ['jpan']);
	const g = [{ cp: 66, adv: 5, w: 3, h: 2, x: -1, y: 4, bits: X.pack4([255, 0, 128, 0, 255, 17], 3, 2) }, { cp: 65, adv: 4, w: 0, h: 0, x: 0, y: 0, bits: new Uint8Array(0) }];
	const set = X.packGlyphs(g, 16, 20, 15), back = X.unpackGlyphs(set);
	assert.deepEqual(back.map((x) => x.cp), [65, 66]);
	assert.deepEqual([...back[1].bits], [0xf0, 0x80, 0x0f, 0x10]);
	const good = { fonts: { app: 'f' }, assets: { fonts: [{ id: 'f', sizes: { 16: set } }], icons: [] } };
	assert.deepEqual(X.assetProblems(good), []);
	good.assets.fonts[0].sizes[16] = { ...set, count: 40 };
	assert.match(X.assetProblems(good)[0], /damaged/);
});

test('migrate a version 3 design: no own fonts or icons', () => {
	const v3 = JSON.parse(JSON.stringify(createDesign({ name: 'old' })));
	v3.version = 3; delete v3.fonts; delete v3.assets;
	const d = normalize(migrate(v3));
	assert.equal(d.version, VERSION);
	assert.deepEqual(d.assets, { fonts: [], icons: [], images: [] });
	assert.deepEqual(validate(d), []);
});

test('own icons on zerolag-ui lite: 1-bit pictures', () => {
	const a = new Uint8Array(48 * 48); for (let y = 0; y < 48; y++) for (let x = 0; x < 24; x++) a[y * 48 + x] = 255;
	const d = { assets: { fonts: [], icons: [{ id: 'half', px: { 48: TX.b64(TX.pack4(a, 48, 48)) } }] } };
	assert.equal(TX.liteIcon('half', d, 8), '#ffffffff00000000');
	assert.equal(TX.liteIcon('half', d, 16), '#' + ('ff'.repeat(8) + '00'.repeat(8)).repeat(2));
	assert.equal(TX.liteIcon('home', d, 8), 'home');
});

test('rupee sign for a font without one', () => {
	const g = rupee(20, 0.72, 0.1, 19), bits = TX.unpackGlyphs(TX.packGlyphs([g], 20, 24, 19))[0];
	assert.deepEqual([g.cp, g.w, g.h, g.y], [0x20B9, 9, 15, 5]);
	assert.equal(bits.cp, 0x20B9);
	const px = (x, y) => (g.bits[y * 5 + (x >> 1)] >> (x % 2 ? 0 : 4)) & 15;
	assert.ok(px(0, 0) > 9 && px(8, 0) > 9 && px(0, 11) === 0 && px(6, 13) > 5, 'bar on top, leg to the right');
	for (const s of [12, 40]) for (const bar of [0, 0.02, 0.5]) assert.ok(rupee(s, 0.7, bar, s).bits.some((v) => v), 'any weight draws');
});

test('React Icons names', () => {
	const id = (n) => reactIcon(n).tries;
	for (const [n, want] of [['LuHouse', 'lucide:house'], ['FaGear', 'fa6-solid:gear'], ['FaRegHeart', 'fa6-regular:heart'], ['MdWifi', 'ic:baseline-wifi'], ['MdOutlineWifi', 'ic:outline-wifi'], ['BsFillXSquareFill', 'bi:x-square-fill'],
		['HiOutlineHome', 'heroicons:home'], ['AiFillHome', 'ant-design:home-filled'], ['IoIosArrowBack', 'ion:ios-arrow-back'], ['VscSettingsGear', 'codicon:settings-gear'], ['LuAlarmClock2', 'lucide:alarm-clock-2']]) assert.ok(id(n).includes(want), n + ' -> ' + id(n));
	assert.equal(reactIcon('pump'), null);
	assert.equal(reactIcon('Find'), null);
	assert.deepEqual(reactIconsIn("import { LuHouse, FaGear } from 'react-icons/lu'; <MdWifi size={24}/>").map((x) => x.name), ['LuHouse', 'FaGear', 'MdWifi']);
});

test('widgets outside a rectangle, and the way back in', () => {
	const D = { w: 128, h: 64, shape: { type: 'rect' } }, ws = [{ id: 'a', x: 100, y: 40, w: 60, h: 20 }, { id: 'b', x: 200, y: 200, w: 300, h: 90 }, { id: 'c', x: 0, y: 0, w: 128, h: 64 }, { id: 'h', x: 900, y: 0, w: 9, h: 9, hidden: true }];
	assert.deepEqual([...S.outsideWidgets(D, { widgets: ws }, shapes)], [['a', 'partial'], ['b', 'out']]);
	assert.deepEqual(S.fitInside(D, shapes, ws[0]), { x: 68, y: 40, w: 60, h: 20 });
	assert.deepEqual(S.fitInside(D, shapes, ws[1]), { x: 0, y: 0, w: 128, h: 64 });
	const round = { w: 240, h: 240, shape: { type: 'circle' } }, b = S.fitInside(round, shapes, { x: 230, y: 230, w: 60, h: 30 });
	assert.equal(S.place(round, shapes)(b), 'in');
});

const CD = await import('../editor/js/core/code.js'), EX = await import('../editor/js/core/ext.js');
test('C check: finds mistakes, and none in right code', () => {
	const K = CD.knownNames(CD.parseHeader('void zl_ui_set_value(zl_ui_obj *o, int32_t v, bool anim);   /* moves it */\nenum { ZL_UI_A, ZL_UI_B = 4 };\ntypedef struct { int (*f)(int a); } zl_ui_x;\n#define ZL_UI_ON(a) (a)\ntypedef struct zl_ui_obj zl_ui_obj;\ntypedef struct zl_ui_event zl_ui_event;\n'), ['extern zl_ui_obj *ui_fan, *ui_pump;\nvoid ui_on_fan(zl_ui_obj *o, zl_ui_event *e);\nextern int32_t ui_val_fan;']);
	assert.deepEqual([...K.keys()], ['zl_ui_set_value', 'ZL_UI_A', 'ZL_UI_B', 'zl_ui_x', 'ZL_UI_ON', 'zl_ui_obj', 'zl_ui_event', 'ui_fan', 'ui_pump', 'ui_on_fan', 'ui_val_fan']); assert.deepEqual([K.get('zl_ui_set_value').args, K.get('zl_ui_set_value').doc], [3, 'moves it']);
	const C = (t) => CD.checkC(t, K).map((p) => `${p.line}:${p.col} ${p.fix || p.message.split(' ').slice(0, 3).join(' ')}`);
	assert.deepEqual(C('void ui_on_fan(zl_ui_obj *o, zl_ui_event *e)\n{\n\t(void)o;\n\tint a[] = { 1, 2 };\n\tfor (int i = 0; i < 2; i++)\n\t\tif (a[i]) zl_ui_set_value(ui_fan, a[i], true);\n\t\telse\n\t\t\tputs("a"\n\t\t\t     "b");\n\tdo { a[0]--; } while (a[0]);\n\tswitch (a[1]) {\n\tcase 1:\n\t\tbreak;\n\tdefault: break;\n\t}\n\tzl_ui_x q = (zl_ui_x){ 0 };\n}\n'), []);
	assert.deepEqual(C('void f(void)\n{\n\tint a = 3\n\ta++;\n}\n'), ['3:10 ;']); assert.deepEqual(C('void f(void) { g(); return }'), ['1:26 ;']);
	assert.deepEqual(C('void f(void)\n{\n\tif (1) {\n}\n'), ['2:1 This { is']); assert.deepEqual(C('int a = (3;'), ['1:9 This ( is']); assert.deepEqual(C('/* x'), ['1:1 This comment is']); assert.deepEqual(C('char *s = "x;\n'), ['1:11 This text is']);
	assert.deepEqual(C('void f(void) { zl_ui_set_vale(ui_fam, 1, 0); }'), ['1:16 zl_ui_set_value', '1:31 ui_fan']); assert.deepEqual(C('void f(void) { zl_ui_set_value(ui_fan, g(1, 2)); }'), ['1:16 zl_ui_set_value takes 3']); assert.deepEqual(C('void ui_on_pomp(int a) { }'), ['1:6 Studio never calls']);
	const root = {}, sk = 'void ui_on_fan(int a)\n{\n}\n\nvoid ui_on_b(int a)\n{\n}\n', c1 = CD.setCode(root, 'ui_user.c', 'x', sk); c1.do(); assert.deepEqual(root.code, { files: { 'ui_user.c': 'x' } }); c1.undo(); assert.deepEqual(root, {}); CD.setCode(root, 'ui_user.c', sk, sk).do(); assert.deepEqual(root, {});
	assert.deepEqual(CD.missingFunctions('void ui_on_fan(int a) { }', sk).map(([k]) => k), ['ui_on_b']); for (const x of ['ui_gen.c', 'main.c', '../a.c', 'a.exe', 'ui2_gen.h']) assert.equal(CD.CODE_NAME.test(x), false, x); assert.equal(CD.CODE_NAME.test('sensor-2.cpp'), true);
});
test('extensions: package.json, themes, snippets', () => {
	assert.deepEqual(EX.parseJsonc('{ // a\n"a": "x // y", /* b */ "b": [1, 2,], }'), { a: 'x // y', b: [1, 2] });
	for (const k of Object.keys(EX.TEMPLATES)) { const x = EX.readExtension(EX.newExtension(k, 'my-' + k)); assert.deepEqual([x.id, x.notes], ['my-' + k, []]); assert.ok(EX.extensionAdds(x).length); }
	const v = EX.readExtension(EX.extensionFiles({ 'extension/package.json': '{"name":"t","publisher":"p","engines":{"vscode":"1"},"main":"x.js","contributes":{"commands":[{"command":"a"}],"themes":[{"label":"%n%","uiTheme":"vs","path":"./a/t.json"},{"path":"gone.json"}]}}', 'extension/package.nls.json': new TextEncoder().encode('{"n":"Nice"}'), 'extension/a/t.json': '{}', 'extension/pic.png': new Uint8Array(3), 'extension/node_modules/x.js': '1' }));
	assert.deepEqual([v.id, v.main, v.commands, v.themes, v.notes.length], ['p.t', null, [], [{ label: 'Nice', dark: false, path: 'a/t.json' }], 2]); assert.throws(() => EX.extensionFiles({ 'a.txt': '' }), /no package.json/); assert.throws(() => EX.readExtension({ 'package.json': '{' }), /not right JSON/);
	const th = EX.readTheme({ 'a/x.json': '{"include":"./y.json","tokenColors":[{"scope":"string","settings":{"foreground":"#111111"}}]}', 'a/y.json': '{"colors":{"editor.background":"#222222"},"tokenColors":[{"scope":"comment, string.quoted","settings":{"foreground":"#333333","fontStyle":"italic"}},{"scope":"meta.x string","settings":{"foreground":"#444444"}}]}' }, 'a/x.json');
	assert.equal(th.colors['editor.background'], '#222222'); assert.equal(EX.themeStyle(th, ['source.c', 'comment.line']).italic, true); assert.equal(EX.themeStyle(th, ['source.c', 'string.quoted.double']).fg, '#333333'); assert.equal(EX.themeStyle(th, ['source.c', 'string.other']).fg, '#111111'); assert.equal(EX.themeStyle(th, ['meta.x', 'string.quoted']).fg, '#333333');
	assert.equal(EX.snippetBody('for (int ${1:i} = 0; $1 < ${2|n,m|}; $1++) {\n\t$0\n} // $TM_FILENAME \\$5', { TM_FILENAME: 'a.c' }), 'for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) \\{\n\t${99}\n\\} // a.c $5');
	assert.deepEqual(EX.readSnippets('{"A":{"prefix":["a","b"],"body":["x","y"]}}', 'c').map((q) => [q.prefix, q.body]), [['a', 'x\ny'], ['b', 'x\ny']]);
});

console.log(n + ' tests passed');
