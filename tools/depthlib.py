"""Median-style depth: composite a one-hot depth-bin vector per splat, so each pixel gets a histogram of where its colour comes from.
Returns depth at half the accumulated weight, total alpha, and the share of weight lying clearly in front of that depth (haze / floaters)."""
import torch; from common import *
NB = 48; EDGE = torch.exp(torch.linspace(np.log(.03), np.log(7.), NB + 1)).to(dev)
def median_depth(g, c2w, K, W, H):
    V = torch.linalg.inv(t(c2w)); z = g["means"] @ V[2, :3] + V[2, 3]; b = (torch.bucketize(z, EDGE) - 1).clamp(0, NB - 1); one = torch.zeros(len(z), NB, device=dev); one[torch.arange(len(z), device=dev), b] = 1.; F = torch.cat([one, one * z[:, None]], 1)
    o, a, _ = rasterization(g["means"], g["quats"], g["scales"], g["opacities"], F, V[None], t(K)[None], W, H, sh_degree=None, rasterize_mode="antialiased", packed=False, near_plane=.02); o, a = o[0], a[0, ..., 0]; w, wd = o[..., :NB], o[..., NB:]
    c = w.cumsum(-1); m = (c < .5 * c[..., -1:]).sum(-1).clamp(max=NB - 1); idx = torch.stack([(m - 1).clamp(min=0), m, (m + 1).clamp(max=NB - 1)], -1); dup = torch.ones_like(idx, dtype=torch.float); dup[..., 0] = (m > 0).float(); dup[..., 2] = (m < NB - 1).float()
    ww, dd = w.gather(-1, idx) * dup, wd.gather(-1, idx) * dup; d = dd.sum(-1) / ww.sum(-1).clamp(min=1e-6); front = torch.where(m > 1, c.gather(-1, (m - 2).clamp(min=0)[..., None])[..., 0], torch.zeros_like(a)); return d, a, front / c[..., -1].clamp(min=1e-6)
