import cv2, sys, numpy as np
for n in sys.argv[1:]:
    r = []
    for k in (1, 2, 3, 4): a, b = [cv2.imread(f"C:/gs/whoop-sim/tools/cache/shots/{x}.png").astype(float) for x in (f"k{k}", f"acc_{n}_{k}")]; r.append(-10 * np.log10(((a - b) ** 2).mean() / 255 ** 2))
    print(f"{n:22s} match with training renderer: mean {np.mean(r):.1f} dB  per view {np.round(r, 1)}")
