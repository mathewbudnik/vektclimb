import bpy, math, sys
from mathutils import Vector
a=sys.argv[sys.argv.index('--')+1:]; look,out,theme,mode=a[:4]   # mode: still | anim
L=theme=='light'
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
lin=lambda c:(lambda c:c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4)(c/255)
rgb=lambda h:(*(lin(int(h[i:i+2],16)) for i in(1,3,5)),1)
COL=['#6F00FF','#F15060','#E5D849'] if L else ['#8A35FF','#FF6B7B','#E5D849']
PALE=['#B9A0F5','#E9A9BC','#D9D3B0'] if L else ['#3A2566','#57304A','#4A4632']
def mat(h,rough=.55,grit=False):
    m=bpy.data.materials.new(h); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=rgb(h); b.inputs['Roughness'].default_value=rough
    if grit:
        tc=nt.nodes.new('ShaderNodeTexCoord')
        n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=13; n.inputs['Detail'].default_value=6; n.inputs['Roughness'].default_value=.75
        bp=nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.9; bp.inputs['Distance'].default_value=.12
        nt.links.new(tc.outputs['Object'],n.inputs['Vector']); nt.links.new(n.outputs[0],bp.inputs['Height']); nt.links.new(bp.outputs[0],b.inputs['Normal'])
        r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.4; r.color_ramp.elements[1].position=.6
        c=rgb(h); r.color_ramp.elements[0].color=(c[0]*.75,c[1]*.68,c[2]*.78,1); r.color_ramp.elements[1].color=c
        nt.links.new(n.outputs[0],r.inputs[0]); nt.links.new(r.outputs[0],b.inputs['Base Color'])
    return m
grit=look in('grit',)
M=[mat(c,.75 if grit else .5,grit) for c in COL]; MP=[mat(c,.8) for c in PALE]; MI=mat('#171326' if L else '#3E2878',.6)
H,R,T=5.4,1.15,1.5
LIT=[.8,.62,.5]
def frame(s,t,blade):
    an=-(s*2*math.pi/3+t*T*2*math.pi)+.9
    p=Vector((math.cos(an)*R,math.sin(an)*R,-H/2+t*H)); r=Vector((math.cos(an),math.sin(an),0))
    tn=Vector((math.sin(an)*R*T*2*math.pi,-math.cos(an)*R*T*2*math.pi,H)).normalized()
    u=Vector((0,0,1)) if blade else tn.cross(r)
    if u.z<0:u=-u
    return p,r,u
objs=[]
def mesh(V,F,m,smooth):
    me=bpy.data.meshes.new('m'); me.from_pydata(V,[],F); me.polygons.foreach_set('use_smooth',[smooth]*len(F)); me.materials.append(m)
    import bmesh; b=bmesh.new(); b.from_mesh(me); 
    if not smooth: bmesh.ops.recalc_face_normals(b,faces=b.faces)
    b.to_mesh(me); b.free(); o=bpy.data.objects.new('m',me); sc.collection.objects.link(o); o.parent=root; objs.append(o)
def sweep(s,t0,t1,sec,m,blade,N=None,k=1):
    if t1-t0<.002: return
    N=N or max(4,int(460*(t1-t0))); n=len(sec); fr=[frame(s,t0+(t1-t0)*i/N,blade) for i in range(N+1)]; V=[];F=[]
    for j in range(n):
        A,B=sec[j],sec[(j+1)%n]; o=len(V)
        for p,r,u in fr: V+=[p+(r*A[0]+u*A[1])*k,p+(r*B[0]+u*B[1])*k]
        F+=[(o+2*i,o+2*i+1,o+2*i+3,o+2*i+2) for i in range(N)]
    mesh(V,F,m,True)
    V=[];F=[]
    for q in (fr[0],fr[-1]): o=len(V); V+=[q[0]+(q[1]*x+q[2]*y)*k for x,y in sec]; F.append(tuple(range(o,o+n)))
    mesh(V,F,m,False)
