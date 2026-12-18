"""gsplat renders at the debug viewer's camera poses. usage: compare_views.py <ply> <prefix>"""
import sys, cv2; from common import *
S = json.load(open(HERE / "scene_transform.json"))["scale"]; g = load_splat(sys.argv[1]); V = [[6, 1.2, 2.4, -90, 0], [20, 1.6, 2.4, -90, -5], [-6, 2, -1, 90, -5], [16, 2.4, -5, 160, -20]]; W, H = 960, 540; f = H / 2 / np.tan(np.radians(40)); K = np.array([[f, 0, W / 2], [0, f, H / 2], [0, 0, 1.]])
for i, (x, y, z, yw, pt) in enumerate(V):
    a, b = np.radians(yw), np.radians(pt); Ry = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]]); Rx = np.array([[1, 0, 0], [0, np.cos(b), -np.sin(b)], [0, np.sin(b), np.cos(b)]])
    F = np.diag([1., -1, -1]); M = np.eye(4); M[:3, :3] = F @ (Ry @ Rx) @ F; M[:3, 3] = F @ np.array([x, y, z]) / S                     # three.js camera -> OpenCV camera in the data frame
    with torch.no_grad(): im, _, _ = render(g, M, K, W, H)
    cv2.imwrite(f"cache/shots/{sys.argv[2]}{i+1}.png", (im.cpu().numpy()[..., ::-1] * 255).astype(np.uint8))
