import pycolmap, time, sys; from depthlib import *
g=load_splat(); C=[c for c in cameras() if c["kind"]=="day"][::20]; import os; sp=D+"undistorted/sparse"; sp=sp+"/0" if os.path.exists(sp+"/0") else sp; m=pycolmap.SceneManager(sp); m.load_cameras(); m.load_images(); m.load_points3D(); by={im.name:im for im in m.images.values()}; E={"expected":[],"median":[]}; A=[]; Z=[]; t0=time.time()
with torch.no_grad():
    for c in C:
        K=c["K"].copy(); K[:2]/=4; W,H=c["W"]//4,c["H"]//4; _,e,a=render(g,c["c2w"],K,W,H); d,a2,fr=median_depth(g,c["c2w"],K,W,H); im=by[c["name"]]; q=im.point3D_ids; q=q[q!=m.INVALID_POINT3D]; ix=np.array([m.point3D_id_to_point3D_idx[x] for x in q]); ix=ix[m.point3D_errors[ix]<1.]; P=t(m.points3D[ix]); V=torch.linalg.inv(t(c["c2w"])); X=P@V[:3,:3].T+V[:3,3]; u=(X[:,0]/X[:,2]*K[0,0]+K[0,2]).long(); v=(X[:,1]/X[:,2]*K[1,1]+K[1,2]).long(); ok=(X[:,2]>.05)&(u>=0)&(u<W)&(v>=0)&(v<H); u,v,z=u[ok],v[ok],X[ok,2]; E["expected"].append(((e[v,u]-z)/z).cpu()); E["median"].append(((d[v,u]-z)/z).cpu()); A.append(a[v,u].cpu()); Z.append(z.cpu())
Z=torch.cat(Z); 
for k,x in E.items(): x=torch.cat(x); print(f"{k:9s} depth against {len(x)} COLMAP points: median |error| {x.abs().median():.1%}, within 5% {(x.abs()<.05).float().mean():.0%}, within 10% {(x.abs()<.1).float().mean():.0%}, too near by >10% {(x<-.1).float().mean():.0%}, too far by >10% {(x>.1).float().mean():.0%}")
print("typical point distance %.1f m; %.2f s per camera for both"%(float(Z.median())*7.53,(time.time()-t0)/len(C)))
