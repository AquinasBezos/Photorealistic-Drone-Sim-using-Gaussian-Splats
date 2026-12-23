import numpy as np
def read(p):
    f = open(p, "rb"); H = b""
    while not H.endswith(b"end_header\n"): H += f.readline()
    L = H.decode().split("\n"); return H, np.fromfile(f, [(l.split()[-1], "<f4") for l in L if l.startswith("property")], int([l for l in L if l.startswith("element vertex")][0].split()[-1]))
