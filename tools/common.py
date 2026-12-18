"""Shared helpers for the offline tools. Cameras = 640 day photos (COLMAP) + 104 colour-matched night frames (the only photos of the far end)."""
import sys, json, numpy as np, torch; from pathlib import Path
sys.path.insert(0, r"C:\gs\tools\gsplat\examples"); sys.path.insert(0, r"C:\gs\tools\scripts")
from gsplat.rendering import rasterization
D = "C:/gs/dyson/"; PLY = D + "train4/ply/point_cloud_2499.ply"; dev = "cuda"; HERE = Path(__file__).parent
t = lambda x: x.to(dev, torch.float32) if torch.is_tensor(x) else torch.tensor(np.asarray(x), dtype=torch.float32, device=dev)
def load_splat(p=PLY): from eval_ply import load; return load(p)
def cameras():
    """list of dict(name, kind, c2w, K, W, H, path, mask) in the original data frame"""
    from datasets.colmap import Parser
    p = Parser(D + "undistorted", factor=1, normalize=False, test_every=8); C = []
    for i, n in enumerate(p.image_names):
        c = p.camera_ids[i]; W, H = p.imsize_dict[c]; C.append(dict(name=n, kind="day", c2w=p.camtoworlds[i], K=p.Ks_dict[c], W=int(W), H=int(H), path=p.image_paths[i], mask=None))
    for v in json.load(open(D + "mix/views.json")):
        if v["kind"] == "night": C.append(dict(name=v["name"], kind="night", c2w=np.array(v["c2w"]), K=np.array(v["K"]), W=v["W"], H=v["H"], path=D + f"mix/{v['name']}.png", mask=D + f"mix/{v['name']}_m.png"))
    return C
def render(g, c2w, K, W, H, mode="RGB+ED"):
    """-> colour [H,W,3], expected depth [H,W], alpha [H,W]"""
    o, a, _ = rasterization(g["means"], g["quats"], g["scales"], g["opacities"], g["colors"], torch.linalg.inv(t(c2w))[None], t(K)[None], W, H, sh_degree=3, rasterize_mode="antialiased", packed=False, render_mode=mode)
    return o[0, ..., :3].clamp(0, 1), o[0, ..., 3], a[0, ..., 0]
def rays(c2w, K, W, H):
    yy, xx = torch.meshgrid(torch.arange(H, device=dev) + .5, torch.arange(W, device=dev) + .5, indexing="ij"); K = t(K); return torch.stack([(xx - K[0, 2]) / K[0, 0], (yy - K[1, 2]) / K[1, 1], torch.ones_like(xx)], -1) @ t(c2w)[:3, :3].T
