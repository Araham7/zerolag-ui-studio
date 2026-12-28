/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* The colours of a theme, in the order of zl_ui_theme, with what a person
 * calls them. A design can change any of them (design.colors); the rest stay
 * those of the theme it is based on. */

export const COLOUR_NAMES = { bg: 'Screen', surface: 'Cards and lists', surface2: 'Buttons and tracks', primary: 'Main colour', on_primary: 'Text on the main colour', text: 'Text', muted: 'Small gray text', border: 'Lines and frames', success: 'Good (green)', warning: 'Warning (yellow)', danger: 'Error (red)', shadow: 'Shadow' };
export const THEME_COLOURS = Object.keys(COLOUR_NAMES);

/* the theme of a design with its own colours in it */
export function themeOf(design, tk) {
	const t = tk.themes.find((x) => x.key === design.theme) || tk.themes.find((x) => x.key === tk.defaultTheme) || tk.themes[0];
	return tk.mono ? t : { ...t, c: { ...t.c, ...Object.fromEntries(Object.entries(design.colors || {}).filter(([k, v]) => v && k in COLOUR_NAMES)) } };
}
