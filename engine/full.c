/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* full.c: builds a design with the 80 widgets of zerolag-ui (full edition).
 * Every widget is made with the same zerolag-ui call that Studio's code
 * generator writes, then placed at the design's x, y, w, h. Widgets that need
 * data from your app (charts, canvas, image, heatmap) get fixed sample data,
 * so the preview is not empty. */
#include "zs.h"
#include "zl_ui.h"
#include "zl_ui_int.h"
#include <stdlib.h>
#include <string.h>

static zl_ui_obj *made[ZS_MAX_WIDGETS];
static int n_made;

/* sample data (the same on every run, so WASM and native match) */
static const int16_t wave[16] = { 42, 55, 63, 58, 47, 40, 46, 61, 72, 70, 59, 52, 57, 68, 80, 76 };
static uint8_t heat[64 * 64];
static uint32_t canvas_px[160 * 120];
static uint16_t image_px[64 * 64];
static zl_ui_image_dsc image_dsc;

static void make_samples(void)
{
	static int done;
	if (done) return;
	done = 1;
	for (int i = 0; i < 64 * 64; i++) heat[i] = (uint8_t)((i % 64) * 3 + (i / 64) * 5 + ((i * 37) % 23) * 4);
	for (int y = 0; y < 120; y++)
		for (int x = 0; x < 160; x++) canvas_px[y * 160 + x] = (uint32_t)((x * 255 / 159) << 16 | (y * 255 / 119) << 8 | 0x60);
	for (int y = 0; y < 64; y++)
		for (int x = 0; x < 64; x++) {
			int r = x * 31 / 63, g = (63 - y) * 63 / 63, b = ((x + y) / 8 & 1) ? 31 : 12;
			image_px[y * 64 + x] = (uint16_t)(r << 11 | g << 5 | b);
		}
}

static const zl_ui_font *font_named(const char *n)
{
	const zl_ui_theme *t = zl_ui_theme_get();
	if (!strcmp(n, "small")) return t->small;
	if (!strcmp(n, "large")) return t->large;
	if (!strcmp(n, "title")) return t->title;
	if (!strcmp(n, "huge")) return t->huge;
	return t->normal;
}

/* ":home: Home" arrives as the icon's character and " Home": cut it in two.
 * NULL when the line does not start with an icon. */
static const zl_ui_kb_lang *const KB[] = {
	&zl_ui_kb_en, &zl_ui_kb_es, &zl_ui_kb_pt, &zl_ui_kb_fr, &zl_ui_kb_de, &zl_ui_kb_it, &zl_ui_kb_nl, &zl_ui_kb_tr, &zl_ui_kb_az, &zl_ui_kb_pl, &zl_ui_kb_cs, &zl_ui_kb_sk, &zl_ui_kb_hu, &zl_ui_kb_ro, &zl_ui_kb_hr, &zl_ui_kb_sl, &zl_ui_kb_sq, &zl_ui_kb_sv, &zl_ui_kb_fi, &zl_ui_kb_no, &zl_ui_kb_da, &zl_ui_kb_is, &zl_ui_kb_et, &zl_ui_kb_lv, &zl_ui_kb_lt, &zl_ui_kb_id, &zl_ui_kb_ms, &zl_ui_kb_sw, &zl_ui_kb_fil, &zl_ui_kb_ha, &zl_ui_kb_yo, &zl_ui_kb_vi, &zl_ui_kb_ru, &zl_ui_kb_uk, &zl_ui_kb_be, &zl_ui_kb_bg, &zl_ui_kb_sr, &zl_ui_kb_mk, &zl_ui_kb_kk, &zl_ui_kb_ky, &zl_ui_kb_tg, &zl_ui_kb_mn, &zl_ui_kb_el, &zl_ui_kb_hy, &zl_ui_kb_ka, &zl_ui_kb_hi, &zl_ui_kb_mr, &zl_ui_kb_ne, &zl_ui_kb_sa, &zl_ui_kb_bn, &zl_ui_kb_as, &zl_ui_kb_pa, &zl_ui_kb_gu, &zl_ui_kb_or, &zl_ui_kb_ta, &zl_ui_kb_te, &zl_ui_kb_kn, &zl_ui_kb_ml, &zl_ui_kb_ur, &zl_ui_kb_ar, &zl_ui_kb_fa, &zl_ui_kb_ps, &zl_ui_kb_sd, &zl_ui_kb_ku, &zl_ui_kb_he, &zl_ui_kb_th, &zl_ui_kb_am, &zl_ui_kb_ko, &zl_ui_kb_ja,
#ifdef ZS_CJK
	&zl_ui_kb_zh, &zl_ui_kb_ja_kanji, &zl_ui_kb_lo, &zl_ui_kb_km, &zl_ui_kb_my, &zl_ui_kb_si, &zl_ui_kb_bo, &zl_ui_kb_dz
#endif
};

static const char *lead_icon(char *line, char out[4], const char **rest)
{
	const unsigned char *u = (const unsigned char *)line;
	*rest = line;
	if (!((u[0] == 0xEE && u[1] < 0x84) || (u[0] == 0xEF && u[1] >= 0x80 && u[1] < 0xA4)) || !u[1] || !u[2]) return NULL;
	memcpy(out, line, 3); out[3] = 0;
	*rest = line + 3;
	while (**rest == ' ') (*rest)++;
	return out;
}

/* "a|b|c" -> the parts (in place) */
static int parts(char *line, char **p, int max)
{
	int n = 0;
	p[n++] = line;
	for (; *line; line++) if (*line == '|' && n < max) { *line = 0; p[n++] = line + 1; }
	return n;
}

static int dec(const char *p) { while (*p == ' ') p++; int neg = *p == '-', v = 0; if (neg) p++; while (*p >= '0' && *p <= '9') v = v * 10 + (*p++ - '0'); return neg ? -v : v; }

static int pick(const char *v, const char *const *names, int n, int def)
{
	for (int i = 0; i < n; i++) if (!strcmp(v, names[i])) return i;
	return def;
}

#define NO_COLOR 0xFFFFFFFFu
#define S(k, d) zs_s(w, k, d)
#define I(k, d) zs_i(w, k, d)
#define IS(t) (!strcmp(type, t))

static int field(const char **p, char *b, int n)        /* the next "a," or "a" */
{
	int k = 0;
	while (**p && **p != ',' && **p != ';' && **p != '|') { if (k < n - 1) b[k++] = **p; (*p)++; }
	b[k] = 0;
	if (**p == ',') (*p)++;
	return k;
}
static int num(const char **p) { char b[40]; field(p, b, sizeof b); return dec(b); }
static zl_color hex(const char **p) { char b[40]; field(p, b, sizeof b); return (zl_color)strtoul(b, NULL, 16); }
/* "#rrggbb" or nothing (= the theme's) in a list */
static zl_color ccol(const char **p) { char b[40]; field(p, b, sizeof b); const char *h = strchr(b, '#'); return h ? (zl_color)strtoul(h + 1, NULL, 16) : ZL_UI_COLOR_PRIMARY; }

