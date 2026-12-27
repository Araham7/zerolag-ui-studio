/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* events_lite.c: the ui_user.c of the lite events test. Presses keys as a
 * board's buttons would and checks that the hooks run, that the widget value
 * changes and that ui_show() from a callback changes the screen. */
#include "zll_sim.h"
#include "ui_gen.h"
#include <stdio.h>

static int n_ok, n_sl;
void ui_on_btn_ok(zll_obj *o, uint8_t ev) { (void)o; if (ev == ZLL_EV_CLICK) { n_ok++; ui_show_second(); } }
void ui_on_sl(zll_obj *o, uint8_t ev) { (void)o; if (ev == ZLL_EV_CHANGE) n_sl++; }
#define CHECK(c, msg) do { if (!(c)) { printf("FAIL: %s\n", msg); return 1; } } while (0)

int main(void)
{
	static zll_sim ls;
	zll_sim_open(&ls, UI_SCREEN_W, UI_SCREEN_H);
	ui_init();
	zll_render();
	CHECK(ui_current() == UI_SCREEN_MAIN, "first screen shown");
	int16_t v0 = ui_sl.val;
	zll_key(ZLL_KEY_DOWN);                 /* focus moves to the slider */
	zll_key(ZLL_KEY_RIGHT);
	zll_key(ZLL_KEY_RIGHT);
	zll_tick(100);
	CHECK(n_sl > 0 && ui_sl.val > v0, "slider hook ran and ui_sl.val went up");
	zll_key(ZLL_KEY_UP);                   /* back to the button */
	zll_key(ZLL_KEY_OK);
	zll_tick(200);
	CHECK(n_ok == 1, "button hook ran");
	CHECK(ui_current() == UI_SCREEN_SECOND, "ui_show() from a callback changed the screen");
	printf("events ok\n");
	return 0;
}
