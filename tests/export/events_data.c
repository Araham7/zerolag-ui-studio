/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* events_data.c: variables and languages of an exported design, touched like a user.
 * Prints "events ok" or what failed; the picture at the end goes to argv[1]. */
#include "zl_ui_sim.h"
#include "ui_gen.h"
#include <stdio.h>
#include <string.h>
static uint32_t now;
static int n_var;
void ui_on_var_speed(zl_ui_var *v) { n_var++; (void)v; }
static void tick(int ms) { for (int i = 0; i < ms; i += 10) zl_ui_tick(now += 10); }
static void tap(int x, int y) { zl_ui_pointer((zl_coord)x, (zl_coord)y, true); tick(60); zl_ui_pointer((zl_coord)x, (zl_coord)y, false); tick(40); }
#define CHECK(c, msg) do { if (!(c)) { printf("FAIL: %s\n", msg); return 1; } } while (0)
static uint8_t pool[UI_POOL_SIZE];
int main(int argc, char **argv)
{
	zl_ui_sim sim;
	if (zl_ui_sim_open(&sim, UI_SCREEN_W, UI_SCREEN_H, ZL_UI_FMT_RGB565, 40, pool, sizeof pool)) return 1;
	ui_init(); tick(500);
	CHECK(!strcmp(zl_ui_label_get_text(ui_txt), "Speed 40 of Fan"), zl_ui_label_get_text(ui_txt));
	CHECK(zl_ui_get_value(ui_sl) == 40 && zl_ui_get_value(ui_ar) == 40 && (ui_warn->flags & ZL_UI_HIDDEN), "start");
	tap(60, 30); tap(60, 30); tap(60, 30);
	CHECK(ui_var_speed.value == 85 && zl_ui_get_value(ui_ar) == 85 && !(ui_warn->flags & ZL_UI_HIDDEN) && n_var == 3, "+15 three times");
	tap(180, 30); tick(500);
	CHECK(zl_ui_tr_lang() == UI_LANG_HINDI && !strcmp(zl_ui_label_get_text(ui_txt), "गति 85, Fan"), zl_ui_label_get_text(ui_txt));
	CHECK(!strcmp(zl_ui_label_get_text(zl_ui_child(ui_plus, 0)), "और तेज़") && zl_ui_get_value(ui_sl) == 85, "button in Hindi, value kept");
	tap(100, 112); tick(1500); CHECK(ui_var_speed.value < 60 && zl_ui_get_value(ui_ar) == ui_var_speed.value && (ui_warn->flags & ZL_UI_HIDDEN), "the slider sets the variable");
	if (argc > 1) { FILE *f = fopen(argv[1], "wb"); if (f) { fwrite(sim.fb, 4, (size_t)UI_SCREEN_W * UI_SCREEN_H, f); fclose(f); } }
	printf("events ok\n");
	return 0;
}
