/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Files that the board draws or plays itself: choose or drop one, a video is made into Motion JPEG here in the
 * browser; and the Effects part of the properties. */
import { icon } from './icons.js';
import { MEDIA, readMedia, packMedia, findMedia, mediaBytes, mediaExt, makeAvi } from '../core/media.js';
import { FX, BLENDS, FX_SIDES, cleanFx } from '../core/fx.js';
import { updateDesign, updateWidgets } from '../core/commands.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const size = (n) => (n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const ANY_VIDEO = ['mp4', 'webm', 'mov', 'm4v', 'mkv', 'ogv', '3gp'];
const ext = (n) => (/\.(\w+)$/.exec(n)?.[1] || '').toLowerCase();
export const isMediaFile = (name) => ['avi', 'mjpeg', 'mjpg', 'obj', 'stl', ...ANY_VIDEO].includes(ext(name));

/* ---- the "File" setting of a widget */
export function mediaField(app, p, v) {
	const L = (app.model.design.assets?.media || []).filter((m) => m.kind === p.of), m = L.find((x) => x.id === v), k = 'props.' + p.key;
	return `<div class="f"><span>${esc(p.label)}</span><select data-key="${k}"><option value="">${L.length ? '(choose)' : '(none yet)'}</option>${L.map((x) => `<option value="${esc(x.id)}"${x.id === v ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
		<div class="row-btns"><button class="btn" type="button" data-media="${p.of}">${icon('open')} ${L.length ? 'Another file' : 'Choose a file'}</button>${m ? `<button class="btn" type="button" data-media-del="${esc(m.id)}">${icon('trash')} Remove</button>` : ''}</div>
		${m ? `<p class="hint">${m.w && m.kind !== 'mesh' ? `${m.w} × ${m.h}, ` : ''}${m.info ? esc(m.info) + ', ' : ''}${size(mediaBytes(m))}.</p>` : p.of === 'mesh' ? '<p class="hint">An .obj or .stl file. Set Shape to <b>file</b> to show it.</p>' : p.of === 'video' ? '<p class="hint">Any video your browser can play. Studio makes it into pictures that a board can show.</p>' : ''}`;
}
export function bindMedia(app, el, w) {
	const b = el.querySelector('[data-media]'); if (b) b.onclick = () => pickMedia(app, b.dataset.media, w);
	const del = el.querySelector('[data-media-del]'); if (del) del.onclick = () => { const A = app.model.design.assets, n = A.media.filter((x) => x.id !== del.dataset.mediaDel); app.run(updateDesign({ 'assets.media': A.media }, { 'assets.media': n.length ? n : undefined }, 'Remove file')); };
}
export function pickMedia(app, kind, w) {
	const f = document.createElement('input'); f.type = 'file'; f.accept = kind === 'video' ? 'video/*,.avi,.mjpeg' : MEDIA[kind].ext.map((x) => '.' + x).join();
	f.onchange = () => { if (f.files[0]) addMediaFile(app, f.files[0], w); };
	f.click();
}
/* into the design, and into widget w or a new one */
export async function addMediaFile(app, file, w) {
	if (app.toolkit().mono) return app.toast('SVG, Lottie, video and 3D are for colour screens.', true);
	try {
		let u, name = file.name;
		if (ANY_VIDEO.includes(ext(name)) || (file.type.startsWith('video/') && ext(name) !== 'avi')) { u = await convertVideo(app, file); if (!u) return; name = name.replace(/\.\w+$/, '.avi'); }
		else u = new Uint8Array(await file.arrayBuffer());
		const m = readMedia(u, name), d = app.model.design, rec = packMedia(d, name, m);
		app.run(updateDesign({ 'assets.media': d.assets.media }, { 'assets.media': [...(d.assets.media || []), rec] }, 'Add ' + MEDIA[m.kind].name));
		const set = { src: rec.id, ...(m.kind === 'mesh' ? { shape: 'file' } : {}), ...(m.kind === 'video' ? { file: `/sdcard/${rec.id}.${mediaExt(rec)}` } : {}) }, t = w && app.screen().widgets.find((x) => x.id === w.id);
		if (t && t.type === MEDIA[m.kind].widget) app.run(updateWidgets(app.screen().id, [{ id: t.id, before: Object.fromEntries(Object.keys(set).map((k) => ['props.' + k, t.props[k]])), after: Object.fromEntries(Object.entries(set).map(([k, v]) => ['props.' + k, v])) }], 'File'));
		else { const D = d.display, k = Math.min(1, D.w * .9 / m.w, D.h * .9 / m.h); app.addWidget(MEDIA[m.kind].widget, null, set, { w: Math.max(8, Math.round(m.w * k)), h: Math.max(8, Math.round(m.h * k)) }); }
		app.toast(m.note || `${MEDIA[m.kind].name} added${m.kind === 'video' ? '. The board reads it from its SD card; the export has the file' : ''}`);
	} catch (e) { app.toast(`${file.name}: ${e.message}.`, true); }
}

/* ---- any video the browser plays -> JPEG pictures and 16 bit sound in an .avi */
async function convertVideo(app, file) {
	const v = document.createElement('video'), url = URL.createObjectURL(file); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
	try {
		await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('this browser can not read the video')); });
		const D = app.model.design.display, k = Math.min(1, D.w / v.videoWidth, D.h / v.videoHeight), even = (n) => Math.max(16, Math.round(n / 2) * 2), W = even(v.videoWidth * k), H = even(v.videoHeight * k), long = Math.min(v.duration, 3600);
		const r = await app.dialog('Video for the board', `<p>${v.videoWidth} × ${v.videoHeight}, ${long.toFixed(1)} seconds. A board shows it as JPEG pictures, one after another.</p>
			<div class="f"><span>Width (px)</span><input type="number" name="w" value="${W}" min="16" max="1280"></div><div class="f"><span>Pictures a second</span><input type="number" name="fps" value="12" min="1" max="30"></div>
			<div class="f"><span>Quality (%)</span><input type="number" name="q" value="60" min="10" max="95"></div><div class="f"><span>From (s)</span><input type="number" name="from" value="0" min="0" max="${long}" step="0.1"></div><div class="f"><span>To (s)</span><input type="number" name="to" value="${Math.min(long, 15).toFixed(1)}" min="0" max="${long.toFixed(1)}" step="0.1"></div>
			<label class="f"><span>Sound</span><input type="checkbox" name="sound" checked></label><p class="hint">Small and few pictures are easy for a board; 8 MB is the most in a design.</p>`, [['cancel', 'Cancel'], ['ok', 'Convert', 'primary']]);
		if (r.button !== 'ok') return null;
		const w = even(Math.min(1280, +r.data.w || W)), h = even(w * v.videoHeight / v.videoWidth), fps = Math.max(1, Math.min(30, Math.round(+r.data.fps) || 12)), q = Math.max(.1, Math.min(.95, (+r.data.q || 60) / 100)), a = Math.max(0, +r.data.from || 0), b = Math.min(long, Math.max(a + 1 / fps, +r.data.to || long)), n = Math.max(1, Math.floor((b - a) * fps));
		const c = document.createElement('canvas'), x = c.getContext('2d'), frames = []; c.width = w; c.height = h; let bytes = 0;
		for (let i = 0; i < n; i++) {
			await new Promise((ok) => { let t = setTimeout(ok, 2000); v.onseeked = () => { clearTimeout(t); ok(); }; v.currentTime = Math.min(a + i / fps, Math.max(0, v.duration - .001)); });
			x.drawImage(v, 0, 0, w, h);
			const f = new Uint8Array(await (await new Promise((ok) => c.toBlob(ok, 'image/jpeg', q))).arrayBuffer()); bytes += f.length; frames.push(f);
			if (bytes > 7.5e6) { app.toast(`Stopped at ${(i / fps).toFixed(1)} s: 8 MB is the most. Smaller, fewer pictures or less quality gives more.`, true); break; }
			if (i % 10 === 0) app.toast(`Converting the video: ${Math.round(i * 100 / n)} %`);
		}
		let pcm = null; const rate = 16000;
		if (r.data.sound) try {
			const O = new OfflineAudioContext(1, 1, rate), buf = await O.decodeAudioData(await file.arrayBuffer()), from = Math.floor(a * rate), len = Math.min(Math.floor(frames.length / fps * rate), buf.length - from); pcm = new Int16Array(Math.max(0, len));
			for (let ch = 0; ch < buf.numberOfChannels; ch++) { const s = buf.getChannelData(ch); for (let i = 0; i < pcm.length; i++) pcm[i] += Math.max(-1, Math.min(1, s[from + i])) * 32767 / buf.numberOfChannels; }
		} catch { pcm = null; }                       /* no sound in it */
		return makeAvi({ w, h, fps, frames, pcm, rate });
	} finally { URL.revokeObjectURL(url); }
}

/* ---- effects of a widget */
let open = false;
export function fxForm(app, w) {
	if (app.toolkit().mono) return '';
	const f = w.fx || {}, n = Object.keys(f).length, num = (k) => `<div class="act-row"><span>${FX[k][0]}</span><input type="number" inputmode="numeric" data-fx="${k}" min="${FX[k][1]}" max="${FX[k][2]}" value="${f[k] ?? FX[k][3]}" aria-label="${FX[k][0]}"></div>`, pics = app.model.design.assets?.images || [];
	const opt = (v, t, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(t)}</option>`;
	return `<details class="parts" data-fold-fx${open ? ' open' : ''}><summary>Effects${n ? ` <small>${n}</small>` : ''}</summary>
		<p class="hint">On this widget with all that is in it. A turned slider still works with the finger. RAM on the board: about ${size(4 * w.w * w.h)}.</p>
		${num('turn')}${num('zoom')}${f.turn || f.zoom ? num('px') + num('py') : ''}
		<div class="act-row"><span>Blend with what is behind</span><select data-fx="blend" aria-label="Blend">${Object.entries(BLENDS).map(([k, t]) => opt(k, t, f.blend || 'normal')).join('')}</select></div>
		${num('blur')}${num('glass')}${f.glass ? '<p class="hint">Give the widget a see-through background to see the glass.</p>' : ''}
		${num('fade')}${f.fade ? `<div class="act-row"><span>At</span><div class="sides">${Object.keys(FX_SIDES).map((s) => `<label><input type="checkbox" data-fx-side="${s}"${(f.sides?.length ? f.sides : ['right']).includes(s) ? ' checked' : ''}> ${s}</label>`).join('')}</div></div>` : ''}
		<div class="act-row"><span>Only in the shape of</span><select data-fx="mask" aria-label="Mask">${opt('', pics.length ? '(no mask)' : '(no pictures yet)', f.mask || '')}${pics.map((x) => opt(x.id, x.id, f.mask)).join('')}</select></div>
		${n ? '<div class="row-btns"><button class="btn" type="button" data-fx-clear>No effects</button></div>' : ''}</details>`;
}
export function bindFx(app, el, w, put) {
	const box = el.querySelector('[data-fold-fx]'); if (!box) return;
	box.querySelector('summary').addEventListener('click', () => { open = !box.open; });
	const set = (o) => { try { put({ fx: w.fx }, { fx: cleanFx({ ...w.fx, ...o }, app.model.design, (m) => { throw new Error(m); }) }); } catch (e) { app.toast(e.message, true); } };
	for (const f of box.querySelectorAll('[data-fx]')) f.onchange = () => set({ [f.dataset.fx]: f.type === 'number' ? Math.max(+f.min, Math.min(+f.max, Math.round(+f.value || 0))) : f.value });
	const S = [...box.querySelectorAll('[data-fx-side]')]; for (const f of S) f.onchange = () => set({ sides: S.filter((x) => x.checked).map((x) => x.dataset.fxSide) });
	const c = box.querySelector('[data-fx-clear]'); if (c) c.onclick = () => put({ fx: w.fx }, { fx: undefined });
}
