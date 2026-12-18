"""Surface points and normals from rendered depth at the real camera positions -> tools/cache/surface.npz (data frame)"""
import sys, numpy as np, torch; from common import *
g = load_splat(); C = cameras(); pick = [c for c in C if c["kind"] == "day"][::5] + [c for c in C if c["kind"] == "night"][::2]; P, N, A, S = [], [], [], []
with torch.no_grad():
    for k, c in enumerate(pick):
        s = 4; K = c["K"].copy(); K[:2] /= s; W, H = c["W"] // s, c["H"] // s; rgb, d, a = render(g, c["c2w"], K, W, H); X = t(c["c2w"])[:3, 3] + rays(c["c2w"], K, W, H) * d[..., None]
        dx, dy = X[1:-1, 2:] - X[1:-1, :-2], X[2:, 1:-1] - X[:-2, 1:-1]; n = torch.cross(dx, dy, dim=-1); n = n / n.norm(dim=-1, keepdim=True).clamp(min=1e-9); Xc = X[1:-1, 1:-1]; dc = d[1:-1, 1:-1]
        ok = (a[1:-1, 1:-1] > .95) & (dx.norm(dim=-1) < .06 * dc) & (dy.norm(dim=-1) < .06 * dc) & (dc < 3); ok[::1, :] &= torch.rand(ok.shape, device=dev) < .25
        P.append(Xc[ok].cpu().numpy()); N.append(n[ok].cpu().numpy()); A.append(rgb[1:-1, 1:-1][ok].cpu().numpy()); S.append(np.full(int(ok.sum()), k))
P, N, A, S = map(np.concatenate, (P, N, A, S)); (HERE / "cache").mkdir(exist_ok=True); np.savez(HERE / "cache/surface.npz", P=P.astype(np.float32), N=N.astype(np.float32), C=(A * 255).astype(np.uint8), S=S.astype(np.int16)); print(len(P), "points from", len(pick), "cameras")
