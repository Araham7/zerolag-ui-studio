/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Parts of the properties panel: spacing and knob group of a widget; animations of a screen;
 * the speed monitor, a .ttf font for the board, and more displays. One undo step per change. */
import { icon } from './icons.js';
import { SPACE, spaceProblem } from '../core/space.js';
import { MOVES, EASES, canMove, filmLength, filmsProblem } from '../core/films.js';
import { isCName, createDesign, MAX_DISPLAYS } from '../core/model.js';
import { updateDesign, setDisplays } from '../core/commands.js';
import { FONTS_DEFAULT, findTtf, ttfProblem, ttfRam, b64 } from '../core/text.js';
import { toCName } from '../core/model.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const opt = (v, label, cur) => `<option value="${esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${esc(label)}</option>`;
const row = (label, html) => `<div class="act-row"><span>${label}</span>${html}</div>`;
const open = { space: false, films: false, displays: false, ttf: false };
const fold = (key, title, note, body) => `<details class="parts" data-fm="${key}"${open[key] ? ' open' : ''}><summary>${title}${note ? ` <small>${esc(note)}</small>` : ''}</summary>${body}</details>`;
const folds = (el) => { for (const x of el.querySelectorAll('[data-fm] > summary')) x.addEventListener('click', () => { open[x.parentElement.dataset.fm] = !x.parentElement.open; }); };

/* ------------------------------------------------- one widget */
const INSIDE = new Set('label textarea card list container dropdown table alert settings_row tile menu window accordion chip badge appbar bottomnav pin chart sparkline scope log keyboard'.split(' '));
export function spaceForm(app, w) {
	if (app.toolkit().mono) return '';
	const s = w.space || {}, n = Object.keys(s).length;
	const f = (k, label) => `<label>${label}<input type="number" inputmode="numeric" data-sp="${k}" min="0" max="${SPACE[k][1].max}" value="${s[k] ?? ''}" placeholder="–" aria-label="${SPACE[k][0]}"></label>`;
	return fold('space', 'Spacing', n ? `${n} of your own` : '', `
		<p class="sub">Padding: inside, from the edge to the text</p><div class="xywh three">${f('pad', 'Sides')}${f('pad_v', 'Top, bottom')}${f('gap', 'Gap')}</div>
		${INSIDE.has(w.type) ? '' : '<p class="hint">Here padding changes little: this widget draws its own inside, or keeps its text in the middle.</p>'}
		<p class="sub">Margin: outside, to its neighbours</p><div class="xywh">${f('left', 'Left')}${f('top', 'Top')}${f('right', 'Right')}${f('bottom', 'Bottom')}</div>
		<p class="sub">Limits of its size</p><div class="xywh">${f('min_w', 'Min W')}${f('min_h', 'Min H')}${f('max_w', 'Max W')}${f('max_h', 'Max H')}</div>
		<p class="hint">In px. Empty = as the theme has it. X, Y, W, H above are with the margins.</p>
		${n ? '<div class="row-btns"><button class="btn" type="button" data-sp-clear>All back to the theme</button></div>' : ''}`)
		+ `<div class="f"><span>Knob group</span><select data-group aria-label="Knob group">${opt(0, 'None', w.group || 0)}${Array.from({ length: 9 }, (_, i) => opt(i + 1, 'Knob ' + (i + 1), w.group || 0)).join('')}</select></div>`;
}
export function bindSpace(app, el, w, put) {
	folds(el);
	for (const f of el.querySelectorAll('[data-sp]')) f.onchange = () => {
		const n = { ...w.space }, k = f.dataset.sp;
		if (f.value === '') delete n[k]; else n[k] = Math.max(0, Math.min(+f.max, Math.round(+f.value || 0)));
		const bad = spaceProblem(n); if (bad) { f.classList.add('bad'); return app.toast(bad, true); }
		put({ space: w.space }, { space: Object.keys(n).length ? n : undefined });
	};
	const c = el.querySelector('[data-sp-clear]'); if (c) c.onclick = () => put({ space: w.space }, { space: undefined });
	const g = el.querySelector('[data-group]'); if (g) g.onchange = () => put({ group: w.group }, { group: +g.value || undefined });
}

