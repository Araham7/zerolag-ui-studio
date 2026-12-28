/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* lite.c: builds a design with zerolag-ui lite (Arduino Uno / Nano / Mega on a
 * 1-bit OLED). Each widget is a static zll_obj, as in a sketch. Lite widgets
 * size themselves; Studio sets only where they sit (x, y). */
#include "zs.h"
#include "zl_lite.h"
#include "icons_lite.h"
#include <string.h>

static zll_screen scr;
static zll_obj objs[ZS_MAX_WIDGETS];
static int n_made;
static uint8_t vals[ZS_MAX_WIDGETS][64];       /* chart / spark values */
static char texts[ZS_MAX_WIDGETS][96];         /* texts lite keeps a pointer to */

static const uint8_t *icons[ZS_MAX_WIDGETS][10]; /* icon bar */
static char logs[ZS_MAX_WIDGETS][21 * 8];

static const uint8_t wave[16] = { 40, 52, 61, 57, 45, 38, 44, 60, 72, 69, 58, 50, 55, 67, 80, 74 };

/* an own icon: "#" + hex of its bytes, size bytes long */
static uint8_t own_px[16384];
static unsigned own_n;
static int hexv(char c) { return c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : -1; }
/* size bytes of hex at n -> own_px */
static const uint8_t *own_icon_at(const char *n, unsigned size)
{
	uint8_t *o = own_px + own_n;
	if (own_n + size > sizeof own_px) return NULL;
	for (unsigned i = 0; i < size; i++, n += 2) {
		int a = hexv(n[0]), b = a < 0 ? -1 : hexv(n[1]);
		if (b < 0) return NULL;
		o[i] = (uint8_t)(a << 4 | b);
	}
	own_n += size;
	return o;
}
static const uint8_t *own_icon(const char *n, unsigned size) { return *n == '#' ? own_icon_at(n + 1, size) : NULL; }

static const uint8_t *icon16(const char *n)
{
	const uint8_t *o = own_icon(n, 32);
	if (o) return o;
	if (!strcmp(n, "settings")) n = "gear";      /* the name of older designs */
	for (unsigned i = 0; i < sizeof lite_icon16 / sizeof lite_icon16[0]; i++) if (!strcmp(lite_icon16[i].n, n)) return lite_icon16[i].p;
	return zll_i16_home;
}
static const uint8_t *icon8(const char *n)
{
	const uint8_t *o = own_icon(n, 8);
	if (o) return o;
	for (unsigned i = 0; i < sizeof lite_icon8 / sizeof lite_icon8[0]; i++) if (!strcmp(lite_icon8[i].n, n)) return lite_icon8[i].p;
	return zll_i8_home;
}

static uint8_t sym(const char *n)
{
	static const struct { const char *n; uint8_t s; } T[] = {
		{ "home", ZLL_SYM_HOME }, { "settings", ZLL_SYM_GEAR }, { "wifi", ZLL_SYM_WIFI }, { "bell", ZLL_SYM_BELL },
		{ "heart", ZLL_SYM_HEART }, { "play", ZLL_SYM_PLAY },
		/* not in lite's 8x8 symbols: the nearest one that is */
		{ "star", ZLL_SYM_OK }, { "power", ZLL_SYM_BOLT },
	};
	for (unsigned i = 0; i < sizeof T / sizeof T[0]; i++) if (!strcmp(T[i].n, n)) return T[i].s;
	return ZLL_SYM_HOME;
}

static uint8_t u8(int v) { return (uint8_t)(v < 0 ? 0 : v > 255 ? 255 : v); }

#define S(k, d) zs_s(w, k, d)
#define I(k, d) zs_i(w, k, d)
#define IS(t) (!strcmp(type, t))

/* "Name\nValue" -> "Name|Value", then rows-1 empty rows */
static void table_cells(char *out, int n, const char *header, int rows, int cols)
{
	int k = 0;
	char line[32];
	for (int c = 0; c < cols; c++) {
		if (c && k < n - 1) out[k++] = '|';
		int m = zs_line(header, c, line, sizeof line);
		for (int i = 0; i < m && k < n - 1; i++) out[k++] = line[i];
	}
	for (int r = 1; r < rows; r++) {
		if (k < n - 1) out[k++] = '\n';
		for (int c = 1; c < cols && k < n - 1; c++) out[k++] = '|';
	}
	out[k] = 0;
}

