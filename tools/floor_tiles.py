"""Replaces round 7's floor (huge fuzzy splats drawn 10-60 cm below it, which fog low views) with small flat tiles coloured from the photos. No training: colours are weighted averages.
Each 24 cm cell gets a smooth change of colour with viewing direction (the sheen), each 2 cm texel its own colour on top. Held-out photos are never used for colours.
usage: floor_tiles.py make   -> cache/floor_tiles.npz
       floor_tiles.py try    -> scores on held-out photos + cache/floor_try.jpg (left: as trained, then variants)
       floor_tiles.py write .2 .06  -> cache/rest.ply (scan without its floor) and cache/shown.ply; then decimate rest.ply to 290k as rest_small.ply and run `phone` -> cache/shown_phone.ply (see export_sog.sh)"""
import sys, cv2, time; import torch.nn.functional as F; from common import *; from depthlib import median_depth; from floor_fix import plane, S, floor_mask, grad
from gsplat.cuda._torch_impl import _eval_sh_bases_fast as sh_basis
TX, X0, X1, Z0, Z1 = .02, -25.6, 35.6, -8.4, 4.32; NX, NZ = round((X1 - X0) / TX / 12) * 12, round((Z1 - Z0) / TX / 12) * 12; CELL = 12; NB = 16; FL = t([1, -1, -1.])
def heights():
    """floor height per texel: the plane plus a smoothed local correction from triangulated points"""
    P = np.load(HERE / "cache/truth.npz")["P"]; h = P[:, 1] - plane(P[:, 0], P[:, 2]); m = np.abs(h) < .05; nx, nz = int((X1 - X0) / .5) + 1, int((Z1 - Z0) / .5) + 1; i = ((P[m, 2] - Z0) / .5).astype(int).clip(0, nz - 1) * nx + ((P[m, 0] - X0) / .5).astype(int).clip(0, nx - 1); h = h[m]; A = np.zeros(nz * nx); B = np.zeros(nz * nx)
    for c in np.unique(i):
        q = h[i == c]
        if len(q) >= 8: A[c] = np.median(q); B[c] = min(len(q), 60)
    A, B = A.reshape(nz, nx), B.reshape(nz, nx); H = cv2.GaussianBlur(A * B, (0, 0), 1.5) / (cv2.GaussianBlur(B, (0, 0), 1.5) + 2); print(f"floor points {m.sum()}, local correction {H.min()*100:.1f} to {H.max()*100:.1f} cm", flush=True)
    x = X0 + (np.arange(NX) + .5) * TX; z = Z0 + (np.arange(NZ) + .5) * TX; xx, zz = np.meshgrid(x, z); H = cv2.remap(H.astype(np.float32), ((xx - X0) / .5 - .5).astype(np.float32), ((zz - Z0) / .5 - .5).astype(np.float32), 1, borderMode=cv2.BORDER_REPLICATE); return np.stack([xx, plane(xx, zz) + H, zz], -1).reshape(-1, 3)
def smooth(C, ix, iz):
    """sheen coefficients [cells, NB, 3] blended between the four nearest cells, at texel positions"""
    cw, ch = NX // CELL, NZ // CELL; a = ((ix + .5) / CELL - .5).clamp(0, cw - 1.001); b = ((iz + .5) / CELL - .5).clamp(0, ch - 1.001); i, j = a.long(), b.long(); u, v = (a - i)[:, None, None], (b - j)[:, None, None]; k = j * cw + i; return (C[k] * (1 - u) + C[k + 1] * u) * (1 - v) + (C[k + cw] * (1 - u) + C[k + cw + 1] * u) * v