/* ------------------------------------------------- animations of a screen */
const START = { x: [-100, 0], y: [-60, 0], opacity: [0, 100], angle: [0, 360], zoom: [50, 100], turn: [0, 360], grow: [0, 100], blur: [20, 0] };
export function filmsForm(app, s) {
	if (app.toolkit().mono) return '';
	const F = s.films || [], num = (k, v, label, min, max) => `<input type="number" data-q="${k}" value="${v}" min="${min}" max="${max}" aria-label="${label}">`;
	return fold('films', 'Animations', F.length || '', `${F.length ? '' : '<p class="hint">Move, fade, turn or count several widgets on one time line. Then start it with an event: "Play an animation".</p>'}` + F.map((f, i) => `<div class="act" data-film="${i}">
		${row('Name', `<input type="text" data-f="id" value="${esc(f.id)}" spellcheck="false" aria-label="Name"><button class="mini" type="button" data-f-del title="Delete this animation">${icon('trash')}</button>`)}
		${row('Again', `<input type="checkbox" data-f="repeat"${f.repeat ? ' checked' : ''} aria-label="Again and again">`)}
		${f.steps.map((q, k) => {
			const w = s.widgets.find((x) => x.id === q.widget);
			return `<div class="step" data-step="${k}">${row('Widget', `<select data-q="widget" aria-label="Widget">${w ? '' : opt(q.widget, q.widget + ' (gone)', q.widget)}${s.widgets.filter((x) => x.type !== 'shade').map((x) => opt(x.id, x.id, q.widget)).join('')}</select><button class="mini" type="button" data-q-del title="Delete this step">${icon('close')}</button>`)}
			${row('What', `<select data-q="what" aria-label="What">${Object.entries(MOVES).filter(([m]) => m === q.what || !w || canMove(m, w.type)).map(([m, l]) => opt(m, l, q.what)).join('')}</select>`)}
			${row('From, to', num('from', q.from, 'From', -100000, 100000) + num('to', q.to, 'To', -100000, 100000))}
			${row('Start, ms', num('at', q.at || 0, 'Starts after (ms)', 0, 600000) + num('ms', q.ms ?? 400, 'Takes (ms)', 0, 600000))}
			${row('How', `<select data-q="ease" aria-label="How">${Object.entries(EASES).map(([m, l]) => opt(m, l, q.ease || 'out')).join('')}</select>`)}
			${q.ease === 'curve' ? '<div class="xywh">' + (q.curve || [0.4, 0, 0.2, 1]).map((v, n) => `<label>${['X1', 'Y1', 'X2', 'Y2'][n]}<input type="number" step="0.05" data-c="${n}" value="${v}" min="${n % 2 ? -8 : 0}" max="${n % 2 ? 8 : 1}" aria-label="Curve ${['x1', 'y1', 'x2', 'y2'][n]}"></label>`).join('') + '</div>' : ''}</div>`;
		}).join('')}
		<div class="row-btns"><button class="btn" type="button" data-q-add>${icon('plus')} Add step</button><button class="btn" type="button" data-f-try>${icon('play')} Try it</button></div><p class="hint">${filmLength(f)} ms in all.</p></div>`).join('')
		+ `<div class="row-btns"><button class="btn" type="button" data-f-add${s.widgets.length ? '' : ' disabled'}>${icon('plus')} Add animation</button></div>`);
}
export function bindFilms(app, el, s, put) {
	const F = s.films || [], copy = () => JSON.parse(JSON.stringify(F)), add = el.querySelector('[data-f-add]');
	if (!add) return;
	const save = (n, extra) => { const bad = filmsProblem(app.model.design, s, n, isCName); if (bad) { app.toast(bad, true); return app.props.render(); } put({ films: s.films, ...(extra ? { actions: s.actions } : {}) }, { films: n.length ? n : undefined, ...(extra || {}) }); };
	const step = (w) => ({ widget: w.id, what: 'x', from: START.x[0], to: START.x[1], at: 0, ms: 400, ease: 'out' });
	add.onclick = () => { const names = new Set(app.model.design.screens.flatMap((q) => (q.films || []).map((f) => f.id))); let i = 1; while (names.has('move_' + i)) i++; save([...copy(), { id: 'move_' + i, steps: [step(s.widgets[0])] }]); };
	for (const box of el.querySelectorAll('[data-film]')) {
		const i = +box.dataset.film, on = (q, f) => { const e = box.querySelector(q); if (e) e.onclick = f; };
		on('[data-f-del]', () => save(copy().filter((_, k) => k !== i)));
		on('[data-q-add]', () => { const n = copy(), last = n[i].steps.at(-1); n[i].steps.push(last ? { ...last, at: (last.at || 0) + (last.ms ?? 400) } : step(s.widgets[0])); save(n); });
		on('[data-f-try]', () => app.play.start(s.id, F[i].id));
		for (const f of box.querySelectorAll('[data-f]')) f.onchange = () => {
			const n = copy(), was = n[i].id;
			if (f.dataset.f === 'repeat') { if (f.checked) n[i].repeat = true; else delete n[i].repeat; return save(n); }
			n[i].id = f.value.trim(); if (n[i].id === was) return;
			/* events that play it follow the name */
			const ch = (l) => l?.map((a) => (a.do.startsWith('film') && a.to === was ? { ...a, to: n[i].id } : a)), bad = filmsProblem(app.model.design, s, n, isCName);
			if (bad) { f.classList.add('bad'); return app.toast(bad, true); }
			const wid = s.widgets.map((w) => (w.actions ? { ...w, actions: ch(w.actions) } : w));
			put({ films: s.films, actions: s.actions, widgets: s.widgets }, { films: n, actions: ch(s.actions), widgets: wid });
		};
		for (const b of box.querySelectorAll('[data-step]')) {
			const k = +b.dataset.step;
			b.querySelector('[data-q-del]').onclick = () => { const n = copy(); n[i].steps.splice(k, 1); save(n); };
			for (const f of b.querySelectorAll('[data-q]')) f.onchange = () => {
				const n = copy(), q = n[i].steps[k], key = f.dataset.q;
				q[key] = f.type === 'number' ? Math.max(+f.min, Math.min(+f.max, Math.round(+f.value || 0))) : f.value;
				if (key === 'ease') { if (f.value === 'curve') q.curve = [0.4, 0, 0.2, 1]; else delete q.curve; }
				const w = s.widgets.find((x) => x.id === q.widget);
				if (key === 'widget' && w && !canMove(q.what, w.type)) { q.what = 'x'; [q.from, q.to] = START.x; }
				if (key === 'what') [q.from, q.to] = START[f.value] || [Number(w?.props.min) || 0, Number(w?.props.max ?? 100)];
				save(n);
			};
			for (const f of b.querySelectorAll('[data-c]')) f.onchange = () => { const n = copy(), c = n[i].steps[k].curve; c[+f.dataset.c] = Math.max(+f.min, Math.min(+f.max, +f.value || 0)); save(n); };
		}
	}
}

