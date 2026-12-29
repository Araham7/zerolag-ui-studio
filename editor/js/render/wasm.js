/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* WebAssembly renderer: the real zerolag-ui C code (full and lite edition),
 * compiled to editor/wasm/zerolag-ui.wasm, draws the screen. The picture has
 * the board's own pixels (RGB565 colors, the toolkit's fonts and shapes).
 * It has the same interface as the JS canvas renderer and falls back to it
 * when the .wasm file cannot be loaded or a screen is too big. */

import { buildScene } from './scene.js';
import { fontPlan, assetBlob } from '../core/text.js';
import { Pen, drawUnknown } from './draw.js';
import { followFlow, areaOf } from '../core/nest.js';

export async function loadEngine(url) {
	const res = await fetch(url);
	if (!res.ok) throw new Error('engine: ' + res.status);
	const bytes = await res.arrayBuffer();
	const { instance } = await WebAssembly.instantiate(bytes, {});
	const x = instance.exports;
	x._initialize?.();
	return x;
}

/* Gives the engine the design's own fonts and icons. Only sends them again
 * when they changed. x: engine exports. */
const tags = new WeakMap(); let lastTag = 0;
const tag = (o) => { if (!o) return ''; if (!tags.has(o)) tags.set(o, ':' + ++lastTag); return tags.get(o); };
export function sendAssets(x, design, plan) {
	const key = plan.fonts.join() + '|' + plan.icons.join() + '|' + plan.images.join() + '|' + (plan.media || []).map((id) => id + tag(design.assets.media.find((m) => m.id === id))).join() + (plan.ttf ? '|' + plan.ttf.id + plan.ttf.letters : '');
	if (x === sendAssets.x && design.assets === sendAssets.a && key === sendAssets.k) return true;
	const blob = plan.fonts.length || plan.icons.length || plan.images.length || plan.media?.length || plan.ttf ? assetBlob(design, plan) : null;
	if (blob && blob.length > x.zs_assets_max()) return false;
	if (blob) new Uint8Array(x.memory.buffer, x.zs_assets_buf(), blob.length).set(blob);
	const ok = x.zs_assets(blob ? blob.length : 0) === 0;
	sendAssets.x = x; sendAssets.a = design.assets; sendAssets.k = ok ? key : null;
	return ok;
}

/* one picture with engine x: { rgba, w, h } or null (Command API, tests) */
export function engineDraw(x, scene, design, plan) {
	if (design && plan && !sendAssets(x, design, plan)) return null;
	const buf = new Uint8Array(x.memory.buffer, x.zs_scene_buf(), x.zs_scene_max() + 1);
	const { written, read } = new TextEncoder().encodeInto(scene, buf);
	if (read < scene.length || x.zs_render(written)) return null;
	const w = x.zs_width(), h = x.zs_height();
	return { rgba: new Uint8Array(x.memory.buffer, x.zs_pixels(), w * h * 4).slice(), w, h };
}

export const ENGINES = ['zerolag-ui', 'zerolag-ui-world', 'zerolag-ui-cjk'];

export class WasmRenderer {
	/* more(level): loads a bigger engine (1 = with script fonts, 2 = with CJK too);
	 * ready(): called when it is there and the screen must be drawn again */
	constructor(fallback, engine, more, ready) {
		this.level = 0; this.more = more; this.ready = ready; this.loading = 0;
		this.js = fallback;
		this.x = engine;
		this.id = 'wasm';
		this.name = 'zerolag-ui in WebAssembly (board pixels)';
		this.enc = new TextEncoder();
		this.last = '';
		this.pages = null;      /* { id: page } that the editor shows of tab views, menus... */
		this.still = false;     /* during a drag: rows do not move what is dragged */
		this.off = null;
		this.failed = 0;
	}

	/* the editor also asks these; the JS renderer knows the plugins */
	toolkit(d) { return this.js.toolkit(d); }
	widgetDef(d, type) { return this.js.widgetDef(d, type); }
	theme(d) { return this.js.theme(d); }

	/* draws the screen into its own canvas at 1 design pixel = 1 canvas pixel;
	 * returns that canvas, or null when the engine can't draw it */
	frame(design, screen) {
		const x = this.x, { w: W, h: H } = design.display;
		if (W > x.zs_max_w() || W * H > x.zs_max_px()) return null;
		const tk = this.toolkit(design), th = this.theme(design);
		if (tk.mono && (W > 128 || H > 64)) return null;
		const plan = fontPlan(design, tk, screen);
		if (plan.level > this.level) this.grow(plan.level);
		const scene = buildScene(design, screen, tk, th, false, this.pages);
		if (scene === this.last && this.off && design.assets === this.lastAssets) return this.off;
		sendAssets(x, design, plan);
		const max = x.zs_scene_max();
		const buf = new Uint8Array(x.memory.buffer, x.zs_scene_buf(), max + 1);
		const { written, read } = this.enc.encodeInto(scene, buf);
		if (read < scene.length) return null;
		let r;
		try { r = x.zs_render(written); } catch (e) { console.error('wasm', e); this.failed++; return null; }
		if (r) { console.warn('wasm render', r); return null; }
		if (!this.off || this.off.width !== W || this.off.height !== H) {
			this.off = document.createElement('canvas');
			this.off.width = W; this.off.height = H;
			this.octx = this.off.getContext('2d');
		}
		const px = new Uint8ClampedArray(x.memory.buffer, x.zs_pixels(), W * H * 4);
		this.octx.putImageData(new ImageData(px, W, H), 0, 0);
		this.last = scene;
		this.lastAssets = design.assets;
		return this.off;
	}

	/* a design in Hindi, Urdu, Chinese... needs the engine that has those fonts */
	async grow(level) {
		if (!this.more || this.loading >= level) return;
		this.loading = level;
		try {
			const x = await this.more(level);
			if (level < this.level) return;
			this.x = x; this.level = level; this.last = '';
			this.ready?.();
		} catch (e) { console.warn('engine with more languages not loaded', e); }
	}

	draw(ctx, design, screen) {
		if (this.failed > 3) return this.js.draw(ctx, design, screen);
		const off = this.frame(design, screen);
		if (!off) { this.js.pages = this.pages; return this.js.draw(ctx, design, screen); }
		if (!this.still) followFlow(screen, areaOf(this.x), this.pages);
		ctx.save();
		ctx.imageSmoothingEnabled = false;
		ctx.drawImage(off, 0, 0);
		ctx.restore();
		/* a widget type that this toolkit does not have (after a board change) shows as "?" */
		const t = this.theme(design), tk = this.toolkit(design);
		for (const w of screen.widgets) {
			if (w.hidden || tk.widgets.some((d) => d.type === w.type)) continue;
			ctx.save(); ctx.translate(Math.round(w.x), Math.round(w.y));
			drawUnknown(new Pen(ctx, t), w.w, w.h, w.type);
			ctx.restore();
		}
		return t;
	}

	/* which widget of the last drawn screen has pixel (px, py), as the toolkit sees it */
	hit(screen, px, py) {
		const i = this.x.zs_hit(px | 0, py | 0);
		return i >= 0 ? screen.widgets[i]?.id ?? null : null;
	}
}
