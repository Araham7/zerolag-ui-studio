/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* harness_lite.c: runs EXPORTED zerolag-ui lite code (ui_gen.c) with lite's
 * own simulator port (lite/sim) and writes every screen as RGBA in the OLED
 * colour given by OLED_INK / OLED_TOP (as Studio's preview draws it). */
#include "zll_sim.h"
#include "ui_gen.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(int argc, char **argv)
{
	if (argc < 4) { fprintf(stderr, "use: harness out-prefix ink(hex) top(hex|-)\n"); return 2; }
	uint32_t ink = (uint32_t)strtoul(argv[2], NULL, 16), top = argv[3][0] == '-' ? 0xFF000000u : (uint32_t)strtoul(argv[3], NULL, 16);
	static zll_sim ls;
	zll_sim_open(&ls, UI_SCREEN_W, UI_SCREEN_H);
	ui_init();
	for (int s = 0; s < UI_SCREEN_COUNT; s++) {
		ui_show(s);
		zll_render();
		char path[512];
		snprintf(path, sizeof path, "%s.%d.rgba", argv[1], s);
		FILE *f = fopen(path, "wb");
		if (!f) { perror(path); return 1; }
		for (int y = 0; y < UI_SCREEN_H; y++)
			for (int x = 0; x < UI_SCREEN_W; x++) {
				uint32_t c = (ls.ram[y / 8][x] >> (y % 8) & 1) ? (y < 16 && top != 0xFF000000u ? top : ink) : 0;
				uint8_t px[4] = { (uint8_t)(c >> 16), (uint8_t)(c >> 8), (uint8_t)c, 255 };
				fwrite(px, 1, 4, f);
			}
		fclose(f);
	}
	return 0;
}