/* "1\n2\n3\n\n4\n5\n6" -> "123\n456" */
static void keypad_keys(char *out, int n, const char *map)
{
	int k = 0;
	for (const char *p = map; *p && k < n - 1; p++) {
		if (*p == '\n') { if (p[1] == '\n') { out[k++] = '\n'; p++; } }
		else out[k++] = *p;
	}
	out[k] = 0;
}

static void make(const zs_widget *w, int i)
{
	const char *type = w->type;
	zll_obj *o = &objs[i];
	uint8_t x = u8(w->x), y = u8(w->y), ww = u8(w->w), hh = u8(w->h);
	uint8_t *v = vals[i];
	char *t = texts[i];
	int dec;
	memset(o, 0, sizeof *o);

	if (IS("label")) {
		const char *a = S("align", "left");
		uint8_t fl = (uint8_t)((!strcmp(a, "center") ? ZLL_CENTER : !strcmp(a, "right") ? ZLL_RIGHT : 0) | (I("inverted", 0) ? ZLL_INVERT : 0));
		zll_label(o, x, y, S("text", ""), fl);
		if (fl & (ZLL_CENTER | ZLL_RIGHT | ZLL_INVERT)) o->w = ww;
	}
	else if (IS("marquee")) zll_marquee(o, x, y, ww, S("text", ""), 0);
	else if (IS("button")) zll_button(o, x, y, ww, S("text", "OK"), 0, NULL);
	else if (IS("frame")) zll_frame(o, x, y, ww, hh, S("title", ""), 0);
	else if (IS("separator")) { zll_separator(o, y); o->x = x; o->w = ww; }
	else if (IS("icon") && I("px", 16) == 8) zll_icon(o, x, y, icon8(S("symbol", "home")), 8, 8);
	else if (IS("icon")) zll_icon(o, x, y, icon16(S("symbol", "home")), 16, 16);
	else if (IS("image")) {
		const char *p = S("src", "");
		const uint8_t *m = own_icon(p, 2), *b = m ? own_icon_at(p + 5, (unsigned)m[0] * ((m[1] + 7u) / 8)) : NULL;
		if (b) zll_icon(o, x, y, b, m[0], m[1]); else zll_frame(o, x, y, ww, hh, "Image", 0);
	}
	else if (IS("icon_big")) zll_icon_big(o, x, y, icon16(S("symbol", "home")), 16, 16, u8(I("scale", 2)));
	else if (IS("symbol")) zll_symbol(o, x, y, sym(S("symbol", "home")));
	else if (IS("check")) zll_check(o, x, y, S("text", ""), 0, I("checked", 1), NULL);
	else if (IS("toggle")) zll_toggle(o, x, y, "", 0, I("checked", 1), NULL);
	else if (IS("radio")) zll_radio(o, x, y, S("text", ""), 0, I("checked", 0), NULL);
	else if (IS("list")) zll_list(o, x, y, ww, hh, S("items", ""), 0, NULL);
	else if (IS("roller")) zll_roller(o, x, y, ww, S("items", ""), 0, (int16_t)I("selected", 0), NULL);
	else if (IS("tabs")) { zll_tabs(o, y, S("items", ""), 0, NULL); o->val = (int16_t)I("selected", 0); }
	else if (IS("spinbox")) zll_spinbox(o, x, y, ww, "", 0, (int16_t)I("min", 0), (int16_t)I("max", 100), (int16_t)I("value", 12), (int16_t)I("step", 1), NULL);
	else if (IS("bar")) zll_bar(o, x, y, ww, hh, (int16_t)I("min", 0), (int16_t)I("max", 100), (int16_t)I("value", 60));
	else if (IS("slider")) zll_slider(o, x, y, ww, (int16_t)I("min", 0), (int16_t)I("max", 100), (int16_t)I("value", 40), NULL);
	else if (IS("number")) {
		int val = zs_fixed(w, "value", 0, &dec);
		strncpy(t, S("unit", ""), sizeof texts[0] - 1);
		zll_number(o, x, y, ww, S("text", ""), 0, (int16_t)val, (uint8_t)dec, t);
	}
	else if (IS("bignum")) { int val = zs_fixed(w, "value", 0, &dec); zll_bignum(o, x, y, u8(I("scale", 3)), (int16_t)val, (uint8_t)dec); }
	else if (IS("seg7")) {
		const char *s = S("text", "0");
		int digits = 0; for (const char *p = s; *p; p++) if (*p >= '0' && *p <= '9') digits++;
		int val = 0, d = 0, seen = 0;
		for (const char *p = s; *p; p++) { if (*p == '.') seen = 1; else if (*p >= '0' && *p <= '9') { val = val * 10 + (*p - '0'); if (seen) d++; } }
		zll_seg7(o, x, y, u8(hh < 10 ? 10 : hh), u8(digits ? digits : 1), (int16_t)val, (uint8_t)d);
	}
	else if (IS("progress_text")) zll_progress_text(o, x, y, ww, (int16_t)I("value", 63));
	else if (IS("level")) { int sg = I("segments", 8); zll_level(o, x, y, ww, hh, (int16_t)(I("value", 5) * 100 / (sg > 0 ? sg : 1))); }
	else if (IS("gauge")) zll_gauge(o, x, y, ww, (int16_t)I("min", 0), (int16_t)I("max", 100), (int16_t)I("value", 60));
	else if (IS("knob")) zll_knob(o, x, y, ww, (int16_t)I("min", 0), (int16_t)I("max", 100), (int16_t)I("value", 40), NULL);
	else if (IS("thermo")) zll_thermo(o, x, y, hh, (int16_t)I("min", -10), (int16_t)I("max", 50), (int16_t)I("value", 24));
	else if (IS("compass")) zll_compass(o, x, y, ww, (int16_t)I("heading", 45));
	else if (IS("clock")) {
		const char *s = S("text", "12:45");
		int hr = 0, mn = 0, sc = 0, *p = &hr;
		for (; *s; s++) { if (*s == ':') p = p == &hr ? &mn : &sc; else if (*s >= '0' && *s <= '9') *p = *p * 10 + (*s - '0'); }
		zll_clock(o, x, y, u8(I("scale", 1)), I("seconds", 0));
		zll_clock_set(o, u8(hr), u8(mn), u8(sc));
	}
	else if (IS("aclock")) { zll_aclock(o, x, y, ww); zll_clock_set(o, u8(I("h", 10)), u8(I("m", 10)), 0); }
	else if (IS("calendar")) zll_calendar(o, x, y, (int16_t)I("year", 2026), u8(I("month", 12)), u8(I("day", 27)), NULL);
	else if (IS("spark")) {
		int n = ww > 64 ? 64 : ww;
		for (int k = 0; k < n; k++) v[k] = (uint8_t)(wave[k % 16] * (hh > 1 ? hh - 1 : 1) / 100);
		zll_spark(o, x, y, u8(n), hh, v);
	}
	else if (IS("chart") || IS("barchart")) {
		int n = I("points", 16); if (n > 64) n = 64; if (n < 1) n = 1;
		for (int k = 0; k < n; k++) v[k] = wave[k % 16];
		if (IS("chart")) zll_chart(o, x, y, ww, hh, v, u8(n)); else zll_barchart(o, x, y, ww, hh, v, u8(n));
	}
	else if (IS("table")) { table_cells(t, sizeof texts[0], S("header", ""), I("rows", 3), I("cols", 2)); zll_table(o, x, y, ww, t, ZLL_INVERT); }
	else if (IS("scrollbar")) zll_scrollbar(o, x, y, hh, 100, 30, (int16_t)(I("value", 20) * 70 / 100));
	else if (IS("dots")) zll_dots(o, x, y, ww, u8(I("count", 4)), u8(I("current", 0)));
	else if (IS("stepper")) zll_stepper(o, x, y, ww, u8(I("steps", 4)), u8(I("current", 1)));
	else if (IS("statusbar")) {
		zll_statusbar(o, S("title", ""), 0, (int16_t)I("battery", 80), (int16_t)I("wifi", 3));
		const char *s = S("time", "");
		int hr = 0, mn = 0, *p = &hr;
		for (; *s; s++) { if (*s == ':') p = &mn; else if (*s >= '0' && *s <= '9') *p = *p * 10 + (*s - '0'); }
		zll_clock_set(o, u8(hr), u8(mn), 0);
	}
	else if (IS("battery")) zll_battery(o, x, y, (int16_t)I("value", 70));
	else if (IS("signal")) zll_signal(o, x, y, (int16_t)I("bars", 3));
	else if (IS("spinner")) zll_spinner(o, x, y);
	else if (IS("led")) { const char *s = S("state", "on"); zll_led(o, x, y, S("text", ""), 0, !strcmp(s, "off") ? 0 : !strcmp(s, "blink") ? 2 : 1); }
	else if (IS("msgbox")) {
		const char *a = S("title", ""), *b = S("text", "");
		int k = 0;
		for (; *a && k < 46; a++) t[k++] = *a;
		if (k && *b) t[k++] = '\n';
		for (; *b && k < 94; b++) t[k++] = *b;
		t[k] = 0;
		zll_msgbox(o, t, S("buttons", "OK"), 0, NULL);
	}
	else if (IS("toast")) zll_toast(o, S("text", ""), 0, 2000);
	else if (IS("alert")) zll_alert(o, y, S("text", ""), 0);
	else if (IS("textinput")) { strncpy(t, S("text", ""), 32); zll_textinput(o, x, y, ww, t, 32, NULL); }
	else if (IS("tile")) zll_tile(o, x, y, ww, icon16(S("icon", "bulb")), S("text", ""), 0, I("checked", 1), NULL);
	else if (IS("iconbar")) {
		const uint8_t **ic = icons[i];
		char ln[24];
		int n = 0;
		while (n < 10 && zs_line(S("icons", ""), n, ln, sizeof ln) >= 0) { ic[n] = icon8(ln); n++; }
		zll_iconbar(o, y, ic, u8(n), NULL);
		o->val = (int16_t)I("selected", 0);
	}
	else if (IS("pin")) { int n = I("digits", 4); zll_pin(o, x, y, t, u8(n < 1 ? 1 : n > 9 ? 9 : n), NULL); }
	else if (IS("tank")) zll_tank(o, x, y, ww, hh, (int16_t)I("min", 0), (int16_t)I("max", 100), (int16_t)I("value", 60));
	else if (IS("log")) {
		int c = ww / 6, r = hh / 8;
		char ln[32];
		if (c < 1) c = 1;
		if (c > 21) c = 21;
		if (r < 1) r = 1;
		if (r > 8) r = 8;
		zll_log(o, x, y, logs[i], u8(r), u8(c));
		for (int k = 0; zs_line(S("text", ""), k, ln, sizeof ln) >= 0; k++) zll_log_add(o, ln, 0);
	}
	else if (IS("keypad")) { keypad_keys(t, sizeof texts[0], S("map", "")); zll_keypad(o, x, y, ww, hh, t, 0, NULL); }
	else return;
	o->x = x; o->y = y;                          /* popups too: placed where the design puts them */
	if (w->flags & 1) o->flags |= ZLL_HIDDEN;
	zll_add(&scr, o);
}

void zs_lite_build(const zs_scene *s)
{
	scr.first = NULL;
	n_made = s->n;
	own_n = 0;
	for (int i = 0; i < s->n; i++) { objs[i].fn = NULL; make(&s->wd[i], i); }
	zll_show(&scr);
}

int zs_lite_hit(int x, int y)
{
	for (int i = n_made - 1; i >= 0; i--) {
		zll_obj *o = &objs[i];
		if (!o->fn || (o->flags & ZLL_HIDDEN)) continue;
		if (x >= o->x && x < o->x + o->w && y >= o->y && y < o->y + o->h) return i;
	}
	return -1;
}
