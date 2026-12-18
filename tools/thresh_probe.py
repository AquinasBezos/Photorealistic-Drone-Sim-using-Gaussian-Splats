import numpy as np, torch, json, torch.nn.functional as F; from common import *
T=json.load(open(HERE/"scene_transform.json")); S=T["scale"]; e=np.load("cache/evidence.npz"); lo,N,V=e["lo"],e["N"],float(e["vox"]); D=torch.tensor(np.load("cache/density.npy"),device=dev); th,hi=[torch.tensor(e[k].astype(np.int32),device=dev) for k in ("th","hi")]
z=np.load("cache/surface.npz"); r=np.random.default_rng(1); I=r.permutation(len(z["P"]))[:600000]; P=z["P"][I]*[1,-1,-1]*S; nrm=z["N"][I]; i=np.floor((P-lo)/V).astype(int); ok=((i>=1)&(i<N-1)).all(1)&(np.abs(P[:,1])<4); i=torch.tensor(i[ok],device=dev); P=P[ok]; flat=torch.tensor(np.abs(nrm[ok][:,1])>.8,device=dev); low=torch.tensor(P[:,1]<.3,device=dev)
print("evidence percentiles through",[int(v) for v in np.percentile(e["th"][e["th"]>0],[10,50,90])],"surface",[int(v) for v in np.percentile(e["hi"][e["hi"]>0],[10,50,90])])
up=lambda m: m.repeat_interleave(2,0).repeat_interleave(2,1).repeat_interleave(2,2)
for a,b in [(3,1),(5,2),(10,4)]:
    fr=(th>=a)&(th>b*hi); s=fr[i[:,2]//2,i[:,1]//2,i[:,0]//2]; print(f"free rule through>={a} and >{b}x surface: {fr.float().mean():.1%} of volume; wrongly frees {s.float().mean():.2%} of real surface points")
fr=up((th>=5)&(th>2*hi))
print("thr | surface points within one voxel of occupied: all, floor-ish, other | occupied voxels | share of them in seen-free space")
for q in (.05,.1,.2,.3,.5,.8):
    O=D>q; d=F.max_pool3d(O[None,None].half(),3,1,1)[0,0]>0; h=d[i[:,2],i[:,1],i[:,0]].float(); fl=flat&low; print(f"{q:4.2f} | {h.mean():.1%} {h[fl].mean():.1%} {h[~fl].mean():.1%} | {int(O.sum())} | {float((O&fr).sum()/O.sum()):.1%}"); del d
