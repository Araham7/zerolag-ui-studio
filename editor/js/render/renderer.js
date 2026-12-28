/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Renderer interface. The editor only calls these methods, so the
 * WebAssembly renderer (wasm.js: the real zerolag-ui C code) and this JS
 * canvas renderer (the fallback) can replace each other:
 *
 *   renderer.draw(ctx, design, screen)   draw one screen (ctx is already
 *                                        scaled to design pixels)
 *   renderer.theme(design)                            colors + sizes in use
 */

import { themeOf } from '../core/theme.js';
import { Pen, drawers, drawUnknown } from './draw.js';
import { buildOrder, isSeen } from '../core/nest.js';

const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));

/* the theme colours with the widget's own ones in their place (the quick drawing only comes close) */
function widgetColours(c, p, def) {
	let o = p.text_color ? { ...c, text: p.text_color } : c;
	for (const d of def?.props || []) if (d.part && d.from && p[d.key]) o = { ...o, [d.from]: p[d.key] };
	return o;
}

export class CanvasRenderer {
	constructor(registry) {
		this.reg = registry;
		this.id = 'js-canvas';
		this.name = 'JS canvas (phase 1 placeholder)';
	}

	toolkit(design) { return this.reg.toolkits.get(design.toolkit) || [...this.reg.toolkits.values()][0]; }

	widgetDef(design, type) { return this.toolkit(design)?.widgets.find((w) => w.type === type); }

	theme(design) {
		const tk = this.toolkit(design);
		const th = themeOf(design, tk);
		const m = tk.metrics(design.display.w, design.display.h);
		return { ...m, ...th, c: { ...th.c }, radius: th.radius === 255 ? 0 : th.radius || m.radius, mono: !!(tk.mono || th.mono) };
	}

	draw(ctx, design, screen) {
		const t = this.theme(design), { w: W, h: H } = design.display;
		const P = new Pen(ctx, t);
		ctx.save();
		ctx.globalAlpha = 1;
		ctx.fillStyle = t.c.bg;
		ctx.fillRect(0, 0, W, H);
		for (const w of buildOrder(screen)) {
			if (!isSeen(screen, w, this.pages)) continue;
			const def = this.widgetDef(design, w.type);
			const props = {};
			for (const p of def?.props || []) props[p.key] = p.default;
			Object.assign(props, w.props);
			P.c = widgetColours(t.c, props, def);
			ctx.save();
			ctx.translate(Math.round(w.x), Math.round(w.y));
			ctx.beginPath(); ctx.rect(-1, -1, w.w + 2, w.h + 2); ctx.clip();
			if (w.disabled) ctx.globalAlpha = 0.45;
			try {
				const fn = def && drawers[def.draw || def.type];
				fn ? fn(P, w.w, w.h, props) : drawUnknown(P, w.w, w.h, w.type);
			} catch (e) { console.error('draw ' + w.type, e); drawUnknown(P, w.w, w.h, w.type); }
			ctx.restore();
		}
		ctx.restore();
		if (t.mono) this.toOled(ctx, W, H, t);
		return t;
	}

	/* An OLED pixel is on or off: turn the drawing into 1-bit pixels. */
	toOled(ctx, W, H, t) {
		const img = ctx.getImageData(0, 0, W, H), d = img.data;
		const ink = hex(t.ink || '#ffffff'), top = t.top ? hex(t.top) : null;
		for (let i = 0; i < d.length; i += 4) {
			const on = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 > 70;
			const y = (i / 4 / W) | 0, col = top && y < 16 ? top : ink;
			d[i] = on ? col[0] : 0; d[i + 1] = on ? col[1] : 0; d[i + 2] = on ? col[2] : 0; d[i + 3] = 255;
		}
		ctx.putImageData(img, 0, 0);
	}
}
