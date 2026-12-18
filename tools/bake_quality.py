"""Phase 2.4: view-quality field. For every probe and each of 6 cube faces: render the splat, compare it with nearby real photos warped into that view, store a score in dB.
usage: bake_quality.py prep | check | bench [n] | full | export"""
import sys, os, json, time, struct, gzip, cv2, numpy as np, torch, torch.nn.functional as F; from common import *; from depthlib import median_depth
SPLAT = "cache/clean2.ply"; R = 128; KN = 4; ALPHA, BETA, GAMMA, FLOOR, CMIN = 12., 8., 2., 6., .15; CELL = float(os.environ.get("CELL", .5)); DIV = 8; PW, PH = 179, 134; NP = 4
T = json.load(open(HERE / "scene_transform.json")); S = T["scale"]; FL = t([1., -1, -1]); lin = lambda x: torch.where(x <= .04045, x / 12.92, ((x.clamp(min=0) + .055) / 1.055) ** 2.4); srgb = lambda x: torch.where(x <= .0031308, x * 12.92, 1.055 * x.clamp(min=1e-8) ** (1 / 2.4) - .055)
TERMS = ("psnr_linear", "psnr_display", "coverage", "angle", "magnify")
def q_of(p):
    """terms [...,5] -> score in dB.  Differs from the brief (docs/NOTES.md): PSNR in display space, because linear light forgives dark views; GAMMA dB per doubling
    when the drone is more than 2x closer to a surface than any photo was; an unseen view gets the lowest score there is, not 12 dB.  Weights are tuned by eye (ESTIMATE)."""
    p = torch.as_tensor(p); ps, c, a, m = p[..., 1], p[..., 2], p[..., 3], p[..., 4]; return torch.where(c < CMIN, FLOOR, ps - ALPHA * (1 - c) - BETA * (a - 15).clamp(min=0) / 45 - GAMMA * (m - 1).clamp(min=0)).clamp(FLOOR, 63.75)
def prep():
    """photos (linear light, 1/8 size) and the splat's own depth at every training camera"""
    g = load_splat(SPLAT); C = cameras(); n = len(C); ph = torch.zeros(n, 3, PH, PW, dtype=torch.half); dp = torch.zeros(n, 1, PH, PW, dtype=torch.half); K = np.zeros((n, 4), np.float32); V = np.zeros((n, 4, 4), np.float32); t0 = time.time()
    for i, c in enumerate(C):
        k = c["K"].copy(); k[:2] /= DIV; w, h = c["W"] // DIV, c["H"] // DIV; im = lin(t(cv2.imread(c["path"])[..., ::-1] / 255.)).permute(2, 0, 1)[None, :, :h * DIV, :w * DIV]; im = F.avg_pool2d(im, DIV)[0]
        d, a, fr = median_depth(g, c["c2w"], k, w, h); d = torch.where((a > .85) & (fr < .45), d, torch.zeros_like(d))
        if c["kind"] == "night":                                                       # night frames: remove the brightness/colour offset that is left against the splat; drop masked pixels
            m = F.avg_pool2d((torch.tensor(cv2.imread(c["mask"], 0), device=dev)[None, None, :h * DIV, :w * DIV] > 0).float(), DIV)[0, 0] > .99; d = torch.where(m, d, torch.zeros_like(d)); r = lin(render(g, c["c2w"], k, w, h)[0]); x, y = im.permute(1, 2, 0)[m], r[m]
            if len(x) > 200: A = torch.cat([x, torch.ones(len(x), 1, device=dev)], 1); im = (torch.cat([im.permute(1, 2, 0), torch.ones(h, w, 1, device=dev)], -1) @ torch.linalg.lstsq(A, y).solution).clamp(0, 1).permute(2, 0, 1)
        ph[i, :, :h, :w] = im.half().cpu(); dp[i, 0, :h, :w] = d.half().cpu(); K[i] = k[0, 0], k[1, 1], k[0, 2], k[1, 2]; V[i] = np.linalg.inv(c["c2w"])
    torch.save(dict(ph=ph, dp=dp, K=torch.tensor(K), V=torch.tensor(V), name=[c["name"] for c in C], night=torch.tensor([c["kind"] == "night" for c in C])), "cache/bake_photos.pt"); print(f"prepared {n} photos in {time.time()-t0:.0f} s")
