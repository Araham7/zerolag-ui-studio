/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* wasm.c: the WebAssembly side of the Studio engine. The editor writes a scene
 * (see zs.h) into zs_scene_buf(), calls zs_render() and reads the RGBA pixels
 * from zs_pixels(). zerolag-ui draws through its normal display port (a small
 * line buffer and flush), exactly as on a board; the flush only copies the
 * pixels into the RGBA picture that the browser shows. No malloc. */
#include "zs.h"
#include "zl_ui.h"
#include "zl_lite.h"
#include "engine.h"
#include <string.h>

#define EXPORT __attribute__((used, visibility("default")))

static char scene_buf[ZS_SCENE_MAX + 1];
static zs_scene scene;
static uint8_t pool[ZS_POOL];
static uint8_t rgba[ZS_MAX_PX * 4];
static uint32_t line_buf[ZS_MAX_W * ZS_ROWS];
static zl_ui_display disp;
static zll_display ldisp;
static int cur_w, cur_h;

EXPORT char *zs_scene_buf(void) { return scene_buf; }
EXPORT int zs_scene_max(void) { return ZS_SCENE_MAX; }
EXPORT uint8_t *zs_pixels(void) { return rgba; }
EXPORT int zs_width(void) { return cur_w; }
EXPORT int zs_height(void) { return cur_h; }
EXPORT int zs_max_px(void) { return ZS_MAX_PX; }
EXPORT int zs_max_w(void) { return ZS_MAX_W; }
EXPORT uint8_t *zs_assets_buf(void) { return zs_assets_mem(); }
EXPORT int zs_assets_max(void) { return ZS_ASSETS_MAX; }
EXPORT int zs_assets(int len) { return zs_assets_load(len); }

static void flush(zl_ui_display *d, const zl_ui_area *a, const void *px)
{
	zs_copy_area(rgba, d->w, d->fmt, a->x0, a->y0, a->x1, a->y1, px);
}

static void send(zll_display *d, uint8_t page, uint8_t x0, uint8_t x1, const uint8_t *px)
{
	zs_copy_page(rgba, d->w, d->h, page, x0, x1, px, scene.ink, scene.top);
}

EXPORT int zs_render(int len)
{
	if (len < 0 || len > ZS_SCENE_MAX) return -10;
	int r = zs_parse(&scene, scene_buf, len);
	if (r) return r;
	if (scene.w > ZS_MAX_W || (long)scene.w * scene.h > ZS_MAX_PX) return -11;
	cur_w = scene.w; cur_h = scene.h;
	memset(rgba, 0, (size_t)cur_w * cur_h * 4);
	if (scene.edition == 'F') {
		memset(&disp, 0, sizeof disp);
		disp.w = (zl_coord)scene.w; disp.h = (zl_coord)scene.h;
		disp.fmt = (uint8_t)(scene.fmt == ZL_UI_FMT_XRGB8888 ? ZL_UI_FMT_XRGB8888 : ZL_UI_FMT_RGB565);
		disp.buf = line_buf; disp.buf_px = (uint32_t)scene.w * ZS_ROWS; disp.flush = flush;
		if (zl_ui_init(&disp, pool, sizeof pool)) return -12;
		zs_full_build(&scene);
		zs_full_settle();
	} else {
		if (scene.w > 128 || scene.h > 64) return -13;
		ldisp.w = (uint8_t)scene.w; ldisp.h = (uint8_t)scene.h; ldisp.send = send; ldisp.user = NULL;
		zll_init(&ldisp);
		zs_lite_build(&scene);
		zll_render();
	}
	return 0;
}

EXPORT int zs_hit(int x, int y) { return scene.edition == 'F' ? zs_full_hit(x, y) : zs_lite_hit(x, y); }
