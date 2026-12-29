/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Play mode: the design runs in the canvas as on the board. Touch, mouse and
 * keyboard go to zerolag-ui; nothing of it changes the design. */
import { icon } from './icons.js';
import { loadEngine, ENGINES } from '../render/wasm.js';
import { Player } from '../render/player.js';
import { fontPlan } from '../core/text.js';
import { encodePNG } from '../api/png.js';
import { deflate } from '../image/codecs.js';
import { WHEN } from '../core/actions.js';

const $ = (id) => document.getElementById(id);
const KEYS = { ArrowUp: 0x11, ArrowDown: 0x12, ArrowRight: 0x13, ArrowLeft: 0x14, Backspace: 8, Delete: 0x7f, Enter: 10, Home: 2, End: 3 };

export class PlayMode {
	constructor(app) {
		this.app = app;
		this.layer = document.createElement('div');
		this.layer.className = 'play-layer'; this.layer.hidden = true; this.layer.setAttribute('aria-label', 'The running app');
		$('overlay').after(this.layer);
		this.bar = document.createElement('div');
		this.bar.className = 'play-bar'; this.bar.hidden = true;
		$('stage-bar').after(this.bar);
		const at = (e) => { const r = this.layer.getBoundingClientRect(), { w, h } = this.p.design.display; return [(e.clientX - r.left) * w / r.width, (e.clientY - r.top) * h / r.height]; };
		/* mouse and pen: one pointer and hover; touch: up to two fingers */
		this.f = new Map();
		const fingers = () => this.p?.touch([...this.f.values()].slice(0, 2));
		this.layer.addEventListener('pointerdown', (e) => { if (e.button > 0 || this.f.size > 1) return; e.preventDefault(); this.layer.setPointerCapture(e.pointerId); this.f.set(e.pointerId, at(e)); fingers(); });
		this.layer.addEventListener('pointermove', (e) => { if (this.f.has(e.pointerId)) { this.f.set(e.pointerId, at(e)); fingers(); } else if (e.pointerType === 'mouse' && this.p) this.p.hover(...at(e)); });
		this.layer.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !this.f.size) this.p?.hover(-1, -1); });
		for (const n of ['pointerup', 'pointercancel']) this.layer.addEventListener(n, (e) => { if (this.f.delete(e.pointerId)) fingers(); });
		addEventListener('keydown', (e) => {
			if (!this.p || $('dlg').open || e.target.closest?.('input, textarea, select, button')) return;
			if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return this.stop(); }
			if (e.ctrlKey || e.metaKey || e.altKey) return;
			const k = e.key === 'Tab' ? (e.shiftKey ? 0x0b : 9) : KEYS[e.key] ?? ([...e.key].length === 1 ? e.key.codePointAt(0) : 0);
			if (k) { e.preventDefault(); e.stopPropagation(); this.p.key(k, this.knob); }
		}, true);
		app.bus.on('design:changed', () => this.p && this.stop());
		app.bus.on('design:loaded', () => this.p && this.stop());
	}
	get on() { return !!this.p; }

	/* film: an animation to play at once */
	async start(from = this.app.state.screen, film) {
		const app = this.app, d = app.model.design, tk = app.toolkit();
		if (tk.mono) return app.toast('Play works with color screens (zerolag-ui), not with zerolag-ui lite', true);
		if (!app.wasmRenderer) return app.toast('Play needs the WebAssembly engine, which did not load here', true);
		const level = fontPlan(d, tk).level || 0;
		try {
			if (this.x?.level !== level) this.x = { level, e: await loadEngine(new URL(`../../wasm/${ENGINES[level]}.wasm`, import.meta.url)) };
			const p = new Player(this.x.e, JSON.parse(JSON.stringify(d)), tk, { onEvent: (e) => this.said(e), onScreen: () => this.label(), onPicture: (q) => this.picture(q) });
			this.p = p; this.t0 = performance.now(); this.last = '';
			this.knob = 0; p.start(from);
			if (film && p.films.includes(film)) { p.x.zs_play_film_do(p.films.indexOf(film), 0); p.timers.push({ at: 250, a: { do: 'film', to: film } }); }
		} catch (e) { this.p = null; return app.toast('Play: ' + e.message, true); }
		this.off = document.createElement('canvas'); this.off.width = d.display.w; this.off.height = d.display.h;
		document.body.classList.add('playing');
		this.layer.hidden = this.bar.hidden = false;
		this.label(); app.canvas.render();
		const p = this.p, step = () => { if (this.p !== p) return; if (p.tick(performance.now() - this.t0)) this.draw(); requestAnimationFrame(step); };
		step();
	}
	stop() {
		this.p = null; this.f.clear();
		document.body.classList.remove('playing');
		this.layer.hidden = this.bar.hidden = true;
		this.app.canvas.render(); $('tg-play')?.focus({ preventScroll: true });
	}
	draw() {
		const cv = this.app.canvas.cv, c = cv.getContext('2d'), { w, h } = this.p.design.display;
		this.off.getContext('2d').putImageData(new ImageData(this.p.pixels().slice(), w, h), 0, 0);
		c.setTransform(cv.width / w, 0, 0, cv.height / h, 0, 0); c.imageSmoothingEnabled = false; c.drawImage(this.off, 0, 0);
	}
	/* the action "take a picture": the board writes a .bmp, here it is a .png download */
	async picture(q) {
		const a = document.createElement('a'), name = q.name.split('/').pop().replace(/\.bmp$/i, '') + '.png';
		a.href = URL.createObjectURL(new Blob([await encodePNG(q.rgba, q.w, q.h, deflate)], { type: 'image/png' })); a.download = name;
		document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
		this.last = `Picture ${name}, ${q.w} × ${q.h}`; this.label();
	}
	/* knobs of the design's groups: turn left, press, turn right */
	knobs() {
		const G = [...new Set((this.p.screen?.widgets || []).map((w) => w.group).filter(Boolean))].sort(), box = this.bar.querySelector('.knobs'), key = G.join();
		if (box.dataset.g === key) return;
		box.dataset.g = key; box.innerHTML = G.map((g) => `<span class="knob" role="group" aria-label="Knob ${g}"><small>Knob ${g}</small><button type="button" data-k="11" title="Knob ${g}: turn left (go back)">‹</button><button type="button" data-k="20" title="Knob ${g}: value down">−</button><button type="button" data-k="10" title="Knob ${g}: press">●</button><button type="button" data-k="19" title="Knob ${g}: value up">+</button><button type="button" data-k="9" title="Knob ${g}: turn right (go on)">›</button></span>`).join('');
		for (const [i, s] of [...box.children].entries()) for (const b of s.querySelectorAll('button')) b.onclick = () => { this.knob = G[i]; this.p?.key(+b.dataset.k, G[i]); };
	}
	said(e) { if (e.when === 'held' || e.when === 'repeat') return; this.last = `${e.widget || 'Screen'}: ${WHEN[e.when][0].split(' (')[0].toLowerCase()}${e.when === 'change' ? (Array.isArray(e.value) ? ' to ' + e.value.join(', ') : ' to ' + e.value) : ''}`; this.label(); }
	label() {
		if (!this.p) return;
		if (!this.bar.firstChild) { this.bar.innerHTML = `<b></b><span role="status"></span><span class="knobs"></span><button class="btn" type="button">${icon('stop')} Stop</button>`; this.bar.querySelector('.btn').onclick = () => this.stop(); }
		this.bar.querySelector('b').textContent = this.p.screen?.name || '';
		this.bar.querySelector('[role=status]').textContent = this.last || 'Touch it: it works as on the board';
		this.knobs();
	}
}
