"""Round 7 drew the shiny floor's reflections as fuzzy splats 10-60 cm under the floor. This presses them flat onto the real floor plane (fitted to triangulated points, floor_plane.py).
usage: floor_fix.py try            scores variants on floor pixels of held-out photos, writes cache/floor_try.jpg (views from 15 cm up)
       floor_fix.py write <name>   writes cache/shown.ply with that variant"""
import sys, cv2; from common import *; from depthlib import median_depth
S = json.load(open(HERE / "scene_transform.json"))["scale"]; plane = lambda x, z: -.014 + .00012 * x + .0065 * z            # floor height in metres at world x, z
def quat(M):
    """rotation matrices [n,3,3] -> w,x,y,z"""
    m = M; q = torch.stack([1 + m[:, 0, 0] + m[:, 1, 1] + m[:, 2, 2], 1 + m[:, 0, 0] - m[:, 1, 1] - m[:, 2, 2], 1 - m[:, 0, 0] + m[:, 1, 1] - m[:, 2, 2], 1 - m[:, 0, 0] - m[:, 1, 1] + m[:, 2, 2]], 1).clamp(min=0).sqrt() / 2; b = q.argmax(1)
    a = torch.stack([m[:, 2, 1] - m[:, 1, 2], m[:, 0, 2] - m[:, 2, 0], m[:, 1, 0] - m[:, 0, 1]], 1); s = [m[:, 0, 1] + m[:, 1, 0], m[:, 0, 2] + m[:, 2, 0], m[:, 1, 2] + m[:, 2, 1]]; z = 4 * q.gather(1, b[:, None])[:, 0]
    c = torch.stack([torch.stack([z * z / 4, a[:, 0], a[:, 1], a[:, 2]], 1), torch.stack([a[:, 0], z * z / 4, s[0], s[1]], 1), torch.stack([a[:, 1], s[0], z * z / 4, s[2]], 1), torch.stack([a[:, 2], s[1], s[2], z * z / 4], 1)], 1); return torch.nn.functional.normalize(c[torch.arange(len(b), device=b.device), b], dim=1)
def rot(q): w, x, y, z = torch.nn.functional.normalize(q, dim=1).unbind(1); return torch.stack([1-2*(y*y+z*z), 2*(x*y-w*z), 2*(x*z+w*y), 2*(x*y+w*z), 1-2*(x*x+z*z), 2*(y*z-w*x), 2*(x*z-w*y), 2*(y*z+w*x), 1-2*(x*x+y*y)], 1).view(-1, 3, 3)
def fix(g, mode):
    """mode: none | cut (delete what is under the floor) | press (flatten it onto the floor, detail near the surface kept on top) | solid (press, and the pressed layer made opaque)"""
    if mode == "none": return g, None
    g = {k: v.clone() for k, v in g.items()}; X = g["means"] * t([S, -S, -S]); h = X[:, 1] - plane(X[:, 0], X[:, 2]); room = (X[:, 0] > -25.6) & (X[:, 0] < 35.5) & (X[:, 2] > -8.3) & (X[:, 2] < 4.3); deep = room & (h < -.04) & (h > -3.5); keep = torch.ones_like(room)
    z = np.load(HERE / "cache/solid.npz"); sh = tuple(z["shape"]); from voxelise import LO, VOX; O = torch.tensor(np.unpackbits(z["O"])[:int(np.prod(sh))].reshape(sh).astype(bool), device=dev); a, b = int((.14 - LO[1]) / VOX), int((.6 - LO[1]) / VOX); open_ = ~O[:, a:b].any(1); del O
    i = ((X[:, 0] - LO[0]) / VOX).long().clamp(0, sh[2] - 1); k = ((X[:, 2] - LO[2]) / VOX).long().clamp(0, sh[0] - 1); skin = room & (h >= -.04) & (h < .08) & open_[k, i]      # over open floor, anything this low belongs to the surface
    if mode == "cut": keep = ~deep
    else:
        for m, y in ((deep, -.012), (skin, 0.)):
            R = rot(g["quats"][m]); A = R * g["scales"][m][:, None]; A[:, 1] *= .02; U, s, _ = torch.linalg.svd(A); U[:, :, 2] *= torch.sign(torch.linalg.det(U))[:, None]; g["quats"][m] = quat(U); g["scales"][m] = s.clamp(min=2e-5); g["means"][m, 1] = -(plane(X[m, 0], X[m, 2]) + y + (h[m].clamp(-1, 0) * .004 if y else 0)) / S                 # deeper ones stay slightly lower, so the drawing order holds
        if mode == "solid": g["opacities"][deep] = g["opacities"][deep].clamp(min=0) ** .4
    return {k: v[keep] for k, v in g.items()}, (deep, skin)
