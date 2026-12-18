import glob,re,os,numpy as np,collections
R=collections.defaultdict(list)
for f in sorted(glob.glob("uiuc/*.txt")):
    n=os.path.basename(f)[:-4]
    if "geom" in n: continue
    try: A=np.array([[float(x) for x in l.split()] for l in open(f).read().split("\n")[1:] if l.strip()])
    except Exception: continue
    hd=open(f).readline().split()
    if "static" in n: R[re.sub("_static.*","",n)].append(("static",A[:,0].max(),A[A[:,0].argmax(),1],A[A[:,0].argmax(),2])); continue
    if A.shape[1]<3 or len(A)<5: continue
    J,CT,CP=A[:,0],A[:,1],A[:,2]; lo=CT>0; s,c=np.polyfit(J[-5:],CT[-5:],1); rpm=int(n.split("_")[-1]) if n.split("_")[-1].isdigit() else 0; R[re.sub(r"_\d{4}[a-z]+_\d+$","",n)].append(("J",rpm,CT[0],J[0],-c/s if s<0 else np.nan,CP[0]))
for k,v in R.items():
    st=[x for x in v if x[0]=="static"]; jj=[x for x in v if x[0]=="J"]; s=""
    if st: r,ct,cp=max(st,key=lambda x:x[1])[1:]; s+=f" static CT {ct:.4f} CP {cp:.4f} at {r:.0f} rpm, kQ/kT = {cp/(2*np.pi*ct):.4f} D"
    if jj: x=max(jj,key=lambda x:x[1]); s+=f" | J0={x[4]:.3f} at {x[1]} rpm (first J {x[3]:.2f} CT {x[2]:.3f})"
    print(k,s)
