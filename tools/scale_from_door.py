import numpy as np, json, pycolmap; D="C:/gs/dyson/"; V={v["name"]:v for v in json.load(open(D+"mix/views.json"))}; v=V["gemnight_00733"]; T=np.array(v["c2w"]); K=np.array(v["K"])
m=pycolmap.SceneManager(D+"night/joint5"); m.load_points3D(); X=m.points3D[m.point3D_errors<1.5]; c=(X-T[:3,3])@T[:3,:3]; u=K[0,0]*c[:,0]/c[:,2]+K[0,2]; w=K[1,1]*c[:,1]/c[:,2]+K[1,2]
def box(a,b,cc,d): return (c[:,2]>0)&(c[:,2]<1.5)&(u>a)&(u<b)&(w>cc)&(w<d)
sel=box(620,1060,240,700)|box(200,460,300,400); P=X[sel&(X[:,0]>4.4)&(X[:,0]<5.3)]; print("sparse points in front of the door wall",len(P),"x percentiles",np.percentile(P[:,0],[10,25,50,75,90]).round(3)); r=np.random.default_rng(0); best=0
for _ in range(3000):
    a=P[r.integers(0,len(P),2)]
    if abs(a[0,2]-a[1,2])<.08: continue
    s=(a[0,0]-a[1,0])/(a[0,2]-a[1,2]); k=a[0,0]-s*a[0,2]
    if abs(s)>.2: continue
    e=np.abs(P[:,2]*s+k-P[:,0])<.012; n=e.sum()
    if n>best: best,S,E=n,(s,k),e
s,k=np.linalg.lstsq(np.c_[P[E,2],np.ones(E.sum())],P[E,0],rcond=None)[0]; print(f"wall plane x = {s:.3f} z + {k:.3f}, {E.sum()} points on it, angle {np.degrees(np.arctan(s)):.1f} deg, median miss {np.median(np.abs(P[E,2]*s+k-P[E,0])):.4f}")
nn=np.array([1,0,-s]); nn/=np.linalg.norm(nn); p0=np.array([k,0,0])
def hit(a,b): d=T[:3,:3]@np.array([(a-K[0,2])/K[0,0],(b-K[1,2])/K[1,1],1]); return T[:3,3]+d*((p0-T[:3,3])@nn)/(d@nn)
L=lambda a,b: np.linalg.norm(hit(*a)-hit(*b)); R=[]
for nm,a,b,mm in [("door left edge",(622,395),(622,693),2.04),("door right edge",(903,386),(909,718),2.04),("both leaves wide",(628,540),(903,540),None),("clock wide",(943,309),(1000,309),.30),("clock high",(971,282),(971,337),.30),("exit sign wide",(942,362),(1008,362),.30)]: x=L(a,b); print(f"{nm:18s} {x:.4f} units"+(f"  {mm/x:.2f} m/unit if {mm} m" if mm else "")); R.append(x)
print("door foot height",(-hit(622,693)[1]).round(4),(-hit(909,718)[1]).round(4)); h=(R[0]+R[1])/2
for q in (6.5,7,7.5,8,8.5): print(f"at {q} m/unit: columns {.6905*q:.2f}, bench {.1165*q:.2f}, door {h*q:.2f} x {R[2]*q:.2f}, clock {R[3]*q:.2f}, beam {.34*q:.2f} m")
