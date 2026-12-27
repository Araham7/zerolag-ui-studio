// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// Tests for the core: design model, migrations, validation, command bus
// (undo / redo). Run: node tests/core.test.mjs  (no packages needed)
import assert from 'node:assert/strict';
import { EventBus } from '../editor/js/core/events.js';
import { Model, createDesign, migrate, validate, normalize, isCName, VERSION } from '../editor/js/core/model.js';
import * as C from '../editor/js/core/commands.js';
import * as G from '../editor/js/core/grid.js';
import { register as registerGridStyles } from '../editor/plugins/grid-styles/plugin.js';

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

console.log(n + ' tests passed');
