"""Phase 2.3 step A (replaces voxelise.evidence): fuse median depth from every real camera into a truncated signed distance field.
Coarse pass on 2x voxels everywhere, fine pass only near surfaces.  Writes cache/fuse.npz.  usage: fuse.py"""
import time, json, cv2; from depthlib import *; from voxelise import LO, HI, N, VOX, S, R
nx, ny, nz = N.tolist(); lo = t(LO); t0 = time.time(); ZMAX = 11. / S                                   # trust depth out to 11 m
def depths(g):
    L = []
    for c in cameras():
        k = 4; K = c["K"].copy(); K[:2] /= k; W, H = c["W"] // k, c["H"] // k; d, a, fr = median_depth(g, c["c2w"], K, W, H); d = torch.where((a > .85) & (fr < .45), d, torch.zeros_like(d))
        if c["mask"]: mk = torch.tensor(cv2.resize(cv2.imread(c["mask"], 0), (W, H), interpolation=cv2.INTER_NEAREST) > 0, device=dev); d = torch.where(mk, d, torch.zeros_like(d))
        d[:2] = 0; d[-2:] = 0; d[:, :2] = 0; d[:, -2:] = 0; L.append((torch.linalg.inv(t(c["c2w"])), t(K), d.half().cpu(), W, H))
    return L
def integrate(P, L):
    """P: data-frame points -> weighted mean sdf (metres), weight, times seen past"""
    s = torch.zeros(len(P), device=dev); w = torch.zeros_like(s); th = torch.zeros(len(P), dtype=torch.int16, device=dev)
    for V, K, d, W, H in L:
        d = d.to(dev).float()
        for a in range(0, len(P), 10_000_000):
            Q = P[a:a + 10_000_000]; z = Q @ V[2, :3] + V[2, 3]; I = ((z > .02) & (z < ZMAX)).nonzero()[:, 0]; q = Q[I]; zi = z[I]; u = ((q @ V[0, :3] + V[0, 3]) / zi * K[0, 0] + K[0, 2]).long(); v = ((q @ V[1, :3] + V[1, 3]) / zi * K[1, 1] + K[1, 2]).long(); ok = (u >= 0) & (u < W) & (v >= 0) & (v < H); I, u, v, zi = I[ok], u[ok], v[ok], zi[ok]; dd = d[v, u]; e = (dd - zi) * S; tr = torch.clamp(.04 * zi * S, min=.12); g = (dd > 0) & (e > -tr); I, e, tr, zi = I[g] + a, e[g], tr[g], zi[g]
            ww = 1 / (zi * S + .5) ** 2; s.index_add_(0, I, (e / tr).clamp(max=1) * .12 * ww); w.index_add_(0, I, ww); th.index_add_(0, I, (e > tr).short())
    return s / w.clamp(min=1e-9), w, th
def centres(idx, step):  return ((((idx.float() + .5) * step * VOX + lo) / S) @ R)          # idx = x,y,z
if __name__ == "__main__":
    with torch.no_grad():
        L = depths(load_splat()); torch.cuda.empty_cache(); print(f"depths {time.time()-t0:.0f} s"); cn = (nz // 2, ny // 2, nx // 2); ii = torch.arange(int(np.prod(cn)), device=dev); idx = torch.stack([ii % cn[2], ii // cn[2] % cn[1], ii // (cn[2] * cn[1])], 1).short(); s, w, th = integrate(centres(idx, 2), L); s, w, th = s.view(cn), w.view(cn), th.view(cn); print(f"coarse {time.time()-t0:.0f} s; seen {float((w>0).float().mean()):.0%}")
        near = (w > 0) & (s.abs() < .115); import torch.nn.functional as F; near = F.max_pool3d(near[None, None].half(), 3, 1, 1)[0, 0] > 0; B = near.nonzero().short(); print("fine blocks", len(B)); np.savez(HERE / "cache/fuse_coarse.npz", s=s.half().cpu().numpy(), w=w.half().cpu().numpy(), th=th.cpu().numpy()); del s, w, th, idx, ii; torch.cuda.empty_cache()
        o = torch.tensor([[a, b, c] for a in (0, 1) for b in (0, 1) for c in (0, 1)], device=dev); f = (B.long()[:, None] * 2 + o[None]).reshape(-1, 3); s, w, th = integrate(centres(f[:, [2, 1, 0]], 1), L); np.savez(HERE / "cache/fuse_fine.npz", idx=f.short().cpu().numpy(), s=s.half().cpu().numpy(), w=w.half().cpu().numpy(), th=th.cpu().numpy()); print(f"fine {len(f)/1e6:.0f} M voxels, total {time.time()-t0:.0f} s")
