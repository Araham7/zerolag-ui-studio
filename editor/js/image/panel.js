/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The Images panel: open a picture (file, drag and drop, paste, PDF page),
 * draw an icon, and the pictures of this design. */

import { isMediaFile, addMediaFile } from '../ui/media.js';
import { Paint } from '../paint/app.js';
import { dragOut } from '../ui/dragout.js';
import { updateWidgets } from '../core/commands.js';
import { assetsOf as assets } from '../core/online.js';
import { image, mapPixels } from './ops.js';
import { putImage, putDrawnIcon, dropImage } from './design.js';
import { pixelFormat, readC } from './formats.js';
import { openFile, openPdf, toCanvas, ACCEPT } from './open.js';
import { imageFrames, imageBytes } from './store.js';
import { ImageEditor, editDoc } from './editor.js';
import { pasteDialog } from '../ui/clipboard.js';
import { icon } from '../ui/icons.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const kb = (n) => (n < 1024 ? n + ' B' : (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB');

export class ImagesPanel {
	constructor(app) {
		this.app = app; this.el = $('images'); this.editor = new ImageEditor(app); app.paint = new Paint(app); this.first = new Map();
		app.bus.on('design:loaded', () => { this.first.clear(); this.build(); });
		app.bus.on('toolkit:changed', () => this.build());
		app.bus.on('design:changed', () => { if (this.was !== app.model.design.assets) this.build(); });
		app.bus.on('selection:changed', () => this.hint());
		this.drops();
	}
	shown() { if (this.stale) this.build(true); }
	target() { const s = this.app.selected(); return s.length === 1 && s[0].type === 'image' ? s[0] : null; }
	hint() { const h = this.el.querySelector('.hint'); if (h) { const t = this.target(); h.textContent = t ? `Tap a picture: it goes into "${t.id}".` : 'Tap a picture to put it on the screen.'; } }

	build(now) {
		const d = this.app.model.design; if (!d) return;
		this.was = d.assets;
		if (!now && !this.el.offsetParent) { this.stale = true; return; }
		this.stale = false;
		const list = assets(d).images;
		this.el.innerHTML = `<div class="im-open"><button class="btn primary" type="button" data-i="paint">${icon('brush')} Paint</button><button class="btn" type="button" data-i="open">${icon('image')} Open a picture or PDF</button><small>JPG, PNG, WebP, GIF, SVG, PDF, BMP, TIFF, PSD, QOI, C code… You can also drop a file here, or paste.</small></div>
			<div class="row-btns two"><button class="btn" type="button" data-i="icon">${icon('pen')} Draw an icon</button><button class="btn" type="button" data-i="new">${icon('plus')} Empty picture</button><button class="btn" type="button" data-i="paste">${icon('copy')} Paste</button><button class="btn" type="button" data-i="svg">${icon('export')} SVG code</button></div>
			<h3>In this design${list.length ? ` <small>${kb(list.reduce((a, r) => a + imageBytes(r), 0))}</small>` : ''}</h3>${list.length ? '<p class="hint"></p>' : '<p>No pictures yet. Open one, change it as you like, and press <b>Use in design</b>.</p>'}<div class="im-grid"></div>`;
		const act = { paint: () => this.app.paint.open(), open: () => this.pick(), icon: () => this.drawIcon(), new: () => this.blank(), paste: () => this.paste(), svg: () => this.svg() };
		for (const b of this.el.querySelectorAll('[data-i]')) b.onclick = act[b.dataset.i];
		const g = this.el.querySelector('.im-grid');
		for (const r of list) {
			const c = document.createElement('div'); c.className = 'im-card';
			c.innerHTML = `<button type="button" class="im-pic" title="${esc(r.name)}"></button><div><b>${esc(r.id)}</b><small>${r.w} × ${r.h}, ${esc(pixelFormat(r.fmt).name)}, ${kb(imageBytes(r))}${r.frames.length > 1 ? `, ${r.frames.length} frames` : ''}</small></div><button type="button" class="mini" title="Draw on it in Paint">${icon('brush')}</button><button type="button" class="mini" title="Edit: size, colours, effects">${icon('edit')}</button><button type="button" class="mini" title="Remove">${icon('trash')}</button>`;
			const [pic, , pa, ed, del] = c.children; pa.onclick = () => this.app.paint.openImage(r.id); pic.append(toCanvas(imageFrames(r)[0]));
			dragOut(this.app, pic, { name: r.id, tap: () => this.use(r.id), drop: (at) => this.use(r.id, at), size: () => [r.w, r.h], picture: () => { const c = pic.querySelector('canvas, img'); if (!c) return null; const o = document.createElement('canvas'); o.width = c.naturalWidth || c.width; o.height = c.naturalHeight || c.height; o.getContext('2d').drawImage(c, 0, 0); return o; } }); ed.onclick = () => this.edit(r.id); del.onclick = () => this.remove(r.id);
			g.append(c);
		}
		this.hint();
	}

