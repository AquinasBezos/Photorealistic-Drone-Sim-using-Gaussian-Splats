import numpy as np, torch, cv2; from common import *
g=load_splat(); X=g["means"]; C0=0.28209479; col=(g["colors"][:,0]*C0+.5).clamp(0,1); m=(X[:,2]>-.62)&(X[:,2]<-.40)&(X[:,1]>-.31)&(X[:,1]<-.16)&(g["opacities"]>.4); org=m&(col[:,0]>.55)&(col[:,2]<.35)&(col[:,0]-col[:,1]>.15)&(col[:,1]-col[:,2]>.05)
w=(g["opacities"]*g["scales"].topk(2,1).values.prod(1))[org].cpu().numpy(); x=X[org,0].cpu().numpy(); H,e=np.histogram(x,np.arange(-2.5,5,.01),weights=w); H=np.convolve(H,np.ones(5)/5,"same"); pk=[]
for i in np.argsort(H)[::-1]:
    if all(abs(e[i]-p)>.25 for p,_ in pk) and H[i]>H.max()*.08: pk.append((e[i],H[i]))
pk=sorted(pk); print("orange peaks (x, strength):",[(round(p,3),round(h/H.max(),2)) for p,h in pk]); 
P=np.array([np.average(x[abs(x-p)<.06],weights=w[abs(x-p)<.06]) for p,_ in pk]); print("refined",P.round(3),"gaps",np.diff(P).round(3))
z=np.load("cache/surface.npz"); S=z["P"]; N=z["N"]; h=-S[:,1]; b=(S[:,2]<-.28)&(S[:,2]>-.5)&(np.abs(N[:,1])>.9)&(h>.07)&(h<.16)&(S[:,0]>.5)&(S[:,0]<4)
H,e=np.histogram(h[b],np.arange(.07,.16,.003)); print("bench top height mode",e[H.argmax()]+.0015,"iqr",np.percentile(h[b],[25,50,75]).round(4))
V={v["name"]:v for v in json.load(open(D+"mix/views.json"))}; v=V["gemnight_00733"]
with torch.no_grad(): im,d,a=render(g,np.array(v["c2w"]),np.array(v["K"]),v["W"],v["H"])
r=rays(np.array(v["c2w"]),np.array(v["K"]),v["W"],v["H"]); Q=t(np.array(v["c2w"]))[:3,3]+r*d[...,None]; np.save("cache/door_xyz.npy",Q.cpu().numpy()); I=(im.cpu().numpy()[...,::-1]*255).astype(np.uint8).copy()
for k in range(0,1360,100): cv2.line(I,(k,0),(k,800),(255,255,0),1); cv2.putText(I,str(k),(k+2,12),0,.4,(0,0,255),1)
for k in range(0,800,100): cv2.line(I,(0,k),(1360,k),(255,255,0),1); cv2.putText(I,str(k),(2,k+12),0,.4,(0,0,255),1)
cv2.imwrite("cache/door.png",I)
