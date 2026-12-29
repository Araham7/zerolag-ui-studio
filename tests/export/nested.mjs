// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// Designs with widgets inside widgets, links and live data, for wasm.test.mjs and export.test.mjs.
const W = (id, type, x, y, w, h, props = {}, more = {}) => ({ id, type, x, y, w, h, props, ...more });
const base = (name, screens, more = {}) => ({ format: 'zerolag-ui-studio', version: 9, meta: { name }, toolkit: 'zerolag-ui', board: 'esp32-ili9341-240x320', display: { w: 240, h: 320, color: 'rgb565', dpi: null }, theme: 'dark', grid: {}, variables: [],
	screens: screens.map(([id, widgets, x = {}]) => ({ id, name: id, widgets, ...x })), ...more });

/* every kind of container, at more than one depth; a child is listed before its container too */
export const nested = () => base('Nested', [
	['tabs', [
		W('early', 'button', 20, 60, 90, 36, { text: 'Early' }, { parent: 'tv', page: 0 }),
		W('tv', 'tabview', 5, 5, 230, 200, { tabs: 'Home\nStats\nSetup', selected: 1 }, { space: { left: 3, top: 2, pad: 4 } }),
		W('ch', 'chart', 20, 60, 190, 60, {}, { parent: 'tv', page: 1 }), W('cd', 'card', 20, 128, 190, 70, { title: 'Card' }, { parent: 'tv', page: 1 }), W('sw', 'switch', 150, 150, 50, 26, {}, { parent: 'cd' }), W('ll', 'label', 40, 160, 80, 24, { text: 'Fan' }, { parent: 'cd' }),
		W('low', 'button', 20, 190, 120, 40, { text: 'Below' }, { parent: 'tv', page: 2 }),
		W('row', 'container', 5, 215, 230, 60, { layout: 'row' }, { space: { pad: 6, gap: 8 } }), W('b1', 'button', 0, 0, 60, 34, { text: 'One' }, { parent: 'row' }), W('b2', 'button', 0, 0, 70, 34, { text: 'Two' }, { parent: 'row', space: { left: 5 } }), W('b3', 'led', 0, 0, 20, 20, {}, { parent: 'row' })]],
	['win', [
		W('wn', 'window', 0, 0, 240, 200, { title: 'Motor' }), W('sl', 'slider', 20, 60, 180, 24, {}, { parent: 'wn' }), W('box', 'container', 20, 100, 200, 90, {}, { parent: 'wn', look: { normal: { fill: 'color', colors: ['#224466'] } } }), W('g', 'gauge', 30, 105, 80, 80, {}, { parent: 'box' }), W('ac', 'accordion', 120, 108, 95, 76, { title: 'More' }, { parent: 'box' }), W('chk', 'checkbox', 126, 150, 84, 26, { text: 'On' }, { parent: 'ac' }),
		W('shut', 'accordion', 5, 210, 230, 90, { title: 'Closed', open: false }), W('x', 'label', 20, 250, 80, 20, { text: 'Not seen' }, { parent: 'shut' })]],
	['menu', [
		W('mn', 'menu', 0, 0, 240, 160, { title: 'Settings', items: ':wifi: Network\nDisplay\nAbout' }), W('ip', 'textarea', 10, 50, 200, 40, { text: '10.0.0.2' }, { parent: 'mn', page: 0 }), W('ab', 'label', 10, 60, 200, 24, { text: 'Version 1' }, { parent: 'mn', page: 2 }),
		W('tl', 'tileview', 0, 165, 240, 80, { tiles: 2 }), W('t0', 'button', 20, 180, 90, 40, { text: 'Tile 1' }, { parent: 'tl', page: 0 }), W('t1', 'button', 60, 190, 90, 40, { text: 'Tile 2' }, { parent: 'tl', page: 1 }),
		W('lst', 'list', 5, 250, 200, 66, {}), W('sb', 'scrollbar', 215, 250, 12, 66, { target: 'lst' })]],
	['data', [
		W('c1', 'chart', 5, 5, 110, 80, { min: -10, max: 200, sample: false, series: 2 }), W('sp1', 'sparkline', 120, 5, 110, 40, { min: 0, max: 50, sample: false }), W('sc', 'scope', 5, 90, 230, 80, { sample: false }), W('pn', 'pin', 5, 175, 120, 140, { code: '1234', ok: false }), W('im', 'image', 140, 180, 64, 64, { tint: '#ff0000', file: '/no/such.gif' }), W('im2', 'image', 140, 250, 64, 64, { tint: '#000000' })]],
	['hold', [
		W('gr', 'groupbox', 5, 5, 110, 90, { title: 'Motor' }), W('gb', 'button', 15, 40, 80, 36, { text: 'Run' }, { parent: 'gr' }),
		W('sp', 'splitview', 120, 5, 115, 90, { value: 40 }, { space: { left: 2, pad: 3 } }), W('s0', 'label', 125, 20, 30, 24, { text: 'L' }, { parent: 'sp', page: 0 }), W('s1', 'button', 180, 30, 50, 36, { text: 'R' }, { parent: 'sp', page: 1 }),
		W('sv', 'splitview', 5, 100, 110, 90, { split: 'top_bottom', value: 60 }), W('s2', 'switch', 20, 160, 50, 26, {}, { parent: 'sv', page: 1 }),
		W('ca', 'carousel', 120, 100, 115, 90, { pages: 3, value: 1 }), W('c0', 'button', 130, 110, 60, 36, { text: 'A' }, { parent: 'ca', page: 0 }), W('cc', 'button', 150, 110, 60, 36, { text: 'B' }, { parent: 'ca', page: 1 }),
		W('gx', 'gridbox', 5, 195, 230, 60, { cols: 3, gap: 6 }), W('g1', 'button', 5, 195, 73, 26, { text: '1' }, { parent: 'gx' }), W('g2', 'button', 83, 195, 73, 26, { text: '2' }, { parent: 'gx' }), W('g3', 'button', 5, 227, 73, 26, { text: '3' }, { parent: 'gx' }), W('g4', 'button', 5, 227, 73, 26, { text: '4' }, { parent: 'gx' }),
		W('cv', 'chart', 5, 258, 230, 58, {}), W('cb', 'button', 160, 262, 60, 28, { text: 'Zoom' }, { parent: 'cv' }), W('dr', 'drawer', 0, 190, 240, 130, { edge: 'bottom' }), W('db', 'button', 20, 230, 90, 40, { text: 'In it' }, { parent: 'dr' })]],
	['hold2', [
		W('wz', 'wizard', 0, 0, 240, 200, { steps: 'Wi-Fi\nName', value: 1, back: 'Zur\u00fcck' }), W('w0', 'switch', 20, 70, 50, 26, {}, { parent: 'wz', page: 0 }), W('w1', 'textarea', 20, 70, 180, 36, {}, { parent: 'wz', page: 1 }),
		W('st', 'sidetabs', 0, 205, 240, 115, { tabs: ':home: Home\nMotor', value: 0 }), W('t9', 'button', 60, 220, 90, 40, { text: 'Go' }, { parent: 'st', page: 0 }), W('ta', 'knob', 80, 220, 80, 80, {}, { parent: 'st', page: 1 }),
		W('po', 'popup', 20, 60, 200, 160, { title: 'Really?', open: true }), W('pb', 'button', 40, 130, 90, 40, { text: 'Yes' }, { parent: 'po' })]],
	['langs', [
		W('kl1', 'keyboard', 0, 0, 240, 100, { langs: 'hi, bn, en' }), W('kl2', 'keyboard', 0, 105, 240, 100, { langs: 'ur' }), W('urd', 'textarea', 0, 210, 240, 40, { text: 'اردو' }), W('kl3', 'keyboard', 0, 255, 240, 65, { langs: 'fr,de' })]],
	['styled', [W('q1', 'button', 5, 5, 100, 40, { text: 'A' }, { style: 'glow' }), W('q2', 'button', 120, 5, 100, 40, { text: 'B' }, { style: 'glow', look: { normal: { shadow: 0, radius: 2 }, pressed: { fill: 'color', colors: ['#ff0000'] } } }), W('q3', 'card', 5, 60, 230, 60, { title: 'Flat' }, { style: 'flat', look: { normal: { text: '#00ff00' } } }), W('q4', 'switch', 5, 130, 52, 28, {}, { style: 'gone' }),
		W('stc', 'chart', 5, 170, 230, 100, { cursor: true, series: 2 })]],
	['pads', [W('pd', 'paint', 0, 0, 240, 200, {}), W('pe', 'paint', 10, 205, 120, 100, { bar: false, undo: false, paper: '#223344', tool: 'line' }), W('pu', 'button', 140, 210, 90, 40, { text: 'Undo' }, { actions: [{ when: 'click', do: 'undo', to: 'pd' }, { when: 'click', do: 'clear', to: 'pe' }] })]],
	['kanji', [W('kl6', 'keyboard', 0, 0, 240, 160, { langs: 'ja_kanji, si, my' }), W('kl7', 'keyboard', 0, 165, 240, 150, { langs: 'bo, km, lo, dz' })]],
	['zh', [W('kl4', 'keyboard', 0, 0, 240, 150, { langs: 'zh, ko, ja' }), W('kl5', 'keyboard', 0, 160, 240, 150, { langs: 'ta, en', mode: 'symbols' })]],
	['two', [W('jo', 'joystick', 10, 10, 90, 90, {}, { bind: { value: 'jx', value2: 'jy' } }), W('ra', 'range', 10, 120, 200, 24, {}, { bind: { value2: 'jy' } }), W('hu', 'colorpicker', 120, 10, 100, 100, {}, { bind: { value: 'jh' } }), W('say', 'label', 10, 160, 200, 24, { text: '{jx} {jy} {jh}' })]],
], { styles: [{ id: 'glow', name: 'Glow', look: { ms: 100, normal: { fill: 'linear', colors: ['#ff5f6d', '#ffc371'], angle: 20, shadow: 9, shadow_color: '#ff5f6d', outline: 2, outline_color: '#ffffff' } } }, { id: 'flat', name: 'Flat one', look: { normal: { fill: 'color', colors: ['#334455'], border: 3, border_color: '#ffffff', sides: ['left'] } } }], variables: ['jx', 'jy', 'jh'].map((id, i) => ({ id, type: 'number', value: i * 50 })) });

