/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* events_displays.c: two displays in one program (ui_displays.c). Both must show what the
 * preview shows; a touch works on its own display; a variable with the same name is one value. */
#include "ui_displays.h"
#include <stdio.h>
#include <string.h>

static uint32_t fb1[UI_SCREEN_W * UI_SCREEN_H], fb2[UI2_SCREEN_W * UI2_SCREEN_H];
static int sent;
static uint32_t lines1[UI_SCREEN_W * 20], lines2[UI2_SCREEN_W * 20];
static void put(uint32_t *fb, zl_ui_display *d, const zl_ui_area *a, const void *px)
{
	const uint16_t *p = px;
	sent++;
	for (int y = a->y0; y < a->y1; y++) for (int x = a->x0; x < a->x1; x++) {
		uint16_t c = *p++; unsigned r = c >> 11 & 31, g = c >> 5 & 63, b = c & 31;
		fb[y * d->w + x] = (r << 3 | r >> 2) << 16 | (g << 2 | g >> 4) << 8 | (b << 3 | b >> 2);
	}
}
static void flush1(zl_ui_display *d, const zl_ui_area *a, const void *px) { put(fb1, d, a, px); }
static void flush2(zl_ui_display *d, const zl_ui_area *a, const void *px) { put(fb2, d, a, px); }
static uint32_t now;
static void tick(int ms) { for (int i = 0; i < ms; i += 10) ui_displays_tick(now += 10); }
static void tap(int d, int x, int y) { ui_display_pointer(d, (zl_coord)x, (zl_coord)y, true); tick(60); ui_display_pointer(d, (zl_coord)x, (zl_coord)y, false); tick(40); }
#define CHECK(c, msg) do { if (!(c)) { printf("FAIL: %s\n", msg); return 1; } } while (0)
static void save(const char *dir, const char *n, const void *p, size_t k) { char s[512]; snprintf(s, sizeof s, "%s/%s", dir, n); FILE *f = fopen(s, "wb"); if (f) { fwrite(p, 1, k, f); fclose(f); } }

int main(int argc, char **argv)
{
	static zl_ui_display d1, d2;
	d1.w = UI_SCREEN_W; d1.h = UI_SCREEN_H; d1.fmt = UI_SCREEN_FMT; d1.buf = lines1; d1.buf_px = UI_SCREEN_W * 20; d1.flush = flush1;
	d2.w = UI2_SCREEN_W; d2.h = UI2_SCREEN_H; d2.fmt = UI2_SCREEN_FMT; d2.buf = lines2; d2.buf_px = UI2_SCREEN_W * 20; d2.flush = flush2;
	zl_ui_display *const list[UI_DISPLAYS] = { &d1, &d2 };
	CHECK(ui_displays_start(list), "start");
	tick(1500);
	if (argc > 1) { save(argv[1], "d1.raw", fb1, sizeof fb1); save(argv[1], "d2.raw", fb2, sizeof fb2); }
	sent = 0; tick(500); CHECK(!sent, "nothing is drawn while nothing changes");
	tap(1, 60, 30);
	CHECK(ui_var_speed.value == 50 && ui2_var_speed.value == 50, "the variable goes to display 2");
	CHECK(ui_display_now() == 1, "display 1 is in use");
	ui_display_use(2); CHECK(zl_ui_get_value(ui2_ar) == 50, "the arc follows"); ui_display_use(1);
	tap(2, 40, 140); CHECK(ui2_var_speed.value == 0 && ui_var_speed.value == 0 && zl_ui_get_value(ui_sl) == 0, "a button of display 2 works on display 1 too");
	tap(1, 170, 30); tick(100); CHECK(!strcmp(zl_ui_label_get_text(ui_t), "\xe0\xa4\x97\xe0\xa4\xa4\xe0\xa4\xbf"), "display 1 in Hindi");
	ui_display_use(2); CHECK(!strcmp(zl_ui_label_get_text(ui2_t), "Speed"), "display 2 stays in English"); ui_display_use(1);
	printf("events ok\n");
	return 0;
}
