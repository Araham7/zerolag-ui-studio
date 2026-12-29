/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* play.c: the design as a running app, for the Play mode. The editor (or the
 * Command API) sends touches, keys and the time; the widgets react as on a
 * board, and what happened comes back as a list of events. The actions of the
 * design (editor/js/core/actions.js) are done by the caller with
 * zs_play_go / zs_play_act. */
#include "zs.h"
#include "zl_ui.h"
#include "engine.h"
#include <string.h>

typedef struct { int16_t widget; uint8_t what; int32_t value; } ev_t;     /* widget -1: the screen itself */
static ev_t q[64];
static unsigned q_in, q_out;
static zs_scene sc[2];                                 /* the old screen still draws while the new one comes */
static char text[2][ZS_SCENE_MAX + 1];
static int cur;
static bool rtl;
static int16_t samples[ZS_MAX_WIDGETS][4];              /* the last values of a scope */
void zs_play_mirror(int on) { rtl = on != 0; }

static void put(int i, uint8_t what, int32_t v) { if (q_in - q_out < 64) q[q_in++ % 64] = (ev_t){ (int16_t)i, what, v }; }
static void on(zl_ui_obj *o, zl_ui_event *e)
{
	uint8_t w = 0;
	int i = (int)(intptr_t)o->user;
	const zs_scene *s = &sc[cur];
	switch (e->code) {
	case ZL_UI_EV_CLICKED: w = 1; break;
	case ZL_UI_EV_DOUBLE_CLICKED: w = 2; break;
	case ZL_UI_EV_LONG_PRESSED: w = 3; break;
	case ZL_UI_EV_LONG_REPEAT: w = 4; break;
	case ZL_UI_EV_VALUE_CHANGED: w = 5; break;
	case ZL_UI_EV_SWIPE: w = (uint8_t)(5 + e->param); break;
	case ZL_UI_EV_READY: w = 10; break;
	case ZL_UI_EV_FOCUSED:                                 /* a keyboard that types into the text area you tap */
		if (i >= 0 && i < s->n && !strcmp(s->wd[i].type, "textarea"))
			for (int k = 0; k < s->n; k++) if (zs_i(&s->wd[k], "any", 0) && zs_full_obj(k)) zl_ui_keyboard_set_target(zs_full_obj(k), o);
		return;
	default: return;
	}
	put(i, w, w == 5 && !zs_full_kind(i) ? (int)e->param : zs_full_get(i));
	if (w == 10 && i >= 0 && i < s->n && !strcmp(s->wd[i].type, "pin") && *zs_s(&s->wd[i], "code", "")) {   /* the right PIN is known */
		bool ok = !strcmp(zl_ui_pin_get(o), zs_s(&s->wd[i], "code", ""));
		put(i, ok ? 11 : 12, 0);
		zl_ui_pin_result(o, ok);
	}
}

static void hooks(const zs_scene *s, zl_ui_obj *scr)
{
	for (int i = 0; i < s->n; i++) {
		zl_ui_obj *o = zs_full_obj(i);
		if (!o) continue;
		zl_ui_set_cb(o, on, (void *)(intptr_t)i);
		if (s->wd[i].flags & 4) zl_ui_set_flag(o, ZL_UI_CLICKABLE, true);
	}
	zl_ui_set_cb(scr, on, (void *)(intptr_t)-1);
}