static zl_ui_obj *make(const zs_widget *w, zl_ui_obj *scr)
{
	const char *type = w->type;
	const zl_ui_theme *th = zl_ui_theme_get();
	char line[1024], ic[4];
	const char *rest, *icon;
	zl_ui_obj *o = NULL;

	/* 1. Basic */
	if (IS("container")) {
		o = zl_ui_obj_create(scr);
		static const char *const L[] = { "none", "row", "column" };
		int l = pick(S("layout", "none"), L, 3, 0);
		if (l) zl_ui_set_layout(o, (uint8_t)l, ZL_UI_PLACE_START, ZL_UI_PLACE_START, false);
	} else if (IS("label")) {
		o = zl_ui_label_create(scr, S("text", "Label"));
		static const char *const A[] = { "left", "center", "right" }, *const M[] = { "wrap", "clip", "dots", "scroll" };
		zl_ui_set_text_align(o, (uint8_t)pick(S("align", "left"), A, 3, 0));
		zl_ui_set_font(o, zs_own_font(S("font", ""), font_named(S("size", "normal"))));
		zl_ui_label_set_mode(o, (uint8_t)pick(S("mode", "wrap"), M, 4, 0));
		if (I("letter", 0) || I("line", 0)) zl_ui_label_set_spacing(o, (int8_t)I("letter", 0), (int8_t)I("line", 0));
		if (I("underline", 0) || I("strike", 0)) zl_ui_label_set_decor(o, (uint8_t)((I("underline", 0) ? ZL_UI_UNDERLINE : 0) | (I("strike", 0) ? ZL_UI_STRIKE : 0)));
		if (I("markup", 0)) zl_ui_label_set_markup(o, true);
	} else if (IS("button")) {
		o = zl_ui_button_create(scr, S("text", "Button"));
		static const char *const K[] = { "filled", "outline", "text", "danger", "round" };
		zl_ui_button_set_kind(o, (uint8_t)pick(S("kind", "filled"), K, 5, 0));
	} else if (IS("checkbox") || IS("radio")) {
		o = IS("checkbox") ? zl_ui_checkbox_create(scr, S("text", "")) : zl_ui_radio_create(scr, S("text", ""));
		zl_ui_set_checked(o, I("checked", 0));
	} else if (IS("switch")) {
		o = zl_ui_switch_create(scr);
		zl_ui_set_checked(o, I("checked", 1));
	} else if (IS("led")) {
		o = zl_ui_led_create(scr, zs_c(w, "color", 0x22c55e));
		zl_ui_led_set(o, (uint8_t)I("brightness", 255));
	} else if (IS("divider")) {
		o = zl_ui_divider_create(scr, I("vertical", 0));
	} else if (IS("badge")) {
		o = zl_ui_badge_create(scr, I("value", 3));
	} else if (IS("chip")) {
		o = zl_ui_chip_create(scr, S("text", "Tag"), I("closable", 1));
	} else if (IS("card")) {
		o = zl_ui_card_create(scr);
		const char *t = S("title", "");
		if (*t) zl_ui_set_font(zl_ui_label_create(o, t), th->large);
	} else if (IS("image") || IS("imgbutton")) {
		image_dsc.w = 64; image_dsc.h = 64; image_dsc.fmt = ZL_UI_IMG_RGB565; image_dsc.data = image_px;
		int nf = 0; const uint16_t *ms = NULL;
		const zl_ui_image_dsc *own = zs_own_image(S("src", ""), &nf, &ms);
		if (IS("imgbutton")) {
			int n2; const uint16_t *m2;
			o = zl_ui_imgbutton_create(scr, own ? own : &image_dsc, zs_own_image(S("pressed", ""), &n2, &m2), zs_own_image(S("checked", ""), &n2, &m2));
		} else if (own) {
			o = zl_ui_image_create(scr, own);
			if (nf > 1) zl_ui_image_set_frames(o, own, ms, nf, true);
		} else {
		image_dsc.w = 64; image_dsc.h = 64;          /* a 64x64 sample picture; your image comes in the export */
		image_dsc.fmt = ZL_UI_IMG_RGB565; image_dsc.data = image_px;
		o = zl_ui_image_create(scr, &image_dsc);
		}
		if (IS("image")) {
			uint32_t tint = zs_c(w, "tint", NO_COLOR);
			if (tint != NO_COLOR) zl_ui_image_set_tint(o, tint ? tint : 0x010101);        /* 0 = no colour */
			if (I("pinch", 0)) zl_ui_image_set_pinch(o, true);
			if (I("angle", 0)) zl_ui_image_set_angle(o, I("angle", 0) * 10);
			if (I("fit", 0) || I("zoom", 100) != 100) zl_ui_image_set_zoom(o, I("fit", 0) ? 0 : I("zoom", 100) * 256 / 100);
		}
	} else if (IS("arctext")) {
		o = zl_ui_arctext_create(scr, S("text", ""), I("mid", 270), I("inward", 0));
		zl_ui_set_font(o, zs_own_font(S("font", ""), font_named(S("size", "normal"))));
	} else if (IS("icon")) {
		o = zl_ui_icon_create(scr, S("symbol", ""), zs_icon_font(S("symbol", ""), w->h));
		zl_ui_set_text_color(o, th->primary);
		zl_ui_set_text_align(o, ZL_UI_ALIGN_CENTER);
	} else if (IS("avatar")) {
		o = zl_ui_avatar_create(scr, S("text", "AA"), zs_c(w, "color", 0x7c3aed));
	} else if (IS("line")) {
		zl_coord xy[8] = { 0, (zl_coord)(w->h - 1), (zl_coord)(w->w / 3), 0, (zl_coord)(w->w * 2 / 3), (zl_coord)(w->h - 1), (zl_coord)(w->w - 1), 0 };
		static const char *const SH[] = { "zigzag", "flat", "upright", "falling", "rising" };
		int sh = pick(S("shape", "zigzag"), SH, 5, 0), k = I("width", 2);
		zl_coord W = (zl_coord)(w->w - k), H = (zl_coord)(w->h - k), xy2[4] = { 0, 0, 0, 0 };
		if (sh == 1) { xy2[1] = xy2[3] = (zl_coord)(H / 2); xy2[2] = W; }
		if (sh == 2) { xy2[0] = xy2[2] = (zl_coord)(W / 2); xy2[3] = H; }
		if (sh == 3) { xy2[2] = W; xy2[3] = H; }
		if (sh == 4) { xy2[1] = H; xy2[2] = W; }
		o = sh ? zl_ui_line_create(scr, xy2, 2, k) : zl_ui_line_create(scr, xy, 4, k);
		if (I("dash", 0)) zl_ui_line_set_dash(o, (uint8_t)I("dash", 0), (uint8_t)I("gap", 6));
	}
	/* 2. Values */
	else if (IS("slider")) o = zl_ui_slider_create(scr, I("min", 0), I("max", 100), I("value", 50));
	else if (IS("range")) o = zl_ui_range_create(scr, I("min", 0), I("max", 100), I("lo", 25), I("hi", 75));
	else if (IS("bar")) o = zl_ui_bar_create(scr, I("min", 0), I("max", 100), I("value", 60));
	else if (IS("arc")) o = zl_ui_arc_create(scr, I("min", 0), I("max", 100), I("value", 65));
	else if (IS("knob")) o = zl_ui_knob_create(scr, I("min", 0), I("max", 100), I("value", 40));
	else if (IS("progress_ring")) o = zl_ui_progress_ring_create(scr, I("value", 72));
	else if (IS("spinbox")) o = zl_ui_spinbox_create(scr, I("min", 0), I("max", 100), I("value", 12), I("step", 1));
	else if (IS("rating")) o = zl_ui_rating_create(scr, I("stars", 5), I("value", 3));
	else if (IS("segmented")) { o = zl_ui_segmented_create(scr, S("items", "A\nB")); zl_ui_set_selected(o, I("selected", 0), false); }
	else if (IS("stepper")) o = zl_ui_stepper_create(scr, I("steps", 4), I("current", 1));
	else if (IS("colorpicker")) o = zl_ui_colorpicker_create(scr, (uint16_t)I("hue", 200));
	else if (IS("joystick")) o = zl_ui_joystick_create(scr);
	else if (IS("spinner")) o = zl_ui_spinner_create(scr);
	else if (IS("level")) o = zl_ui_level_create(scr, I("segments", 10), I("value", 7) * 100 / (I("segments", 10) > 0 ? I("segments", 10) : 1));
	/* 3. Text input */
	else if (IS("textarea")) {
		o = zl_ui_textarea_create(scr, S("placeholder", ""), I("one_line", 1));
		zl_ui_textarea_set_max(o, (uint16_t)I("max_len", 64));
		if (*S("text", "")) zl_ui_textarea_set_text(o, S("text", ""));
		if (I("password", 0)) zl_ui_textarea_set_password(o, true);
	} else if (IS("keyboard")) {
		o = zl_ui_keyboard_create(scr, NULL);
		static const char *const M[] = { "abc", "ABC", "symbols", "number" };
		int m = pick(S("mode", "abc"), M, 4, 0);
		if (m) zl_ui_keyboard_set_mode(o, (uint8_t)m);
		static const zl_ui_kb_lang *use[16][16];           /* the keyboard keeps the list; more than 16 of them are not on two screens */
		static int slot;
		int n = 0;
		for (const char *p = S("langs", ""); *p && n < 16;) {
			size_t len = strcspn(p, ", ");
			for (int i = 0; len && i < (int)(sizeof KB / sizeof *KB); i++) if (strlen(KB[i]->id) == len && !strncmp(KB[i]->id, p, len)) { bool have = false; for (int j = 0; j < n; j++) have |= use[slot][j] == KB[i]; if (!have) use[slot][n++] = KB[i]; break; }
			p += len; p += strspn(p, ", ");
		}
		if (n) { zl_ui_keyboard_set_langs(o, use[slot], n); slot = (slot + 1) % 16; }
	} else if (IS("buttons")) o = zl_ui_buttons_create(scr, S("map", "1\n2\n3"));
	/* 4. Lists and choices */
	else if (IS("list")) {
		o = zl_ui_list_create(scr);
		const char *it = S("items", "");
		for (int i = 0; zs_line(it, i, line, sizeof line) >= 0; i++) { icon = lead_icon(line, ic, &rest); zl_ui_list_add(o, icon, rest, NULL); }
	} else if (IS("dropdown")) o = zl_ui_dropdown_create(scr, S("items", "A"), I("selected", 0));
	else if (IS("roller")) o = zl_ui_roller_create(scr, S("items", "A"), I("selected", 0), I("rows", 3));
	else if (IS("accordion")) o = zl_ui_accordion_create(scr, S("title", "Details"), I("open", 1) || I("edit", -1) >= 0);
	else if (IS("tooltip")) o = zl_ui_tooltip_create(NULL, S("text", "Help"));
	/* made to hold other widgets; drawers and popups are opened in links(), over all the others */
	else if (IS("groupbox")) o = zl_ui_groupbox_create(scr, S("title", ""));
	else if (IS("gridbox")) o = zl_ui_gridbox_create(scr, I("cols", 3), I("gap", 8));
	else if (IS("splitview")) o = zl_ui_split_create(scr, !strcmp(S("split", ""), "top_bottom"), I("value", 50));
	else if (IS("drawer")) { static const char *const E[] = { "left", "right", "top", "bottom" }; o = zl_ui_drawer_create(scr, (uint8_t)pick(S("edge", "left"), E, 4, 0), false); }
	else if (IS("popup")) o = zl_ui_popup_create(scr, S("title", ""), false);
	else if (IS("carousel")) { o = zl_ui_carousel_create(scr, (uint32_t)I("auto", 0)); for (int i = 0, n = I("pages", 3); i < n && i < 8; i++) zl_ui_hold_add(o, NULL, NULL); }
	else if (IS("wizard")) {
		o = zl_ui_wizard_create(scr, S("back", "Back"), S("next", "Next"), S("done", "Done"));
		const char *it = S("steps", "");
		for (int i = 0; zs_line(it, i, line, sizeof line) >= 0; i++) zl_ui_hold_add(o, NULL, line);
	} else if (IS("sidetabs")) {
		o = zl_ui_sidetabs_create(scr);
		const char *it = S("tabs", "");
		for (int i = 0; zs_line(it, i, line, sizeof line) >= 0; i++) { icon = lead_icon(line, ic, &rest); zl_ui_hold_add(o, icon, rest); }
	}
	/* 5. Pages and navigation */
	else if (IS("tabview")) {
		o = zl_ui_tabview_create(scr);
		const char *it = S("tabs", "");
		for (int i = 0; zs_line(it, i, line, sizeof line) >= 0; i++) zl_ui_tabview_add(o, line);
		zl_ui_set_selected(o, I("selected", 0), false);
	} else if (IS("tileview")) {
		o = zl_ui_tileview_create(scr);
		for (int i = 0, n = I("tiles", 3); i < n && i < 9; i++) zl_ui_tileview_add(o);
	} else if (IS("dots")) o = zl_ui_dots_create(scr, I("count", 4), I("current", 1));
	else if (IS("statusbar")) {
		o = zl_ui_statusbar_create(scr);
		zl_ui_statusbar_set(o, S("time", "12:45"), I("wifi", 3), I("battery", 80));
	} else if (IS("menu")) {
		o = zl_ui_menu_create(scr, S("title", "Menu"));
		zl_ui_obj *root = zl_ui_menu_root(o);
		const char *it = S("items", "");
		for (int i = 0; root && zs_line(it, i, line, sizeof line) >= 0; i++) {
			icon = lead_icon(line, ic, &rest);
			bool has = false;                                   /* widgets behind this link: a page for them */
			for (const char *h = S("holds", ""); *h; ) { if (num(&h) == i) has = true; num(&h); }
			zl_ui_menu_link(root, icon, rest, has ? zl_ui_menu_page(o, rest) : NULL);
		}
	}
	/* 6. Windows and popups: on the board they open over the screen; in Studio
	 * they are drawn in their box, so you can place and size them. */
	else if (IS("window")) o = zl_ui_window_create(scr, S("title", "Window"), I("back", 1));
	else if (IS("msgbox")) {
		o = zl_ui_msgbox_create(S("title", ""), S("text", ""), S("buttons", "OK"));
		zl_ui_set_bg(o, 0, 0);
		zl_ui_obj *card = zl_ui_child(o, 0);
		if (card) { zl_ui_set_at(card, ZL_UI_AT_TOP_LEFT, 0, 0); zl_ui_set_size(card, ZL_UI_FILL, ZL_UI_FILL); }
	} else if (IS("toast")) {
		o = zl_ui_toast_show(S("text", "Saved"), (uint32_t)I("ms", 2000));
		zl_ui_anim_stop(o, NULL);
		zl_ui_set_opa(o, 255);
		zl_ui_set_at(o, ZL_UI_AT_TOP_LEFT, 0, 0);
		o->max_w = 0;
	}
	/* 7. Charts and data */
	else if (IS("chart")) {
		static const char *const K[] = { "line", "bar", "area", "curve", "stacked", "scatter" };
		int pts = I("points", 12), ns = I("series", 1);
		o = zl_ui_chart_create(scr, (uint8_t)pick(S("kind", "line"), K, 6, 0), pts);
		const char *data = S("data", "");
		if (I("min", 0) || I("max", 100) != 100) zl_ui_chart_range(o, (int16_t)I("min", 0), (int16_t)I("max", 100));
		const zl_color col[4] = { ZL_UI_COLOR_PRIMARY, th->success, th->warning, th->danger };
		for (int s = 0; s < ns && s < 4; s++) {
			int id = zl_ui_chart_series(o, col[s]);
			if (*data) {
				const char *q = data;
				for (int k = 0; k < s && q; k++) { q = strchr(q, '\n'); if (q) q++; }
				for (int i = 0; i < pts && q && *q && *q != '\n'; i++) {
					while (*q == ' ') q++;
					zl_ui_chart_set(o, id, i, (int16_t)dec(q));
					while (*q && *q != ',' && *q != '\n') q++;
					if (*q == ',') q++;
				}
				continue;
			}
			if (I("sample", 1)) for (int i = 0; i < pts; i++) zl_ui_chart_set(o, id, i, (int16_t)(wave[(i + s * 5) % 16] - s * 12));
		}
		if (I("cursor", 0)) zl_ui_chart_set_cursor(o, true);
	} else if (IS("sparkline")) {
		int pts = I("points", 16);
		o = zl_ui_sparkline_create(scr, pts);
		zl_ui_chart_range(o, (int16_t)I("min", 30), (int16_t)I("max", 90));
		if (I("sample", 1)) for (int i = 0; i < pts; i++) zl_ui_chart_set(o, 0, i, wave[i % 16]);
	} else if (IS("pie")) {
		o = zl_ui_pie_create(scr, I("donut", 1));
		const zl_color col[8] = { th->primary, th->success, th->warning, th->danger, th->muted, 0x7c3aed, 0x0ea5e9, 0xf472b6 };
		const char *v = S("values", "");
		for (int i = 0; i < 8 && zs_line(v, i, line, sizeof line) >= 0; i++) {
			int n = 0; for (char *p = line; *p >= '0' && *p <= '9'; p++) n = n * 10 + (*p - '0');
			zl_ui_pie_add(o, n, col[i]);
		}
	} else if (IS("heatmap")) {
		int c = I("cols", 8), r = I("rows", 5);
		o = zl_ui_heatmap_create(scr, c > 64 ? 64 : c, r > 64 ? 64 : r, heat);
	} else if (IS("table")) {
		int r = I("rows", 4), c = I("cols", 3);
		o = zl_ui_table_create(scr, r, c);
		const char *hd = S("header", "");
		for (int i = 0; i < c && zs_line(hd, i, line, sizeof line) >= 0; i++) zl_ui_table_set(o, 0, i, line);
		char *p[16];
		const char *q = S("cells", "");
		if (*q) for (int i = 0; i + 1 < r && zs_line(q, i, line, sizeof line) >= 0; i++) { int n = parts(line, p, 16); for (int k = 0; k < n && k < c; k++) if (*p[k]) zl_ui_table_set(o, i + 1, k, p[k]); }
		q = S("merge", "");
		if (*q) for (int i = 0; zs_line(q, i, line, sizeof line) >= 0; i++) { const char *t = line; int a = num(&t), b = num(&t), n = num(&t); if (n > 1) zl_ui_table_merge(o, a, b, n); }
		q = S("cell_colors", "");
		if (*q) for (int i = 0; zs_line(q, i, line, sizeof line) >= 0; i++) { const char *t = line; int a = num(&t), b = num(&t); zl_color x = ccol(&t), y = ccol(&t); zl_ui_table_cell_color(o, a, b, x, y); }
		q = S("widths", "");
		if (*q) for (int i = 0; i < c && zs_line(q, i, line, sizeof line) >= 0; i++) if (dec(line) > 0) zl_ui_table_col_width(o, i, (uint8_t)dec(line));
		if (I("clickable", 0)) zl_ui_table_set_clickable(o, true);
	} else if (IS("calendar")) {
		o = zl_ui_calendar_create(scr, I("year", 2026), I("month", 12), I("day", 27));
		const char *q = S("marks", "");
		if (*q) for (int i = 0; zs_line(q, i, line, sizeof line) >= 0; i++) {        /* 2026-12-25 #dd3b3b */
			int y = dec(line);
			char *t = strchr(line, '-'), *z = t ? strchr(t + 1, '-') : NULL, *h = strchr(line, '#');
			if (z) zl_ui_calendar_mark(o, y, dec(t + 1), dec(z + 1), h ? (zl_color)strtoul(h + 1, NULL, 16) : th->primary);
		}
	}
	/* 8. Gauges and indicators */
	else if (IS("gauge")) o = zl_ui_gauge_create(scr, I("min", 0), I("max", 200), I("value", 60), S("unit", ""));
	else if (IS("scale")) o = zl_ui_scale_create(scr, I("min", 0), I("max", 100), I("major", 5), I("minor", 4), I("vertical", 0));
	else if (IS("clock")) o = zl_ui_clock_create(scr, I("h", 10), I("m", 10), I("s", 30));
	else if (IS("segment_display")) o = zl_ui_segment_display_create(scr, S("text", "12:45"), w->h * 7 / 10);
	else if (IS("battery")) o = zl_ui_battery_create(scr, I("value", 70), I("charging", 0));
	else if (IS("signal")) o = zl_ui_signal_create(scr, I("bars", 3));
	else if (IS("thermometer")) o = zl_ui_thermometer_create(scr, I("min", -10), I("max", 50), I("value", 24));
	else if (IS("compass")) o = zl_ui_compass_create(scr, I("heading", 45));
	/* 9. Readings and notices */
	else if (IS("marquee")) {
		o = zl_ui_marquee_create(scr, S("text", ""));
		zl_ui_set_font(o, zs_own_font(S("font", ""), font_named(S("size", "normal"))));
		if (I("speed", -1) >= 0) zl_ui_marquee_set_speed(o, I("speed", -1));
	} else if (IS("bignum")) {
		int d, v = zs_fixed(w, "value", 0, &d);
		o = zl_ui_bignum_create(scr, v, d, S("unit", ""));
		const char *z = S("size", "huge");
		zl_ui_set_font(o, !strcmp(z, "64 px") ? &zl_ui_font_num_64 : font_named(z));
	} else if (IS("scrollbar")) {
		o = zl_ui_scrollbar_create(scr, I("vertical", 1));
		zl_ui_scrollbar_set(o, I("total", 100), I("visible", 30), I("value", 20));
	} else if (IS("alert")) {
		static const char *const K[] = { "info", "success", "warning", "error" };
		o = zl_ui_alert_create(scr, (uint8_t)pick(S("kind", "warning"), K, 4, 2), S("text", ""), I("closable", 1));
		if (I("blink", 0)) zl_ui_alert_set_blink(o, true);
	}
	/* 10. App shell */
	else if (IS("appbar")) {
		o = zl_ui_appbar_create(scr, *S("icon", "") ? S("icon", "") : NULL, S("title", ""));
		const char *it = S("actions", "");
		for (int i = 0; zs_line(it, i, line, sizeof line) >= 0; i++) if (*line) zl_ui_appbar_action(o, line);
	} else if (IS("bottomnav")) {
		o = zl_ui_bottomnav_create(scr);
		const char *it = S("items", "");
		for (int i = 0; i < 5 && zs_line(it, i, line, sizeof line) >= 0; i++) { icon = lead_icon(line, ic, &rest); zl_ui_bottomnav_add(o, icon, rest); }
		it = S("badges", "");
		for (int i = 0; i < 5 && zs_line(it, i, line, sizeof line) >= 0; i++) if (dec(line)) zl_ui_bottomnav_badge(o, i, dec(line));
		zl_ui_set_value(o, I("value", 0), false);
	} else if (IS("settings_row")) {
		o = zl_ui_settings_row_create(scr, *S("icon", "") ? S("icon", "") : NULL, S("title", ""), *S("detail", "") ? S("detail", "") : NULL);
		const char *r = S("right", "switch");
		if (!strcmp(r, "switch")) zl_ui_settings_row_switch(o, I("checked", 1));
		else if (!strcmp(r, "value")) zl_ui_settings_row_value(o, S("text", ""));
	} else if (IS("tile")) {
		o = zl_ui_tile_create(scr, *S("icon", "") ? S("icon", "") : NULL, S("title", ""), I("checked", 1));
		if (*S("detail", "")) zl_ui_tile_set_detail(o, S("detail", ""));
	} else if (IS("shade")) {
		char *p[4];
		o = zl_ui_shade_create();
		zl_ui_obj *ti = zl_ui_shade_tiles(o);
		const char *it = S("tiles", "");
		for (int i = 0; zs_line(it, i, line, sizeof line) >= 0; i++) {
			if (!*line) continue;
			int on = parts(line, p, 2) > 1 && !strcmp(p[1], "on");
			icon = lead_icon(p[0], ic, &rest);
			zl_ui_obj *q = zl_ui_tile_create(ti, icon, rest, on);
			zl_ui_set_size(q, ZL_UI_PCT(45), ZL_UI_CONTENT);
			zl_ui_set_grow(q, 1);
		}
		it = S("notes", "");
		for (int i = 0; zs_line(it, i, line, sizeof line) >= 0; i++) {
			if (!*line) continue;
			int n = parts(line, p, 3);
			icon = lead_icon(p[0], ic, &rest);
			zl_ui_shade_notify(o, icon, rest, n > 1 && *p[1] ? p[1] : NULL, n > 2 && *p[2] ? p[2] : NULL);
		}
		if (I("open", 1)) zl_ui_shade_open(o, true);
	}
	/* 11. Machine panels */
	else if (IS("pin")) { o = zl_ui_pin_create(scr, *S("code", "") ? (int)strlen(S("code", "")) : I("digits", 4)); if (!I("ok", 1)) zl_ui_pin_set_ok(o, false); }
	else if (IS("swipe")) o = zl_ui_swipe_create(scr, S("text", ""));
	else if (IS("tank")) {
		o = zl_ui_tank_create(scr, I("min", 0), I("max", 1000), I("value", 640), S("unit", ""));
		if (I("limits", 1)) zl_ui_tank_set_limits(o, I("low", 100), I("high", 900));
	} else if (IS("alarms")) {
		static const char *const K[] = { "info", "warning", "error" };
		char *p[3];
		o = zl_ui_alarms_create(scr);
		const char *it = S("items", "");
		for (int i = 0; zs_line(it, i, line, sizeof line) >= 0; i++) {
			if (!*line || parts(line, p, 3) < 2) continue;
			zl_ui_alarms_raise(o, i + 1, (uint8_t)pick(p[0], K, 3, 0), p[1], p[1] + strlen(p[1]) + 1 == p[2] ? p[2] : "");
		}
	} else if (IS("log")) {
		static const char *const K[] = { "normal", "dim", "ok", "warn", "error" };
		o = zl_ui_log_create(scr, I("lines", 40), I("cols", 60));
		const char *it = S("text", "");
		for (int i = 0; zs_line(it, i, line, sizeof line) >= 0; i++) {
			char *p[2];
			int k = -1;
			char *bar = strchr(line, '|');
			if (bar) { *bar = 0; k = pick(line, K, 5, -1); *bar = '|'; }
			if (k >= 0) parts(line, p, 2);
			if (*line) zl_ui_log_add(o, (uint8_t)(k < 0 ? 0 : k), k < 0 ? line : p[1]);
		}
	} else if (IS("scope")) {
		int lo = I("min", 0), hi = I("max", 100), pts = I("points", 100), nt = 0;
		o = zl_ui_scope_create(scr, !strcmp(S("mode", "sweep"), "sweep") ? ZL_UI_SCOPE_SWEEP : ZL_UI_SCOPE_ROLL, pts, lo, hi);
		const char *it = S("traces", "");
		for (int i = 0; i < 4 && zs_line(it, i, line, sizeof line) >= 0; i++) if (*line) { zl_ui_scope_add_trace(o, line); nt++; }
		if (*S("note", "")) zl_ui_scope_note(o, S("note", ""));
		for (int i = 0; i < pts && I("sample", 1); i++) {
			int16_t v[4];
			for (int t = 0; t < 4; t++) v[t] = (int16_t)(lo + (hi - lo) * (wave[(i / 3 + t * 5) % 16] - t * 8) / 100);
			if (nt) zl_ui_scope_add(o, v);
		}
	} else if (IS("drive")) {
		o = zl_ui_drive_create(scr, S("name", "Motor"), I("min", 0), I("max", 3000), S("unit", "rpm"));
		zl_ui_set_value(o, I("value", 0), false);
		zl_ui_drive_set_timeout(o, (uint32_t)I("timeout", 1000));
	}
	else if (IS("svg") || IS("lottie") || IS("video")) {                /* files of the design (core/media.js) */
		uint32_t n = 0; const uint8_t *d = zs_own_file(S("src", ""), &n);
		if (IS("svg")) { o = zl_ui_svg_create_data(scr, (const char *)d, n); uint32_t c = zs_c(w, "colour", NO_COLOR); if (c != NO_COLOR) zl_ui_svg_set_color(o, c); }
		else if (IS("lottie")) { o = zl_ui_lottie_create_data(scr, (const char *)d, n); if (!I("loop", 1)) zl_ui_lottie_loop(o, false); if (I("speed", 100) != 100) zl_ui_lottie_speed(o, I("speed", 100)); if (!I("play", 1)) zl_ui_lottie_play(o, false); }
		else { o = zl_ui_video_create_data(scr, d, n); if (!I("loop", 1)) zl_ui_video_loop(o, false); if (!I("play", 1)) zl_ui_video_play(o, false); }
	}
	else if (IS("model3d")) {
		static const char *const K[] = { "box", "sphere", "cylinder", "cone", "pyramid", "ring", "file" };
		int k = pick(S("shape", "box"), K, 7, 0); const zl_ui_mesh *m = k == 6 ? zs_own_mesh(S("src", "")) : NULL;
		o = zl_ui_3d_create(scr, m);
		if (k < 6) zl_ui_3d_shape(o, (uint8_t)k);
		zl_ui_3d_turn(o, I("yaw", 30) * 10, I("pitch", 20) * 10, I("roll", 0) * 10);
		if (I("zoom", 100) != 100) zl_ui_3d_zoom(o, I("zoom", 100));
		uint32_t c = zs_c(w, "colour", NO_COLOR); if (c != NO_COLOR) zl_ui_3d_color(o, c);
		if (I("spin", 0)) zl_ui_3d_spin(o, I("spin", 0) * 10);
		if (I("smooth", 0)) zl_ui_3d_smooth(o, true);
		if (!I("touch", 1)) zl_ui_3d_touch(o, false);
	}
	else if (IS("paint")) {                              /* the sheets take turns in this memory */
		static uint16_t mem[3 << 20];
		static size_t at;
		static const char *const T[] = { "pen", "spray", "eraser", "fill", "line", "box", "circle" };
		int bar = I("bar", 1) ? zl_ui_paint_bar_height() : 0, sw = w->w, sh = w->h - bar;
		size_t n = sw > 0 && sh > 0 ? (size_t)sw * (size_t)sh : 0;
		if (n * 2 > sizeof mem / sizeof *mem) n = 0;
		if (at + n * 2 > sizeof mem / sizeof *mem) at = 0;
		o = zl_ui_paint_create(scr, sw, sh, n ? mem + at : NULL, I("undo", 1) && n ? mem + at + n : NULL);
		at += n * 2;
		if (!bar) zl_ui_paint_set_bar(o, false);
		zl_ui_paint_set_tool(o, (uint8_t)pick(S("tool", "pen"), T, 7, 0));
		zl_ui_paint_set_color(o, zs_c(w, "colour", 0x111111));
		zl_ui_paint_set_size(o, I("size", 3));
		zl_ui_paint_set_back(o, zs_c(w, "paper", 0xffffff));
		zl_ui_paint_clear(o);
	}
	else if (IS("canvas")) o = zl_ui_canvas_create(scr, 160, 120, canvas_px);
	else if (IS("qrcode")) {
		static const char *const L[] = { "low", "medium", "quarter", "high" };
		o = zl_ui_qrcode_create(scr, S("text", ""));
		zl_ui_qrcode_set_level(o, (uint8_t)pick(S("level", "medium"), L, 4, 1));
	} else if (IS("barcode")) {
		static const char *const K[] = { "code128", "ean13", "ean8", "code39" };
		o = zl_ui_barcode_create(scr, (uint8_t)pick(S("kind", "code128"), K, 4, 0), S("text", ""));
		if (!I("show_text", 1)) zl_ui_barcode_show_text(o, false);
	}
	return o;
}

