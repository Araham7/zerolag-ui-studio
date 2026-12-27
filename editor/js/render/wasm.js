/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* WebAssembly renderer: the real zerolag-ui C code (full and lite edition),
 * compiled to editor/wasm/zerolag-ui.wasm, draws the screen. The picture has
 * the board's own pixels (RGB565 colors, the toolkit's fonts and shapes).
 * It has the same interface as the JS canvas renderer and falls back to it
 * when the .wasm file cannot be loaded or a screen is too big. */

import { buildScene } from './scene.js';
import { Pen, drawUnknown } from './draw.js';

export async function loadEngine(url) {
	const res = await fetch(url);
	if (!res.ok) throw new Error('engine: ' + res.status);
	const bytes = await res.arrayBuffer();
	const { instance } = await WebAssembly.instantiate(bytes, {});
	const x = instance.exports;
	x._initialize?.();
	return x;
}

export class WasmRenderer {
	constructor(fallback, engine) {
		this.js = fallback;
		this.x = engine;
		this.id = 'wasm';
		this.name = 'zerolag-ui in WebAssembly (board pixels)';
		this.enc = new TextEncoder();
		this.last = '';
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
		const scene = buildScene(design, screen, tk, th);
		if (scene === this.last && this.off) return this.off;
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
		return this.off;
	}

	draw(ctx, design, screen) {
		if (this.failed > 3) return this.js.draw(ctx, design, screen);
		const off = this.frame(design, screen);
		if (!off) return this.js.draw(ctx, design, screen);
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
