/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* harness_full.c: runs EXPORTED code (ui_gen.c) on the PC with zerolag-ui's
 * own simulator port (ports/sim) and writes the pixels of every screen, so
 * tests/export.test.mjs can check them against the WebAssembly preview.
 * A shaped design sets its visible rows table (ui_visible_rows), as a board does.
 *   harness out-prefix          -> out-prefix.<screen>.rgba, prints pool use
 *   harness out-prefix events   -> also taps / drags widgets and prints the hooks that ran */
#include "zl_ui_sim.h"
#include "ui_gen.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static uint8_t pool[UI_POOL_SIZE];   /* the pool size Studio wrote: the test proves it is enough */

static void settle(void)
{
	zl_ui_tick(0);
	for (uint32_t t = 100; t <= 1500; t += 100) zl_ui_tick(t);
}

static void dump(zl_ui_sim *sim, const char *prefix, int s)
{
	char path[512];
	snprintf(path, sizeof path, "%s.%d.rgba", prefix, s);
	FILE *f = fopen(path, "wb");
	if (!f) { perror(path); exit(1); }
	for (long i = 0; i < (long)UI_SCREEN_W * UI_SCREEN_H; i++) {
		uint32_t c = sim->fb[i];
		uint8_t px[4] = { (uint8_t)(c >> 16), (uint8_t)(c >> 8), (uint8_t)c, 255 };
		fwrite(px, 1, 4, f);
	}
	fclose(f);
}

int main(int argc, char **argv)
{
	if (argc < 2) { fprintf(stderr, "use: harness out-prefix [events]\n"); return 2; }
	size_t max_used = 0;
	for (int s = 0; s < UI_SCREEN_COUNT; s++) {
		zl_ui_sim sim;
		int fmt = UI_SCREEN_FMT == ZL_UI_FMT_XRGB8888 ? ZL_UI_FMT_XRGB8888 : ZL_UI_FMT_RGB565;
		if (zl_ui_sim_open(&sim, UI_SCREEN_W, UI_SCREEN_H, fmt, 40, pool, sizeof pool)) return 1;
		zl_ui_display_set_visible(UI_VISIBLE_ROWS);   /* round or shaped screen: only what the glass shows */
		ui_init();                         /* shows screen 0, as on a board */
		if (s) ui_show(s);                 /* then the screen to check (cleans screen 0 first) */
		settle();
		zl_ui_mem_info m;
		zl_ui_mem_get(&m);
		if (m.max_used > max_used) max_used = m.max_used;
		dump(&sim, argv[1], s);
		zl_ui_sim_close(&sim);
	}
	printf("pool_max_used %lu\n", (unsigned long)max_used);
	return 0;
}
