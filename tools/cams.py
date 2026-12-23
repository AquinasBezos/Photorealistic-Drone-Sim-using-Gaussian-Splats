"""Positions and directions of the real photos in the sim's frame, for path_quality.ts.  Writes cache/cams.json: p in metres, R row by row with columns right, up, back.  usage: cams.py"""
from common import *
S = json.load(open(HERE / "scene_transform.json"))["scale"]; F = np.diag([1., -1, -1])
L = [dict(p=(F @ c["c2w"][:3, 3] * S).tolist(), R=(F @ c["c2w"][:3, :3] @ F).ravel().tolist()) for c in cameras()]; (HERE / "cache/cams.json").write_text(json.dumps(L)); print(len(L), "cameras")
