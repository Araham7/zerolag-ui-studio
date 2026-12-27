/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* events_full.c: the ui_user.c of the events test (full edition). Taps and
 * drags the exported widgets through zerolag-ui's normal input path and
 * checks that the hooks run, that ui_val_... follows the widgets, that
 * ui_go() changes the screen from inside a callback, and that a value is
 * kept when the screen is built again. Prints "events ok" or what failed. */
#include "zl_ui_sim.h"
#include "ui_gen.h"
#include <stdio.h>

static int n_go, n_sp, n_sw;
static uint32_t now;
void ui_on_btn_go(zl_ui_obj *o, zl_ui_event *e) { (void)o; if (e->code == ZL_UI_EV_CLICKED) { n_go++; ui_go(UI_SCREEN_SECOND); } }
void ui_on_sp(zl_ui_obj *o, zl_ui_event *e) { (void)o; if (e->code == ZL_UI_EV_VALUE_CHANGED) n_sp++; }
void ui_on_sw(zl_ui_obj *o, zl_ui_event *e) { (void)o; if (e->code == ZL_UI_EV_VALUE_CHANGED) n_sw++; }

static void tick(int ms) { for (int i = 0; i < ms; i += 10) zl_ui_tick(now += 10); }
static void tap(int x, int y) { zl_ui_pointer((zl_coord)x, (zl_coord)y, true); tick(50); zl_ui_pointer((zl_coord)x, (zl_coord)y, false); tick(50); }
static void drag(int x0, int x1, int y)
{
	zl_ui_pointer((zl_coord)x0, (zl_coord)y, true); tick(30);
	for (int x = x0; x <= x1; x += 4) { zl_ui_pointer((zl_coord)x, (zl_coord)y, true); tick(10); }
	zl_ui_pointer((zl_coord)x1, (zl_coord)y, false); tick(50);
}
#define CHECK(c, msg) do { if (!(c)) { printf("FAIL: %s\n", msg); return 1; } } while (0)

static uint8_t pool[256 * 1024];
int main(void)
{
	zl_ui_sim sim;
	if (zl_ui_sim_open(&sim, UI_SCREEN_W, UI_SCREEN_H, ZL_UI_FMT_RGB565, 40, pool, sizeof pool)) return 1;
	ui_init();
	tick(500);
	CHECK(ui_current() == UI_SCREEN_MAIN && ui_btn_go != NULL, "first screen shown with its widgets");
	drag(30, 210, 112);                                   /* slider at 20,100 200x24 */
	CHECK(n_sp > 0, "slider hook ran");
	CHECK(ui_val_sp > 80, "ui_val_sp follows the slider");
	int32_t kept = ui_val_sp;
	tap(190, 164);                                        /* switch at 170,150 52x28, starts off */
	CHECK(n_sw == 1 && ui_val_sw == 1, "switch hook ran and ui_val_sw is 1");
	tap(70, 60);                                          /* button at 20,40 100x40 */
	CHECK(n_go == 1, "button hook ran");
	tick(50);
	CHECK(ui_current() == UI_SCREEN_SECOND, "ui_go() from a callback changed the screen");
	CHECK(ui_sp == NULL && ui_title2 != NULL, "handles follow the shown screen");
	ui_show(UI_SCREEN_MAIN);
	CHECK(ui_sp && zl_ui_get_value(ui_sp) == kept, "slider value kept after the screen was built again");
	CHECK(zl_ui_is_checked(ui_sw), "switch state kept");
	printf("events ok\n");
	zl_ui_sim_close(&sim);
	return 0;
}

