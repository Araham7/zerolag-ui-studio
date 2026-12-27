/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* full.c: builds a design with the 60 widgets of zerolag-ui (full edition).
 * Every widget is made with the same zerolag-ui call that Studio's code
 * generator writes, then placed at the design's x, y, w, h. Widgets that need
 * data from your app (charts, canvas, image, heatmap) get fixed sample data,
 * so the preview is not empty. */
#include "zs.h"
#include "zl_ui.h"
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

static const zl_ui_font *font_for_h(int h)
{
	const zl_ui_theme *t = zl_ui_theme_get();
	const zl_ui_font *f[5] = { t->small, t->normal, t->large, t->title, t->huge };
	const zl_ui_font *best = f[0];
	for (int i = 0; i < 5; i++) if (f[i] && f[i]->line_h <= h) best = f[i];
	return best;
}

static const char *symbol(const char *n)
{
	static const struct { const char *n, *s; } T[] = {
		{ "home", ZL_UI_SYM_HOME }, { "settings", ZL_UI_SYM_SETTINGS }, { "heart", ZL_UI_SYM_HEART },
		{ "star", ZL_UI_SYM_STAR }, { "play", ZL_UI_SYM_PLAY }, { "music", ZL_UI_SYM_MUSIC },
		{ "bolt", ZL_UI_SYM_BOLT }, { "sun", ZL_UI_SYM_SUN }, { "cloud", ZL_UI_SYM_CLOUD },
		{ "warning", ZL_UI_SYM_WARNING }, { "ok", ZL_UI_SYM_OK }, { "close", ZL_UI_SYM_CLOSE },
		{ "menu", ZL_UI_SYM_MENU }, { "edit", ZL_UI_SYM_EDIT },
		/* not in zerolag-ui's fonts: the nearest symbol that is */
		{ "power", ZL_UI_SYM_BOLT }, { "wifi", ZL_UI_SYM_UP }, { "bell", ZL_UI_SYM_WARNING },
	};
	for (unsigned i = 0; i < sizeof T / sizeof T[0]; i++) if (!strcmp(T[i].n, n)) return T[i].s;
	return ZL_UI_SYM_STAR;
}

static int pick(const char *v, const char *const *names, int n, int def)
{
	for (int i = 0; i < n; i++) if (!strcmp(v, names[i])) return i;
	return def;
}

#define S(k, d) zs_s(w, k, d)
#define I(k, d) zs_i(w, k, d)
#define IS(t) (!strcmp(type, t))