/* ---- animations: several steps on one time line (screen.films of the design, core/films.js) */
#define FILMS 16
#define FILM_STEPS 256
static zl_ui_step steps[FILM_STEPS];
static zl_ui_timeline films[FILMS];
static bool again[FILMS];
static int n_films, n_steps;
static void f_x(zl_ui_obj *o, int32_t v) { if (o) zl_ui_set_pos(o, (zl_coord)v, o->y); }
static void f_y(zl_ui_obj *o, int32_t v) { if (o) zl_ui_set_pos(o, o->x, (zl_coord)v); }
static void f_opa(zl_ui_obj *o, int32_t v) { if (o) zl_ui_set_opa(o, (uint8_t)(v < 0 ? 0 : v > 255 ? 255 : v)); }
static void f_value(zl_ui_obj *o, int32_t v) { if (o) zl_ui_set_value(o, v, false); }
static void f_angle(zl_ui_obj *o, int32_t v) { if (o) zl_ui_image_set_angle(o, v); }
static void f_turn(zl_ui_obj *o, int32_t v) { if (o) zl_ui_fx_turn(o, v); }
static void f_grow(zl_ui_obj *o, int32_t v) { if (o) zl_ui_fx_zoom(o, v < 1 ? 1 : v); }
static void f_blur(zl_ui_obj *o, int32_t v) { if (o) zl_ui_fx_blur(o, v); }
static void f_zoom(zl_ui_obj *o, int32_t v) { if (o) zl_ui_image_set_zoom(o, v < 1 ? 1 : v); }
void zs_film_new(int repeat) { if (n_films < FILMS) { films[n_films] = (zl_ui_timeline){ &steps[n_steps], 0, 0 }; again[n_films++] = repeat != 0; } }
void zs_film_step(int i, int what, int from, int to, int at, int ms, int ease)
{
	static const zl_ui_anim_cb CB[] = { f_x, f_y, f_opa, f_value, f_angle, f_zoom, f_turn, f_grow, f_blur };
	if (!n_films || n_steps >= FILM_STEPS || what < 0 || what > 8) return;
	if (what < 2 && zs_full_obj(i)) {                          /* in a container: from its place there */
		int d = what ? zs_full_obj(i)->y - sc[cur].wd[i].y : zs_full_obj(i)->x - sc[cur].wd[i].x;
		from += d; to += d;
	}
	steps[n_steps++] = (zl_ui_step){ zs_full_obj(i), CB[what], from, to, at, ms, (uint8_t)ease };
	films[n_films - 1].n++;
}
void zs_film_do(int f, int op)
{
	if (f < 0 || f >= n_films) return;
	if (op == 0) zl_ui_timeline_seek(&films[f], 0);
	else if (op == 1) zl_ui_timeline_play(&films[f], false, again[f]);
	else if (op == 2) zl_ui_timeline_play(&films[f], true, again[f]);
	else zl_ui_timeline_stop(&films[f]);
}
static void films_end(void) { for (int i = 0; i < n_films; i++) zl_ui_timeline_stop(&films[i]); n_films = n_steps = 0; }

/* ---- keys for groups of widgets: each group keeps its own focus (one for each knob) */
static int group_now;
static zl_ui_obj *group_at[10];
static void group_list(zl_ui_obj *o, zl_ui_obj **l, int *n)
{
	if (o->flags & (ZL_UI_HIDDEN | ZL_UI_DISABLED)) return;
	if (*n < 48 && !o->cls->touch_only && (o->flags & (ZL_UI_CLICKABLE | ZL_UI_FOCUSABLE))) l[(*n)++] = o;
	for (zl_ui_obj *c = o->child; c; c = c->next) group_list(c, l, n);
}
int zs_play_keys(int group, uint32_t key)
{
	zl_ui_obj *l[48];
	int n = 0, at = -1;
	if (group < 0) { group_now = -group - 1; return 0; }           /* -1 = all, -2 = group 1...: from now on */
	if (!group) group = group_now;
	if (!group || group > 9) { zl_ui_key(key); return 0; }
	for (int i = 0; i < sc[cur].n; i++) if (zs_i(&sc[cur].wd[i], "group", 0) == group && zs_full_obj(i)) group_list(zs_full_obj(i), l, &n);
	if (!n) return -1;
	for (int i = 0; i < n; i++) if (l[i] == group_at[group]) at = i;
	bool step = key == ZL_UI_KEY_NEXT || key == ZL_UI_KEY_PREV;
	if (step && at >= 0) at = (at + (key == ZL_UI_KEY_NEXT ? 1 : n - 1)) % n;
	if (at < 0) at = 0;
	if (zl_ui_focused() != l[at]) { zl_ui_focus(NULL); zl_ui_focus_group(l[at]); zl_ui_key(ZL_UI_KEY_NEXT); zl_ui_focus_group(NULL); }
	group_at[group] = l[at];
	if (!step) zl_ui_key(key);
	return 0;
}

