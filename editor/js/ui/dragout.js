/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Drag something out of a list (widget, icon, picture) onto the screen. A tap does tap().
 * With a finger: hold it a moment, or pull it sideways, else the list scrolls.
 * opt: { name, picture() -> canvas or null, size() -> [w, h] in design px, tap(), drop({ x, y }) } */
export function dragOut(app, b, opt) {
	let st = null, late = 0;
	const cv = () => app.canvas;
	const clear = () => { if (st) { clearTimeout(st.timer); st.ghost?.remove(); cv().vp.classList.remove('drop'); cv().dropHint?.(null); app.sheetPeek?.(-1); document.body.classList.remove('dragging-out'); } st = null; };
	const start = (e) => {
		st.dragging = true;
		try { b.setPointerCapture(st.id); } catch { /* pointer already gone */ }
		const g = st.ghost = document.createElement('div'), z = cv().zoom, [w, h] = opt.size?.() || [40, 40], pic = opt.picture?.();
		g.className = 'ghost';
		if (pic) { pic.style.width = w * z + 'px'; pic.style.height = h * z + 'px'; g.append(pic); g.classList.add('real'); }
		g.append(Object.assign(document.createElement('span'), { textContent: opt.name }));
		document.body.append(g); document.body.classList.add('dragging-out');
		place(e);
	};
	const place = (e) => {
		st.ghost.style.left = e.clientX + 'px'; st.ghost.style.top = e.clientY + 'px';
		const over = cv().isOverFrame(e.clientX, e.clientY);
		st.ghost.classList.toggle('no', !over);
		cv().vp.classList.toggle('drop', over);
		cv().dropHint?.(over ? cv().toDesign(e.clientX, e.clientY) : null, opt.size?.());
		app.sheetPeek?.(e.clientY);
	};
	b.classList.add('can-drag');
	b.addEventListener('dragstart', (e) => e.preventDefault());
	b.addEventListener('pointerdown', (e) => {
		if (e.button > 0) return;
		clear();
		st = { x: e.clientX, y: e.clientY, id: e.pointerId, dragging: false, armed: e.pointerType === 'mouse' };
		if (st.armed) try { b.setPointerCapture(st.id); } catch { /* gone */ }
		if (!st.armed) st.timer = setTimeout(() => { if (st) { st.armed = true; navigator.vibrate?.(8); start(e); } }, 220);
	});
	b.addEventListener('pointermove', (e) => {
		if (!st || e.pointerId !== st.id) return;
		const dx = Math.abs(e.clientX - st.x), dy = Math.abs(e.clientY - st.y);
		if (!st.dragging) {
			if (Math.hypot(dx, dy) < 6) return;
			if (!st.armed) { if (dx > dy * 1.5) st.armed = true; else { clear(); return; } }
			start(e);
		}
		e.preventDefault();
		place(e);
	});
	b.addEventListener('pointerup', (e) => {
		if (!st || e.pointerId !== st.id) return;
		const was = st.dragging;
		clear(); late = performance.now();
		if (!was) opt.tap();
		else if (cv().isOverFrame(e.clientX, e.clientY)) { opt.drop(cv().toDesign(e.clientX, e.clientY)); app.sheetOpen?.(app.active.sheet, false); }
	});
	b.addEventListener('pointercancel', clear);
	/* after the long press, stop the list from scrolling under the finger */
	b.addEventListener('touchmove', (e) => { if (st?.armed) e.preventDefault(); }, { passive: false });
	b.addEventListener('contextmenu', (e) => e.preventDefault());
	/* keys and scripts click it; the click after a pointer is done already */
	b.addEventListener('click', (e) => { e.preventDefault(); if (performance.now() - late > 500) opt.tap(); });
}
