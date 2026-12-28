/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Copy and paste that work the same in every browser. */

/* -> true when the text is in the clipboard */
export async function copyText(text) {
	try { await navigator.clipboard.writeText(text); return true; } catch { /* the older way below */ }
	const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0;top:0;left:0'; (document.querySelector('dialog[open]') || document.body).append(t); t.select();
	let ok = false; try { ok = document.execCommand('copy'); } catch { /* not allowed */ } t.remove(); return ok;
}
/* what a paste event holds -> { file } or { text } or null */
export function pasted(data) {
	const f = [...(data?.files || [])].find((x) => x.type.startsWith('image/') || /\.(svg|pdf|bmp|qoi|tga|heic|tiff?)$/i.test(x.name)); if (f) return { file: f };
	const t = data?.getData('text/plain') || ''; return t.trim() ? { text: t } : null;
}
/* A box to paste into: no permission is asked, it is the same everywhere.
 * inner: the size of the last piece copied inside Studio. -> { file }, { text }, 'inner' or null */
export async function pasteDialog(app, inner) {
	const p = app.dialog('Paste', `<div class="paste-box" contenteditable="true" role="textbox" aria-label="Paste here" data-hint="Paste here: Ctrl V (⌘ V on a Mac), or press long and choose Paste"></div><p class="hint">A copied picture, SVG code, or a C array of a picture.</p>`, [['cancel', 'Cancel'], ...(inner ? [['inner', `Last piece copied here (${inner})`, 'primary']] : [])]);
	const dlg = document.getElementById('dlg'), box = dlg.querySelector('.paste-box'); let got = null;
	const take = (r) => { if (r) { got = r; dlg.close('got'); } };
	const onpaste = (e) => { e.preventDefault(); e.stopPropagation(); const r = pasted(e.clipboardData); if (r) take(r); else box.dataset.hint = 'There was no picture in it. Copy a picture first.'; };
	dlg.addEventListener('paste', onpaste);
	/* some phone keyboards put the picture in without a paste event */
	box.oninput = async () => { const i = box.querySelector('img'); if (i) { try { const b = await (await fetch(i.src)).blob(); take({ file: new File([b], 'pasted', { type: b.type }) }); } catch { /* not readable */ } } box.textContent = ''; };
	box.focus();
	const r = await p; dlg.removeEventListener('paste', onpaste);
	return got || (r.button === 'inner' ? 'inner' : null);
}
