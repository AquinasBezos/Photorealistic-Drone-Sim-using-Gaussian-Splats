#!/bin/bash
# floor training result -> dyson.sog and dyson_mobile.sog (scan's own frame; the app applies scene_transform).  usage: export_sog.sh [out dir]
# --sog-version 2 is required: Spark 2.4 does not know version 3 and draws it wrongly without any error.
# before this: floor_tiles.py make, floor_tiles.py write .2 .06, floor_pack.py <dir>, floor_tune2.py on the desktop (C:/gs/dyson/shape), result back in r7/floor
set -e; C=C:/gs/whoop-sim/tools/cache; F=C:/gs/dyson/r7/floor; O=${1:-C:/gs/whoop-sim/public/assets}; P=/c/gs/venv/Scripts/python.exe; ST="npx --no-install @playcanvas/splat-transform -w --no-tty"
cd /c/gs/whoop-sim/tools; cp $F/floor_in.npz cache/; $P floor_paint.py $F/shown.ply $F/floor_tuned.ply $F/floor_in.npz $F/floor_final.ply; cp $F/floor_final.ply cache/shown.ply; $P -c "
from ply_io import read
import numpy as np
H, v = read('cache/shown.ply'); n = int(np.load('cache/floor_in.npz')['rest']); open('cache/rest.ply', 'wb').write(H.replace(f'element vertex {len(v)}'.encode(), f'element vertex {n}'.encode()) + v[:n].tobytes())"
cd /c/gs/dyson; ($ST $C/rest.ply --decimate 290000 $C/rest_small.ply; cd /c/gs/whoop-sim/tools; $P floor_tiles.py phone; cd /c/gs/dyson; $ST $C/shown_phone.ply --sog-version 2 $O/dyson_mobile.sog) & $ST $C/shown.ply --sog-version 2 $O/dyson.sog; wait