class Tracer:
    """depth of the fused surfaces along each ray: sphere tracing in collision.bin, then a fine search in the 4 cm fused grid"""
    def __init__(s):
        raw = gzip.decompress((HERE.parent / "public/assets/collision.bin").read_bytes()); n = struct.unpack("<I", raw[4:8])[0]; h = json.loads(raw[8:8 + n]); nx, ny, nz = h["dims"]; s.v = (torch.tensor(np.frombuffer(raw, np.int8, offset=8 + n).reshape(nz, ny, nx).copy(), device=dev).float() * h["metres_per_step"])[None, None]; s.o = t(h["origin"]); s.vx = h["voxel"]; s.n = t([nx, ny, nz])
    def at(s, X): return F.grid_sample(s.v, (((X - s.o) / s.vx + .5) / s.n * 2 - 1).view(1, 1, 1, -1, 3), align_corners=False, padding_mode="border")[0, 0, 0, 0]
    def depth(s, c2w, K, W, H):
        """data-frame cameras [B,4,4] -> z-depth [B,H,W] in scan units, 0 where nothing is hit"""
        r = torch.stack([rays(m, K, W, H) for m in c2w]).reshape(len(c2w), -1, 3); L = r.norm(dim=-1, keepdim=True); D_ = (r / L * FL).reshape(-1, 3); O = (c2w[:, None, :3, 3] * FL * S).expand(-1, W * H, 3).reshape(-1, 3); d = torch.full((len(D_),), .02, device=dev); act = torch.arange(len(D_), device=dev)
        for k in range(14):
            o_, r_, q = O[act], D_[act], d[act]
            for _ in range(10): v = s.at(o_ + r_ * q[:, None]); q = q + torch.where(v > .01, v * .95 + .004, 0.)        # no GPU sync inside
            d[act] = q; act = act[(v > .01) & (q < 60)]
            if len(act) == 0: break
        return (d / S / L.reshape(-1)).view(len(c2w), H, W) * (d < 60).view(len(c2w), H, W)
