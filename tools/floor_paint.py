"""Puts painted lines back into the trained floor tiles. Training smoothed them away with the shadows; paint is strongly coloured and shadows are grey, so only coloured detail of the averaged tiles is returned.
usage: floor_paint.py <averaged.ply> <trained.ply> <floor_in.npz> <out.ply>"""
import sys; from ply_io import *; from scipy.spatial import cKDTree
a, b, z, out = sys.argv[1:5]; _, A = read(a); H, B = read(b); z = np.load(z); n = int(z["rest"]); C = .28209479; col = lambda v: np.c_[v["f_dc_0"], v["f_dc_1"], v["f_dc_2"]][n:] * C + .5; p, q = col(A), col(B); P = np.c_[A["x"], A["z"]][n:] * 7.530774800868936
big = np.nonzero(z["size"] > .04)[0]; r = np.random.default_rng(0); sub = np.concatenate([big, r.choice(np.nonzero(z["size"] <= .04)[0], (z["size"] <= .04).sum() // 9, False)])      # even cover: small tiles are 9 times denser
j = sub[cKDTree(P[sub]).query(P, 121, workers=4)[1][:, ::3]]; pm, qm = np.median(p[j], 1), np.median(q[j], 1); d = p - pm; hue = d - d.mean(1, keepdims=True); w = np.clip((np.abs(hue).max(1) - .05) / .05, 0, 1)[:, None]; new = np.clip((1 - w) * q + w * (qm + d), 0, 1)
for k in range(3): B[f"f_dc_{k}"][n:] = (new[:, k] - .5) / C
open(out, "wb").write(H + B.tobytes()); print(f"paint put back in {int((w > .5).sum())} of {len(w)} tiles")
