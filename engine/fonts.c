/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* fonts.c: the fonts a design needs, added the same way as the exported code
 * adds them: zerolag-ui's icon and script fonts by name, and the design's own
 * fonts and icons (made in Studio, sent as one block of bytes, see
 * editor/js/core/text.js assetBlob()).
 * Script fonts are big, so they are only in the bigger builds of the engine:
 *   ZS_WORLD: Hindi, Bangla, Urdu and the other scripts; ZS_CJK: also Chinese, Japanese, Korean. */
#include "zs.h"
#include "engine.h"
#include "zl_ui.h"
#include <string.h>

static const struct { const char *n; const zl_ui_font *f; } FONTS[] = {
#define F(x) { #x, &zl_ui_font_##x }
#ifdef ZS_WORLD
	F(deva_14), F(deva_16), F(deva_20), F(deva_28), F(beng_14), F(beng_16), F(beng_20), F(beng_28),
	F(arab_14), F(arab_16), F(arab_20), F(arab_28), F(nast_20), F(latn_14), F(latn_16), F(latn_20),
	F(guru_16), F(gujr_16), F(orya_16), F(taml_16), F(telu_16), F(knda_16), F(mlym_16), F(hebr_16),
	F(thai_16), F(thai_20), F(thai_28), F(ethi_16),
	F(lao_16), F(khmr_16), F(mymr_16), F(sinh_16), F(tibt_16),
#endif
#ifdef ZS_CJK
	F(hans_16), F(jpan_16), F(kore_16),
#endif
#undef F
	{ "icons_16", &zl_ui_icons_16 }, { "icons_24", &zl_ui_icons_24 },
};

/* ------------------------------------------------- own fonts and icons */

#define OWN_MAX 64
typedef struct { uint32_t bytes, count, px, line_h, base, icons; char id[32]; } own_head;   /* 56 bytes, then the data */
static uint32_t own_buf[ZS_ASSETS_MAX / 4];
static struct { zl_ui_font f; const char *id; int icons; } own[OWN_MAX];
static int n_own;

uint8_t *zs_assets_mem(void) { return (uint8_t *)own_buf; }

static const zl_ui_font *built_in(int px)
{
	return px <= 12 ? &zl_ui_font_12 : px <= 14 ? &zl_ui_font_14 : px <= 16 ? &zl_ui_font_16 : px <= 20 ? &zl_ui_font_20
	     : px <= 28 ? &zl_ui_font_28 : &zl_ui_font_40;
}

/* --------------------------------------------------------- own pictures */

#define IMG_MAX 64
#define FRAMES_MAX 600
static zl_ui_image_dsc frames[FRAMES_MAX];
static struct { const char *id; const uint16_t *ms; int first, n; } imgs[IMG_MAX];
static int n_img, n_frames;

static uint32_t img_size(uint32_t fmt, uint32_t w, uint32_t h)
{
	static const uint8_t bits[] = { 32, 16, 8, 24, 8, 8, 1, 2, 4, 8, 1 };
	uint32_t pal = fmt >= ZL_UI_IMG_I1 && fmt <= ZL_UI_IMG_I8 ? 4u << bits[fmt] : 0;
	return pal + (w * bits[fmt] + 7) / 8 * h;
}

/* bytes of one packed picture at d (at most `room`), 0 = damaged */
static uint32_t rle_size(uint32_t fmt, uint32_t w, uint32_t h, const uint8_t *d, uint32_t room)
{
	uint32_t b = fmt == ZL_UI_IMG_RLE565 ? 2 : fmt == ZL_UI_IMG_RLE_I8 ? 1 : 4, head = b == 1 ? 1024 : 0, end = head + h * 4;
	if (end > room) return 0;
	for (uint32_t y = 0; y < h; y++) {
		const uint8_t *r = d + head + y * 4;
		uint32_t p = (uint32_t)r[0] | (uint32_t)r[1] << 8 | (uint32_t)r[2] << 16 | (uint32_t)r[3] << 24, x = 0;
		if (p != end) return 0;                      /* the rows follow each other */
		while (x < w) {
			if (p >= room) return 0;
			uint32_t c = d[p++];
			x += c < 128 ? c + 1 : c - 126; p += c < 128 ? (c + 1) * b : b;
		}
		if (x != w || p > room) return 0;
		end = p;
	}
	return end;
}