/* ------------------------------------------------- the design: monitor and displays */
export function runForm(app) {
	const m = app.model, d = m.design, all = [m.root, ...(m.root.displays || [])];
	if (app.toolkit().mono) return '';
	return `<h3>When the app runs</h3><div class="f"><span>Speed monitor</span><input type="checkbox" data-monitor${d.monitor ? ' checked' : ''}></div><p class="hint">Pictures a second, draw time and memory in the corner, in Play and on the board. For the time you develop.</p>`
		+ fold('displays', 'Displays', all.length > 1 ? all.length : '', `<p class="hint">Two or three displays on one board: each has its own screens and theme. A number variable with the same name on two of them is one value.</p>
		${all.map((q, i) => `<div class="act">${row(`Display ${i + 1}`, `<b class="grow">${esc(i ? q.meta.name : q.meta.name)}</b>${i ? `<button class="mini" type="button" data-d-del="${i}" title="Delete display ${i + 1}">${icon('trash')}</button>` : ''}`)}<p class="hint">${q.display.w} × ${q.display.h}, ${q.screens.length} screen${q.screens.length > 1 ? 's' : ''}${i ? `, names in C start with ui${i + 1}_` : ''}</p>
			${i === m.at ? '<p class="hint"><b>Open now</b></p>' : `<div class="row-btns"><button class="btn" type="button" data-d-open="${i}">Open</button></div>`}</div>`).join('')}
		${all.length < MAX_DISPLAYS ? `<div class="row-btns"><button class="btn" type="button" data-d-add>${icon('plus')} Add display</button></div>` : ''}`);
}
export function bindRun(app, el) {
	const m = app.model, d = m.design, mon = el.querySelector('[data-monitor]'); if (!mon) return;
	folds(el);
	mon.onchange = () => app.run(updateDesign({ monitor: d.monitor }, { monitor: mon.checked || undefined }, 'Speed monitor'));
	for (const b of el.querySelectorAll('[data-d-open]')) b.onclick = () => m.openDisplay(+b.dataset.dOpen);
	for (const b of el.querySelectorAll('[data-d-del]')) b.onclick = () => { const i = +b.dataset.dDel, n = m.root.displays.filter((_, k) => k !== i - 1); m.openDisplay(0); app.run(setDisplays(m.root.displays, n.length ? n : undefined, 'Delete display')); app.toast(`Display ${i + 1} deleted. Undo brings it back.`); };
	const add = el.querySelector('[data-d-add]'); if (!add) return;
	add.onclick = async () => {
		const B = [...app.reg.boards.values()].filter((b) => b.toolkit === 'zerolag-ui');
		const r = await app.dialog('Add a display', `<div class="f"><span>Name</span><input type="text" name="name" value="Display ${(m.root.displays || []).length + 2}" required></div>
			<div class="f"><span>Screen like</span><select name="board">${B.map((b) => opt(b.id, b.custom ? 'Own size' : `${b.name} (${b.w} × ${b.h})`, 'esp32-gc9a01-240x240-round')).join('')}</select></div>
			<div class="xywh"><label>Own width<input type="number" name="w" min="16" max="4096" value="240"></label><label>Own height<input type="number" name="h" min="8" max="4096" value="240"></label></div>
			<p class="hint">Width and height count only for "Own size". The export puts the second display on the same SPI bus with its own CS, DC and RST pins.</p>`, [['cancel', 'Cancel'], ['ok', 'Add', 'primary']]);
		if (r?.button !== 'ok') return;
		const b = app.reg.boards.get(r.data.board), lim = (v, a) => Math.max(a, Math.min(4096, Math.round(+v || 240)));
		const n = createDesign({ name: r.data.name || 'Display', board: b.id, toolkit: 'zerolag-ui', theme: m.root.theme, shape: b.shape, screen: b.custom ? { w: lim(r.data.w, 16), h: lim(r.data.h, 8), color: m.root.display.color } : { w: b.w, h: b.h, color: b.color } });
		m.openDisplay(0);
		const old = m.root.displays || [];
		app.run(setDisplays(m.root.displays, [...old, n], 'Add display')); m.openDisplay(old.length + 1);
	};
}