static const zs_scene *shown;

zl_ui_obj *zs_full_obj(int i) { return i >= 0 && i < n_made ? made[i] : NULL; }
static int one_of(const char *t, const char *list)          /* list: " a b c " */
{
	size_t n = strlen(t);
	for (const char *p = list; (p = strstr(p, t)); p += n) if (p[-1] == ' ' && p[n] == ' ') return 1;
	return 0;
}
int zs_full_kind(int i)
{
	if (!zs_full_obj(i) || !shown || i >= shown->n) return 0;
	const char *t = shown->wd[i].type;
	if (zl_ui_is_value(made[i])) return 1;
	if (one_of(t, " checkbox radio switch tile settings_row imgbutton ")) return 2;
	if (one_of(t, " segmented dropdown roller tabview ")) return 3;
	return !strcmp(t, "led") ? 4 : 0;
}
int zs_full_two(int i, int k)
{
	const char *t = zs_full_obj(i) && shown && i < shown->n ? shown->wd[i].type : "";
	int32_t a = 0, b = 0;
	if (!strcmp(t, "range")) zl_ui_range_get(made[i], &a, &b);
	else if (!strcmp(t, "joystick")) { int x, y; zl_ui_joystick_get(made[i], &x, &y); a = x; b = y; }
	return (int)(k ? b : a);
}
int zs_full_get(int i)
{
	int k = zs_full_kind(i);
	return k == 1 ? (int)zl_ui_get_value(made[i]) : k == 2 ? zl_ui_is_checked(made[i]) : k == 3 ? zl_ui_get_selected(made[i]) : 0;
}

