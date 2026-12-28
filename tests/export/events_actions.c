/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* events_actions.c: events without code. The export has no code of ours, only the
 * actions of the design; this touches it like a user. Prints "events ok" or what failed.
 * The picture at the end goes to the file argv[1] and must be the same as the Play mode's. */
#include "zl_ui_sim.h"
#include "ui_gen.h"
#include <stdio.h>

static uint32_t now;
static void tick(int ms) { for (int i = 0; i < ms; i += 10) zl_ui_tick(now += 10); }
static void tap(int x, int y) { zl_ui_pointer((zl_coord)x, (zl_coord)y, true); tick(60); zl_ui_pointer((zl_coord)x, (zl_coord)y, false); tick(40); }
static void swipe(int x0, int y0, int x1, int y1)
{
	zl_ui_pointer((zl_coord)x0, (zl_coord)y0, true);
	for (int k = 1; k <= 8; k++) { tick(10); zl_ui_pointer((zl_coord)(x0 + (x1 - x0) * k / 8), (zl_coord)(y0 + (y1 - y0) * k / 8), true); }
	zl_ui_pointer((zl_coord)x1, (zl_coord)y1, false); tick(20);
}
#define CHECK(c, msg) do { if (!(c)) { printf("FAIL: %s\n", msg); return 1; } } while (0)

static uint8_t pool[UI_POOL_SIZE];                      /* Studio's own estimate must be enough for two screens */
int main(int argc, char **argv)
{
	zl_ui_sim sim;
	if (zl_ui_sim_open(&sim, UI_SCREEN_W, UI_SCREEN_H, ZL_UI_FMT_RGB565, 40, pool, sizeof pool)) return 1;
	ui_init();
	CHECK(ui_current() == UI_SCREEN_SPLASH, "splash first");
	tick(400); CHECK(ui_current() == UI_SCREEN_SPLASH, "splash stays"); tick(700);
	CHECK(ui_current() == UI_SCREEN_MAIN && !zl_ui_screen_moving(), "main after a while");
	tap(70, 60); CHECK(ui_val_sp == 15, "+5 on the slider");
	tap(70, 60); CHECK(zl_ui_get_value(ui_sp) == 20, "+5 again");
	tap(190, 164); CHECK(ui_note->flags & ZL_UI_HIDDEN, "the switch hides the note");
	tap(40, 200); CHECK(ui_val_sw == 0 && !zl_ui_is_checked(ui_sw), "a tapped label sets the switch");
	swipe(200, 280, 80, 284); CHECK(ui_current() == UI_SCREEN_MORE && zl_ui_screen_moving(), "swipe goes to more, moving");
	CHECK(ui_sp == NULL && ui_back != NULL, "handles of the new screen"); tick(400);
	CHECK(!zl_ui_screen_moving(), "arrived");
	tap(60, 30); tick(400); CHECK(ui_current() == UI_SCREEN_MAIN && zl_ui_get_value(ui_sp) == 20, "back, the value is kept");
	tick(1500);
	tap(192, 212); tap(192, 212); tick(1500);
	CHECK(zl_ui_theme_get()->bg == 0xf2f4f8 && zl_ui_get_value(ui_sp) == 20, "light theme, values kept");
	if (argc > 1) { FILE *f = fopen(argv[1], "wb"); if (f) { fwrite(sim.fb, 4, (size_t)UI_SCREEN_W * UI_SCREEN_H, f); fclose(f); } }
	printf("events ok\n");
	zl_ui_sim_close(&sim);
	return 0;
}