static int add_image(const own_head *h, const uint8_t *d)
{
	uint32_t fmt = h->count, n = h->base, ms = (n * 2 + 3) & ~3u;
	if (!n_img) n_frames = 0;
	if (fmt > ZL_UI_IMG_RLE8888 || !h->px || !h->line_h || h->px > 4096 || h->line_h > 4096 || !n || n > FRAMES_MAX || n_img == IMG_MAX || n_frames + (int)n > FRAMES_MAX) return 0;
	bool rle = fmt > ZL_UI_IMG_A1;
	uint32_t one = rle ? 0 : (img_size(fmt, h->px, h->line_h) + 3) & ~3u, at = ms;
	if (rle) for (uint32_t i = 0; i < n; i++) {
		if (at >= h->bytes || !(one = rle_size(fmt, h->px, h->line_h, d + at, h->bytes - at))) return 0;
		at += (one + 3) & ~3u;
	} else at += one * n;
	if (h->bytes != at) return 0;
	at = ms;
	imgs[n_img].id = h->id; imgs[n_img].ms = (const uint16_t *)d; imgs[n_img].first = n_frames; imgs[n_img].n = (int)n;
	n_img++;
	for (uint32_t i = 0; i < n; i++) {
		zl_ui_image_dsc *q = &frames[n_frames++];
		q->w = (uint16_t)h->px; q->h = (uint16_t)h->line_h; q->fmt = (uint8_t)fmt; q->data = d + at;
		at += rle ? (rle_size(fmt, h->px, h->line_h, d + at, h->bytes - at) + 3) & ~3u : one;
	}
	return 1;
}

/* own picture `id`: its first frame, how many and their times; NULL when there is none */
const zl_ui_image_dsc *zs_own_image(const char *id, int *n, const uint16_t **ms)
{
	for (int i = 0; id && *id && i < n_img; i++)
		if (!strcmp(imgs[i].id, id)) { *n = imgs[i].n; *ms = imgs[i].ms; return &frames[imgs[i].first]; }
	return NULL;
}

/* ---- memory for the pictures zerolag-ui makes, as malloc on a board: blocks one after another */
static uint8_t big[ZS_BIG] __attribute__((aligned(16)));
typedef struct { size_t n; size_t used; } blk;       /* n: bytes after this head */
static bool big_on;
static void *big_get(size_t n)
{
	n = (n + 15) & ~(size_t)15;
	for (size_t o = 0; o + sizeof(blk) <= ZS_BIG;) {
		blk *b = (blk *)(void *)(big + o);
		while (!b->used && o + sizeof *b + b->n + sizeof *b <= ZS_BIG) { blk *q = (blk *)(void *)(big + o + sizeof *b + b->n); if (q->used) break; b->n += sizeof *b + q->n; }
		if (!b->used && b->n >= n) {
			if (b->n >= n + 2 * sizeof *b) { blk *q = (blk *)(void *)(big + o + sizeof *b + n); q->n = b->n - n - sizeof *b; q->used = 0; b->n = n; }
			b->used = 1;
			return b + 1;
		}
		o += sizeof *b + b->n;
	}
	return NULL;
}
static void big_put(void *p) { if (p) ((blk *)p)[-1].used = 0; }
void zs_big_reset(void) { blk *b = (blk *)(void *)big; b->n = ZS_BIG - sizeof *b; b->used = 0; big_on = true; zl_ui_pic_memory(big_get, big_put); }

/* ------------------------------------------- own .ttf files (design.fonts.ttf)
 * The letters are made here by zerolag-ui's own zl_ui_ttf_make, as on the board. */