void zs_full_theme(const zs_scene *s)
{
	zl_ui_use_theme((uint8_t)(s->theme >= 0 && s->theme < ZL_UI_THEME_COUNT ? s->theme : ZL_UI_THEME_DARK));
	if (strchr(s->colors, '#')) {                                /* own colours in the theme */
		zl_ui_theme t = *zl_ui_theme_get();
		zl_color *c[12] = { &t.bg, &t.surface, &t.surface2, &t.primary, &t.on_primary, &t.text, &t.muted, &t.border, &t.success, &t.warning, &t.danger, &t.shadow };
		const char *p = s->colors;
		for (int i = 0; i < 12; i++) {
			if (*p == '#') { *c[i] = (zl_color)strtoul(p + 1, NULL, 16); p += 7; }
			if (*p == ',') p++;
		}
		zl_ui_set_theme(&t);
	}
	zs_app_font(s);
}

void zs_full_look(const zs_scene *s)
{
	make_samples();
	zs_fonts(s);
	zs_full_theme(s);
}

void zs_full_build(const zs_scene *s)
{
	zs_full_look(s);
	zs_full_widgets(s, zl_ui_screen());
}

/* the look of a widget: see lookScene() in editor/js/core/look.js */
static void looks(zl_ui_obj *o, const char *p)
{
	while (*p) {
		if (*p == 'm') { p += 2; zl_ui_look_transition(o, (uint16_t)num(&p)); }
		else {
			uint8_t st = (uint8_t)(*p++ - '0');
			while (*p == ';') {
				char k = p[1];
				p += 3;
				if (k == 'g') {
					zl_ui_gradient g = { (uint8_t)num(&p), 0, 0, { 0 }, { 0 } };
					g.angle = (int16_t)num(&p);
					while (*p && *p != ';' && *p != '|' && g.stops < ZL_UI_STOPS) { g.color[g.stops] = hex(&p); g.at[g.stops++] = (uint8_t)num(&p); }
					if (g.stops == 1) zl_ui_look_fill(o, st, g.color[0]); else zl_ui_look_gradient(o, st, &g);
				} else if (k == 'i') {
					char id[72]; int n; const uint16_t *ms;
					field(&p, id, sizeof id);
					const zl_ui_image_dsc *m = zs_own_image(id, &n, &ms);
					bool tile = num(&p);
					if (m) zl_ui_look_image(o, st, m, tile);
				} else if (k == 's') { zl_color c = hex(&p); int a = num(&p), s = num(&p), x = num(&p), y = num(&p); zl_ui_look_shadow(o, st, c, (uint8_t)a, (uint8_t)s, (int8_t)x, (int8_t)y); }
				else if (k == 'o') { zl_color c = hex(&p); int w = num(&p), g = num(&p); zl_ui_look_outline(o, st, c, (uint8_t)w, (uint8_t)g); }
				else if (k == 'b') { zl_color c = hex(&p); int w = num(&p), g = num(&p); zl_ui_look_border(o, st, c, (uint8_t)w, (uint8_t)g); }
				else if (k == 'r') zl_ui_look_radius(o, st, (uint8_t)num(&p));
				else if (k == 't') zl_ui_look_text(o, st, hex(&p));
				else if (k == 'a') zl_ui_look_opa(o, st, (uint8_t)num(&p));
				while (*p && *p != ';' && *p != '|') p++;
			}
		}
		while (*p && *p++ != '|') { }
	}
}

