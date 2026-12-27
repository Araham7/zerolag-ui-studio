/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* compare.c: draws a scene with zerolag-ui's OWN simulator ports on the PC
 * (ports/sim for the full edition, lite/sim for lite) and writes the RGBA
 * pixels. tests/wasm.test.mjs draws the same scene with the WebAssembly
 * engine and checks that every pixel is the same.
 *   compare scene.txt out.rgba [out.png] */
#include "../zs.h"
#include "../engine.h"
#include "zl_ui_sim.h"
#include "zll_sim.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static uint8_t pool[ZS_POOL];
static zs_scene scene;
static char text[ZS_SCENE_MAX + 1];

int main(int argc, char **argv)
{
	if (argc < 3) { fprintf(stderr, "use: compare scene.txt out.rgba [out.png]\n"); return 2; }
	FILE *f = fopen(argv[1], "rb");
	if (!f) { perror(argv[1]); return 1; }
	int n = (int)fread(text, 1, ZS_SCENE_MAX, f);
	fclose(f);
	if (argc > 4) {                    /* own fonts and icons of the design */
		f = fopen(argv[4], "rb");
		if (!f) { perror(argv[4]); return 1; }
		n = (int)fread(zs_assets_mem(), 1, ZS_ASSETS_MAX, f) ;
		fclose(f);
		if (zs_assets_load(n)) { fprintf(stderr, "bad assets\n"); return 1; }
		f = fopen(argv[1], "rb");
		if (!f) return 1;
		n = (int)fread(text, 1, ZS_SCENE_MAX, f);
		fclose(f);
	}
	if (zs_parse(&scene, text, n)) { fprintf(stderr, "bad scene\n"); return 1; }
	int W = scene.w, H = scene.h;
	uint8_t *rgba = calloc((size_t)W * H, 4);
	if (scene.edition == 'F') {
		zl_ui_sim sim;
		int fmt = scene.fmt == ZL_UI_FMT_XRGB8888 ? ZL_UI_FMT_XRGB8888 : ZL_UI_FMT_RGB565;
		if (zl_ui_sim_open(&sim, W, H, fmt, ZS_ROWS, pool, sizeof pool)) return 1;
		zs_full_build(&scene);
		zs_full_settle();
		for (long i = 0; i < (long)W * H; i++) {
			uint32_t c = sim.fb[i];
			rgba[i * 4] = (uint8_t)(c >> 16); rgba[i * 4 + 1] = (uint8_t)(c >> 8); rgba[i * 4 + 2] = (uint8_t)c; rgba[i * 4 + 3] = 255;
		}
		if (argc > 3 && argv[3][0] != '-') zl_ui_sim_png(&sim, argv[3]);
		zl_ui_sim_close(&sim);
	} else {
		static zll_sim ls;
		zll_sim_open(&ls, (uint8_t)W, (uint8_t)H);
		zs_lite_build(&scene);
		zll_render();
		for (int p = 0; p < (H + 7) / 8; p++) zs_copy_page(rgba, W, H, p, 0, W, ls.ram[p], scene.ink, scene.top);
		if (argc > 3 && argv[3][0] != '-') zll_sim_png(&ls, argv[3], 4);
	}
	f = fopen(argv[2], "wb");
	if (!f) { perror(argv[2]); return 1; }
	fwrite(rgba, 4, (size_t)W * H, f);
	fclose(f);
	return 0;
}
