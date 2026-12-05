import bpy, math, sys
from mathutils import Vector
a=sys.argv[sys.argv.index('--')+1:]; look,out,theme=a[0],a[1],a[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
lin=lambda c:(lambda c:c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4)(c/255)
rgb=lambda h:(*(lin(int(h[i:i+2],16)) for i in(1,3,5)),1)
COL=['#6F00FF','#F15060','#E5D849'] if theme=='light' else ['#8A35FF','#FF6B7B','#E5D849']
def mat(h,rough,metal=0,coat=0):
    m=bpy.data.materials.new(h); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=rgb(h); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal; b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.08
    return m
H,R,T=5.4,1.15,1.5
prog=len(a)>3
def cen(s,t): 
    an=-(s*2*math.pi/3+t*T*2*math.pi)+.9
    return Vector((math.cos(an)*R,math.sin(an)*R,-H/2+t*H)),an
# cross-section polygons in (radial, along-height-normal) units
def section(k):
    if k=='blade': w,h=.045,.2;c=.02
    elif k=='bar': w,h=.13,.13;c=.028
    if k=='diamond': return [(.17,0),(0,.17),(-.17,0),(0,-.17)]
    return [(w,-h+c),(w,h-c),(w-c,h),(-w+c,h),(-w,h-c),(-w,-h+c),(-w+c,-h),(w-c,-h)]
def strand(s,m,t0=0,t1=1,scale=1,taper=0):
    N=520; sec=[(x*scale,y*scale) for x,y in section(look)]; V=[];F=[];sm=[]
    frames=[]
    for i in range(N+1):
        t=t0+(t1-t0)*i/N; p,an=cen(s,t); rad=Vector((math.cos(an),math.sin(an),0))
        tan=Vector((math.sin(an)*R*T*2*math.pi,-math.cos(an)*R*T*2*math.pi,H)).normalized()
        # blade stands vertical like a banner; others follow the curve
        up=Vector((0,0,1)) if look=='blade' else tan.cross(rad)*-1
        if up.z<0: up=-up
        k=1 if not taper else .4+.6*min(1,(t1-t)/taper); frames.append((p,rad*k,up*k))
    n=len(sec)
    for j in range(n):           # separate strips = hard edge across, smooth along
        A,B=sec[j],sec[(j+1)%n]; o=len(V)
        for p,r,u in frames: V+= [p+r*A[0]+u*A[1], p+r*B[0]+u*B[1]]
        for i in range(N): F.append((o+2*i,o+2*i+1,o+2*i+3,o+2*i+2)); sm.append(True)
    for fr in (frames[0],frames[-1]):
        o=len(V); V+=[fr[0]+fr[1]*x+fr[2]*y for x,y in sec]; F.append(tuple(range(o,o+n))); sm.append(False)
    me=bpy.data.meshes.new('s'); me.from_pydata(V,[],F); me.polygons.foreach_set('use_smooth',sm); me.materials.append(m)
    import bmesh; b=bmesh.new(); b.from_mesh(me); b.to_mesh(me)
    sc.collection.objects.link(bpy.data.objects.new('s',me))
PALE=['#B9A0F5','#E9A9BC','#D9D3B0'] if theme=='light' else ['#3A2566','#57304A','#4A4632']
LIT=[.72,.45,.3]
for s in range(3):
    m=mat(COL[s],.55)
    if prog:
        strand(s,m,0,LIT[s],1,.07); strand(s,mat(PALE[s],.8),LIT[s],1,.4)
    else: strand(s,m)
def area(loc,size,e,c=(1,1,1)):
    l=bpy.data.lights.new('l','AREA'); l.size=size; l.energy=e; l.color=c; o=bpy.data.objects.new('l',l); o.location=loc; o.rotation_euler=(-Vector(loc)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(o)
area((-5,-5,7),4,520 if theme=='light' else 640); area((6,-3,1),3,150,(.8,.75,1)); area((2,6,4),3,160,(.75,.6,1))
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.85,.8,1,1) if theme=='light' else (.8,.78,.85,1); w.node_tree.nodes['Background'].inputs[1].default_value=.62 if theme=='light' else .75
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=6.3; co=bpy.data.objects.new('c',cam); co.location=(0,-12,2.4); co.rotation_euler=(Vector((0,0,0))-co.location).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(co); sc.camera=co
sc.render.engine='CYCLES'; sc.cycles.samples=160; sc.cycles.use_denoising=True
try:
    p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices(); [setattr(d,'use',True) for d in p.devices]; sc.cycles.device='GPU'
except Exception as e: print('CPU',e)
sc.render.film_transparent=True; sc.view_settings.view_transform='Standard'; sc.render.resolution_x=900; sc.render.resolution_y=1200; sc.render.filepath=out; sc.render.image_settings.color_mode='RGBA'
bpy.ops.render.render(write_still=True)