#define TTF_ROOM (3 * 1024 * 1024)
static uint8_t ttf_mem[TTF_ROOM] __attribute__((aligned(8)));
static size_t ttf_used, ttf_last;
static void *ttf_get(size_t n) { n = (n + 7) & ~(size_t)7; if (n > TTF_ROOM - ttf_used) return NULL; ttf_last = ttf_used; ttf_used += n; return ttf_mem + ttf_last; }
static void ttf_put(void *p) { if (p == ttf_mem + ttf_last) ttf_used = ttf_last; }        /* only the last one: the work memory */
static struct { const char *id, *chars; const uint8_t *d; uint32_t n; } ttf;                  /* one for the app */
static struct { int px; const zl_ui_font *f; } ttf_made[8];
static int n_ttf;
static const zl_ui_font *ttf_font(const zl_ui_font *f)
{
	for (int i = 0; i < n_ttf; i++) if (ttf_made[i].px == f->px) return ttf_made[i].f ? ttf_made[i].f : f;
	if (n_ttf == 8) return f;
	zl_ui_pic_memory(ttf_get, ttf_put);
	ttf_made[n_ttf].px = f->px;
	ttf_made[n_ttf].f = zl_ui_ttf_make(ttf.d, ttf.n, f->px, *ttf.chars ? ttf.chars : NULL);
	if (big_on) zl_ui_pic_memory(big_get, big_put); else zl_ui_pic_memory(NULL, NULL);
	return ttf_made[n_ttf].f ? ttf_made[n_ttf++].f : (n_ttf++, f);
}

/* ---- files of the design: SVG, Lottie, video, meshes (core/media.js) */
#define FILE_MAX 32
static struct { const char *id; const uint8_t *d; uint32_t n; zl_ui_mesh m; } filez[FILE_MAX];
static int n_file;
static int add_file(const own_head *h, const uint8_t *d)
{
	if (n_file == FILE_MAX) return 0;
	filez[n_file].id = h->id; filez[n_file].d = d; filez[n_file].n = h->bytes;
	memset(&filez[n_file].m, 0, sizeof(zl_ui_mesh));
	if (h->count == 3) {
		const uint16_t *k = (const uint16_t *)d;
		if (h->bytes < 8 || 8u + k[0] * 6u + k[1] * 6u + (k[2] ? k[1] * 2u : 0) > h->bytes) return 0;
		zl_ui_mesh *m = &filez[n_file].m;
		m->nv = k[0]; m->nf = k[1]; m->solid = k[3] != 0; m->v = (const int16_t *)(d + 8); m->f = (const uint16_t *)(d + 8 + k[0] * 6u); m->c = k[2] ? m->f + k[1] * 3u : NULL;
		for (uint32_t i = 0; i < m->nf * 3u; i++) if (m->f[i] >= m->nv) return 0;
	}
	n_file++;
	return 1;
}
const uint8_t *zs_own_file(const char *id, uint32_t *n) { for (int i = 0; id && *id && i < n_file; i++) if (!strcmp(filez[i].id, id)) { *n = filez[i].n; return filez[i].d; } return NULL; }
const zl_ui_mesh *zs_own_mesh(const char *id) { for (int i = 0; id && *id && i < n_file; i++) if (!strcmp(filez[i].id, id) && filez[i].m.nv) return &filez[i].m; return NULL; }