/* ---- widgets inside widgets (editor/js/core/nest.js). A container has
 *   holds = "page,scrolls,page,scrolls..."   its pages that have widgets
 *   edit  = the page the editor shows
 * a widget in it: in = "container,page,dx,dy,flow"; dx, dy: from the container's corner.
 * The exported code has the same helpers: ui_page, ui_in_x, ui_in_y (gen/emit-full.js). */
static int pad_v(const zl_ui_obj *o) { return o->st.pad_v == 255 ? o->st.pad : o->st.pad_v; }
static int head_h(zl_ui_obj *o) { const zl_ui_obj *h = zl_ui_child(o, 0); return !h ? 0 : h->h > 0 ? h->h : h->st.font->line_h + 2 * pad_v(h); }
static bool rooms(const char *t) { return one_of(t, " groupbox splitview drawer popup carousel wizard sidetabs "); }
static bool with_head(const char *t) { return one_of(t, " tabview window menu accordion "); }
static zl_ui_obj *page_of(int i, int page)
{
	zl_ui_obj *o = made[i];
	const zs_widget *w = &shown->wd[i];
	const char *type = w->type;
	if (!o) return NULL;
	if (IS("tabview")) return zl_ui_child(zl_ui_child(o, 1), page);
	if (rooms(type)) return zl_ui_hold_page(o, page);
	if (IS("tileview")) return zl_ui_child(o, page);
	if (IS("menu")) {
		int k = 1;
		for (const char *h = S("holds", ""); *h; k++) { if (num(&h) == page) return zl_ui_child(zl_ui_child(o, 1), k); num(&h); }
		return NULL;
	}
	return IS("window") ? zl_ui_window_content(o) : IS("accordion") ? zl_ui_accordion_content(o) : o;
}
static void page_ready(zl_ui_obj *p, bool keep, bool scroll)
{
	if (!p) return;
	zl_ui_set_layout(p, ZL_UI_LAYOUT_NONE, ZL_UI_PLACE_START, ZL_UI_PLACE_START, false);
	if (!keep) zl_ui_set_pad(p, 0, 0);
	zl_ui_set_flag(p, ZL_UI_SCROLLABLE, scroll);
}
static void holder(int i, int sw, int sh)              /* sw, sh: its size without the margins */
{
	const zs_widget *w = &shown->wd[i];
	const char *type = w->type, *h = S("holds", "");
	zl_ui_obj *o = made[i];
	int edit = I("edit", -1);
	if (IS("carousel") || IS("wizard") || IS("sidetabs")) zl_ui_hold_show(o, edit >= 0 ? edit : I("value", 0), false);
	if (!*h && edit < 0) return;
	bool flow = IS("gridbox") || (IS("container") && strcmp(S("layout", "none"), "none"));
	while (*h) {
		int page = num(&h);
		bool scroll = num(&h);
		if (flow) zl_ui_set_flag(o, ZL_UI_SCROLLABLE, scroll);
		else page_ready(page_of(i, page), page_of(i, page) == o, scroll);
	}
	if (IS("accordion")) {                                  /* closed: only its title is there */
		zl_ui_accordion_content(o)->h = (zl_coord)(sh - head_h(o) - 2 * pad_v(o));
		o->h = ZL_UI_CONTENT;
	}
	if (IS("tabview")) {
		int sel = edit >= 0 ? edit : I("selected", 0);
		if (edit >= 0) zl_ui_set_selected(o, sel, false);
		zl_ui_child(o, 1)->scroll_x = (zl_coord)(sel * (sw - 2 * o->st.pad));
	}
	if (IS("tileview") && edit > 0) o->scroll_x = (zl_coord)(edit * (sw - 2 * o->st.pad));
	if (IS("menu") && edit >= 0) { zl_ui_obj *row = zl_ui_child(zl_ui_menu_root(o), edit); if (row && page_of(i, edit)) zl_ui_send(row, ZL_UI_EV_CLICKED, 0); }
}

