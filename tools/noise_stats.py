"""Streak size and colour strength of analog noise pictures. usage: noise_stats.py <png> [<png> ...]   The reference is always listed first (its lettering is left out)."""
import sys, numpy as np; from PIL import Image
M = np.array([[.299, .587, .114], [.596, -.274, -.322], [.211, -.523, .312]])
def stats(p, box):
    a = np.asarray(Image.open(p).convert("RGB"), float) / 255; H, W = a.shape[:2]; x0, y0, x1, y1 = [int(v) for v in np.array(box) * [W, H, W, H]]; y = a[y0:y1, x0:x1] @ M.T
    def hp(c): k = 41; pad = np.pad(c, ((0, 0), (k // 2, k // 2)), "edge"); return c - np.apply_along_axis(lambda r: np.convolve(r, np.ones(k) / k, "valid"), 1, pad)  # take the picture itself out
    def width(c, ax): # lag where the correlation falls below one half
        c = c - c.mean(); v = (c * c).mean(); last = 1.
        for l in range(1, 40):
            r = (c[:, l:] * c[:, :-l]).mean() / v if ax else (c[l:] * c[:-l]).mean() / v
            if r < .5: return l - 1 + (last - .5) / (last - r)
            last = r
        return 40.
    Y, I, Q = [hp(y[..., i]) for i in range(3)]; rows = y[..., 0].mean(1)
    return dict(luma_sd=Y.std(), colour_sd=np.hypot(I, Q).std() if 0 else np.sqrt((I**2 + Q**2).mean()), luma_w=width(Y, 1), luma_h=width(Y, 0), colour_w=width(I, 1), colour_h=width(I, 0), line_sd=np.diff(rows).std(), mean=y[..., 0].mean(), sat=np.hypot(y[..., 1], y[..., 2]).mean())
files = [("../reference/analog_noise.png", (0, 0, .52, 1))] + [(f, (0, 0, 1, 1)) for f in sys.argv[1:]]
for i, (f, b) in enumerate(files):
    s = stats(f, b)
    if i == 0: print(f"{'':16s}" + "".join(f"{k:>10s}" for k in s))
    print(f"{f.split('/')[-1][:15]:16s}" + "".join(f"{v:10.3f}" for v in s.values()))