int zs_assets_load(int len)
{
	n_own = 0; n_img = 0; n_file = 0;
	ttf.id = NULL; n_ttf = 0; ttf_used = 0;
	if (len <= 0) return 0;
	if (len < 8 || len > ZS_ASSETS_MAX || own_buf[0] != 0x3141535Au) return -1;
	const uint8_t *b = (const uint8_t *)own_buf;
	uint32_t o = 8, n = own_buf[1], end = (uint32_t)len;
	for (uint32_t i = 0; i < n && n_own < OWN_MAX; i++) {
		if (end - o < sizeof(own_head)) return -2;
		const own_head *h = (const own_head *)(b + o);
		const uint8_t *d = b + o + sizeof *h;
		if (h->icons == 3) {                /* a .ttf: its letters as text, 0 at the end, then the file from byte `count` on */
			if (h->bytes > end - o - sizeof *h || h->id[31] || !h->count || h->count >= h->bytes || d[h->count - 1]) return -6;
			ttf.id = h->id; ttf.chars = (const char *)d; ttf.d = d + h->count; ttf.n = h->bytes - h->count;
			o += (uint32_t)sizeof *h + ((h->bytes + 3) & ~3u);
			continue;
		}
		if (h->icons == 4) {                /* a file: count = its kind */
			if (h->bytes > end - o - sizeof *h || h->id[31] || !add_file(h, d)) return -7;
			o += (uint32_t)sizeof *h + ((h->bytes + 3) & ~3u);
			continue;
		}
		if (h->icons == 2) {                /* a picture: count = format, px x line_h, base frames */
			if (h->bytes > end - o - sizeof *h || h->id[31] || !add_image(h, d)) return -5;
			o += (uint32_t)sizeof *h + ((h->bytes + 3) & ~3u);
			continue;
		}
		if (h->bytes > end - o - sizeof *h || h->count > 4095 || h->bytes < h->count * 16 || h->id[31]) return -3;
		const zl_ui_glyph *g = (const zl_ui_glyph *)(d + h->count * 4);
		for (uint32_t k = 0; k < h->count; k++)
			if (g[k].ofs + (g[k].w + 1u) / 2 * g[k].h > h->bytes - h->count * 16) return -4;
		zl_ui_font *f = &own[n_own].f;
		memset(f, 0, sizeof *f);
		f->line_h = (uint8_t)h->line_h; f->base = (uint8_t)h->base; f->bpp = 4; f->count = (uint16_t)h->count;
		f->cp = (const uint32_t *)d; f->gl = g; f->bmp = d + h->count * 16; f->px = (uint8_t)h->px;
		f->fallback = h->icons ? NULL : built_in((int)h->px);
		own[n_own].id = h->id; own[n_own].icons = (int)h->icons;
		n_own++;
		o += (uint32_t)sizeof *h + ((h->bytes + 3) & ~3u);
	}
	return 0;
}

/* own font `id` in the size of the theme font f; f itself when there is none */
const zl_ui_font *zs_own_font(const char *id, const zl_ui_font *f)
{
	if (id && *id)
		for (int i = 0; i < n_own; i++) if (!own[i].icons && own[i].f.px == f->px && !strcmp(own[i].id, id)) return &own[i].f;
	return f;
}

/* the biggest icon font that fits height h, for the icon in s */
const zl_ui_font *zs_icon_font(const char *s, int h)
{
	const unsigned char *u = (const unsigned char *)s;
	if (u[0] == 0xEF && u[1] >= 0x80 && u[1] < 0xA4) {     /* U+F000..: own icons */
		const zl_ui_font *best = NULL;
		for (int i = 0; i < n_own; i++)
			if (own[i].icons && (!best || (own[i].f.px <= h && own[i].f.px > best->px))) best = &own[i].f;
		if (best) return best;
	}
	return h >= 24 ? &zl_ui_icons_24 : &zl_ui_icons_16;
}

void zs_fonts(const zs_scene *s)
{
	zl_ui_font_clear();
	for (const char *p = s->fonts; p && *p; ) {
		const char *e = strchr(p, ',');
		size_t n = e ? (size_t)(e - p) : strlen(p);
#ifdef ZS_WORLD
		if (n == 10 && !memcmp(p, "thai_words", 10)) zl_ui_use_thai_words();
#endif
		for (unsigned i = 0; i < sizeof FONTS / sizeof FONTS[0]; i++)
			if (strlen(FONTS[i].n) == n && !memcmp(FONTS[i].n, p, n)) {
				if (p[0] == 'i') zl_ui_icons_add(FONTS[i].f); else zl_ui_font_add(FONTS[i].f);
			}
		p = e ? e + 1 : NULL;
	}
	for (int i = 0; i < n_own; i++) if (own[i].icons) zl_ui_icons_add(&own[i].f);
}

void zs_app_font(const zs_scene *s)
{
	if (!s->app || !*s->app) return;
	zl_ui_theme t = *zl_ui_theme_get();
	if (ttf.id && !strcmp(s->app, ttf.id)) {
		t.small = ttf_font(t.small); t.normal = ttf_font(t.normal); t.large = ttf_font(t.large); t.title = ttf_font(t.title); t.huge = ttf_font(t.huge);
		zl_ui_set_theme(&t);
		return;
	}
	t.small = zs_own_font(s->app, t.small); t.normal = zs_own_font(s->app, t.normal); t.large = zs_own_font(s->app, t.large);
	t.title = zs_own_font(s->app, t.title); t.huge = zs_own_font(s->app, t.huge);
	zl_ui_set_theme(&t);
}