/* a keyboard types into a text area, a scroll bar follows a list: when all of them are there */
zl_ui_obj *zs_full_scrolls(int i)
{
	const char *t = shown->wd[i].type;
	return !made[i] ? NULL : !strcmp(t, "window") ? zl_ui_window_content(made[i]) : !strcmp(t, "menu") ? zl_ui_child(made[i], 1) : made[i];
}
static void links(void)
{
	for (int i = 0; i < shown->n; i++) {
		const zs_widget *w = &shown->wd[i];
		const char *type = w->type;
		int to = I("to", -1);
		if (made[i] && (IS("drawer") || IS("popup")) && (I("open", 0) || I("edit", -1) >= 0)) zl_ui_hold_show(made[i], 1, false);
		if (!made[i] || to < 0 || to >= shown->n || !made[to]) continue;
		if (IS("keyboard")) zl_ui_keyboard_set_target(made[i], made[to]);
		if (IS("scrollbar")) zl_ui_scrollbar_attach(made[i], zs_full_scrolls(to));
	}
}

static int order[ZS_MAX_WIDGETS], n_order;
static bool done[ZS_MAX_WIDGETS];
static void build(int i, zl_ui_obj *scr);

void zs_full_widgets(const zs_scene *s, zl_ui_obj *scr)
{
	n_made = s->n; n_order = 0; shown = s;
	memset(made, 0, sizeof made); memset(done, 0, sizeof done);
	zl_ui_set_pad(scr, 0, 0);
	zl_ui_set_flag(scr, ZL_UI_SCROLLABLE, false);
	for (int i = 0; i < s->n; i++) build(i, scr);
	links();
}