class Baker:
    def __init__(s, splat=SPLAT):
        s.g = load_splat(splat); s.g["_r3"] = s.g["scales"].max(1).values * 3; P = torch.load("cache/bake_photos.pt"); s.ph, s.dp, s.K, s.V = [P[k].to(dev) for k in ("ph", "dp", "K", "V")]; s.night = P["night"].to(dev); s.name = P["name"]; s.pos = torch.linalg.inv(s.V)[:, :3, 3]; s.dp_f = s.dp.float(); s.ph_f = s.ph.float(); s.size = t([PW, PH])
    def colour(s, c2w, K, W, H): o, _, _ = rasterization(s.g["means"], s.g["quats"], s.g["scales"], s.g["opacities"], s.g["colors"], torch.linalg.inv(c2w), K, W, H, sh_degree=3, rasterize_mode="antialiased", packed=True); return o.clamp(0, 1)
    def warp(s, P, cams):
        """P [M,3] points, cams [k] -> uv grid [k,M,2], depth in camera [k,M], visible [k,M]"""
        X = torch.einsum("kij,mj->kmi", s.V[cams][:, :3, :3], P) + s.V[cams][:, None, :3, 3]; z = X[..., 2]; k = s.K[cams][:, None]; uv = X[..., :2] / z.clamp(min=1e-4)[..., None] * k[..., :2] + k[..., 2:]; grid = uv / s.size * 2 - 1; d = F.grid_sample(s.dp_f[cams], grid[:, :, None], mode="nearest", align_corners=False)[:, 0, :, 0]
        return grid, z, (z > .02) & (grid.abs() < 1).all(-1) & (d > 0) & ((z - d).abs() < .08 * d + .013)                                    # tolerance 8 % + 10 cm
    def score(s, c2w, K, W, H, rgb, d, ban=None):
        """views c2w [B,4,4], rgb [B,H,W,3], depth d [B,H,W] -> TERMS [B,5]"""
        B, M = len(c2w), W * H; o = c2w[:, None, :3, 3]; P = (o + torch.stack([rays(m, K, W, H) for m in c2w]).reshape(B, M, 3) * d.reshape(B, M, 1)); ok = (d > .02).reshape(B, M); r = lin(rgb).reshape(B, M, 3)
        sy = torch.linspace(H / 16, H - H / 16 - 1, 8, device=dev).long(); sx = torch.linspace(W / 16, W - W / 16 - 1, 8, device=dev).long(); i = (sy[:, None] * W + sx[None]).reshape(-1); p = P[:, i]; al = torch.arange(len(s.V), device=dev); _, _, vis = s.warp(p.reshape(-1, 3), al); vis = vis.view(-1, B, 64) & ok[:, i]
        dc = p[None] - s.pos[:, None, None]; dp = (p - o)[None]; lc, lp = dc.norm(dim=-1), dp.norm(dim=-1); cos = (dc * dp).sum(-1) / (lc * lp).clamp(min=1e-6); q = torch.minimum(lc / lp.clamp(min=1e-3), lp / lc.clamp(min=1e-3)).sqrt(); sc = (vis * cos.clamp(min=0) ** 4 * q).sum(2)
        if ban is not None: sc[ban] = 0
        v, cams = sc.topk(KN, 0); use = (v > .2).T; cams = cams.T                                                                    # [B,KN]
        ci = cams.reshape(-1); V, k = s.V[ci].view(B, KN, 4, 4), s.K[ci].view(B, KN, 1, 4); X = torch.einsum("bkij,bmj->bkmi", V[..., :3, :3], P) + V[:, :, None, :3, 3]; z = X[..., 2]; grid = (X[..., :2] / z.clamp(min=1e-4)[..., None] * k[..., :2] + k[..., 2:]) / s.size * 2 - 1; gr = grid.reshape(B * KN, M, 1, 2)
        dt = F.grid_sample(s.dp_f[ci], gr, mode="nearest", align_corners=False).view(B, KN, M); vis = (z > .02) & (grid.abs() < 1).all(-1) & (dt > 0) & ((z - dt).abs() < .08 * dt + .013) & ok[:, None] & use[..., None]
        im = F.grid_sample(s.ph_f[ci], gr, mode="bilinear", align_corners=False).view(B, KN, 3, M).transpose(2, 3); dc = P[:, None] - s.pos[ci].view(B, KN, 1, 3); dp = (P - o)[:, None]; cos = ((dc * dp).sum(-1) / (dc.norm(dim=-1) * dp.norm(dim=-1)).clamp(min=1e-6)).clamp(-1, 1); wt = vis * (cos.clamp(min=0) ** 4 + 1e-3)
        any_ = vis.any(1).float(); n = any_.sum(1).clamp(min=1); c = any_.mean(1); w1 = wt / wt.sum(1, keepdim=True).clamp(min=1e-9); es = [((((x - y) ** 2).mean(-1) * w1).sum(1) * any_).sum(1) / n for x, y in ((im, r[:, None]), (srgb(im), rgb.reshape(B, 1, M, 3)))]; mag = (torch.where(vis, torch.log2((dc.norm(dim=-1) / dp.norm(dim=-1).clamp(min=1e-4)).clamp(min=1e-3)), 99.).min(1).values.clamp(min=0) * any_).sum(1) / n; ang = (torch.rad2deg(torch.acos(torch.where(vis, cos, -1.).max(1).values)) * any_).sum(1) / n
        ps = [torch.where(c > 0, -10 * torch.log10(e.clamp(min=1e-6)), 0.) for e in es]; return torch.stack([*ps, c, torch.where(c > 0, ang, 90.), mag], 1)
