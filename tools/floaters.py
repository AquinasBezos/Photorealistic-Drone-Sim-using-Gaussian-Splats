"""Phase 2.3 step D: find splats hanging in seen-through space, score removal rules on held-out photos, write the cleaned PLY.
usage: floaters.py score | floaters.py write <min_distance_m> <max_size_m>"""
import sys; from solid import *; from solidify import edt
def flags(g):
    z = np.load("cache/solid.npz"); sh = tuple(z["shape"]); b = lambda k: torch.tensor(np.unpackbits(z[k])[:int(np.prod(sh))].reshape(sh).astype(bool), device=dev); O, free = b("O"), b("free"); d = edt(O, 13) * VOX; X = g["means"] * t([S, -S, -S]); i = torch.floor((X - lo) / VOX).long(); ins = ((i >= 0) & (i < t(N).long())).all(1); i = i.clamp(min=0); i = torch.minimum(i, t(N).long() - 1); k = (i[:, 2], i[:, 1], i[:, 0]); return ins & free[k], d[k], X
def score(g, L):
    """mean PSNR on photos the scan never trained on"""
    return float(np.mean([-10 * torch.log10(((render(g, c["c2w"], c["K"], c["W"], c["H"])[0] - photo(c)) ** 2).mean()).item() for c in L]))
if __name__ == "__main__":
    with torch.no_grad():
        g = load_splat(); fr, d, X = flags(g); op, s = g["opacities"], g["scales"].max(1).values * S; vis = op > .005
        if sys.argv[1] == "score":
            L = [c for c in cameras() if c["held"]][::6]; sub = lambda k: {a: b[k] for a, b in g.items()}; b = score(g, L); print(f"all {len(op)} splats: {b:.2f} dB ({len(L)} photos)"); print("in seen-through space:", int(fr.sum()), "| over 10 cm from anything solid:", int((fr & (d > .10)).sum()), "| over 30 cm:", int((fr & (d > .3)).sum()))
            for nm, k in {"d>10cm, any opacity": fr & (d > .1), "d>20cm, any": fr & (d > .2), "d>40cm, any": fr & (d > .4), "d>10cm, opacity<0.1": fr & (d > .1) & (op < .1), "d>10cm, small (<15cm)": fr & (d > .1) & (s < .15), "d>20cm, small (<15cm)": fr & (d > .2) & (s < .15), "d>30cm, small (<10cm)": fr & (d > .3) & (s < .1), "d>20cm, opacity>0.1": fr & (d > .2) & (op > .1)}.items():
                print(f"remove {nm:24s} {int(k.sum()):7d} splats: {score(sub(~k), L) - b:+.2f} dB", flush=True)
        else:
            dm, sm = float(sys.argv[2]), float(sys.argv[3]); k = (~(fr & (d > dm) & (s < sm))).cpu().numpy(); f = open(PLY, "rb"); H = b""
            while not H.endswith(b"end_header\n"): H += f.readline()
            Ls = H.decode().split("\n"); n = int([l for l in Ls if l.startswith("element vertex")][0].split()[-1]); v = np.fromfile(f, [(l.split()[-1], "<f4") for l in Ls if l.startswith("property")], n)[k]
            with open("cache/clean.ply", "wb") as o: o.write("\n".join(f"element vertex {len(v)}" if l.startswith("element vertex") else l for l in Ls).encode()); v.tofile(o)
            print(f"removed {int((~k).sum())} floaters, kept {len(v)}")
