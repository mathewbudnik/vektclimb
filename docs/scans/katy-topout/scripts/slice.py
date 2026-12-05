import sys, numpy as np
from PIL import Image, ImageDraw
d=np.load(sys.argv[1]); v=d['v']; f=d['f']; out=sys.argv[2]
tri=v[f]
def section(h):
    z=tri[:,:,2]-h; s=np.sign(z); cross=(s.min(1)<0)&(s.max(1)>0); T=tri[cross]; Z=z[cross]
    P=[]
    for (a,b) in [(0,1),(1,2),(2,0)]:
        m=(np.sign(Z[:,a])!=np.sign(Z[:,b])); t=Z[m,a]/(Z[m,a]-Z[m,b]); P.append(T[m,a,:2]+(T[m,b,:2]-T[m,a,:2])*t[:,None])
    return np.vstack(P)
H=[0.3,0.8,1.3,1.8,2.3,2.8,3.3,3.7]
S={h:section(h) for h in H}
allp=np.vstack(list(S.values())); c=allp.mean(0); print("centre",c.round(2))
np.savez(out+"/sections.npz",c=c,**{f"h{int(h*10)}":p for h,p in S.items()})
sc=90; W=900; im=Image.new('RGB',(W,W),'white'); dr=ImageDraw.Draw(im)
cols=[(40,40,200),(40,120,220),(40,170,170),(60,170,60),(150,170,40),(220,150,30),(220,80,30),(200,20,20)]
for col,h in zip(cols,H):
    for x,y in S[h]: X=W/2+(x-c[0])*sc; Y=W/2-(y-c[1])*sc; dr.point((X,Y),fill=col)
for i in range(-5,6): dr.line([(W/2+i*sc,0),(W/2+i*sc,W)],fill=(230,230,230))
im.save(out+"/sections.png")
for h in H: print(h,len(S[h]))
