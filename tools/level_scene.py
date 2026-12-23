"""Phase 2.1: write tools/scene_transform.json.   usage: level_scene.py --columns <metres between neighbouring orange columns>   |   --scale <metres per unit> (placeholder)
Evidence that the splat's own frame is already level with the floor at y = 0 (measured 2026-12-18, see docs/NOTES.md):
  far door feet at -0.001 and -0.005 units, bench cabinets end at 0.00; bench top and steel beam slope under 0.4 deg along the hall; long walls sharpest at yaw 0.0 deg.
So the levelling rotation is only the axis flip from COLMAP (y down) to y up."""
import json, argparse; from pathlib import Path
COLUMN_UNITS = 0.6905     # mean gap of five neighbouring orange columns, scale_from_columns.py (individual gaps 0.677-0.706)
# Round 4 (iPhone walk) was moved into the same axes and size by matching it to the earlier scan (iphone_sim3*.py), so the numbers above still hold: floor within 3 cm, long walls within a few cm.
a = argparse.ArgumentParser(); a.add_argument("--columns", type=float); a.add_argument("--scale", type=float); a.add_argument("--estimated", action="store_true", help="the column distance is an estimate, not a tape measurement"); a = a.parse_args(); assert bool(a.columns) != bool(a.scale), "give exactly one"
s = a.columns / COLUMN_UNITS if a.columns else a.scale
T = dict(convention="p_world = scale * (R @ p_data) + t ; metres, y up, floor y=0, long window wall parallel to +x, windows on the +z side", R=[[1, 0, 0], [0, -1, 0], [0, 0, -1]], t=[0, 0, 0], scale=s, scale_source=f"{'ESTIMATED' if a.estimated else 'measured'} column spacing {a.columns} m" if a.columns else "PLACEHOLDER estimate from door height, bench height and clock size", scale_is_placeholder=bool(a.estimated or not a.columns), source_splat="C:/gs/dyson/round4/point_cloud_59999.ply")
(Path(__file__).parent / "scene_transform.json").write_text(json.dumps(T, indent=1)); print(f"scale {s:.3f} m per unit; hall from near end to far doors about {(4.67+2.5)*s:.0f} m; columns {COLUMN_UNITS*s:.2f} m; bench {.1165*s:.2f} m; door {.2578*s:.2f} m; beam {.34*s:.2f} m")