/* used like a person does: tests/export/events_nest.c */
export const nestedApp = () => base('Nested app', [
	['main', [
		W('tv', 'tabview', 0, 0, 240, 150, { tabs: 'A\nB' }), W('plus', 'button', 10, 50, 80, 36, { text: '+30' }, { parent: 'tv', page: 0, actions: [{ when: 'click', do: 'addvar', to: 'temp', value: 30 }] }),
		W('ch', 'chart', 100, 45, 130, 60, { series: 2, sample: false }, { parent: 'tv', page: 0 }), W('ta', 'textarea', 10, 50, 100, 36, {}, { parent: 'tv', page: 1 }), W('tb', 'textarea', 120, 50, 100, 36, {}, { parent: 'tv', page: 1 }), W('bx', 'label', 10, 110, 60, 20, { text: 'Move' }, { parent: 'tv', page: 0 }),
		W('lg', 'log', 0, 155, 120, 70, { text: '' }), W('al', 'alarms', 122, 155, 118, 70, { items: '' }), W('sc', 'scope', 0, 228, 120, 90, { sample: false, traces: 'T\nL' }), W('to_lock', 'button', 130, 280, 100, 36, { text: 'PIN' }, { actions: [{ when: 'click', do: 'screen', to: 'lock' }] }), W('im', 'image', 160, 230, 40, 40)],
		{ films: [{ id: 'intro', steps: [{ widget: 'bx', what: 'x', from: -40, to: 20, at: 0, ms: 200 }] }],
			actions: [{ when: 'open', do: 'film', to: 'intro' }, { when: 'var', var: 'temp', do: 'push', to: 'ch', from: ['temp', 'load'] }, { when: 'var', var: 'temp', do: 'log', to: 'lg', value: 'Temp {temp} C', level: 'ok' },
				{ when: 'var', var: 'temp', if: { op: '>', value: 80 }, do: 'alarm', to: 'al', id: 7, level: 'error', value: 'Hot: {temp}' }, { when: 'var', var: 'temp', if: { op: '>', value: 110 }, do: 'alarm_gone', to: 'al', id: 7 }, { when: 'var', var: 'temp', do: 'tint', to: 'im', value: '#00ff00' },
				{ when: 'every', after: 200, do: 'push', to: 'sc', from: ['temp', 'load'] }, { when: 'every', after: 200, do: 'addvar', to: 'load', value: 3 }] }],
	['lock', [
		W('pn', 'pin', 10, 0, 220, 230, { code: '12' }, { actions: [{ when: 'pin_right', do: 'text', to: 'say', value: 'Open' }, { when: 'pin_wrong', do: 'text', to: 'say', value: 'No' }] }), W('say', 'label', 10, 240, 100, 24, { text: '?' })]],
	['keys', [
		W('ka', 'textarea', 10, 5, 100, 36), W('kb', 'textarea', 120, 5, 100, 36), W('kk', 'keyboard', 0, 160, 240, 160, { target: '*' }), W('li', 'list', 10, 50, 200, 100, { items: 'a\nb\nc\nd\ne\nf\ng' }), W('sb', 'scrollbar', 215, 50, 14, 100, { target: 'li' })]],
], { variables: [{ id: 'temp', type: 'number', value: 25 }, { id: 'load', type: 'number', value: 105, dec: 1 }] });
