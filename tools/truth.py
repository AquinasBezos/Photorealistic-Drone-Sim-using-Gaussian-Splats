"""Independent checks for an occupancy grid: triangulated points must touch something solid, real camera positions must be empty, sight lines between them must be clear."""
import os, pycolmap; from common import *; from voxelise import LO, HI, N, VOX, S
TR = np.array([1, -1, -1.]) * S
def truth():
    P, C, A, B = [], [], [], []; r = np.random.default_rng(0); m = pycolmap.SceneManager(D + "r7/data/sparse/0"); m.load_cameras(); m.load_images(); m.load_points3D(); good = m.point3D_errors < 1.; n = np.zeros(len(good), int); ix = {}
    for k, im in m.images.items(): q = im.point3D_ids; q = q[q != m.INVALID_POINT3D]; ix[k] = np.array([m.point3D_id_to_point3D_idx[x] for x in q], int); n[ix[k]] += 1
    good &= n >= 4; P.append(m.points3D[good])
    for k, im in m.images.items():
        c = -im.R().T @ im.tvec; C.append(c); i = ix[k]; i = i[good[i]]
        for q in r.permutation(i)[:25]: A.append(c); B.append(m.points3D[q])
    P = np.unique(np.concatenate(P), axis=0); return P * TR, np.array(C) * TR, np.array(A) * TR, np.array(B) * TR
if __name__ == "__main__":
    P, C, A, B = truth(); ins = ((P > LO) & (P < HI)).all(1); np.savez(HERE / "cache/truth.npz", P=P[ins], C=C, A=A, B=B); print(len(P), "points,", ins.sum(), "inside the grid;", len(C), "camera positions;", len(A), "sight lines"); print("camera positions span", C.min(0).round(1), C.max(0).round(1)); print("point spans 1-99%", np.percentile(P, [1, 99], axis=0).round(1).tolist())
