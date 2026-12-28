/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* events_nest.c: widgets in tabs, live data without code, a PIN, a keyboard for two text
 * areas and a scroll bar, touched like a user. Prints "events ok" or what failed; the
 * pictures of the three screens go to argv[1].0, .1 and .2 and must be the same as in Play. */
#include "zl_ui_sim.h"
#include "ui_gen.h"
#include <stdio.h>
#include <string.h>
static uint32_t now;
static void tick(int ms) { for (int i = 0; i < ms; i += 10) zl_ui_tick(now += 10); }
static void tap(int x, int y) { zl_ui_pointer((zl_coord)x, (zl_coord)y, true); tick(60); zl_ui_pointer((zl_coord)x, (zl_coord)y, false); tick(40); }
#define CHECK(c, msg) do { if (!(c)) { printf("FAIL: %s\n", msg); return 1; } } while (0)
static uint8_t pool[UI_POOL_SIZE];
static zl_ui_sim sim;
static void shot(const char *name, int n)
{
	char p[300]; snprintf(p, sizeof p, "%s.%d", name, n);
	FILE *f = fopen(p, "wb"); if (f) { fwrite(sim.fb, 4, (size_t)UI_SCREEN_W * UI_SCREEN_H, f); fclose(f); }
}
int main(int argc, char **argv)
{
	if (argc < 2 || zl_ui_sim_open(&sim, UI_SCREEN_W, UI_SCREEN_H, ZL_UI_FMT_RGB565, 40, pool, sizeof pool)) return 1;
	ui_init(); zl_ui_tick(0);
	tick(500);
	CHECK(ui_bx && ui_bx->a.x0 == 30, "the animation of a widget in a tab ends 20 px beside its place");
	tap(50, 68); CHECK(ui_var_temp.value == 55 && zl_ui_alarms_count(ui_al, false) == 0, "55: no alarm");
	tap(50, 68); CHECK(ui_var_temp.value == 85 && zl_ui_alarms_count(ui_al, true) == 1, "85: an alarm");
	tick(1500); CHECK(ui_var_load.value > 105 + 21, "again and again");
	shot(argv[1], 0);
	tap(180, 298); tick(300); CHECK(ui_current() == UI_SCREEN_LOCK, "PIN screen");
	tap(120, 65); tap(120, 65); CHECK(!strcmp(zl_ui_label_get_text(ui_say), "?"), "nothing before the OK button"); tap(47, 205); tick(700); CHECK(!strcmp(zl_ui_label_get_text(ui_say), "No"), "22 is wrong");
	tap(47, 65); tap(120, 65); tap(47, 205); tick(700); CHECK(!strcmp(zl_ui_label_get_text(ui_say), "Open"), "12 is right");
	shot(argv[1], 1);
	ui_go(UI_SCREEN_KEYS); tick(300);
	tap(170, 22); zl_ui_obj *kk = ui_kk; CHECK(kk && ui_li, "keys");
	tap(20, 180); CHECK(strlen(zl_ui_textarea_get_text(ui_kb)) == 1 && !strlen(zl_ui_textarea_get_text(ui_ka)), "the keyboard types into the tapped one");
	tap(60, 22); tap(20, 180); tap(20, 180); CHECK(strlen(zl_ui_textarea_get_text(ui_ka)) == 2 && strlen(zl_ui_textarea_get_text(ui_kb)) == 1, "and then into the other");
	zl_ui_scroll_to(ui_li, 0, 60, false); tick(1500);
	CHECK(zl_ui_get_value(ui_sb) == 60, "the scroll bar follows");
	zl_ui_scroll_to(ui_li, 0, 0, false); tick(1500);
	shot(argv[1], 2);
	printf("events ok\n");
	zl_ui_sim_close(&sim);
	return 0;
}