/* ---- the speed monitor, and a picture of a widget */
static bool monitor;
void zs_play_monitor(int on) { monitor = on != 0; zl_ui_monitor(monitor); }
int zs_play_snap(int i, uint32_t *px, long max, int fmt)
{
	zl_ui_obj *o = i < 0 ? zl_ui_screen() : zs_full_obj(i);
	if (!o) return 0;
	int w = o->a.x1 - o->a.x0, h = o->a.y1 - o->a.y0;
	long n = (long)w * h;
	if (w < 1 || h < 1 || n > max || !zl_ui_snapshot(o, (uint8_t)fmt, px, (size_t)n * 4)) return 0;
	for (long k = n - 1; k >= 0; k--) {                            /* in place, from the end: RGBA needs more room than RGB565 */
		uint32_t c;
		if (fmt == ZL_UI_FMT_XRGB8888) c = px[k];
		else { uint16_t p = ((uint16_t *)px)[k]; unsigned r = p >> 11 & 31, g = p >> 5 & 63, b = p & 31; c = (r << 3 | r >> 2) << 16 | (g << 2 | g >> 4) << 8 | (b << 3 | b >> 2); }
		uint8_t *q = (uint8_t *)&px[k];
		q[0] = (uint8_t)(c >> 16); q[1] = (uint8_t)(c >> 8); q[2] = (uint8_t)c; q[3] = 255;
	}
	return w << 16 | h;
}

/* first screen; the display is set up already */
int zs_play_first(const char *scene, int len)
{
	cur = 0; q_in = q_out = 0; n_films = n_steps = 0; group_now = 0; monitor = false; memset(group_at, 0, sizeof group_at);
	memcpy(text[0], scene, (size_t)len);
	int r = zs_parse(&sc[0], text[0], len);
	if (r) return r;
	zs_full_look(&sc[0]);
	zl_ui_set_rtl(zl_ui_screen(), rtl);
	memset(samples, 0, sizeof samples);
	zs_full_widgets(&sc[0], zl_ui_screen());
	hooks(&sc[0], zl_ui_screen());
	return 0;
}

int zs_play_next(const char *scene, int len, int anim, uint32_t ms)
{
	films_end();
	memset(group_at, 0, sizeof group_at);
	cur ^= 1;
	memcpy(text[cur], scene, (size_t)len);
	int r = zs_parse(&sc[cur], text[cur], len);
	if (r) return r;
	zl_ui_obj *s = zl_ui_screen_create();
	if (!s) return -20;
	zl_ui_obj_clean(zl_ui_top_layer());
	if (monitor) zl_ui_monitor(true);
	zl_ui_set_rtl(s, rtl);
	memset(samples, 0, sizeof samples);
	zs_full_widgets(&sc[cur], s);
	hooks(&sc[cur], s);
	zl_ui_screen_load_anim(s, (uint8_t)anim, ms, true);
	return 0;
}

int zs_play_pop(int *what, int *value)
{
	if (q_in == q_out) return -2;
	const ev_t *e = &q[q_out++ % 64];
	*what = e->what; *value = (int)e->value;
	return e->widget;
}

/* 0 show, 1 hide, 2 show or hide, 3 set the value, 4 add to it, 5 text (txt), 6 enable, 7 disable,
 * 8 select all of a text area, 9 copy, 10 cut (all when nothing is selected), 11 paste,
 * 12 a value into a chart (series << 16 | value), 13 the next value of a scope trace (trace << 16 | value),
 * 14 a sample with these, 15 a line in a log (v: its kind), 16 raise an alarm (id << 2 | level), 17 it is gone,
 * 18 seen (-1 all), 19 empty a chart, scope or log, 20 PIN right (1) or wrong (0), 21 empty the PIN,
 * 22 the colour of a picture (-1 = its own) */
