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
void zs_play_mirror(int on) { rtl = on != 0; }

static void on(zl_ui_obj *o, zl_ui_event *e)
{
	uint8_t w = 0;
	switch (e->code) {
	case ZL_UI_EV_CLICKED: w = 1; break;
	case ZL_UI_EV_DOUBLE_CLICKED: w = 2; break;
	case ZL_UI_EV_LONG_PRESSED: w = 3; break;
	case ZL_UI_EV_LONG_REPEAT: w = 4; break;
	case ZL_UI_EV_VALUE_CHANGED: w = 5; break;
	case ZL_UI_EV_SWIPE: w = (uint8_t)(5 + e->param); break;
	case ZL_UI_EV_READY: w = 10; break;
	default: return;
	}
	if (q_in - q_out < 64) q[q_in++ % 64] = (ev_t){ (int16_t)(intptr_t)o->user, w, zs_full_get((int)(intptr_t)o->user) };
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

/* first screen; the display is set up already */
int zs_play_first(const char *scene, int len)
{
	cur = 0; q_in = q_out = 0;
	memcpy(text[0], scene, (size_t)len);
	int r = zs_parse(&sc[0], text[0], len);
	if (r) return r;
	zs_full_look(&sc[0]);
	zl_ui_set_rtl(zl_ui_screen(), rtl);
	zs_full_widgets(&sc[0], zl_ui_screen());
	hooks(&sc[0], zl_ui_screen());
	return 0;
}

int zs_play_next(const char *scene, int len, int anim, uint32_t ms)
{
	cur ^= 1;
	memcpy(text[cur], scene, (size_t)len);
	int r = zs_parse(&sc[cur], text[cur], len);
	if (r) return r;
	zl_ui_obj *s = zl_ui_screen_create();
	if (!s) return -20;
	zl_ui_obj_clean(zl_ui_top_layer());
	zl_ui_set_rtl(s, rtl);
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

/* 0 show, 1 hide, 2 show or hide, 3 set the value, 4 add to it, 5 text (txt), 6 enable, 7 disable */
int zs_play_do(int i, int op, int v, const char *txt)
{
	zl_ui_obj *o = zs_full_obj(i);
	if (!o || i >= sc[cur].n) return -1;
	const char *t = sc[cur].wd[i].type;
	if (op == 0) zl_ui_set_hidden(o, false);
	else if (op == 1) zl_ui_set_hidden(o, true);
	else if (op == 2) zl_ui_set_hidden(o, !(o->flags & ZL_UI_HIDDEN));
	else if (op == 6 || op == 7) zl_ui_set_flag(o, ZL_UI_DISABLED, op == 7);
	else if (op == 5) {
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
		if (k == 1) zl_ui_set_value(o, v, false);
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
