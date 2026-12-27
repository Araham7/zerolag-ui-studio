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

int zs_assets_load(int len)
{
	n_own = 0;
	if (len <= 0) return 0;
	if (len < 8 || len > ZS_ASSETS_MAX || own_buf[0] != 0x3141535Au) return -1;
	const uint8_t *b = (const uint8_t *)own_buf;
	uint32_t o = 8, n = own_buf[1], end = (uint32_t)len;
	for (uint32_t i = 0; i < n && i < OWN_MAX; i++) {
		if (end - o < sizeof(own_head)) return -2;
		const own_head *h = (const own_head *)(b + o);
		const uint8_t *d = b + o + sizeof *h;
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
	t.small = zs_own_font(s->app, t.small); t.normal = zs_own_font(s->app, t.normal); t.large = zs_own_font(s->app, t.large);
	t.title = zs_own_font(s->app, t.title); t.huge = zs_own_font(s->app, t.huge);
	zl_ui_set_theme(&t);
}
