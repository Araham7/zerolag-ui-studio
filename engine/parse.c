/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* parse.c: reads the scene text from the editor (see zs.h). */
#include "zs.h"
#include <string.h>

static int num(const char *p, int def)
{
	if (!p || !*p) return def;
	int neg = 0, v = 0, any = 0;
	if (*p == '-') { neg = 1; p++; }
	while (*p >= '0' && *p <= '9') { v = v * 10 + (*p++ - '0'); any = 1; }
	return any ? (neg ? -v : v) : def;
}

static uint32_t hexc(const char *p, uint32_t def)
{
	if (!p || *p != '#' || strlen(p) < 7) return def;
	uint32_t v = 0;
	for (int i = 1; i < 7; i++) {
		char c = p[i];
		int d = c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1;
		if (d < 0) return def;
		v = v << 4 | (uint32_t)d;
	}
	return v;
}

/* split text at sep (in place), up to max parts */
static int split(char *t, char sep, char **out, int max)
{
	int n = 0;
	out[n++] = t;
	for (; *t; t++)
		if (*t == sep) { *t = 0; if (n < max) out[n++] = t + 1; }
	return n;
}

int zs_parse(zs_scene *s, char *text, int len)
{
	static char *rec[ZS_MAX_WIDGETS + 1], *f[6 + 2 * ZS_MAX_PROPS];
	text[len] = 0;
	int nr = split(text, 0x1E, rec, ZS_MAX_WIDGETS + 1);
	int nf = split(rec[0], 0x1F, f, 8);
	s->fonts = nf > 5 ? f[5] : ""; s->app = nf > 6 ? f[6] : ""; s->colors = nf > 7 ? f[7] : "";
	if (nf < 5) return -1;
	s->edition = f[0][0];
	s->w = num(f[1], 0); s->h = num(f[2], 0);
	if (s->edition == 'F') { s->fmt = num(f[3], 0); s->theme = num(f[4], 1); }
	else if (s->edition == 'L') { s->ink = hexc(f[3], 0xffffff); s->top = hexc(f[4], 0xFF000000u); }
	else return -2;
	if (s->w < 1 || s->h < 1) return -3;
	s->n = 0;
	for (int r = 1; r < nr; r++) {
		if (!rec[r][0]) continue;
		int k = split(rec[r], 0x1F, f, 6 + 2 * ZS_MAX_PROPS);
		if (k < 6) continue;
		zs_widget *w = &s->wd[s->n++];
		w->type = f[0];
		w->x = num(f[1], 0); w->y = num(f[2], 0); w->w = num(f[3], 10); w->h = num(f[4], 10);
		w->flags = num(f[5], 0);
		w->np = 0;
		for (int i = 6; i + 1 < k && w->np < ZS_MAX_PROPS; i += 2) { w->k[w->np] = f[i]; w->v[w->np] = f[i + 1]; w->np++; }
	}
	return 0;
}

const char *zs_s(const zs_widget *w, const char *key, const char *def)
{
	for (int i = 0; i < w->np; i++) if (!strcmp(w->k[i], key)) return w->v[i];
	return def;
}
int zs_i(const zs_widget *w, const char *key, int def) { return num(zs_s(w, key, NULL), def); }
uint32_t zs_c(const zs_widget *w, const char *key, uint32_t def) { return hexc(zs_s(w, key, NULL), def); }

int zs_fixed(const zs_widget *w, const char *key, int def, int *dec)
{
	const char *p = zs_s(w, key, NULL);
	*dec = 0;
	if (!p || !*p) return def;
	int neg = 0, v = 0, d = -1;
	if (*p == '-') { neg = 1; p++; }
	for (; *p; p++) {
		if (*p == '.' && d < 0) { d = 0; continue; }
		if (*p < '0' || *p > '9' || d >= 3) break;
		v = v * 10 + (*p - '0');
		if (d >= 0) d++;
	}
	*dec = d > 0 ? d : 0;
	return neg ? -v : v;
}

int zs_line(const char *s, int idx, char *out, int n)
{
	if (!s) return -1;
	for (int i = 0; i < idx; i++) { s = strchr(s, '\n'); if (!s) return -1; s++; }
	int k = 0;
	while (s[k] && s[k] != '\n' && k < n - 1) { out[k] = s[k]; k++; }
	out[k] = 0;
	return k;
}

int zs_lines(const char *s)
{
	if (!s || !*s) return 0;
	int n = 1;
	for (; *s; s++) if (*s == '\n') n++;
	return n;
}
