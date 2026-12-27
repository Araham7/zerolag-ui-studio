// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// Tests for the core: design model, migrations, validation, command bus
// (undo / redo). Run: node tests/core.test.mjs  (no packages needed)
import assert from 'node:assert/strict';
import { EventBus } from '../editor/js/core/events.js';
import { Model, createDesign, migrate, validate, normalize, isCName, VERSION } from '../editor/js/core/model.js';
import * as C from '../editor/js/core/commands.js';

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
	cb.run(C.updateDesign({ 'grid.size': 8 }, { 'grid.size': 4 }));
	assert.equal(m.design.grid.size, 4);
	cb.undo(); assert.equal(m.design.grid.size, 8);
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
	const errs = validate({ format: 'zerolag-ui-studio', version: 1, display: { w: 1, h: 1 }, screens: [{ id: 'a', widgets: [{ id: '1a', type: 'x', x: 0, y: 0, w: 1, h: '2' }, { id: 'a', type: 'x', x: 0, y: 0, w: 1, h: 1 }] }] });
	assert.equal(errs.length, 3);
});

console.log(n + ' tests passed');
