import sys, json, numpy as np
src, out = sys.argv[1], sys.argv[2]
d=np.load(src); v=d['v']; f=d['f']; tri=v[f]
def section(h):
    z=tri[:,:,2]-h; s=np.sign(z); cross=(s.min(1)<0)&(s.max(1)>0); T=tri[cross]; Z=z[cross]; P=[]
    for (a,b) in [(0,1),(1,2),(2,0)]:
        m=(np.sign(Z[:,a])!=np.sign(Z[:,b])); t=Z[m,a]/(Z[m,a]-Z[m,b]); P.append(T[m,a,:2]+(T[m,b,:2]-T[m,a,:2])*t[:,None])
    return np.vstack(P)
H=np.array([0.3,0.8,1.3,1.8,2.3,2.8,3.3,3.7])
S=[section(h) for h in H]; c=np.vstack(S).mean(0)
NB=360; ang=np.linspace(-np.pi,np.pi,NB,endpoint=False)
R=np.full((len(H),NB),np.nan)
for i,P in enumerate(S):
    q=P-c; a=np.arctan2(q[:,1],q[:,0]); r=np.hypot(q[:,0],q[:,1]); b=((a+np.pi)/(2*np.pi)*NB).astype(int)%NB
    for k in range(NB):
        rr=r[b==k]
        if len(rr): R[i,k]=np.percentile(rr,90)
    ok=~np.isnan(R[i]); R[i]=np.interp(np.arange(NB),np.arange(NB)[ok],R[i][ok],period=NB)
# light smoothing along angle
K=np.array([1,2,3,2,1])/9
R=np.array([np.convolve(np.r_[r[-2:],r,r[:2]],K,'valid') for r in R])
# floor ring: extend 0.3->0.8 trend down to 0
r0=R[0]-(R[1]-R[0])*(0.3/0.5); r0=np.minimum(r0,R[0])
# lip ring at measured top 3.85
rT=R[-1]+(R[-1]-R[-2])*(0.15/0.4)
rings_h=[0.0,0.8,1.8,2.8,3.85]; rings=[r0,R[1],R[3],R[5],rT]
# corners: Douglas-Peucker on the lip outline (closed), 0.18 m
def xy(r): return np.c_[c[0]+r*np.cos(ang), c[1]+r*np.sin(ang)]
def dp(idx,P,tol):
    a,b=idx[0],idx[-1]; A,B=P[a],P[b]; seg=B-A; L=np.hypot(*seg) or 1
    dist=[abs(np.cross(seg,P[i]-A))/L for i in idx]; j=int(np.argmax(dist))
    if dist[j]>tol: return dp(idx[:j+1],P,tol)[:-1]+dp(idx[j:],P,tol)
    return [a,b]
def dp_open(P,lo,hi,tol):
    A,B=P[lo],P[hi%len(P)]; seg=B-A; L=np.hypot(*seg) or 1
    idx=[i%len(P) for i in range(lo,hi+1)]
    dist=[abs(seg[0]*(P[i][1]-A[1])-seg[1]*(P[i][0]-A[0]))/L for i in idx]; j=int(np.argmax(dist))
    if dist[j]>tol: return dp_open(P,lo,lo+j,tol)[:-1]+dp_open(P,lo+j,hi,tol)
    return [lo%len(P),hi%len(P)]
def corners(tol):
    ks=set()
    for r in rings:
        P=xy(r); far=int(np.argmax(np.hypot(*(P-P[0]).T)))
        ks|=set(dp_open(P,0,far,tol)+dp_open(P,far,NB,tol))
    ks=sorted(k%NB for k in ks); m=[ks[0]]
    for k in ks[1:]:
        if k-m[-1]>=7: m.append(k)
    if (m[0]+NB)-m[-1]<7: m.pop()
    return m
C=corners(0.2)
pts=lambda r:[[round(float(x),3),round(float(y),3)] for x,y in xy(r)[C]]
rings_out=[{"z":h,"outline":pts(r)} for h,r in zip(rings_h,rings)]
# per panel lean (degrees past vertical, + = overhanging) from floor to lip, at the panel's middle bin
panels=[]
for i,k in enumerate(C):
    k2=C[(i+1)%len(C)]; mid=(k+((k2-k)%NB)//2)%NB
    F=xy(r0)[[k,k2]]; L=xy(rT)[[k,k2]]; e=F[1]-F[0]; width=float(np.hypot(*e)); n=np.array([e[1],-e[0]])/(width or 1)
    if np.dot((F.mean(0)-c),n)<0: n=-n
    out_=float(np.dot(L.mean(0)-F.mean(0),n)); lean=float(np.degrees(np.arctan2(out_,3.85)))
    panels.append({"from":i,"to":(i+1)%len(C),"widthAtFloor":round(width,2),"overhangM":round(out_,2),"leanDeg":round(lean,1)})
area=lambda P:0.5*abs(np.dot(P[:,0],np.roll(P[:,1],1))-np.dot(P[:,1],np.roll(P[:,0],1)))
data={"name":"Katy top-out boulder (north + south)","source":"Scaniverse_2026-12-01_132150.fbx","units":"metres","origin":"scan origin, z = mat level","height":3.85,"rings":rings_out,"panels":panels,
 "floorFootprintM2":round(float(area(xy(r0))),1),"lipFootprintM2":round(float(area(xy(rT))),1),"perimeterAtFloorM":round(float(sum(p["widthAtFloor"] for p in panels)),1)}
json.dump(data,open(out+"/katy-topout.json","w"),indent=1)
np.savez(out+"/rings.npz",c=c,ang=ang,R=R,H=H,r0=r0,rT=rT)
print(len(C),"corners", data["floorFootprintM2"],data["lipFootprintM2"],data["perimeterAtFloorM"])
for p in panels: print(p)
