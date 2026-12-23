"""Phase 2.3 steps B-C: final occupancy, small-component removal, flood fill of the flyable space, signed distance field, export to public/assets.
usage: solidify.py"""
import gzip, time, struct; from scipy import ndimage as nd; from solid import *
MIN_VOL = .002; CLEAR = .05; SPAWN = (6., 1.2, 2.4)                                     # spawn: aisle beside the window benches, on the real flight path
SHELL = dict(y0=0., z0=-8.1, z1=4.1, x0=-25.4, x1=35.3, y1=6.6)                         # floor and wall planes read off the fused grid (cache/slices_top.png)
OUT = HERE.parent / "public/assets"; OUT.mkdir(parents=True, exist_ok=True)
def write(name, head, payload):
    h = json.dumps(head).encode(); h += b" " * (-len(h) % 4); raw = b"WSIM" + struct.pack("<I", len(h)) + h + payload; b = gzip.compress(raw, 6, mtime=0); (OUT / name).write_bytes(b); print(f"  {name}: {len(raw)/1e6:.1f} MB, {len(b)/1e6:.2f} MB compressed")
def edt(m, k=13):
    """distance (voxels, capped at k) from every voxel to the nearest True voxel, exact and separable"""
    d = torch.where(m, 0., float(k * k)).half()
    for ax in range(3):
        o = d.clone()
        for q in range(1, k + 1):
            n = d.shape[ax]; a, b = d.narrow(ax, q, n - q), d.narrow(ax, 0, n - q); x = o.narrow(ax, 0, n - q); torch.minimum(x, a + q * q, out=x); x = o.narrow(ax, q, n - q); torch.minimum(x, b + q * q, out=x)
        d = o
    return d.float().sqrt_()
if __name__ == "__main__":
    t0 = time.time()
    with torch.no_grad():
        s, w, th = load(); Dn = torch.tensor(np.load("cache/density.npy"), device=dev); O = ((w > .02) & (s <= .01)) | ((Dn > .5) & (th < 3)); del Dn
        O = ~pool(~pool(O, 3), 3); O |= pool(O, 1)                                        # closing: dilate, then erode
        y = (torch.arange(ny, device=dev) + .5) * VOX + lo[1]; z = (torch.arange(nz, device=dev) + .5) * VOX + lo[2]; x = (torch.arange(nx, device=dev) + .5) * VOX + lo[0]; H = SHELL
        room = ((z > H["z0"]) & (z < H["z1"]))[:, None, None] & ((y > H["y0"]) & (y < H["y1"]))[None, :, None] & ((x > H["x0"]) & (x < H["x1"]))[None, None]; seen = w > 0; free_seen = (th >= 3) & (s > .06) & ~O
        Oc = O.cpu().numpy(); lab, n = nd.label(Oc, np.ones((3, 3, 3), bool)); cnt = np.bincount(lab.ravel()); cnt[0] = 0; lab = torch.tensor(lab.astype(np.int32), device=dev); size = torch.tensor(cnt, device=dev)
        ring = pool(O, 3) & ~O; fr = free_seen.float(); small = (size[lab] > 0) & (size[lab] < MIN_VOL / VOX ** 3); hang = pool(small, 3) & ring; k = int((size[lab[small]]).numel()); print(f"components {n}; small (< {MIN_VOL} m3) {(cnt[1:] < MIN_VOL / VOX**3).sum()}, {k} voxels")
        O &= ~(small & pool(free_seen, 3)); del lab, small, ring, hang, fr
        solid = O | ~room | ~seen; D = edt(solid); fly = D * VOX > CLEAR; fc = fly.cpu().numpy(); lab, n = nd.label(fc); sp = [int((SPAWN[i] - LO[i]) / VOX) for i in range(3)]; L = lab[sp[2], sp[1], sp[0]]; assert L > 0, "spawn is inside something"
        F0 = torch.tensor(lab == L, device=dev); del lab, fc; vol = float(F0.sum()) * VOX ** 3; ii = F0.nonzero(); a, b = ii.min(0).values.tolist(), ii.max(0).values.tolist(); bb = [[(q[2 - k] + .5) * VOX + LO[k] for k in range(3)] for q in (a, b)]; del ii
        print(f"flyable: {vol:.0f} m3, {float(F0.sum()/fly.sum()):.1%} of all open space, box {np.round(bb,1).tolist()}")
        T = Truth(); T.score(O, "final occupancy"); Cc = T.C[((T.C >= 0) & (T.C < t(N).long())).all(1)]; print(f"real camera positions inside the flyable space: {T.at(F0, Cc).float().mean():.1%}; within 8 cm of it {T.at(pool(F0, 5), Cc).float().mean():.1%}")
        near = pool(F0, 5); keep = pool(F0, 13); solid2 = ~F0 & ~near | solid; sd = (D - edt(~solid)) * VOX; sd = sd + torch.where(sd > 0, -.5, .5) * VOX   # boundary sits on the voxel face
        v = sd[None, None]; g = torch.tensor([.25, .5, .25], device=dev)
        for ax in range(3): sh = [1, 1, 1, 1, 1]; sh[2 + ax] = 3; pd = [0, 0, 0]; pd[ax] = 1; v = F.conv3d(v, g.view(sh), padding=pd)
        c = F.avg_pool3d(v, 2)[0, 0]; q = (c / .5 * 127).round().clamp(-127, 127).to(torch.int8); head = dict(kind="sdf", origin=(LO + VOX).tolist(), voxel=2 * VOX, dims=[nx // 2, ny // 2, nz // 2], order="z,y,x (x fastest); values sit at origin + index * voxel", metres_per_step=.5 / 127, transform=T_ if (T_ := json.load(open("scene_transform.json"))) else None, spawn=SPAWN, shell=SHELL)
        write("collision.bin", head, q.cpu().numpy().tobytes()); m = F.avg_pool3d(F0[None, None].half(), 2)[0, 0] >= .5; write("flyable.bin", dict(head, kind="flyable bits", order="z,y,x, LSB first", metres_per_step=None), np.packbits(m.cpu().numpy().ravel(), bitorder="little").tobytes())
        np.savez_compressed("cache/solid.npz", O=np.packbits(O.cpu().numpy()), F0=np.packbits(F0.cpu().numpy()), free=np.packbits(free_seen.cpu().numpy()), shape=(nz, ny, nx)); print(f"done {time.time()-t0:.0f} s")
