/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* pixels.c: toolkit pixels -> RGBA, and letting a new screen settle. */
#include "engine.h"
#include "zl_ui.h"

void zs_copy_area(uint8_t *rgba, int W, int fmt, int x0, int y0, int x1, int y1, const void *px)
{
	int w = x1 - x0;
	for (int y = y0; y < y1; y++) {
		uint8_t *o = rgba + ((long)y * W + x0) * 4;
		for (int x = 0; x < w; x++, o += 4) {
			long i = (long)(y - y0) * w + x;
			uint32_t c;
			if (fmt == ZL_UI_FMT_XRGB8888) c = ((const uint32_t *)px)[i];
			else {
				/* RGB565 -> 8 bits per color, the same way as zerolag-ui's simulator */
				uint16_t p = ((const uint16_t *)px)[i];
				unsigned r = (p >> 11) & 31, g = (p >> 5) & 63, b = p & 31;
				c = (r << 3 | r >> 2) << 16 | (g << 2 | g >> 4) << 8 | (b << 3 | b >> 2);
			}
			o[0] = (uint8_t)(c >> 16); o[1] = (uint8_t)(c >> 8); o[2] = (uint8_t)c; o[3] = 255;
		}
	}
}

void zs_copy_page(uint8_t *rgba, int W, int H, int page, int x0, int x1, const uint8_t *px, uint32_t ink, uint32_t top)
{
	for (int x = x0; x < x1; x++)
		for (int b = 0; b < 8; b++) {
			int y = page * 8 + b;
			if (y >= H) break;
			uint8_t *o = rgba + ((long)y * W + x) * 4;
			uint32_t c = (px[x - x0] >> b & 1) ? (y < 16 && top != 0xFF000000u ? top : ink) : 0;
			o[0] = (uint8_t)(c >> 16); o[1] = (uint8_t)(c >> 8); o[2] = (uint8_t)c; o[3] = 255;
		}
}

/* Start animations (a switch that is on, a value set) and let them finish,
 * so the preview shows the screen as it looks after it opened. */
void zs_full_settle(void)
{
	zl_ui_tick(0);
	for (uint32_t t = 100; t <= 1500; t += 100) zl_ui_tick(t);
}