int zs_play_do(int i, int op, int v, const char *txt)
{
	zl_ui_obj *o = zs_full_obj(i);
	if (!o || i >= sc[cur].n) return -1;
	const char *t = sc[cur].wd[i].type;
	if (op >= 12 && op <= 23) {
		const zs_widget *w = &sc[cur].wd[i];
		bool chart = !strcmp(t, "chart") || !strcmp(t, "sparkline"), scope = !strcmp(t, "scope");
		if (op == 12 && chart) zl_ui_chart_push(o, v >> 16 & 3, (int16_t)(v & 0xffff));
		else if (op == 13 && scope) samples[i][v >> 16 & 3] = (int16_t)(v & 0xffff);
		else if (op == 14 && scope) zl_ui_scope_add(o, samples[i]);
		else if (op == 15 && !strcmp(t, "log")) zl_ui_log_add(o, (uint8_t)v, txt);
		else if (op == 16 && !strcmp(t, "alarms")) zl_ui_alarms_raise(o, v >> 2, (uint8_t)(v & 3), txt, "");
		else if (op == 17 && !strcmp(t, "alarms")) zl_ui_alarms_gone(o, v);
		else if (op == 18 && !strcmp(t, "alarms")) zl_ui_alarms_ack(o, v);
		else if (op == 19 && chart) { for (int k = 0; k < (*t == 'c' ? zs_i(w, "series", 1) : 1); k++) for (int n = 0; n < zs_i(w, "points", 12); n++) zl_ui_chart_set(o, k, n, (int16_t)zs_i(w, "min", 0)); }
		else if (op == 19 && !strcmp(t, "paint")) zl_ui_paint_clear(o);
		else if (op == 23 && !strcmp(t, "paint")) zl_ui_paint_undo(o);
		else if (op == 19 && scope) zl_ui_scope_clear(o);
		else if (op == 19 && !strcmp(t, "log")) zl_ui_log_clear(o);
		else if (op == 20 && !strcmp(t, "pin")) zl_ui_pin_result(o, v != 0);
		else if (op == 21 && !strcmp(t, "pin")) zl_ui_pin_clear(o);
		else if (op == 24 && !strcmp(t, "lottie")) zl_ui_lottie_play(o, v != 0);
		else if (op == 24 && !strcmp(t, "video")) zl_ui_video_play(o, v != 0);
		else if (op == 25 && !strcmp(t, "lottie")) { zl_ui_lottie_set_frame(o, 0); zl_ui_lottie_play(o, true); }
		else if (op == 25 && !strcmp(t, "video")) { zl_ui_video_restart(o); zl_ui_video_play(o, true); }
		else if (op == 22 && !strcmp(t, "image")) zl_ui_image_set_tint(o, v < 0 ? 0 : v ? (zl_color)v : 0x010101);
		else return -2;
		return 0;
	}
	bool pops = !strcmp(t, "drawer") || !strcmp(t, "popup");
	if (op <= 2 && pops) zl_ui_hold_show(o, op == 2 ? !zl_ui_get_value(o) : op == 0, true);
	else if (op == 0) zl_ui_set_hidden(o, false);
	else if (op == 1) zl_ui_set_hidden(o, true);
	else if (op == 2) zl_ui_set_hidden(o, !(o->flags & ZL_UI_HIDDEN));
	else if (op == 6 || op == 7) zl_ui_set_flag(o, ZL_UI_DISABLED, op == 7);
	else if (op >= 8 && op <= 11) {
		int a, b;
		if (strcmp(t, "textarea")) return -2;
		if (op == 8 || ((op == 9 || op == 10) && !zl_ui_textarea_selection(o, &a, &b))) zl_ui_textarea_select(o, 0, 65535);
		if (op == 9 || op == 10) zl_ui_textarea_copy(o, op == 10);
		if (op == 11) zl_ui_textarea_paste(o);
	} else if (op == 5) {
		if (!strcmp(t, "label")) zl_ui_label_set_text(o, txt);
		else if (!strcmp(t, "button")) zl_ui_label_set_text(zl_ui_child(o, 0), txt);
		else if (!strcmp(t, "textarea")) zl_ui_textarea_set_text(o, txt);
		else if (!strcmp(t, "marquee")) zl_ui_marquee_set_text(o, txt);
		else if (!strcmp(t, "segment_display")) zl_ui_segment_display_set(o, txt);
		else if (!strcmp(t, "appbar")) zl_ui_appbar_set_title(o, txt);
		else if (!strcmp(t, "qrcode")) zl_ui_qrcode_set(o, txt);
		else if (!strcmp(t, "arctext")) zl_ui_arctext_set_text(o, txt);
		else return -2;
	} else {
		int k = zs_full_kind(i);
		if (op == 4) v += zs_full_get(i);
		if (k == 1) zl_ui_set_value(o, v, o->cls->set != NULL);     /* holders slide */
		else if (k == 2) zl_ui_set_checked(o, v != 0);
		else if (k == 3) zl_ui_set_selected(o, v, true);
		else if (k == 4) zl_ui_led_set(o, (uint8_t)(v < 0 ? 0 : v > 255 ? 255 : v));
		else return -2;
	}
	return 0;
}

/* own: with the design's own theme colours */
void zs_play_theme(int id, int own)
{
	zs_scene *s = &sc[cur];
	s->theme = id; if (!own) s->colors = "";
	zs_full_theme(s);
}
