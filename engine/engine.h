/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* engine.h: sizes and the pixel copy shared by the WebAssembly build (wasm.c)
 * and the native check (native/compare.c), so both turn the toolkit's pixels
 * into RGBA the same way. */
#ifndef ZS_ENGINE_H
#define ZS_ENGINE_H
#include <stdint.h>

#define ZS_SCENE_MAX (256 * 1024)
#define ZS_POOL      (2 * 1024 * 1024)   /* zerolag-ui object pool */
#define ZS_MAX_W     2048
#define ZS_MAX_PX    (2048 * 1600)       /* biggest screen the preview draws */
#define ZS_ASSETS_MAX (16 * 1024 * 1024)      /* own fonts, icons, pictures and files of a design */
#define ZS_BIG       (16 * 1024 * 1024)      /* pictures that zerolag-ui makes: SVG, Lottie, video, 3D, effects */
#define ZS_ROWS      40                  /* lines in the draw buffer, as on a board */

/* fmt: 0 RGB565, 2 XRGB8888 (zerolag-ui's ZL_UI_FMT_*) */
void zs_copy_area(uint8_t *rgba, int W, int fmt, int x0, int y0, int x1, int y1, const void *px);
/* one 8-row page of a 1-bit OLED: bit 0 = top row; ink on, black off; top = ink of rows 0-15 (yellow + blue OLED) or 0xFF000000 */
void zs_copy_page(uint8_t *rgba, int W, int H, int page, int x0, int x1, const uint8_t *px, uint32_t ink, uint32_t top);
void zs_full_settle(void);
uint8_t *zs_assets_mem(void);             /* write the block here, then zs_assets_load(bytes); 0 ok */
int zs_assets_load(int len);
#endif