/* ------------------------------------------------- a .ttf that the board reads itself */
export function ttfForm(app) {
	const d = app.model.design, t = findTtf(d);
	const ram = t && Math.ceil(ttfRam(t, Object.values(app.toolkit().metrics(d.display.w, d.display.h).font)) / 1024);
	return fold('ttf', 'Font file on the board (.ttf, .otf)', t?.name || '', `<p class="hint">The board makes the letters itself, from flash or the SD card. For small boards the fonts above are better: they need no RAM.</p>${t ? `
		${row('Font', `<b class="grow">${esc(t.name)}</b><button class="mini" type="button" data-t-del title="Take it away">${icon('trash')}</button>`)}
		${row('Read from', `<select data-t="from" aria-label="Read from">${opt('flash', 'The program (flash)', t.from)}${opt('file', 'A file (SD card)', t.from)}</select>`)}
		${t.from === 'file' ? row('File', `<input type="text" data-t="path" value="${esc(t.path)}" maxlength="80" spellcheck="false" aria-label="File">`) + '<p class="hint">Copy the font there. When it is missing, zerolag-ui\'s font stays.</p>' : ''}
		${row('Letters', `<select data-t="letters" aria-label="Letters">${opt('basic', 'A-Z, digits, signs', t.letters)}${opt('latin', 'Also Western Europe', t.letters)}${opt('own', 'Only these', t.letters)}</select>`)}
		${t.letters === 'own' ? row('These', `<input type="text" data-t="own" value="${esc(t.own)}" aria-label="These letters">`) : ''}
		<p class="hint">About ${ram} KB RAM on the board${t.from === 'flash' ? ` and ${Math.round(t.data.length * 3 / 4096)} KB flash` : ''}.</p>` : ''}<div class="row-btns"><button class="btn" type="button" data-t-pick>${icon('font')} ${t ? 'Another file' : 'Choose a .ttf file'}</button></div>`);
}
export function bindTtf(app, el) {
	const pick = el.querySelector('[data-t-pick]'); if (!pick) return;
	const d = app.model.design, F = { ...FONTS_DEFAULT, ...d.fonts }, put = (ttf, list) => { const { ttf: _, ...rest } = F; app.run(updateDesign({ 'assets.ttf': d.assets.ttf, fonts: d.fonts }, { 'assets.ttf': list, fonts: ttf ? { ...rest, ttf } : rest }, 'Font of the board')); };
	pick.onclick = () => {
		const f = document.createElement('input'); f.type = 'file'; f.accept = '.ttf,.otf,font/ttf,font/otf';
		f.onchange = async () => {
			const x = f.files[0]; if (!x) return;
			const u = new Uint8Array(await x.arrayBuffer()), bad = ttfProblem(u); if (bad) return app.toast('Font not added: ' + bad, true);
			const name = x.name.replace(/\.\w+$/, ''); let id = toCName(name, 'font').replace(/^_+/, '').slice(0, 27) || 'font'; if (!/^[a-z]/.test(id)) id = 'f_' + id; if ((d.assets.fonts || []).some((q) => q.id === id)) id += '_ttf';
			open.ttf = true; put({ from: 'flash', path: '/sdcard/font.ttf', letters: 'basic', ...F.ttf, id }, [{ id, name, license: 'your font file ' + x.name + ': its own license applies', data: b64(u) }]);
		};
		f.click();
	};
	const del = el.querySelector('[data-t-del]'); if (del) del.onclick = () => put(null, undefined);
	for (const f of el.querySelectorAll('[data-t]')) f.onchange = () => { const t = { ...F.ttf, [f.dataset.t]: f.value.trim() || F.ttf[f.dataset.t] }; if (t.letters === 'own' && !t.own) t.own = '0123456789.,:-+% '; put(t, d.assets.ttf); };
}
