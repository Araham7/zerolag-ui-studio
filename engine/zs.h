/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* zs.h: the Studio engine. Turns a design (sent by the editor as a small text
 * "scene") into real zerolag-ui widgets and draws them with zerolag-ui's own
 * code, so the preview has the same pixels as the board.
 *
 * Scene text: records split by 0x1E, fields of a record split by 0x1F.
 *   first record  : F|L, width, height, format (0 rgb565, 2 xrgb8888), theme id, fonts to add ("icons_16,deva_14"),
 *                   own font for the whole app or ""                              (F = full edition)
 *                   L, width, height, ink #rrggbb, top ink #rrggbb or ""          (L = lite edition)
 *   each widget   : type, x, y, w, h, flags (1 hidden, 2 disabled), key, value, key, value...
 * The scene is parsed in place (separators become 0), so strings stay valid
 * until the next scene. No malloc: everything lives in static memory. */
#ifndef ZS_H
#define ZS_H
#include <stdint.h>
#include "zl_ui.h"

#define ZS_MAX_WIDGETS 256
#define ZS_MAX_PROPS   24

typedef struct {
	const char *type;
	int x, y, w, h, flags, np;
	const char *k[ZS_MAX_PROPS], *v[ZS_MAX_PROPS];
} zs_widget;

typedef struct {
	char edition;                      /* 'F' full, 'L' lite */
	int w, h, fmt, theme;
	const char *colors;                     /* the design's own theme colours: 12 of "#rrggbb" or nothing, with commas */
	const char *fonts, *app;           /* full: see fonts.c */
	uint32_t ink, top;                 /* lite: OLED colors; top = 0xFF000000 when none */
	int n;
	zs_widget wd[ZS_MAX_WIDGETS];
} zs_scene;

/* parse.c */
int  zs_parse(zs_scene *s, char *text, int len);   /* 0 ok */
const char *zs_s(const zs_widget *w, const char *key, const char *def);
int  zs_i(const zs_widget *w, const char *key, int def);
int  zs_fixed(const zs_widget *w, const char *key, int def, int *dec);   /* "23.5" -> 235, dec 1 */
uint32_t zs_c(const zs_widget *w, const char *key, uint32_t def);        /* "#rrggbb" */
int  zs_line(const char *s, int idx, char *out, int n);                  /* idx-th line of s, -1 if none */
int  zs_lines(const char *s);

/* fonts.c */
void zs_fonts(const zs_scene *s);                  /* before the theme is set */
void zs_app_font(const zs_scene *s);               /* after it */
const zl_ui_font *zs_own_font(const char *id, const zl_ui_font *f);
const zl_ui_font *zs_icon_font(const char *icon, int h);
const zl_ui_image_dsc *zs_own_image(const char *id, int *n, const uint16_t **ms);

/* full.c: build on zerolag-ui's active screen (after zl_ui_init). */
void zs_full_build(const zs_scene *s);
int  zs_full_hit(int x, int y);                    /* widget index or -1 */
/* lite.c: build on a lite screen (after zll_init) and show it. */
void zs_lite_build(const zs_scene *s);
int  zs_lite_hit(int x, int y);
#endif