FACES = torch.stack([torch.stack([t(r), t(d), t(f)], 1) for r, d, f in [([0, 0, 1], [0, -1, 0], [1, 0, 0]), ([0, 0, -1], [0, -1, 0], [-1, 0, 0]), ([1, 0, 0], [0, 0, 1], [0, 1, 0]), ([1, 0, 0], [0, 0, -1], [0, -1, 0]), ([-1, 0, 0], [0, -1, 0], [0, 0, 1]), ([1, 0, 0], [0, -1, 0], [0, 0, -1])]])   # world frame, columns right, down, forward: +x -x +y -y +z -z
KF = t([[R / 2, 0, R / 2], [0, R / 2, R / 2], [0, 0, 1]])
def face_cams(p): M = torch.eye(4, device=dev).repeat(6, 1, 1); M[:, :3, :3] = FL[None, :, None] * FACES; M[:, :3, 3] = p.to(dev).float() * FL / S; return M
def probes():
    """one probe per CELL-sized box of the flyable space: the flyable voxel nearest the box centre -> pos [nz,ny,nx,3], valid"""
    from solid import LO, VOX; z = np.load("cache/solid.npz"); sh = tuple(z["shape"]); F0 = torch.tensor(np.unpackbits(z["F0"])[:int(np.prod(sh))].reshape(sh).astype(bool), device=dev); lo = t(LO); o = t([-18.75, 0., -8.25]); n = [109, 14, 25]; bd = torch.full((n[2] * n[1] * n[0],), 9., device=dev); bp = torch.zeros(len(bd), 3, device=dev)
    for k0 in range(0, sh[0], 40):
        i = F0[k0:k0 + 40].nonzero(); X = torch.stack([i[:, 2], i[:, 1], i[:, 0] + k0], 1).float().add_(.5).mul_(VOX).add_(lo); c = torch.floor((X - o) / CELL).long(); ok = ((c >= 0) & (c < torch.tensor(n, device=dev))).all(1); X, c = X[ok], c[ok]; d = (X - (o + (c + .5) * CELL)).norm(dim=1); j = (c[:, 2] * n[1] + c[:, 1]) * n[0] + c[:, 0]; m = torch.full_like(bd, 9.).scatter_reduce_(0, j, d, "amin"); hit = d <= m[j]; jj = j[hit]; better = d[hit] < bd[jj]; bp[jj[better]] = X[hit][better]; bd = torch.minimum(bd, m)
    return bp.view(n[2], n[1], n[0], 3), (bd < 9).view(n[2], n[1], n[0]), o, n