static zl_ui_obj *make(const zs_widget *w, zl_ui_obj *scr)
{
	const char *type = w->type;
	const zl_ui_theme *th = zl_ui_theme_get();
	char line[128];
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
		zl_ui_set_font(o, font_named(S("size", "normal")));
		zl_ui_label_set_mode(o, (uint8_t)pick(S("mode", "wrap"), M, 4, 0));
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
	} else if (IS("image")) {
		image_dsc.w = 64; image_dsc.h = 64;          /* a 64x64 sample picture; your image comes in the export */
		image_dsc.fmt = ZL_UI_IMG_RGB565; image_dsc.data = image_px;
		o = zl_ui_image_create(scr, &image_dsc);
	} else if (IS("icon")) {
		o = zl_ui_icon_create(scr, symbol(S("symbol", "home")), font_for_h(w->h));
		zl_ui_set_text_color(o, th->primary);
		zl_ui_set_text_align(o, ZL_UI_ALIGN_CENTER);
	} else if (IS("avatar")) {
		o = zl_ui_avatar_create(scr, S("text", "AA"), zs_c(w, "color", 0x7c3aed));
	} else if (IS("line")) {
		zl_coord xy[8] = { 0, (zl_coord)(w->h - 1), (zl_coord)(w->w / 3), 0, (zl_coord)(w->w * 2 / 3), (zl_coord)(w->h - 1), (zl_coord)(w->w - 1), 0 };
		o = zl_ui_line_create(scr, xy, 4, I("width", 2));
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
	} else if (IS("buttons")) o = zl_ui_buttons_create(scr, S("map", "1\n2\n3"));
	/* 4. Lists and choices */
	else if (IS("list")) {
		o = zl_ui_list_create(scr);
		const char *it = S("items", "");
		for (int i = 0; zs_line(it, i, line, sizeof line) >= 0; i++) zl_ui_list_add(o, NULL, line, NULL);
	} else if (IS("dropdown")) o = zl_ui_dropdown_create(scr, S("items", "A"), I("selected", 0));
	else if (IS("roller")) o = zl_ui_roller_create(scr, S("items", "A"), I("selected", 0), I("rows", 3));
	else if (IS("accordion")) o = zl_ui_accordion_create(scr, S("title", "Details"), I("open", 1));
	else if (IS("tooltip")) o = zl_ui_tooltip_create(NULL, S("text", "Help"));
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
		for (int i = 0; root && zs_line(it, i, line, sizeof line) >= 0; i++) zl_ui_menu_link(root, NULL, line, NULL);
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
		static const char *const K[] = { "line", "bar", "area" };
		int pts = I("points", 12), ns = I("series", 1);
		o = zl_ui_chart_create(scr, (uint8_t)pick(S("kind", "line"), K, 3, 0), pts);
		const zl_color col[4] = { ZL_UI_COLOR_PRIMARY, th->success, th->warning, th->danger };
		for (int s = 0; s < ns && s < 4; s++) {
			int id = zl_ui_chart_series(o, col[s]);
			for (int i = 0; i < pts; i++) zl_ui_chart_set(o, id, i, (int16_t)(wave[(i + s * 5) % 16] - s * 12));
		}
	} else if (IS("sparkline")) {
		int pts = I("points", 16);
		o = zl_ui_sparkline_create(scr, pts);
		zl_ui_chart_range(o, 30, 90);
		for (int i = 0; i < pts; i++) zl_ui_chart_set(o, 0, i, wave[i % 16]);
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
	} else if (IS("calendar")) o = zl_ui_calendar_create(scr, I("year", 2026), I("month", 12), I("day", 27));
	/* 8. Gauges and indicators */
	else if (IS("gauge")) o = zl_ui_gauge_create(scr, I("min", 0), I("max", 200), I("value", 60), S("unit", ""));
	else if (IS("scale")) o = zl_ui_scale_create(scr, I("min", 0), I("max", 100), I("major", 5), I("minor", 4), I("vertical", 0));
	else if (IS("clock")) o = zl_ui_clock_create(scr, I("h", 10), I("m", 10), I("s", 30));
	else if (IS("segment_display")) o = zl_ui_segment_display_create(scr, S("text", "12:45"), w->h * 7 / 10);
	else if (IS("battery")) o = zl_ui_battery_create(scr, I("value", 70), I("charging", 0));
	else if (IS("signal")) o = zl_ui_signal_create(scr, I("bars", 3));
	else if (IS("thermometer")) o = zl_ui_thermometer_create(scr, I("min", -10), I("max", 50), I("value", 24));
	else if (IS("compass")) o = zl_ui_compass_create(scr, I("heading", 45));
	else if (IS("canvas")) o = zl_ui_canvas_create(scr, 160, 120, canvas_px);
	return o;
}

void zs_full_build(const zs_scene *s)
{
	make_samples();
	n_made = 0;
	zl_ui_use_theme((uint8_t)(s->theme >= 0 && s->theme < ZL_UI_THEME_COUNT ? s->theme : ZL_UI_THEME_DARK));
	zl_ui_obj *scr = zl_ui_screen();
	zl_ui_set_pad(scr, 0, 0);
	zl_ui_set_flag(scr, ZL_UI_SCROLLABLE, false);
	for (int i = 0; i < s->n; i++) {
		const zs_widget *w = &s->wd[i];
		zl_ui_obj *o = make(w, scr);
		made[n_made++] = o;
		if (!o) continue;
		zl_ui_set_pos(o, (zl_coord)w->x, (zl_coord)w->y);
		zl_ui_set_size(o, (zl_coord)w->w, (zl_coord)w->h);
		if (w->flags & 2) zl_ui_set_flag(o, ZL_UI_DISABLED, true);
		if (w->flags & 1) zl_ui_set_hidden(o, true);
	}
}

int zs_full_hit(int x, int y)
{
	for (int i = n_made - 1; i >= 0; i--) {
		zl_ui_obj *o = made[i];
		if (!o || (o->flags & ZL_UI_HIDDEN)) continue;
		if (x >= o->a.x0 && x < o->a.x1 && y >= o->a.y0 && y < o->a.y1) return i;
	}
	return -1;
}