def grad(x): y = (x * t([.299, .587, .114])).sum(-1); return torch.stack([y[1:-1, 2:] - y[1:-1, :-2], y[2:, 1:-1] - y[:-2, 1:-1]])
def floor_mask(g, c, K, W, H):
    """pixels where the ray reaches the floor plane with nothing solid in front of it"""
    r = rays(c["c2w"], K, W, H) * t([1, -1, -1]); o = t(c["c2w"][:3, 3]) * t([1, -1, -1]) * S; T = (plane(o[0], o[2]) - o[1]) / r[..., 1].clamp(max=-1e-3) / S; d, a, _ = median_depth(g, c["c2w"], K, W, H); return (r[..., 1] < -.05) & (d > .93 * T) & (T * S < 12)
if __name__ == "__main__":
    with torch.no_grad():
        g = load_splat(); names = ["none", "cut", "press", "solid"] if sys.argv[1] == "try" else [sys.argv[2]]; G = {}
        for n in names: G[n], m = fix(g, n); print(n, len(G[n]["means"]), "splats", "" if m is None else f"| under the floor {int(m[0].sum())}, surface {int(m[1].sum())}", flush=True)
        if sys.argv[1] == "try":
            L = [c for c in cameras(50) if c["held"] and c["kind"] == "phone"][::3]; D = {n: [] for n in names}
            for c in L:
                k = 2; K = c["K"].copy(); K[:2] /= k; W, H = c["W"] // k, c["H"] // k; m = floor_mask(g, c, K, W, H)
                if m.float().mean() < .04: continue
                p = torch.nn.functional.interpolate(photo(c).permute(2, 0, 1)[None], (H, W), mode="area")[0].permute(1, 2, 0); b = grad(p); q = m[1:-1, 1:-1]
                for n in names: x = render(G[n], c["c2w"], K, W, H)[0]; a = grad(x); D[n].append([-10 * np.log10(((x - p)[m] ** 2).mean().item()), (2 * (a * b)[:, q].sum() / ((a * a)[:, q].sum() + (b * b)[:, q].sum())).item(), -10 * np.log10(((x - p) ** 2).mean().item())])
            for n in names: v = np.array(D[n]); print(f"{n:6s} {len(v)} held-out photos | floor pixels {v[:,0].mean():.2f} dB, edges {v[:,1].mean():.3f} | whole photo {v[:,2].mean():.2f} dB")
            rows = []
            for x, z, yaw, hgt in ((-5.5, -1, 270, .15), (12, 0, 270, .15), (6, 2.4, 90, .25), (-19.5, -1.5, 270, .15), (20, -1, 90, .6)):
                w = np.radians(yaw); f = np.array([-np.sin(w), -.12, -np.cos(w)]); f /= np.linalg.norm(f); r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2] = r, -np.cross(r, f), f; M[:3, 3] = [x, hgt, z]; M[:3] = np.diag([1, -1, -1]) @ M[:3]; M[:3, 3] /= S; K = np.array([[380., 0, 320], [0, 380, 180], [0, 0, 1]])
                rows.append(np.hstack([(render(G[n], M, K, 640, 360)[0].cpu().numpy()[:, :, ::-1] * 255).astype(np.uint8) for n in names]))
            cv2.imwrite("cache/floor_try.jpg", np.vstack(rows), [1, 88])
        else:
            f = open(PLY, "rb"); Hd = b""
            while not Hd.endswith(b"end_header\n"): Hd += f.readline()
            Ls = Hd.decode().split("\n"); N = int([l for l in Ls if l.startswith("element vertex")][0].split()[-1]); v = np.fromfile(f, [(l.split()[-1], "<f4") for l in Ls if l.startswith("property")], N); q = G[names[0]]; assert len(q["means"]) == N, "variant changes the count, not supported here"
            for j, a in enumerate("xyz"): v[a] = q["means"][:, j].cpu().numpy()
            for j in range(3): v[f"scale_{j}"] = torch.log(q["scales"][:, j]).cpu().numpy()
            for j in range(4): v[f"rot_{j}"] = q["quats"][:, j].cpu().numpy()
            v["opacity"] = torch.logit(q["opacities"].clamp(1e-6, 1 - 1e-6)).cpu().numpy()
            with open("cache/shown.ply", "wb") as o: o.write(Hd); v.tofile(o)
            print("wrote cache/shown.ply")