if __name__ == "__main__":
    torch.set_grad_enabled(False); mode = sys.argv[1]
    if mode == "prep": prep()
    if mode == "check":                                                                # does the score predict real quality?  same scoring at held-out photo poses, photos closer than `gap` metres hidden
        from torchmetrics.image.lpip import LearnedPerceptualImagePatchSimilarity as LP; lp = LP(net_type="alex", normalize=True).to(dev); B = Baker(); TR = Tracer(); C = cameras(); V = {v["name"] for v in json.load(open(D + "mix/views.json")) if v["split"] == "val"}; day = [i for i, c in enumerate(C) if c["kind"] == "day"][::8]; idx = day[::2] + [i for i, c in enumerate(C) if c["name"] in V]; out = []
        for i in idx:
            c = C[i]; w, h = c["W"] // DIV, c["H"] // DIV; k = c["K"].copy(); k[:2] /= DIV; M = t(c["c2w"])[None]; rgb = B.colour(M, t(k)[None], w, h); m = B.dp_f[i, 0, :h, :w] > 0
            if m.float().mean() < .3: continue
            k2 = c["K"].copy(); k2[:2] /= 4; W2, H2 = c["W"] // 4, c["H"] // 4; a = B.colour(M, t(k2)[None], W2, H2).permute(0, 3, 1, 2); b = t(cv2.resize(cv2.imread(c["path"]), (W2, H2), interpolation=cv2.INTER_AREA)[..., ::-1] / 255.).permute(2, 0, 1)[None]; mm = F.interpolate(m[None, None].float(), (H2, W2)); L = lp(a * mm, b * mm).item(); real = -10 * np.log10(((rgb[0] - srgb(B.ph_f[i, :, :h, :w].permute(1, 2, 0))) ** 2)[m].mean().item()); d = TR.depth(M, t(k), w, h)
            for gap in (.25, 1., 2.): out.append([gap, real, L] + B.score(M, t(k), w, h, rgb, d, (B.pos - B.pos[i]).norm(dim=1) * S < gap)[0].tolist())
        o = np.array(out); np.save("cache/q_check.npy", o); sp = lambda a, b: np.corrcoef(np.argsort(np.argsort(a)), np.argsort(np.argsort(b)))[0, 1]
        for gap in (.25, 1., 2.):
            q = o[o[:, 0] == gap]; p = q[:, 3:]; old = np.where(p[:, 2] < CMIN, 12, p[:, 0] - 12 * (1 - p[:, 2]) - 8 * np.maximum(0, p[:, 3] - 15) / 45); new = q_of(p).numpy(); print(f"photos within {gap:4} m hidden ({len(q)} views): rank correlation with real PSNR: brief's formula {sp(q[:,1], old):.2f}, new {sp(q[:,1], new):.2f} | with perceptual quality: brief's {sp(-q[:,2], old):.2f}, new {sp(-q[:,2], new):.2f} | mean Q {new.mean():.1f}, magnify {p[:,4].mean():.1f}")
    if mode in ("bench", "full"):
        B = Baker(); TR = Tracer(); pos, ok, o, n = probes(); ids = ok.nonzero(); total = len(ids); print(f"probe grid {n}, {total} probes in flyable space, {total*6} faces", flush=True)
        if mode == "bench": rng = torch.Generator().manual_seed(0); ids = ids[torch.randperm(total, generator=rng)[:int(sys.argv[2]) if len(sys.argv) > 2 else 1000].to(dev)]
        parts = np.zeros((len(ids), 6, 5), np.float32); PP = pos[ids[:, 0], ids[:, 1], ids[:, 2]]; torch.cuda.synchronize(); t0 = time.time()
        for a in range(0, len(ids), NP):
            p = PP[a:a + NP]; M = torch.cat([face_cams(q) for q in p]); rgb = torch.cat([B.colour(m, KF.expand(len(m), 3, 3), R, R) for m in M.split(12)]); parts[a:a + NP] = B.score(M, KF, R, R, rgb, TR.depth(M, KF, R, R)).view(-1, 6, 5).cpu().numpy()
            if mode == "full" and a % 2000 == 0: np.savez("cache/quality_partial.npz", parts=parts, done=a + NP); print(f"{a+NP}/{len(ids)} probes, {time.time()-t0:.0f} s", flush=True)
        dt = time.time() - t0; Q = q_of(parts).numpy(); print(f"{len(ids)} probes in {dt:.1f} s = {dt/len(ids)*1000:.0f} ms each; full bake of {total} probes: {dt/len(ids)*total/60:.1f} min; peak GPU {torch.cuda.max_memory_allocated()/1e9:.1f} GB")
        print("Q percentiles 5/25/50/75/95:", np.round(np.percentile(Q, [5, 25, 50, 75, 95]), 1), "| mean per face +x -x +y -y +z -z:", np.round(Q.mean(0), 1), "| at the floor (unseen):", f"{(parts[..., 2] < CMIN).mean():.0%}"); np.savez(f"cache/quality_{mode}.npz", Q=Q, parts=parts, ids=ids.cpu().numpy(), pos=PP.cpu().numpy(), origin=o.cpu().numpy(), n=n)
    if mode == "export":                                                               # cache/quality_full.npz -> public/assets/quality.bin; re-run after changing q_of, no new bake needed
        z = np.load("cache/quality_full.npz"); n = [int(v) for v in z["n"]]; ids = z["ids"]; Q = q_of(z["parts"]).numpy(); G = np.zeros((n[2], n[1], n[0], 6), np.uint8); ok = np.zeros((n[2], n[1], n[0]), bool); k = (ids[:, 0], ids[:, 1], ids[:, 2]); G[k] = np.clip(np.round(Q * 4), 0, 255); ok[k] = True
        head = dict(kind="quality", origin=[float(v) + CELL / 2 for v in z["origin"]], voxel=CELL, dims=n, order="z,y,x,face (+x -x +y -y +z -z) uint8 in 0.25 dB steps, then validity bits LSB first", metres_per_step=None, floor_db=FLOOR, transform=T, spawn=[6., 1.2, 2.4], weights=dict(coverage=ALPHA, angle=BETA, magnify=GAMMA))
        h = json.dumps(head).encode(); h += b" " * (-len(h) % 4); raw = b"WSIM" + struct.pack("<I", len(h)) + h + G.tobytes() + np.packbits(ok.ravel(), bitorder="little").tobytes(); b = gzip.compress(raw, 9, mtime=0); (HERE.parent / "public/assets/quality.bin").write_bytes(b); print(f"quality.bin: {ok.sum()} probes, {len(b)/1e6:.2f} MB compressed"); print("Q percentiles 5/25/50/75/95:", np.round(np.percentile(Q, [5, 25, 50, 75, 95]), 1), f"| at the lowest score {np.mean(Q <= FLOOR):.0%}, of which never seen {np.mean(z['parts'][..., 2] < CMIN):.0%}")
