#!/bin/bash
# cleaned PLY -> dyson.sog and dyson_mobile.sog (scan's own frame; the app applies scene_transform).
# --sog-version 2 is required: Spark 2.4 does not know version 3 and draws it wrongly without any error.
set -e; cd /c/gs/dyson; ST="npx --no-install @playcanvas/splat-transform"; C=C:/gs/whoop-sim/tools/cache; A=C:/gs/whoop-sim/public/assets
$ST -w --no-tty $C/clean.ply -N -V opacity,gte,0.005 -B -21.9,-20.4,-20.5,23.0,19.9,20.9 $C/clean2.ply
$ST -w --no-tty $C/clean2.ply --decimate 400000 $C/mobile.ply
$ST -w --no-tty $C/clean2.ply --sog-version 2 $A/dyson.sog & $ST -w --no-tty $C/mobile.ply --sog-version 2 $A/dyson_mobile.sog & wait
