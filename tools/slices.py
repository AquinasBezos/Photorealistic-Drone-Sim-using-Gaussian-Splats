import sys, cv2; from solid import *
def colour(O, w, th, frame=None): return None
if __name__ == "__main__":
    with torch.no_grad():
        s, w, th = load(); Dn = torch.tensor(np.load("cache/density.npy"), device=dev); O = ((w > .02) & (s <= .01)) | ((Dn > .5) & (th < 3)); C = np.load("cache/truth.npz")["C"]; rows = []
        for y in (.4, 1.2, 2.0, 2.45, 3.2):
            j = int((y - LO[1]) / VOX); o, u, h = O[:, j].cpu().numpy(), (w[:, j] > 0).cpu().numpy(), (th[:, j] >= 3).cpu().numpy(); im = np.zeros(o.shape + (3,), np.uint8) + 40; im[u] = (90, 70, 50); im[h] = (150, 120, 80); im[o] = (255, 255, 255)
            for x in range(int(LO[0]) + 1, int(HI[0]), 5): q = int((x - LO[0]) / VOX); im[::4, q] = (0, 200, 200); cv2.putText(im, f"{x}", (q + 3, 12), 0, .4, (0, 255, 255), 1)
            for z in range(-10, 6, 2): q = int((z - LO[2]) / VOX); im[q, ::6] = (0, 120, 120); cv2.putText(im, f"z{z}", (2, q - 2), 0, .35, (0, 255, 255), 1)
            for c in C:
                if abs(c[1] - y) < .45: cv2.circle(im, (int((c[0] - LO[0]) / VOX), int((c[2] - LO[2]) / VOX)), 2, (60, 60, 255), -1)
            cv2.putText(im, f"height {y} m", (600, 14), 0, .5, (0, 255, 0), 1); rows.append(im)
        cv2.imwrite("cache/slices_top.png", np.concatenate(rows, 0)); rows = []
        for x in (-14, -8, -2, 4, 10, 16, 22, 28, 33):
            i = int((x - LO[0]) / VOX); o, u, h = O[:, :, i].cpu().numpy().T[::-1], (w[:, :, i] > 0).cpu().numpy().T[::-1], (th[:, :, i] >= 3).cpu().numpy().T[::-1]; im = np.zeros(o.shape + (3,), np.uint8) + 40; im[u] = (90, 70, 50); im[h] = (150, 120, 80); im[o] = (255, 255, 255); im = cv2.resize(im, None, fx=1.4, fy=1.4, interpolation=cv2.INTER_NEAREST); cv2.putText(im, f"x {x}", (4, 14), 0, .5, (0, 255, 0), 1); rows.append(np.pad(im, ((2, 2), (2, 2), (0, 0)), constant_values=200))
        cv2.imwrite("cache/slices_cross.png", np.concatenate([np.concatenate(rows[k:k + 3], 1) for k in (0, 3, 6)], 0))