def rect(w,h,c=.018): return [(w,-h+c),(w,h-c),(w-c,h),(-w+c,h),(-w,h-c),(-w,-h+c),(-w+c,-h),(w-c,-h)]
DIA=[(.17,0),(0,.17),(-.17,0),(0,-.17)]
BL=rect(.045,.2)
def ridged(n=5,h=.21,w=.035,d=.05):
    out=[(w+(d if i%2 else 0),-h+2*h*i/(2*n)) for i in range(2*n+1)]
    return out+[(-w-(d if i%2 else 0),h-2*h*i/(2*n)) for i in range(2*n+1)]
def studs(s,t0,t1,m):   # lozenge pyramids cut into the outside and inside of the blade
    step=.0178; i=0; h=.2
    t=t0; sweep(s,t0,t1,rect(.035,h,.01),m,True)
    V=[];F=[]
    while t+step<=t1+1e-6:
        f=[frame(s,t+step*k/2,True) for k in range(3)]
        for side in(1,-1):
            def P(q,y,d): return q[0]+q[1]*(side*(.036+d))+q[2]*y
            o=len(V); V+=[P(f[0],-h+.0,0),P(f[2],-h,0),P(f[2],h,0),P(f[0],h,0),P(f[1],0,.1)]
            F+=[(o,o+1,o+4),(o+1,o+2,o+4),(o+2,o+3,o+4),(o+3,o,o+4)]
        t+=step
    if F: mesh(V,F,m,False)
def slices(s,t0,t1,m,sec,blade,step=.0166,fill=.8):
    t=t0
    while t<t1-1e-6:
        e=min(t+step*fill,t1); sweep(s,t,e,sec,m,blade,N=4); t+=step
def rungs(g):
    for i in range(2,24):
        t=i/24.
        if t>g: break
        s=i%3; q=(s+1)%3
        A=frame(s,t,True)[0]; B=frame(q,t,True)[0]; mid=(A+B)/2
        for X,Y,k in((A,mid,s),(mid,B,q)):
            d=(Y-X); n=Vector((0,0,1)); o=d.normalized().cross(n)
            w=.028; V=[X+o*w,X+n*w,X-o*w,X-n*w,Y+o*w,Y+n*w,Y-o*w,Y-n*w]
            mesh(V,[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(0,1,2,3),(4,5,6,7)],M[k] if t<LIT[k] else MP[k],False)
import json
D=json.load(open('links.json')); ST=D['S']; ED=D['E']
LITS={'terrain-slab','terrain-vert','terrain-dihedral','terrain-arete','terrain-traverse','terrain-overhang','terrain-prow','holds-jug','holds-sidepull','holds-undercling','holds-crimp','holds-pinch','movement-smearing','movement-flagging','movement-mantle','movement-drop-knee','movement-heel-hook'}
tr=lambda r:.06+r/9*.88
LIT=[tr(6)+.05,tr(4)+.05,tr(4)+.05]
CR=.052; NC=5
CORD=[(CR*math.cos(q*math.pi/4+math.pi/8),CR*math.sin(q*math.pi/4+math.pi/8)) for q in range(8)]
MB=mat('#171326' if L else '#0C0917',.5)
def cords(s,t0,t1,m,ks):
    for k in ks:
        off=(k-(NC-1)/2)*CR*1.86
        e=t1-[.012,.03,0,.04,.02][k] if t1==LIT[s] else t1
        sec=[(x,y+off) for x,y in CORD]
        if e>t0: sweep(s,t0,e,sec,m,True)
def stick(A,B,m,w):
    d=(B-A).normalized(); n=Vector((0,0,1)); o=d.cross(n).normalized(); n=o.cross(d)
    V=[]
    for X in(A,B): V+=[X+(o*math.cos(q*math.pi/3)+n*math.sin(q*math.pi/3))*w for q in range(6)]
    mesh(V,[(q,(q+1)%6,6+(q+1)%6,6+q) for q in range(6)]+[tuple(range(6)),tuple(range(6,12))],m,False)
