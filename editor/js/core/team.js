/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Widgets that are grouped: team: 'group_1' on each of them. They are chosen and moved
 * together in the editor; the preview and the C code do not know about it. No DOM here. */
export const isTeam = (t) => typeof t === 'string' && /^[A-Za-z0-9_ -]{1,40}$/.test(t);
/* ids and everyone in their groups, in the order of the screen */
export function withTeam(screen, ids) {
	const teams = new Set(screen.widgets.filter((w) => w.team && ids.includes(w.id)).map((w) => w.team));
	return teams.size ? screen.widgets.filter((w) => ids.includes(w.id) || teams.has(w.team)).map((w) => w.id) : ids;
}
export function newTeam(screen) { const have = new Set(screen.widgets.map((w) => w.team)); let n = 1; while (have.has('group_' + n)) n++; return 'group_' + n; }
/* changes for updateWidgets(); team undefined = no group any more */
export const teamChanges = (screen, ids, team) => screen.widgets.filter((w) => ids.includes(w.id) && w.team !== team).map((w) => ({ id: w.id, before: { team: w.team }, after: { team } }));
export function teamsOf(screen) { const o = {}; for (const w of screen.widgets) if (w.team) (o[w.team] ||= []).push(w.id); return o; }