def make():
    t0 = time.time(); g = load_splat(); Pw = t(heights()); P = Pw * FL / S; n = len(P); iz, ix = torch.meshgrid(torch.arange(NZ, device=dev), torch.arange(NX, device=dev), indexing="ij"); cw = NX // CELL; cell = (iz // CELL * cw + ix // CELL).reshape(-1); nc = cw * (NZ // CELL); V = []
    for c in cameras(3):
        if c["held"] or c["kind"] != "phone": continue
        k = 4; K = c["K"].copy(); K[:2] /= k; W, H = c["W"] // k, c["H"] // k; r = rays(c["c2w"], K, W, H) * FL; o = t(c["c2w"][:3, 3]) * FL * S; T = (plane(o[0], o[2]) - o[1]) / r[..., 1].clamp(max=-1e-3) / S; d, a, _ = median_depth(g, c["c2w"], K, W, H); bad = ~((r[..., 1] < -.04) & (d > .95 * T)); ok = F.max_pool2d(bad[None, None].float(), 5, 1, 2)[0, 0] == 0
        if ok.float().mean() < .02: continue
        im = F.interpolate(photo(c).permute(2, 0, 1)[None], (c["H"] // 2, c["W"] // 2), mode="area"); V.append((c, (im[0] * 255).byte().cpu(), ok.cpu()))
    print(f"{len(V)} photos show floor, {time.time()-t0:.0f} s", flush=True)
    def views():
        for c, im, ok in V:
            M = torch.linalg.inv(t(c["c2w"])); q = P @ M[:3, :3].T + M[:3, 3]; K = t(c["K"]); z = q[:, 2]; u = q[:, 0] / z * K[0, 0] + K[0, 2]; v = q[:, 1] / z * K[1, 1] + K[1, 2]; I = ((z > .02) & (z * S < 9) & (u > 8) & (v > 8) & (u < c["W"] - 8) & (v < c["H"] - 8)).nonzero()[:, 0]; I = I[ok.to(dev)[(v[I] / 4).long().clamp(max=ok.shape[0] - 1), (u[I] / 4).long().clamp(max=ok.shape[1] - 1)]]
            if len(I) < 50: continue
            uv = torch.stack([u[I] / c["W"] * 2 - 1, v[I] / c["H"] * 2 - 1], -1)[None, None]; col = F.grid_sample(im.to(dev).float()[None] / 255, uv, align_corners=False)[0, :, 0].T; D = P[I] - t(c["c2w"][:3, 3]); R = D.norm(dim=1) * S; D = F.normalize(D, dim=1); yield I, col, sh_basis(NB, D), R, D[:, 1].abs()
    A = torch.zeros(nc, NB, NB, device=dev); Y = torch.zeros(nc, NB, 3, device=dev)
    for I, col, b, R, s in views():                                      # sheen: direction fit per cell, even weight over directions
        c = cell[I]; A.index_add_(0, c, b[:, :, None] * b[:, None]); Y.index_add_(0, c, b[:, :, None] * (col - .5)[:, None])
    def blur(x): sh = x.shape; return F.avg_pool2d(x.reshape(NZ // CELL, cw, -1).permute(2, 0, 1)[None], 5, 1, 2)[0].permute(1, 2, 0).reshape(sh)
    A, Y = blur(A), blur(Y); w = A[:, 0, 0].clone(); lam = torch.diag(t([1e-4] + [.02] * 3 + [.03] * 5 + [.05] * 7)); C = torch.linalg.solve(A + (w[:, None, None] + 1) * lam, Y); C[w < 50] = 0; mean = None; fx, fz = ix.reshape(-1).float(), iz.reshape(-1).float()
    for it in range(3):                                                  # texels: mean of what is left, then twice more ignoring outliers (people, shadows, misplaced edges)
        a = torch.zeros(n, 3, device=dev); q = torch.zeros(n, device=dev)
        for I, col, b, R, s in views():
            e = col - .5 - torch.einsum("nk,nkc->nc", b[:, 1:], smooth(C[:, 1:], fx[I], fz[I])); ww = s / R ** 2                                # near and steep = sharper
            if mean is not None: ww = ww / (1 + (((e - mean[I]) ** 2).mean(1) / .05 ** 2)) ** 2
            a.index_add_(0, I, e * ww[:, None]); q.index_add_(0, I, ww)
        mean = a / q.clamp(min=1e-9)[:, None]
    seen = q > .02; print(f"texels seen {float(seen.float().mean()):.0%}, {time.time()-t0:.0f} s"); np.savez(HERE / "cache/floor_tiles.npz", P=Pw.cpu().numpy(), mean=mean.cpu().numpy(), seen=seen.cpu().numpy(), C=C.cpu().numpy(), w=w.cpu().numpy(), cell=cell.cpu().numpy())
    cv2.imwrite("cache/floor_map.jpg", ((mean / .28209479 * .28209479 + .5) * seen[:, None]).clamp(0, 1).reshape(NZ, NX, 3).cpu().numpy()[::-1, :, ::-1] * 255)
def tiles(sheen=1., thr=.035, over=.8):
    """-> splat dict of floor tiles: 2 cm where the floor has detail, 6 cm where it is plain"""
    z = np.load(HERE / "cache/floor_tiles.npz"); M = z["mean"].reshape(NZ, NX, 3).astype(np.float32); s = z["seen"].reshape(NZ, NX); C = z["C"].copy(); w = z["w"] >= 50; ncz, ncx = NZ // CELL, NX // CELL
    from scipy.ndimage import distance_transform_edt as edt
    i = edt(~w.reshape(ncz, ncx), return_distances=False, return_indices=True); C = C.reshape(ncz, ncx, NB, 3)[i[0], i[1]].reshape(-1, NB, 3); far, i = edt(~s, return_indices=True); bl = cv2.GaussianBlur(M * s[..., None], (0, 0), 8) / (cv2.GaussianBlur(s.astype(np.float32), (0, 0), 8)[..., None] + 1e-6); M = np.where(s[..., None], M, bl[i[0], i[1]])
    B = M.reshape(NZ // 3, 3, NX // 3, 3, 3).transpose(0, 2, 1, 3, 4).reshape(NZ // 3, NX // 3, 9, 3); m = B.mean(2); fine = np.abs(B - m[:, :, None]).max((2, 3)) > thr; P = z["P"].reshape(NZ, NX, 3); cell = np.arange(NZ * NX).reshape(NZ, NX); near = far[1::3, 1::3] * TX < 1.5; near |= fine
    Pc, cc = P[1::3, 1::3][near & ~fine], cell[1::3, 1::3][near & ~fine]; ff = np.repeat(np.repeat(fine, 3, 0), 3, 1); X = np.concatenate([Pc, P[ff]]); col = np.concatenate([m[near & ~fine], M[ff]]); ce = np.concatenate([cc, cell[ff]]); sz = np.concatenate([np.full(len(Pc), .06), np.full(ff.sum(), .02)]) * over; n = len(X); sh = np.zeros((n, 16, 3), np.float32); sh[:, 0] = col / .28209479; sh[:, 1:] = torch.cat([smooth(t(C[:, 1:]), t(q % NX), t(q // NX)).cpu() for q in np.array_split(ce, 8)]).numpy() * sheen; X[:, 1] -= .003 * (sz > .03)
    sc = np.stack([sz, np.full(n, .001), sz], 1) / S; q = np.zeros((n, 4)); q[:, 0] = 1; print(f"{n} tiles: {len(Pc)} large, {ff.sum()} small"); return dict(means=t(X) * FL / S, quats=t(q), scales=t(sc), opacities=t(np.full(n, .97)), colors=t(sh))
def phone_tiles():
    """for the phone version: 6 cm tiles where the photos saw floor (bigger ones fog a view from 15 cm up), 12 cm ones only under furniture"""
    from scipy.ndimage import distance_transform_edt as edt
    G = load_splat("cache/shown.ply"); q = np.load(HERE / "cache/floor_in.npz"); n0 = int(q["rest"]); G = {k: v[n0:] for k, v in G.items()}; X = G["means"] * FL * S; o = (t(q["uv"]) + 1) / 2; X = torch.stack([X0 + o[:, 0] * NX * TX, X[:, 1], Z0 + o[:, 1] * NZ * TX], 1);                                      # squares by where the tiles started: training may push one over the edge
    k = ((X[:, 2] - Z0) / .06).long().clamp(0, NZ // 3 - 1) * (NX // 3) + ((X[:, 0] - X0) / .06).long().clamp(0, NX // 3 - 1); u, k = torch.unique(k, return_inverse=True); cn = torch.bincount(k).float(); av = lambda x: torch.zeros(len(u), *x.shape[1:], device=dev).index_add_(0, k, x) / cn.view(-1, *[1] * (x.dim() - 1))      # the trained tiles averaged to 6 cm
    c = torch.stack([X0 + (u % (NX // 3) + .5) * .06, av(X[:, 1]), Z0 + (u // (NX // 3) + .5) * .06], 1); T = dict(means=c * FL / S, quats=G["quats"][:len(u)], scales=t([.048, .001, .048]).repeat(len(u), 1) / S, opacities=torch.full((len(u),), .97, device=dev), colors=av(G["colors"])); X = c; far = t(edt(~np.load(HERE / "cache/floor_tiles.npz")["seen"].reshape(NZ, NX)) * TX); ix, iz = ((X[:, 0] - X0) / TX).long().clamp(0, NX - 1), ((X[:, 2] - Z0) / TX).long().clamp(0, NZ - 1); s = far[iz, ix] < .25; b = ~s & (ix // 3 % 2 == 0) & (iz // 3 % 2 == 0); T["scales"] = T["scales"].clone(); T["scales"][b] *= t([2., 1, 2]); T["means"][b] += t([.03, .003, -.03]) / S; print(int(s.sum()), "small and", int(b.sum()), "large phone tiles"); return {k: v[s | b] for k, v in T.items()}
def old_floor(g, small=0.):
    """what the tiles replace: everything centred under the floor, and the low skin over open floor"""
    X = g["means"] * FL * S; h = X[:, 1] - plane(X[:, 0], X[:, 2]); room = (X[:, 0] > X0) & (X[:, 0] < X1) & (X[:, 2] > Z0) & (X[:, 2] < Z1); z = np.load(HERE / "cache/solid.npz"); sh = tuple(z["shape"]); from voxelise import LO, VOX; O = torch.tensor(np.unpackbits(z["O"])[:int(np.prod(sh))].reshape(sh).astype(bool), device=dev); a, b = int((.14 - LO[1]) / VOX), int((.6 - LO[1]) / VOX); op = ~O[:, a:b].any(1); i = ((X[:, 0] - LO[0]) / VOX).long().clamp(0, sh[2] - 1); k = ((X[:, 2] - LO[2]) / VOX).long().clamp(0, sh[0] - 1)
    skin = room & (h >= -.03) & (h < .05) & op[k, i]; keep = skin & (g["scales"].max(1).values * S < small); return room & (h > -3.5) & ((h < -.03) | skin) & ~keep, keep
def lift(g, keep):
    """kept floor splats sit just above the tiles"""
    g = dict(g); g["means"] = g["means"].clone(); H = t(np.load(HERE / "cache/floor_tiles.npz")["P"][:, 1]); X = g["means"][keep] * FL * S; y = H[((X[:, 2] - Z0) / TX).long().clamp(0, NZ - 1) * NX + ((X[:, 0] - X0) / TX).long().clamp(0, NX - 1)]; g["means"][keep, 1] = -torch.maximum(X[:, 1], y + .002) / S; return g
def join(g, m, T): return {k: torch.cat([g[k][~m], T[k]]) for k in ("means", "quats", "scales", "opacities", "colors")}
def look(x, z, yaw, hgt): w = np.radians(yaw); f = np.array([-np.sin(w), -.12, -np.cos(w)]); f /= np.linalg.norm(f); r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2] = r, -np.cross(r, f), f; M[:3, 3] = [x, hgt, z]; M[:3] = np.diag([1, -1, -1]) @ M[:3]; M[:3, 3] /= S; return M, np.array([[380., 0, 320], [0, 380, 180], [0, 0, 1]])
if __name__ == "__main__":
    with torch.no_grad():
        if sys.argv[1] == "make": make(); sys.exit()
        g = load_splat(); SM = float(sys.argv[2]) if len(sys.argv) > 2 else .1; THR = float(sys.argv[3]) if len(sys.argv) > 3 else .06; m, kp = old_floor(g, SM); g0 = g; g = lift(g, kp); print("replaced splats", int(m.sum()), "kept on top", int(kp.sum()))
        if sys.argv[1] == "try":
            V = {"none": g0}
            for sm in (0., .06, .2): q, kk = old_floor(g0, sm); V[f"k{sm}"] = join(lift(g0, kk), q, tiles(thr=.06))
            q, kk = old_floor(g0, .06); V["fine"] = join(lift(g0, kk), q, tiles(thr=.03)); G = V; L = [c for c in cameras(50) if c["held"] and c["kind"] == "phone"][::3]; Q = {n: [] for n in G}
            for c in L:
                k = 2; K = c["K"].copy(); K[:2] /= k; W, H = c["W"] // k, c["H"] // k; f = floor_mask(g, c, K, W, H)
                if f.float().mean() < .04: continue
                p = F.interpolate(photo(c).permute(2, 0, 1)[None], (H, W), mode="area")[0].permute(1, 2, 0); b = grad(p); q = f[1:-1, 1:-1]
                for n in G: x = render(G[n], c["c2w"], K, W, H)[0]; a = grad(x); Q[n].append([-10 * np.log10(((x - p)[f] ** 2).mean().item()), (2 * (a * b)[:, q].sum() / ((a * a)[:, q].sum() + (b * b)[:, q].sum())).item(), -10 * np.log10(((x - p) ** 2).mean().item())])
            for n in G: v = np.array(Q[n]); print(f"{n:6s} {len(v)} held-out photos | floor {v[:,0].mean():.2f} dB, edges {v[:,1].mean():.3f} | whole photo {v[:,2].mean():.2f} dB")
            cv2.imwrite("cache/floor_try.jpg", np.vstack([np.hstack([(render(G[n], *look(*a), 640, 360)[0].cpu().numpy()[:, :, ::-1] * 255).astype(np.uint8) for n in G]) for a in ((-5.5, -1, 270, .15), (6, 2.4, 90, .25), (-19.5, -1.5, 270, .15), (20, -1, 90, .6), (-19.5, -1.5, 270, 1.2))]), [1, 88])
        else:
            def read(p):
                f = open(p, "rb"); Hd = b""
                while not Hd.endswith(b"end_header\n"): Hd += f.readline()
                Ls = Hd.decode().split("\n"); nl = [l for l in Ls if l.startswith("element vertex")][0]; return Hd, nl, np.fromfile(f, [(l.split()[-1], "<f4") for l in Ls if l.startswith("property")], int(nl.split()[-1]))
            def save(p, Hd, nl, v): open(p, "wb").write(Hd.replace(nl.encode(), f"element vertex {len(v)}".encode()) + v.tobytes()); print("wrote", p, len(v), "splats")
            def rows(T, dt):
                a = np.zeros(len(T["means"]), dt); c = {k: x.cpu().numpy() for k, x in T.items()}
                for j, k in enumerate("xyz"): a[k] = c["means"][:, j]; a[f"scale_{j}"] = np.log(c["scales"][:, j]); a[f"f_dc_{j}"] = c["colors"][:, 0, j]
                for j in range(4): a[f"rot_{j}"] = c["quats"][:, j]
                for ch in range(3):
                    for k in range(15): a[f"f_rest_{ch*15+k}"] = c["colors"][:, k + 1, ch]
                a["opacity" if "opacity" in dt.names else "opacity_linear"] = np.log(.97 / .03) if "opacity" in dt.names else .97; return a      # decimated files hold opacity itself, not its logit
            if sys.argv[1] == "phone": Hd, nl, v = read("cache/rest_small.ply"); save("cache/shown_phone.ply", Hd, nl, np.concatenate([v, rows(phone_tiles(), v.dtype)])); sys.exit()      # cache/rest_small.ply = cache/rest.ply decimated
            Hd, nl, v = read(PLY); keep = ~m.cpu().numpy(); assert len(keep) == len(v); v["y"] = g["means"][:, 1].cpu().numpy(); T = tiles(thr=THR); save("cache/rest.ply", Hd, nl, v[keep]); save("cache/shown.ply", Hd, nl, np.concatenate([v[keep], rows(T, v.dtype)]))
            G = join(g, m, T); h = load_splat("cache/shown.ply"); M = look(-19.5, -1.5, 270, .4); print("file against memory, largest pixel difference", float((render(G, *M, 640, 360)[0] - render(h, *M, 640, 360)[0]).abs().max()))