def node(i,k=.92):
    s,r,_=ST[i]; p,rd,u=frame(s,tr(r),True); return p-rd*(1-k)*R
def links(g):      # g 0..1: the two halves reach for each other; an open link stops short
    if g<=0: return
    for a_,b_ in ED:
        A,B=node(a_),node(b_); on=a_ in LITS and b_ in LITS
        if not(a_ in LITS or b_ in LITS): continue
        mid=(A+B)/2; rch=(1 if on else .5)*g
        for X,i in((A,a_),(B,b_)):
            if i not in LITS: continue
            stick(X,X+(mid-X)*rch,(M if i in LITS else MP)[ST[i][0]],.036 if on else .024)
        if on and g>.98: 
            d=(B-A).normalized(); stick(mid-d*.03,mid+d*.03,MB,.046)
def build(g,lg=1):
    for s in range(3):
        e=min(g,LIT[s]); cords(s,0,e,M[s],range(NC))
        if g>LIT[s]: cords(s,LIT[s],g,MP[s],[2])
    links(lg)
root=bpy.data.objects.new('r',None); sc.collection.objects.link(root)
def area(loc,size,e,c=(1,1,1)):
    l=bpy.data.lights.new('l','AREA'); l.size=size; l.energy=e; l.color=c; o=bpy.data.objects.new('l',l); o.location=loc; o.rotation_euler=(-Vector(loc)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(o)
area((-5,-5,7),2.5,620 if L else 700); area((6,-3,1),2,150,(.85,.8,1)); area((2,6,4),3,160,(.8,.65,1))
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; bg=w.node_tree.nodes['Background']; bg.inputs[0].default_value=(.85,.8,1,1) if L else (.8,.78,.85,1); bg.inputs[1].default_value=.5
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=float(a[4]) if len(a)>4 else 6.3; co=bpy.data.objects.new('c',cam); co.location=(0,-12,2.4); co.rotation_euler=(-co.location).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(co); sc.camera=co
if len(a)>5: co.location.z+=float(a[5])
sc.render.engine='CYCLES'; sc.cycles.use_denoising=True
p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices(); [setattr(d,'use',True) for d in p.devices]; sc.cycles.device='GPU'
sc.render.film_transparent=True; sc.view_settings.view_transform='Standard'; sc.render.image_settings.color_mode='RGBA'
if mode=='still':
    sc.cycles.samples=128; sc.render.resolution_x=750; sc.render.resolution_y=1200; build(1); sc.render.filepath=out; root.rotation_euler[2]=float(a[6]) if len(a)>6 else 0;  bpy.ops.render.render(write_still=True)
    from bpy_extras.object_utils import world_to_camera_view as wc
    bpy.context.view_layer.update(); P={}
    def pr(v): q=wc(sc,co,root.matrix_world@v); return (q.x,1-q.y,q.z)
    for i in ST: P[i]=pr(node(i,1.0))
    for x,y in ED: P[x+'+'+y]=pr((node(x)+node(y))/2)
    json.dump(P,open(out.replace('.png','.json'),'w'))
else:
    sc.cycles.samples=24; sc.cycles.seed=1; sc.render.resolution_x=450; sc.render.resolution_y=720; sc.render.use_persistent_data=False
    GROW,LK,SPIN=24,12,96
    for f in range(GROW+LK+SPIN):
        if f<=GROW+LK:
            for o in objs:
                d=o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(d)
            objs.clear(); x=min(1,(f+1)/GROW); build(1-(1-x)**3,max(0,min(1,(f-GROW)/LK)))
        # spin settles to constant speed; last frame meets the first spin frame
        root.rotation_euler[2]=2*math.pi*(f-GROW-LK)/SPIN
        sc.render.filepath=f'{out}{f:04d}.png'; bpy.ops.render.render(write_still=True)
