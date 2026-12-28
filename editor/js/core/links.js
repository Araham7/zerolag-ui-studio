/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* A widget that works for another one on its screen (setting "target"): a keyboard types into
 * a text area, a scroll bar follows a list. '*' for a keyboard: the text area you tap. */
export const LINKS = { keyboard: ['textarea'], scrollbar: ['list', 'roller', 'alarms', 'menu', 'window', 'container', 'card'] };
export const canLink = (type, to) => !!LINKS[type]?.includes(to);
/* -> { i, w, any } the other widget, or null */
export function linkIndex(screen, w) {
	const t = LINKS[w.type] && w.props?.target;
	if (!t) return null;
	const any = t === '*' && w.type === 'keyboard', i = screen.widgets.findIndex((x) => canLink(w.type, x.type) && (any || x.id === t));
	return i < 0 ? null : { i, w: screen.widgets[i], any };
}
export function linkProblem(screen, w) {
	const t = LINKS[w.type] && w.props?.target;
	if (!t || (t === '*' && w.type === 'keyboard')) return '';
	const x = screen.widgets.find((q) => q.id === t);
	return !x ? `target: there is no widget "${t}" on this screen` : canLink(w.type, x.type) ? '' : `target: a ${w.type} works with ${LINKS[w.type].join(', ')}, not with a ${x.type}`;
}
/* the C object that a scroll bar follows */
export const scrollC = (w) => (w.type === 'window' ? `zl_ui_window_content(ui_${w.id})` : w.type === 'menu' ? `zl_ui_child(ui_${w.id}, 1)` : 'ui_' + w.id);
