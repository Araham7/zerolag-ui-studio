/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* events_more.c: spacing, animations, two knobs, copy and paste, a picture of the screen and
 * the speed monitor in exported code. Prints "events ok" or what failed; the picture at the
 * end goes to argv[1] and must be the same as the Play mode's. */
#include "zl_ui_sim.h"
#include "ui_gen.h"
#include <stdio.h>
#include <string.h>

static uint32_t now;
static int shots, shot_w, shot_h;
static uint16_t corner;
void ui_on_picture(const uint16_t *px, int w, int h) { shots++; shot_w = w; shot_h = h; corner = px[0]; }
static void tick(int ms) { for (int i = 0; i < ms; i += 10) zl_ui_tick(now += 10); }
static void tap(int x, int y) { zl_ui_pointer((zl_coord)x, (zl_coord)y, true); tick(60); zl_ui_pointer((zl_coord)x, (zl_coord)y, false); tick(40); }
#define CHECK(c, msg) do { if (!(c)) { printf("FAIL: %s\n", msg); return 1; } } while (0)

static uint8_t pool[UI_POOL_SIZE];
int main(int argc, char **argv)
{
	zl_ui_sim sim;
	if (zl_ui_sim_open(&sim, UI_SCREEN_W, UI_SCREEN_H, ZL_UI_FMT_RGB565, 40, pool, sizeof pool)) return 1;
	ui_init();
	zl_ui_tick(now);
	CHECK(ui_title->x == 10 - 200, "the title waits outside");
	tick(200); CHECK(ui_title->x > -190 && ui_title->x < 10, "the title moves");
	tick(1300); CHECK(ui_title->x == 10 && zl_ui_get_value(ui_ba) == 80, "the animation is over");
	CHECK(ui_boxed->a.x0 == 20 && ui_boxed->a.y0 == 48 && ui_boxed->a.x1 == 110, "margin inside x, y, w, h; not wider than 90");
	CHECK(ui_boxed->st.pad == 20, "padding");
	/* two knobs */
	ui_key(1, ZL_UI_KEY_NEXT); CHECK(zl_ui_focused() == ui_s1, "knob 1");
	ui_key(1, ZL_UI_KEY_RIGHT); ui_key(2, ZL_UI_KEY_NEXT); CHECK(zl_ui_focused() == ui_s2, "knob 2");
	ui_key(2, ZL_UI_KEY_RIGHT); ui_key(1, ZL_UI_KEY_NEXT); CHECK(zl_ui_focused() == ui_s3, "knob 1 goes on where it was");
	ui_key(1, ZL_UI_KEY_NEXT); CHECK(zl_ui_focused() == ui_s1 && ui_val_s1 == 15 && ui_val_s2 == 25 && ui_val_s3 == 30, "round again, values");
	/* copy and paste */
	tap(40, 220); tap(100, 220); CHECK(!strcmp(zl_ui_textarea_get_text(ui_tb), "Hello"), "copied and pasted");
	/* a picture of the slider */
	tap(160, 220); CHECK(shots == 1 && shot_w == 200 && shot_h == 24, "picture");
	/* backwards */
	tap(210, 220); tick(1500); CHECK(ui_title->x == -190, "backwards");
	if (argc > 1) { FILE *f = fopen(argv[1], "wb"); if (f) { fwrite(sim.fb, 4, (size_t)UI_SCREEN_W * UI_SCREEN_H, f); fclose(f); } }
	(void)corner;
	printf("events ok\n");
	zl_ui_sim_close(&sim);
	return 0;
}