	/* ------------------------------------------------------------ open */

	pick(done) { const f = document.createElement('input'); f.type = 'file'; f.accept = ACCEPT; f.onchange = () => f.files[0] && this.openFile(f.files[0], done); f.click(); }
	async openFile(file, onDone) {
		const app = this.app;
		try {
			const r = await openFile(file);
			if (r.pdf) { const p = await this.pdf(r); if (!p) return; r.frames = [{ img: p, ms: 100 }]; }
			this.editor.open({ name: r.name, frames: r.frames, svg: r.svg, onDone });
			if (r.small) app.toast('This picture was very big, so it was made smaller (4096 pixels at most).');
			if (r.frames.length > 1) app.toast(`${r.frames.length} frames. Every change is made on all of them.`);
		} catch (e) { app.toast('Not opened: ' + e.message, true); }
	}
	/* which page of a PDF, with a preview */
	async pdf(r) {
		let doc, pw;
		for (;;) {
			try { doc = await openPdf(r.pdf, pw); break; } catch (e) {
				if (!e.password) throw e;
				const a = await this.app.dialog('This PDF has a password', '<div class="f"><span>Password</span><input type="password" name="p" autocomplete="off"></div>', [['cancel', 'Cancel'], ['ok', 'Open', 'primary']]);
				if (a.button !== 'ok') return null; pw = a.data.p;
			}
		}
		try {
			if (doc.pages === 1) return await doc.page(1);
			const p = this.app.dialog(`${r.name}: ${doc.pages} pages`, `<div class="f"><span>Page</span><input type="number" name="n" min="1" max="${doc.pages}" value="1"></div><div class="im-page"></div>`, [['cancel', 'Cancel'], ['ok', 'Open this page', 'primary']]);
			const n = $('dlg').querySelector('[name=n]'), box = $('dlg').querySelector('.im-page'); let job = 0;
			const show = async () => { const j = ++job, v = Math.max(1, Math.min(doc.pages, Math.round(Number(n.value)) || 1)); try { const m = await doc.page(v, 420); if (j === job) box.replaceChildren(toCanvas(m)); } catch { /* page closed */ } };
			n.oninput = show; show();
			const a = await p; if (a.button !== 'ok') return null;
			return await doc.page(Math.max(1, Math.min(doc.pages, Math.round(Number(a.data.n)) || 1)));
		} finally { doc.close(); }
	}
	async paste() {
		const r = await pasteDialog(this.app); if (!r) return;
		if (r.file) this.openFile(r.file); else if (!this.text(r.text)) this.app.toast('This text is not SVG code or a C array of a picture.', true);
	}
	/* pasted text: SVG code or a C array */
	text(s) {
		if (/^\s*(<\?xml|<!--|<svg)/i.test(s) && /<svg/i.test(s)) { this.openFile(new File([s], 'pasted.svg', { type: 'image/svg+xml' })); return true; }
		if (/\{[^{}]*0x/i.test(s)) { let m = null; try { m = readC(s); } catch { /* not an array */ } if (m) { this.editor.open({ name: 'array', frames: [{ img: m, ms: 100 }] }); return true; } }
		return false;
	}
	async svg() {
		const r = await this.app.dialog('Picture from code', '<div class="f stack"><span>SVG code, or a C array of a picture</span><textarea name="t" rows="8" spellcheck="false" placeholder="&lt;svg ...&gt;...&lt;/svg&gt;"></textarea></div>', [['cancel', 'Cancel'], ['ok', 'Open', 'primary']]);
		if (r.button === 'ok' && r.data.t.trim() && !this.text(r.data.t)) this.app.toast('This is not SVG code, and no picture size was found in the C code (it needs a name like logo_W 64, or 64x64).', true);
	}
	async blank() {
		const D = this.app.model.design.display, r = await this.app.dialog('Empty picture', `<div class="f"><span>Width</span><input type="number" name="w" min="1" max="4096" value="${Math.min(128, D.w)}"></div><div class="f"><span>Height</span><input type="number" name="h" min="1" max="4096" value="${Math.min(128, D.h)}"></div><div class="f"><span>Background</span><select name="b"><option value="">See-through</option><option value="#ffffff">White</option><option value="#000000">Black</option></select></div>`, [['cancel', 'Cancel'], ['ok', 'Create', 'primary']]);
		if (r.button !== 'ok') return;
		const n = (v) => Math.max(1, Math.min(4096, Math.round(Number(v)) || 64)), v = r.data.b === '#ffffff' ? 255 : 0;
		this.editor.open({ name: 'picture', tool: 'draw', frames: [{ img: mapPixels(image(n(r.data.w), n(r.data.h)), () => [v, v, v, r.data.b ? 255 : 0]), ms: 100 }] });
	}
	/* the Icon Maker; from: a picture to start with */
	drawIcon(from, name = 'my_icon') { const n = this.app.toolkit().mono ? 16 : 24; this.editor.open({ icon: true, name, frames: [{ img: from || image(n, n), ms: 100 }] }); }

	drops() {
		const has = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
		addEventListener('dragover', (e) => { if (has(e)) { e.preventDefault(); document.body.classList.add('dropping'); } });
		addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dropping'); });
		addEventListener('drop', async (e) => {
			document.body.classList.remove('dropping');
			if (!has(e)) return; e.preventDefault();
			const f = e.dataTransfer.files[0]; if (!f) return;
			if (isMediaFile(f.name)) return addMediaFile(this.app, f);
			if (/\.json$/i.test(f.name) && /"layers"\s*:/.test(await f.text())) return addMediaFile(this.app, f);
			if (/\.json$/i.test(f.name)) { try { const d = await this.app.storage.openFile(f); if (await this.app.confirm('Open this design?', 'It replaces the design that is open now.', 'Open')) this.app.load(d); } catch (x) { this.app.toast('Could not open: ' + x.message, true); } return; }
			this.openFile(f);
		});
		addEventListener('paste', (e) => {
			if (e.target.closest?.('input, textarea') || $('dlg').open || this.app.clip?.length) return;
			const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/'));
			if (f) { e.preventDefault(); this.openFile(f); } else if (this.text(e.clipboardData?.getData('text/plain') || '')) e.preventDefault();
		});
	}

	/* ------------------------------------------------------ the design */

	edit(id, onDone) { const d = this.app.model.design, r = assets(d).images.find((x) => x.id === id), o = this.first.get(id); if (!r) return; this.editor.open(o && o.key === r.frames[0] ? { ...o.doc, id, name: r.name, onDone } : { ...editDoc(d, id), onDone }); }

	/* saves the editor's picture into the design -> its id (throws with a reason) */
	store(id, name, fmt, frames, opts) {
		const app = this.app, svg = this.editor.svg, old = !!id, rec = putImage(this.into(), { id, name, fmt, frames, opts }), nid = rec.id;
		/* the picture as it was before the board's colours, to edit it again */
		this.first.set(nid, { key: rec.frames[0], doc: { frames, svg } });
		if (!old && !this.editor.onDone) app.addWidget('image', null, { src: nid }, { w: rec.w, h: rec.h }); else app.toast(old ? 'Picture updated' : 'Picture added');
		return nid;
	}
	/* on the screen, or into the selected Image widget */
	use(id, at = null) {
		const app = this.app, r = assets(app.model.design).images.find((x) => x.id === id), w = at ? null : this.target();
		if (!w) return app.addWidget('image', at, { src: id }, { w: r.w, h: r.h });
		app.run(updateWidgets(app.state.screen, [{ id: w.id, before: { 'props.src': w.props.src, w: w.w, h: w.h }, after: { 'props.src': id, w: r.w, h: r.h } }], 'Picture'));
		app.toast(`"${id}" is now in ${w.id}`);
	}
	remove(id) { dropImage(this.into(), id); this.app.toast('Picture removed (undo brings it back)'); }
	storeIcon(name, m) { return putDrawnIcon(this.into(), name, m); }
	into() { const app = this.app; return { design: app.model.design, run: (c) => app.run(c) }; }
	/* an icon of the design, in the Icon Maker (as a new one) */
	editIcon(id) {
		const ic = assets(this.app.model.design).icons.find((x) => x.id === id), n = 24, u = Uint8Array.from(atob(ic.px[n] || ic.px[48]), (c) => c.charCodeAt(0)), N = ic.px[n] ? n : 48;
		this.drawIcon(mapPixels(image(N, N), (r, g, b, a, x, y) => [255, 255, 255, ((u[y * (N >> 1) + (x >> 1)] >> (x & 1 ? 0 : 4)) & 15) * 17]), ic.name + ' 2');
	}
}
