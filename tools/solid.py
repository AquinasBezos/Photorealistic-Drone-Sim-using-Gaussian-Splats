"""Occupancy from fused depth + splat density, and its scores against truth.npz"""
import sys, torch.nn.functional as F; from common import *; from voxelise import LO, HI, N, VOX, S
nx, ny, nz = N.tolist(); lo = t(LO)
def pool(m, k): return F.max_pool3d(m[None, None].half(), k, 1, k // 2)[0, 0] > 0
def load():
    f = np.load(HERE / "cache/fuse_fine.npz"); c = np.load(HERE / "cache/fuse_coarse.npz"); up = lambda a: a.repeat_interleave(2, 0).repeat_interleave(2, 1).repeat_interleave(2, 2); s = up(torch.tensor(c["s"], device=dev)); w = up(torch.tensor(c["w"], device=dev)); th = up(torch.tensor(c["th"], device=dev)); i = torch.tensor(f["idx"], device=dev).long(); k = (i[:, 0], i[:, 1], i[:, 2]); s[k] = torch.tensor(f["s"], device=dev); w[k] = torch.tensor(f["w"], device=dev); th[k] = torch.tensor(f["th"], device=dev); return s, w, th
def occupancy(s, w, th, Dn, iso=0., wmin=.02, dthr=.3, thr_seen=3):
    a = (w > wmin) & (s <= iso); b = (Dn > dthr) & (th < thr_seen) ; return a, b
def vox(P): return torch.floor((t(P) - lo) / VOX).long()
class Truth:
    def __init__(q):
        z = np.load(HERE / "cache/truth.npz"); r = np.random.default_rng(0); q.P = vox(z["P"]); q.C = vox(z["C"]); I = r.permutation(len(z["A"]))[:12000]; A, B = t(z["A"][I]), t(z["B"][I]); d = B - A; L = d.norm(dim=1, keepdim=True); q.ok = L[:, 0] > 1.2; u = torch.linspace(0, 1, 200, device=dev)[None, :, None]; keep = 1 - .35 / L.clamp(min=.36) - .0; q.R = torch.floor((A[:, None] + d[:, None] * u * keep.clamp(min=0)[:, None] - lo) / VOX).long(); q.L = L[:, 0]
    def at(q, O, i): i = torch.minimum(i.clamp(min=0), t(N).long() - 1); return O[i[..., 2], i[..., 1], i[..., 0]]
    def score(q, O, name):
        O1 = pool(O, 3); O2 = pool(O, 5); h1, h2 = q.at(O1, q.P).float().mean(), q.at(O2, q.P).float().mean(); c0 = q.at(O, q.C).float().mean(); c1 = q.at(O1, q.C).float().mean(); b = q.at(O, q.R).any(1)[q.ok].float().mean(); print(f"{name:34s} solid {O.float().mean():5.1%} | points touched: within 4 cm {h1:.0%}, 8 cm {h2:.0%} | camera spots blocked {c0:.1%} (4 cm clearance {c1:.1%}) | sight lines blocked {b:.1%}", flush=True)
if __name__ == "__main__":
    with torch.no_grad():
        s, w, th = load(); Dn = torch.tensor(np.load(HERE / "cache/density.npy"), device=dev); T = Truth(); print("truth lines", int(T.ok.sum()), "median length %.1f m" % T.L[T.ok].median())
        T.score(Dn > .5, "brief: density > 0.5"); T.score(Dn > .1, "brief: density > 0.1")
        for iso in (-.02, 0., .02, .04):
            T.score((w > .02) & (s <= iso), f"fused depth, offset {iso*100:.0f} cm")
        a = (w > .02) & (s <= .02)
        for d, k in [(.5, 3), (.2, 3), (.5, 15), (1., 30)]: T.score(a | ((Dn > d) & (th < k)), f"fused 2 cm + density>{d} seen<{k}")
