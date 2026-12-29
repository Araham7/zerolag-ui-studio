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

#ifdef fopen           /* the picture and font files of zerolag-ui: a browser has none (engine/build.sh) */
#include <stdio.h>
FILE *fopen(const char *p, const char *m) { (void)p; (void)m; return NULL; }
size_t fread(void *b, size_t s, size_t n, FILE *f) { (void)b; (void)s; (void)n; (void)f; return 0; }
int fclose(FILE *f) { (void)f; return 0; }
#endif

#define EXPORT __attribute__((used, visibility("default")))

static char scene_buf[ZS_SCENE_MAX + 1];
static zs_scene scene;
static uint8_t pool[ZS_POOL];
static uint8_t rgba[ZS_MAX_PX * 4] __attribute__((aligned(4)));
static uint32_t line_buf[ZS_MAX_W * ZS_ROWS];
static zl_ui_display disp;
static zll_display ldisp;
static int cur_w, cur_h, drawn;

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
	drawn++;
}

static void send(zll_display *d, uint8_t page, uint8_t x0, uint8_t x1, const uint8_t *px)
{
	zs_copy_page(rgba, d->w, d->h, page, x0, x1, px, scene.ink, scene.top);
}

static int full_display(void)
{
	memset(&disp, 0, sizeof disp);
	disp.w = (zl_coord)scene.w; disp.h = (zl_coord)scene.h;
	disp.fmt = (uint8_t)(scene.fmt == ZL_UI_FMT_XRGB8888 ? ZL_UI_FMT_XRGB8888 : ZL_UI_FMT_RGB565);
	disp.buf = line_buf; disp.buf_px = (uint32_t)scene.w * ZS_ROWS; disp.flush = flush;
	zs_big_reset();
	return zl_ui_init(&disp, pool, sizeof pool) ? -12 : 0;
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
		if ((r = full_display())) return r;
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

/* where the container has put widget i: k 0 left, 1 top, 2 right, 3 bottom, 4 is it there */
EXPORT int zs_area(int i, int k)
{
	const zl_ui_obj *o = scene.edition == 'F' ? zs_full_obj(i) : NULL;
	return !o ? 0 : k == 0 ? o->a.x0 : k == 1 ? o->a.y0 : k == 2 ? o->a.x1 : k == 3 ? o->a.y1 : 1;
}
EXPORT int zs_hit(int x, int y) { return scene.edition == 'F' ? zs_full_hit(x, y) : zs_lite_hit(x, y); }

/* ---- the running app (play.c): start with the first screen, then tick with the time in ms */
static int ev_what, ev_value;
EXPORT int zs_play_start(int len, int w, int h, int fmt)
{
	if (len < 0 || len > ZS_SCENE_MAX) return -10;
	if (w < 1 || h < 1 || w > ZS_MAX_W || (long)w * h > ZS_MAX_PX) return -11;
	scene.edition = 'F'; scene.w = cur_w = w; scene.h = cur_h = h; scene.fmt = fmt;
	int r = full_display();
	return r ? r : zs_play_first(scene_buf, len);
}
EXPORT int zs_play_go(int len, int anim, int ms) { return len < 0 || len > ZS_SCENE_MAX ? -10 : zs_play_next(scene_buf, len, anim, (uint32_t)ms); }
EXPORT int zs_play_tick(int now) { zl_ui_tick((uint32_t)now); int n = drawn; drawn = 0; return n; }     /* > 0: there are new pixels, also those that a touch or key drew since the last tick */
EXPORT void zs_play_pointer(int x, int y, int down) { zl_ui_pointer((zl_coord)x, (zl_coord)y, down != 0); }
EXPORT void zs_play_key(int k) { zl_ui_key((uint32_t)k); }
EXPORT int zs_play_event(void) { return zs_play_pop(&ev_what, &ev_value); }
EXPORT int zs_play_what(void) { return ev_what; }
EXPORT int zs_play_value(void) { return ev_value; }
EXPORT int zs_play_act(int i, int op, int v) { return zs_play_do(i, op, v, scene_buf); }            /* text: in zs_scene_buf(), 0 at the end */
EXPORT int zs_play_get(int i) { return zs_full_get(i); }
EXPORT int zs_play_two(int i, int k) { return zs_full_two(i, k); }      /* joystick x, y; range low, high */
EXPORT int zs_play_moving(void) { return zl_ui_screen_moving(); }
EXPORT void zs_play_set_theme(int id, int own) { zs_play_theme(id, own); }
EXPORT void zs_play_rtl(int on) { zs_play_mirror(on); }
EXPORT void zs_play_hover(int x, int y) { zl_ui_hover((zl_coord)x, (zl_coord)y); }
EXPORT void zs_play_mon(int on) { zs_play_monitor(on); }
EXPORT int zs_play_group_key(int group, int k) { return zs_play_keys(group, (uint32_t)k); }
/* the picture is in zs_pixels() until zs_play_snap_done(), which draws the screen there again */
EXPORT int zs_play_snapshot(int i) { return zs_play_snap(i, (uint32_t *)(void *)rgba, ZS_MAX_PX, disp.fmt); }
EXPORT void zs_play_snap_done(void) { memset(rgba, 0, (size_t)cur_w * cur_h * 4); zl_ui_invalidate(zl_ui_screen()); zl_ui_refresh(); }
EXPORT void zs_play_film(int repeat) { zs_film_new(repeat); }
EXPORT void zs_play_film_step(int i, int what, int from, int to, int at, int ms, int ease) { zs_film_step(i, what, from, to, at, ms, ease); }
EXPORT void zs_play_film_do(int f, int op) { zs_film_do(f, op); }
EXPORT void zs_play_curve(int slot, int x1, int y1, int x2, int y2) { zl_ui_ease_curve(slot, (float)x1 / 1000, (float)y1 / 1000, (float)x2 / 1000, (float)y2 / 1000); }   /* thousandths */
EXPORT void zs_play_fingers(int n, int x0, int y0, int x1, int y1) { zl_ui_touch((zl_coord[2]){ (zl_coord)x0, (zl_coord)x1 }, (zl_coord[2]){ (zl_coord)y0, (zl_coord)y1 }, n); }
