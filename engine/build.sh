#!/bin/sh
# © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
# Builds the Studio engine: zerolag-ui (full + lite) + the Studio bridge.
#   engine/build.sh wasm     -> editor/wasm/zerolag-ui.wasm        the preview engine
#                               editor/wasm/zerolag-ui-world.wasm  + fonts for Hindi, Urdu, Bangla, 20+ scripts
#                               editor/wasm/zerolag-ui-cjk.wasm    + Chinese, Japanese, Korean
#                               (needs emcc from emsdk, or ZIG="python3 -m ziglang": pip install ziglang)
#   engine/build.sh native   -> build/compare                      (needs cc; for tests)
# The editor loads the bigger ones only when a design has text in those languages.
set -e
cd "$(dirname "$0")/.."
ZL=third_party/zerolag-ui
[ -f $ZL/src/zl_ui.h ] || { echo "zerolag-ui is missing: git submodule update --init"; exit 1; }
FULL="$ZL/src/zl_ui_core.c $ZL/src/zl_ui_draw.c $ZL/src/zl_ui_mem.c $ZL/src/zl_ui_shape.c $ZL/src/zl_ui_text.c \
      $ZL/src/zl_ui_theme.c $ZL/src/zl_ui_time.c $ZL/src/zl_ui_pic.c $ZL/src/zl_ui_ttf.c $ZL/src/zl_ui_unidata.c $ZL/src/w_*.c $ZL/src/fonts/font_*.c $ZL/src/fonts/icons_*.c"
WORLD="$ZL/src/zl_ui_thai.c $ZL/src/zl_ui_thai_words.c $(ls $ZL/src/fonts/script_*.c | grep -v demo)"
LITE="$ZL/lite/src/*.c"
ENG="engine/parse.c engine/full.c engine/play.c engine/fonts.c engine/lite.c engine/pixels.c"
INC="-I$ZL/src -I$ZL/lite/src -Iengine"
W="-std=c99 -Wall -Wextra -Wno-missing-field-initializers -Wno-unused-parameter"

NOFILES="-Dfopen=zs_fopen -Dfread=zs_fread -Dfclose=zs_fclose"
wasm() {   # wasm <name> <flags and more files>
	out=editor/wasm/$1.wasm; shift
	if [ -n "$ZIG" ]; then
		$ZIG cc -target wasm32-wasi -mexec-model=reactor -O2 $W $NOFILES $INC $FULL $LITE $ENG engine/wasm.c "$@" -o "$out" \
			-Wl,--gc-sections -Wl,--export-dynamic -Wl,--initial-memory=46137344 -Wl,-z,stack-size=262144 -s
	else
		emcc -O2 $W $NOFILES $INC $FULL $LITE $ENG engine/wasm.c "$@" -o "$out" \
			--no-entry -sSTANDALONE_WASM=1 -sINITIAL_MEMORY=46137344 -sALLOW_MEMORY_GROWTH=0 \
			-sSTACK_SIZE=262144 -Wl,--gc-sections
	fi
	ls -l "$out"
}

case "${1:-wasm}" in
wasm)
	mkdir -p editor/wasm
	wasm zerolag-ui
	wasm zerolag-ui-world -DZS_WORLD $WORLD
	wasm zerolag-ui-cjk -DZS_WORLD -DZS_CJK $WORLD
	;;
native)
	mkdir -p build
	cc -O2 $W $INC -DZS_WORLD -DZS_CJK -I$ZL/ports/sim -I$ZL/lite/sim $FULL $WORLD $LITE $ENG $ZL/ports/sim/zl_ui_sim.c $ZL/lite/sim/zll_sim.c \
		engine/native/compare.c -o build/compare -lm
	ls -l build/compare
	;;
*) echo "use: engine/build.sh wasm|native"; exit 2 ;;
esac
