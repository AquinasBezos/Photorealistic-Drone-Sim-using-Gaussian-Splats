import numpy as np, cv2; from common import *
cols=[1.285,1.963,2.664,3.37,4.047]; best=None
for c in cameras():
    if c["kind"]!="day": continue
    W2C=np.linalg.inv(c["c2w"]); pts=[]
    for x in cols:
        q=[]
        for y in (-.12,-.33): p=W2C[:3,:3]@np.array([x,y,-.5])+W2C[:3,3]; q.append((c["K"][0,0]*p[0]/p[2]+c["K"][0,2],c["K"][1,1]*p[1]/p[2]+c["K"][1,2],p[2]) if p[2]>.15 else None)
        if all(q) and all(40<u<c["W"]-40 and 40<v<c["H"]-40 for u,v,_ in q): pts.append((x,q))
    if len(pts)>=2:
        sep=min(abs(pts[i+1][1][0][0]-pts[i][1][0][0]) for i in range(len(pts)-1)); im=cv2.imread(c["path"],0); sh=cv2.Laplacian(im,cv2.CV_64F).var(); s=sep*np.log(sh)
        if best is None or s>best[0]: best=(s,c,pts)
_,c,pts=best; im=cv2.imread(c["path"]); print(c["name"],[p[0] for p in pts])
for x,q in pts: a,b=[(int(u),int(v)) for u,v,_ in q]; cv2.line(im,a,b,(0,0,0),7); cv2.line(im,a,b,(255,0,255),3)
a,b=[tuple(int(k) for k in p[1][0][:2]) for p in pts[:2]]; cv2.arrowedLine(im,a,b,(0,0,0),9,tipLength=.04); cv2.arrowedLine(im,a,b,(0,255,255),4,tipLength=.04); cv2.arrowedLine(im,b,a,(0,255,255),4,tipLength=.04)
cv2.imwrite("cache/measure_this.jpg",im)
