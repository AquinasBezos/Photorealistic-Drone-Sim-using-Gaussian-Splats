"""Shared helpers for the offline tools. Cameras = the 5378 placed frames of the iPhone walk plus 137 masked night drone frames (round 7 of the scan)."""
import sys, json, numpy as np, torch; from pathlib import Path
sys.path.insert(0, r"C:\gs\tools\gsplat\examples"); sys.path.insert(0, r"C:\gs\tools\scripts")
from gsplat.rendering import rasterization
D = "C:/gs/dyson/"; PLY = D + "r7/sim/clean.ply"; dev = "cuda"; HERE = Path(__file__).parent
t = lambda x: x.to(dev, torch.float32) if torch.is_tensor(x) else torch.tensor(np.asarray(x), dtype=torch.float32, device=dev)
def load_splat(p=PLY): from eval_ply import load; return load(p)
def cameras(every=1):
    """list of dict(name, kind, c2w, K, W, H, path, gain, held, mask) in the original data frame. `gain`: the photo's measured brightness per channel against the scan; `held`: never trained on;
    `mask`: picture of the part that was trained on (drone frames) or None. every=2 keeps every second trained phone photo, all held-out ones and all drone frames"""
    from datasets.colmap import Parser
    p = Parser(D + "r7/data", factor=1, normalize=False, test_every=8); z = np.load(D + "shape/night2/exposure.npz"); G = dict(zip(z["names"].tolist(), z["gain"])); H = set(open(D + "r7/data/held_out.txt").read().split()); C = []; k = 0
    for i, n in enumerate(p.image_names):
        held = n in H; k += not held
        if not held and k % every: continue
        c = p.camera_ids[i]; W, H_ = p.imsize_dict[c]; C.append(dict(name=n, kind="phone", c2w=p.camtoworlds[i], K=p.Ks_dict[c], W=int(W), H=int(H_), path=p.image_paths[i], gain=G[n], held=held, mask=None))
    E = json.load(open(D + "shape/night2/views.json"))
    for v in E["views"]: C.append(dict(name=v["name"], kind="drone", c2w=np.linalg.inv(np.array(v["w2c"])), K=np.array(E["K"]), W=E["size"][0], H=E["size"][1], path=D + "shape/night2/" + v["name"], gain=G[v["name"]], held=v["held"] or v["skip"], mask=D + "shape/night2/" + v["mask"]))
    return C
def photo(c):
    """the photo as RGB 0..1 at the scan's own brightness"""
    import cv2; return (t(cv2.imread(c["path"])[..., ::-1] / 255.) / t(c["gain"])).clamp(0, 1)
def render(g, c2w, K, W, H, mode="RGB+ED"):
    """-> colour [H,W,3], expected depth [H,W], alpha [H,W]"""
    o, a, _ = rasterization(g["means"], g["quats"], g["scales"], g["opacities"], g["colors"], torch.linalg.inv(t(c2w))[None], t(K)[None], W, H, sh_degree=3, rasterize_mode="antialiased", packed=False, render_mode=mode)
    return o[0, ..., :3].clamp(0, 1), o[0, ..., 3], a[0, ..., 0]
def rays(c2w, K, W, H):
    yy, xx = torch.meshgrid(torch.arange(H, device=dev) + .5, torch.arange(W, device=dev) + .5, indexing="ij"); K = t(K); return torch.stack([(xx - K[0, 2]) / K[0, 0], (yy - K[1, 2]) / K[1, 1], torch.ones_like(xx)], -1) @ t(c2w)[:3, :3].T
