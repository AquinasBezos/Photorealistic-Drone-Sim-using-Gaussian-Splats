"""Phase 2.3 step D: find splats hanging in seen-through space, score removal rules on held-out photos, write the cleaned PLY.
usage: floaters.py score | floaters.py write <min_distance_m> <max_size_m>"""
import sys, cv2; from solid import *; from solidify import edt
from torchmetrics.image import StructuralSimilarityIndexMeasure
def flags(g):
    z = np.load("cache/solid.npz"); sh = tuple(z["shape"]); b = lambda k: torch.tensor(np.unpackbits(z[k])[:int(np.prod(sh))].reshape(sh).astype(bool), device=dev); O, free = b("O"), b("free"); d = edt(O, 13) * VOX; X = g["means"] * t([S, -S, -S]); i = torch.floor((X - lo) / VOX).long(); ins = ((i >= 0) & (i < t(N).long())).all(1); i = i.clamp(min=0); i = torch.minimum(i, t(N).long() - 1); k = (i[:, 2], i[:, 1], i[:, 0]); return ins & free[k], d[k], X
def views(step_day=2):
    from datasets.colmap import Parser; L = [c for i, c in enumerate([c for c in cameras() if c["kind"] == "day"]) if i % 8 == 0][::step_day]; V = {v["name"]: v for v in json.load(open(D + "mix/views.json")) if v["split"] == "val"}; return L, [c for c in cameras() if c["name"] in V]
def score(g, L, M, ssim, full):
    p, q = [], []
    for c in L:
        im = t(cv2.imread(c["path"])[..., ::-1] / 255.); r, _, _ = render(g, c["c2w"], c["K"], c["W"], c["H"]); p.append(-10 * torch.log10(((r - im) ** 2).mean()).item())
    for c in M:
        im = t(cv2.imread(c["path"])[..., ::-1] / 255.); m = torch.tensor(cv2.imread(c["mask"], 0) > 0, device=dev); r, d, _ = render(full, c["c2w"], c["K"], c["W"], c["H"]); x = t(c["c2w"])[0, 3] + rays(c["c2w"], c["K"], c["W"], c["H"])[..., 0] * d; m &= x > 2.8
        if m.float().mean() < .08: continue
        r, _, _ = render(g, c["c2w"], c["K"], c["W"], c["H"]); A = torch.cat([r[m], torch.ones(int(m.sum()), 1, device=dev)], 1); C = torch.linalg.lstsq(A, im[m]).solution; q.append(-10 * torch.log10((((A @ C).clamp(0, 1) - im[m]) ** 2).mean()).item())
    return np.mean(p), np.mean(q)
if __name__ == "__main__":
    with torch.no_grad():
        g = load_splat(); fr, d, X = flags(g); op, s = g["opacities"], g["scales"].max(1).values * S; vis = op > .005
        if sys.argv[1] == "score":
            L, M = views(); sub = lambda k: {a: b[k] for a, b in g.items()}; b = score(g, L, M, None, g); print(f"all {len(op)} splats: day {b[0]:.2f} dB ({len(L)} photos), far end {b[1]:.2f} dB"); print("in seen-through space:", int(fr.sum()), "| over 10 cm from anything solid:", int((fr & (d > .10)).sum()), "| over 30 cm:", int((fr & (d > .3)).sum()))
            for nm, k in {"d>10cm, any opacity": fr & (d > .1), "d>20cm, any": fr & (d > .2), "d>40cm, any": fr & (d > .4), "d>10cm, opacity<0.1": fr & (d > .1) & (op < .1), "d>10cm, small (<15cm)": fr & (d > .1) & (s < .15), "d>20cm, small (<15cm)": fr & (d > .2) & (s < .15), "d>20cm, opacity>0.1": fr & (d > .2) & (op > .1)}.items():
                a = score(sub(~k), L, M, None, g); print(f"remove {nm:24s} {int(k.sum()):7d} splats: day {a[0]-b[0]:+.2f}, far end {a[1]-b[1]:+.2f}", flush=True)
        else:
            dm, sm = float(sys.argv[2]), float(sys.argv[3]); k = (~(fr & (d > dm) & (s < sm))).cpu().numpy(); f = open(PLY, "rb"); H = b""
            while not H.endswith(b"end_header\n"): H += f.readline()
            Ls = H.decode().split("\n"); n = int([l for l in Ls if l.startswith("element vertex")][0].split()[-1]); v = np.fromfile(f, [(l.split()[-1], "<f4") for l in Ls if l.startswith("property")], n)[k]
            with open("cache/clean.ply", "wb") as o: o.write("\n".join(f"element vertex {len(v)}" if l.startswith("element vertex") else l for l in Ls).encode()); v.tofile(o)
            print(f"removed {int((~k).sum())} floaters, kept {len(v)}")
