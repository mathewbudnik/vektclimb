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
sys.path.insert(0,'.'); from data import ST,PR
CR=.047
tg=lambda g:.05+max(g,-.2)/9*.9
ROW={}
z=2.62
for s_ in range(3):
    for k_ in range(6): ROW[(s_,k_)]=z; z-=.285
    z-=.12
objs=[]
def mesh(V,F,m,smooth):
    me=bpy.data.meshes.new('m'); me.from_pydata(V,[],F); me.polygons.foreach_set('use_smooth',[smooth]*len(F)); me.materials.append(m)
    o=bpy.data.objects.new('m',me); sc.collection.objects.link(o); o.parent=root; objs.append(o)
ease=lambda x:0 if x<0 else 1 if x>1 else x*x*x*(x*(6*x-15)+10)
def pt(s,k,t,u):
    tw=1-ease(u/.75)
    an=-(s*2*math.pi/3+t*T*2*math.pi*tw)+.9
    off=(2.5-k)*CR*1.86
    h=Vector((math.cos(an)*R,math.sin(an)*R,-H/2+t*H+off))
    row=s*6+k; v=ease((u-.22-.012*row)/.52)
    f=Vector((-.62+t*2.75,-.2,ROW[(s,k)]))
    # swing down like a lever rather than sliding straight
    a_=v*math.pi/2; q=h*(1-v)+f*v
    return q
def tube(s,k,t0,t1,u,m,r,oct=8):
    if t1-t0<.004: return
    N=max(6,int(110*(t1-t0))); P=[pt(s,k,t0+(t1-t0)*i/N,u) for i in range(N+1)]; V=[];F=[]
    for i,p in enumerate(P):
        tn=(P[min(N,i+1)]-P[max(0,i-1)]).normalized(); o=tn.cross(Vector((0,1,.001))).normalized(); n=o.cross(tn)
        V+=[p+(o*math.cos(q*2*math.pi/oct+.39)+n*math.sin(q*2*math.pi/oct+.39))*r for q in range(oct)]
    for i in range(N): F+=[(i*oct+q,i*oct+(q+1)%oct,(i+1)*oct+(q+1)%oct,(i+1)*oct+q) for q in range(oct)]
    mesh(V,F,m,False); 
    for b in(0,N): mesh([V[b*oct+q] for q in range(oct)],[tuple(range(oct))],m,False)
def stick(A,B,m,w):
    d=(B-A).normalized(); n=Vector((0,0,1)); o=d.cross(n).normalized(); n=o.cross(d); V=[]
    for X in(A,B): V+=[X+(o*math.cos(q*math.pi/3)+n*math.sin(q*math.pi/3))*w for q in range(6)]
    mesh(V,[(q,(q+1)%6,6+(q+1)%6,6+q) for q in range(6)]+[tuple(range(6)),tuple(range(6,12))],m,False)
MB=mat('#171326' if L else '#0C0917',.5)
def build(u):
    for s in range(3):
        for k,(n,so,be) in enumerate(ST[s]):
            rr=CR*(1+.55*ease((u-.5)/.4))
            e=tg(so) if so>=0 else 0.05
            if so>=0: tube(s,k,.0,e,u,M[s],rr)
            if be>so: tube(s,k,e if so>=0 else 0,tg(be),u,M[s],rr*.5)
            if be<0: tube(s,k,0,.02,u,MP[s],rr*.5)
        if u<.5:
            top=max(tg(b) for _,_,b in ST[s]); tube(s,max(range(6),key=lambda q:ST[s][q][2]),top,top+(1-top)*(1-ease(u/.35)),u,MP[s],CR)
    g=1-ease(u/.16)
    if g>.01:
        for (a1,a2),(b1,b2),gr in PR:
            t=tg(gr)-.02; A=pt(a1,a2,t,0); B=pt(b1,b2,t,0); B.z=A.z=(A.z+B.z)/2; mid=(A+B)/2
            for X,c in((A,a1),(B,b1)): stick(X,X+(mid-X)*g,M[c],.034)
            if g>.97: d=(B-A).normalized(); stick(mid-d*.03,mid+d*.03,MB,.046)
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

sc.cycles.samples=24; sc.cycles.seed=1; sc.render.resolution_x=780; sc.render.resolution_y=1200; cam.ortho_scale=6.7
SPIN,UN=30,48
fr=range(SPIN+UN+1) if mode=='anim' else [int(x) for x in mode.split(',')]
for f in fr:
    u=max(0,(f-SPIN)/UN)
    for o in objs: d=o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(d)
    objs.clear(); build(u)
    x=f/(SPIN+10); root.rotation_euler[2]=-1.6*(1-ease(x)) 
    v=ease((u-.15)/.6); co.location=(0,-12,2.4*(1-v)); co.rotation_euler=(-co.location).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=f'{out}{f:03d}.png'; bpy.ops.render.render(write_still=True)
