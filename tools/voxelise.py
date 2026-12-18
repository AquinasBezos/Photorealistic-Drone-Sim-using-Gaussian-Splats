"""Phase 2.2-2.3 step A: splat density and camera evidence on one voxel grid (world metres).
Writes cache/grid.npz: density [nz,ny,nx] float16, through / hit counts (uint16 at 2x voxel size), grid header.   usage: [VOXEL=0.04] voxelise.py"""
import os, sys, json, time, numpy as np, torch; from common import *
T = json.load(open(HERE / "scene_transform.json")); S, R = T["scale"], t(T["R"]); VOX = float(os.environ.get("VOXEL", .04)); t0 = time.time()
LO = np.array([-19., -.24, -10.]); HI = np.array([37., 6.8, 6.]); N = np.ceil((HI - LO) / VOX / 2).astype(int) * 2; nx, ny, nz = N.tolist(); lo = t(LO)   # outer box: generous room bounds
MIN_OP, MAX_S, NEEDLE = .1, 1.2, 12.                                                   # ignore faint splats, giants (sigma over 1.2 m) and long needles
def world(g):
    X = (g["means"] @ R.T) * S; q = torch.nn.functional.normalize(g["quats"], dim=-1); w, x, y, z = q.unbind(-1)
    M = torch.stack([1-2*(y*y+z*z), 2*(x*y-w*z), 2*(x*z+w*y), 2*(x*y+w*z), 1-2*(x*x+z*z), 2*(y*z-w*x), 2*(x*z-w*y), 2*(y*z+w*x), 1-2*(x*x+y*y)], -1).view(-1, 3, 3); return X, R @ M, g["scales"] * S
def density(g):
    X, M, s = world(g); op = g["opacities"]; so = s.sort(1, descending=True).values; faint = op < MIN_OP; giant = so[:, 0] > MAX_S; needle = (so[:, 0] > NEEDLE * so[:, 1]) & (so[:, 0] > .25); out = ((X < lo) | (X > t(HI))).any(1)
    keep = ~(faint | giant | needle | out); print(f"splats {len(op)}: ignored faint {int(faint.sum())}, giant {int((giant & ~faint).sum())}, needle {int((needle & ~faint & ~giant).sum())}, outside box {int((out & ~faint).sum())}; used {int(keep.sum())}")
    X, M, s, op = X[keep], M[keep], s[keep], op[keep]; sv = VOX * .2887; s2 = (s ** 2 + sv ** 2).sqrt(); a, b = s.sort(1, descending=True).values, s2.sort(1, descending=True).values; amp = op * (a[:, 0] * a[:, 1]) / (b[:, 0] * b[:, 1])
    A = M @ torch.diag_embed(1 / s2 ** 2) @ M.transpose(1, 2); ext = 2 * ((M ** 2) @ (s2 ** 2)[..., None])[..., 0].sqrt(); c0 = ((X - lo) / VOX - .5); h = torch.ceil(ext / VOX).long(); h2 = 2 ** torch.ceil(torch.log2(h.float().clamp(min=1))).long(); D = torch.zeros(nz * ny * nx, device=dev)
    for hb in torch.unique(h2, dim=0):
        I = (h2 == hb).all(1).nonzero()[:, 0]; ax = [torch.arange(-int(k), int(k) + 1, device=dev) for k in hb]; off = torch.stack(torch.meshgrid(*ax, indexing="ij"), -1).view(-1, 3); m = max(1, int(6e6 // len(off)))
        for J in I.split(m):
            if len(off) > 6e6:
                parts = off.split(int(6e6))
            else: parts = [off]
            for of in parts:
                v = torch.round(c0[J])[:, None] + of[None]; d = (v - c0[J][:, None]) * VOX; e = torch.einsum("bni,bij,bnj->bn", d, A[J], d); ok = (e < 4) & (v >= 0).all(-1) & (v < t(N)).all(-1); vi = v[ok].long(); D.index_add_(0, vi[:, 2] * (ny * nx) + vi[:, 1] * nx + vi[:, 0], (amp[J][:, None] * torch.exp(-.5 * e))[ok])
    return D.view(nz, ny, nx)
def evidence():
    """for coarse voxels (2x): how many cameras see clearly past them, and how many see a surface there"""
    g = load_splat(); C = cameras(); cn = [n // 2 for n in (nz, ny, nx)]; zz, yy, xx = torch.meshgrid(*[torch.arange(k, device=dev) for k in cn], indexing="ij"); P = (torch.stack([xx, yy, zz], -1).view(-1, 3) + .5) * 2 * VOX + lo; P = (P / S) @ R; th = torch.zeros(len(P), dtype=torch.int16, device=dev); hi = th.clone(); near = th.clone(); del xx, yy, zz
    for c in C:
        k = 4; K = c["K"].copy(); K[:2] /= k; W, H = c["W"] // k, c["H"] // k; _, d, al = render(g, c["c2w"], K, W, H); d = torch.where(al > .9, d, torch.zeros_like(d)); Wc = torch.linalg.inv(t(c["c2w"])); Kt = t(K)
        if c["mask"]:
            import cv2; mk = torch.tensor(cv2.resize(cv2.imread(c["mask"], 0), (W, H), interpolation=cv2.INTER_NEAREST) > 0, device=dev); d = torch.where(mk, d, torch.zeros_like(d))
        for a in range(0, len(P), 8_000_000):
            Q = P[a:a + 8_000_000] @ Wc[:3, :3].T + Wc[:3, 3]; z = Q[:, 2]; u = (Q[:, 0] / z * Kt[0, 0] + Kt[0, 2]).long(); v = (Q[:, 1] / z * Kt[1, 1] + Kt[1, 2]).long(); ok = (z > .02) & (z < 20 / S) & (u >= 0) & (u < W) & (v >= 0) & (v < H); I = ok.nonzero()[:, 0]; dd = d[v[I], u[I]]; zi = z[I]; mar = torch.clamp(.06 * zi, min=.12 / S); got = dd > 0
            th[a + I[got & (zi < dd - mar)]] += 1; hi[a + I[got & ((zi - dd).abs() <= mar)]] += 1
    return th.view(*cn), hi.view(*cn)
if __name__ == "__main__":
    with torch.no_grad():
        print("grid", N.tolist(), "voxel", VOX, f"= {np.prod(N)/1e6:.0f} M voxels"); D = density(load_splat()); print(f"density done {time.time()-t0:.0f} s; voxels over .1/.3/.5/1: {[int((D > q).sum()) for q in (.1,.3,.5,1)]}"); D = D.clamp(max=60000).half().cpu().numpy(); torch.cuda.empty_cache(); th, hi = evidence(); print(f"evidence done {time.time()-t0:.0f} s; seen-past {float((th>0).float().mean()):.1%}, surface {float((hi>0).float().mean()):.1%} of coarse voxels")
        np.save(HERE / "cache/density.npy", D); np.savez(HERE / "cache/evidence.npz", th=th.cpu().numpy(), hi=hi.cpu().numpy(), lo=LO, N=N, vox=VOX)