static void build(int i, zl_ui_obj *scr)                /* a container before what is in it */
{
	if (done[i]) return;
	done[i] = true;
	const zs_widget *w = &shown->wd[i];
	int px = w->x, py = w->y;
	const char *in = zs_s(w, "in", "");
	if (*in) {
		int p = num(&in), page = num(&in), dx = num(&in), dy = num(&in), flow = num(&in);
		if (p >= 0 && p < shown->n) build(p, scr);
		if (p >= 0 && p < shown->n && made[p]) {
			zl_ui_obj *at = page_of(p, page);
			if (at) {
				scr = at;
				if (rooms(shown->wd[p].type)) {
					zl_ui_area r;
					zl_ui_hold_room(made[p], page, &r);
					dx -= r.x0; dy -= r.y0;
				}
				px = flow ? 0 : dx - made[p]->st.pad;
				py = flow ? 0 : dy - pad_v(made[p]) - (with_head(shown->wd[p].type) ? head_h(made[p]) : 0);
			}
		}
	}
	zl_ui_obj *o = make(w, scr);
	made[i] = o;
	order[n_order++] = i;
	if (!o) return;
	uint32_t tc = zs_c(w, "text_color", NO_COLOR);       /* own colours; empty = the theme's */
	if (tc != NO_COLOR) { if (!strcmp(w->type, "segment_display")) zl_ui_set_accent(o, tc); else zl_ui_set_color(o, ZL_UI_C_TEXT, tc); }
	static const struct { const char *key; uint8_t part; } PARTS[] = {
		{ "c_back", ZL_UI_C_BACK }, { "c_edge", ZL_UI_C_EDGE }, { "c_primary", ZL_UI_C_PRIMARY }, { "c_on", ZL_UI_C_ON_PRIMARY },
		{ "c_track", ZL_UI_C_TRACK }, { "c_knob", ZL_UI_C_KNOB }, { "c_surface", ZL_UI_C_SURFACE }, { "c_surface2", ZL_UI_C_SURFACE2 },
		{ "c_border", ZL_UI_C_BORDER }, { "c_muted", ZL_UI_C_MUTED }, { "c_success", ZL_UI_C_SUCCESS }, { "c_warning", ZL_UI_C_WARNING },
		{ "c_danger", ZL_UI_C_DANGER } };
	for (unsigned k = 0; k < sizeof PARTS / sizeof *PARTS; k++) {
		uint32_t c = zs_c(w, PARTS[k].key, NO_COLOR);
		if (c != NO_COLOR) zl_ui_set_color(o, PARTS[k].part, c);
	}
	if (*zs_s(w, "look", "")) looks(o, zs_s(w, "look", ""));
	/* spacing (core/space.js): pad, pad_v, gap, left, top, right, bottom, min_w, min_h, max_w, max_h; the margins are inside the design's x, y, w, h */
	int sp[11], ns = 0;
	for (const char *p = zs_s(w, "space", ""); *p && ns < 11; ns++) if (*p == ',') { sp[ns] = -1; p++; } else sp[ns] = num(&p);
	for (; ns < 11; ns++) sp[ns] = -1;
#define SP(k) (sp[k] < 0 ? 0 : sp[k])
	uint8_t pv = o->st.pad_v == 255 ? o->st.pad : o->st.pad_v;       /* pad is left and right only: top and bottom stay */
	if (sp[0] >= 0 || sp[2] >= 0) zl_ui_set_pad(o, sp[0] >= 0 ? (uint8_t)sp[0] : o->st.pad, sp[2] >= 0 ? (uint8_t)sp[2] : o->st.gap);
	if (sp[1] >= 0) zl_ui_set_pad_v(o, (uint8_t)sp[1]); else if (sp[0] >= 0) zl_ui_set_pad_v(o, pv);
	if (strcmp(w->type, "shade")) {          /* the shade always covers the whole screen */
		zl_ui_set_pos(o, (zl_coord)px, (zl_coord)py);
		zl_ui_set_size(o, (zl_coord)(w->w - SP(3) - SP(5)), (zl_coord)(w->h - SP(4) - SP(6)));
		if (SP(3) || SP(4) || SP(5) || SP(6)) zl_ui_set_margin(o, SP(3), SP(4), SP(5), SP(6));
		if (SP(7) || SP(8)) zl_ui_set_min_size(o, (zl_coord)SP(7), (zl_coord)SP(8));
		if (SP(9) || SP(10)) zl_ui_set_max_size(o, (zl_coord)SP(9), (zl_coord)SP(10));
	}
	holder(i, w->w - SP(3) - SP(5), w->h - SP(4) - SP(6));
	const char *fx = zs_s(w, "fx", "");                    /* core/fx.js: turn, zoom, px, py, blend, fade, sides, blur, glass, mask */
	if (*fx) {
		int v[9]; for (int k = 0; k < 9; k++) v[k] = num(&fx);
		if (v[2] != 50 || v[3] != 50) zl_ui_fx_pivot(o, v[2], v[3]);
		if (v[0]) zl_ui_fx_turn(o, v[0]);
		if (v[1] != 256) zl_ui_fx_zoom(o, v[1]);
		if (v[4]) zl_ui_fx_blend(o, (uint8_t)v[4]);
		if (*fx) { int n; const uint16_t *ms; const zl_ui_image_dsc *m = zs_own_image(fx, &n, &ms); if (m) zl_ui_fx_mask(o, m); }
		if (v[5]) zl_ui_fx_fade(o, (uint8_t)v[6], v[5]);
		if (v[7]) zl_ui_fx_blur(o, v[7]);
		if (v[8]) zl_ui_fx_glass(o, v[8]);
	}
	if (w->flags & 2) zl_ui_set_flag(o, ZL_UI_DISABLED, true);
	if (w->flags & 1) zl_ui_set_hidden(o, true);
}

/* on the screen now: it and what it is in are shown, and the point is not in a part that is cut off */
static bool seen(const zl_ui_obj *o, int x, int y)
{
	for (; o; o = o->parent) if ((o->flags & ZL_UI_HIDDEN) || x < o->a.x0 || x >= o->a.x1 || y < o->a.y0 || y >= o->a.y1) return false;
	return true;
}
int zs_full_hit(int x, int y)
{
	int best = -1;
	bool over = false;                                  /* in an open drawer or popup: over all the others */
	for (int k = n_order - 1; k >= 0; k--) {
		zl_ui_obj *o = made[order[k]];
		if (!o || !seen(o, x, y)) continue;
		bool up = false;
		for (const zl_ui_obj *q = o; q && !up; q = q->parent) up = (q->flags & ZL_UI_FLOATING) && q->cls->set;
		if (best < 0 || (up && !over)) { best = order[k]; over = up; }
	}
	return best;
}
