#!/bin/sh
# © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
# Builds the Studio engine: zerolag-ui (full + lite) + the Studio bridge.
#   engine/build.sh wasm     -> editor/wasm/zerolag-ui.wasm   (needs emcc from emsdk)
#   engine/build.sh native   -> build/compare                 (needs cc; for tests)
set -e
cd "$(dirname "$0")/.."
ZL=third_party/zerolag-ui
[ -f $ZL/src/zl_ui.h ] || { echo "zerolag-ui is missing: git submodule update --init"; exit 1; }
FULL="$ZL/src/zl_ui_core.c $ZL/src/zl_ui_draw.c $ZL/src/zl_ui_mem.c $ZL/src/zl_ui_shape.c $ZL/src/zl_ui_text.c \
      $ZL/src/zl_ui_theme.c $ZL/src/zl_ui_unidata.c $ZL/src/w_*.c $ZL/src/fonts/font_*.c"
LITE="$ZL/lite/src/*.c"
ENG="engine/parse.c engine/full.c engine/lite.c engine/pixels.c"
INC="-I$ZL/src -I$ZL/lite/src -Iengine"
W="-std=c99 -Wall -Wextra -Wno-missing-field-initializers -Wno-unused-parameter"

case "${1:-wasm}" in
wasm)
	mkdir -p editor/wasm
	emcc -O2 $W $INC $FULL $LITE $ENG engine/wasm.c -o editor/wasm/zerolag-ui.wasm \
		--no-entry -sSTANDALONE_WASM=1 -sINITIAL_MEMORY=33554432 -sALLOW_MEMORY_GROWTH=0 \
		-sSTACK_SIZE=262144 -Wl,--gc-sections
	ls -l editor/wasm/zerolag-ui.wasm
	;;
native)
	mkdir -p build
	cc -O2 $W $INC -I$ZL/ports/sim -I$ZL/lite/sim $FULL $LITE $ENG $ZL/ports/sim/zl_ui_sim.c $ZL/lite/sim/zll_sim.c \
		engine/native/compare.c -o build/compare -lm
	ls -l build/compare
	;;
*) echo "use: engine/build.sh wasm|native"; exit 2 ;;
esac
