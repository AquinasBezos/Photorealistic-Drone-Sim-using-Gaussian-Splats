"""Floor scores and low views for several scans.  usage: floor_compare.py <out.jpg> name=ply ..."""
import sys; from floor_tiles import *
with torch.no_grad():
    N = dict(a.split("=", 1) for a in sys.argv[2:]); g0 = load_splat(); L = [c for c in cameras(50) if c["held"] and c["kind"] == "phone"][::3]; G = {n: load_splat(p) for n, p in N.items()}; Q = {n: [] for n in G}
    for c in L:
        k = 2; K = c["K"].copy(); K[:2] /= k; W, H = c["W"] // k, c["H"] // k; f = floor_mask(g0, c, K, W, H)
        if f.float().mean() < .04: continue
        p = F.interpolate(photo(c).permute(2, 0, 1)[None], (H, W), mode="area")[0].permute(1, 2, 0); b = grad(p); q = f[1:-1, 1:-1]
        for n in G: x = render(G[n], c["c2w"], K, W, H)[0]; a = grad(x); Q[n].append([-10 * np.log10(((x - p)[f] ** 2).mean().item()), (2 * (a * b)[:, q].sum() / ((a * a)[:, q].sum() + (b * b)[:, q].sum())).item(), -10 * np.log10(((x - p) ** 2).mean().item())])
    for n in G: v = np.array(Q[n]); print(f"{n:8s} {len(v)} held-out photos | floor {v[:,0].mean():.2f} dB, edges {v[:,1].mean():.3f} | whole photo {v[:,2].mean():.2f} dB")
    V = ((-5.5, -1, 270, .15), (13.75, 1.95, 90, .2), (-19.5, -1.5, 270, .15), (20, -1, 90, .6), (31.5, 1, 90, .3), (1, -3.5, 120, .4), (7.25, -5.25, 270, .4), (-19.5, -1.5, 270, 1.2)); im = lambda a: np.hstack([(render(G[n], *look(*a), 640, 360)[0].cpu().numpy()[:, :, ::-1] * 255).astype(np.uint8) for n in G]); cv2.imwrite(sys.argv[1], np.vstack([im(a) for a in V]), [1, 88])
