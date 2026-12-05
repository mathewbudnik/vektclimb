import bpy, sys, json, math, mathutils
argv = sys.argv[sys.argv.index("--")+1:]
src, out = argv
d=json.load(open(out+"/katy-topout.json"))
bpy.ops.wm.read_factory_settings(use_empty=True)
# built wall
R=d["rings"]; n=len(R[0]["outline"])
verts=[(x,y,r["z"]) for r in R for x,y in r["outline"]]
faces=[]
for j in range(len(R)-1):
    for i in range(n): a=j*n+i; b=j*n+(i+1)%n; faces.append((a,b,b+n,a+n))
top=[(len(R)-1)*n+i for i in range(n)]; faces.append(tuple(top))
me=bpy.data.meshes.new("wall"); me.from_pydata(verts,[],faces); me.update()
me.validate(); 
import bmesh; bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
wall=bpy.data.objects.new("VEKT wall",me); bpy.context.scene.collection.objects.link(wall)
mat=bpy.data.materials.new("paper"); mat.diffuse_color=(0.93,0.92,0.88,1); mat.use_nodes=True
mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value=(0.93,0.92,0.88,1); me.materials.append(mat)
# scan
bpy.ops.import_scene.fbx(filepath=src)
scan=[o for o in bpy.data.objects if o.type=='MESH' and o!=wall][0]
bpy.context.view_layer.objects.active=scan
# drop ceiling/column above 4.0 m
bm=bmesh.new(); bm.from_mesh(scan.data); Mw=scan.matrix_world
bmesh.ops.delete(bm,geom=[v for v in bm.verts if (Mw@v.co).z>4.05],context='VERTS'); bm.to_mesh(scan.data); bm.free()
mod=scan.modifiers.new("dec","DECIMATE"); mod.ratio=0.3; bpy.ops.object.modifier_apply(modifier="dec")
for im in bpy.data.images:
    if im.size[0]>2048: im.scale(2048,2048)
print("scan tris",sum(len(p.vertices)-2 for p in scan.data.polygons))
for o,fn in [(wall,"wall.glb"),(scan,"scan-lite.glb")]:
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=out+"/"+fn,export_format='GLB',use_selection=True,export_image_format='JPEG',export_jpeg_quality=80)
# renders
sc=bpy.context.scene; sc.render.engine='BLENDER_WORKBENCH'; sc.render.resolution_x=1000; sc.render.resolution_y=800
sh=sc.display.shading; sh.light='STUDIO'; sh.show_object_outline=True; sh.object_outline_color=(0.1,0.08,0.15)
cd=bpy.data.cameras.new("c"); cd.type='ORTHO'; cd.ortho_scale=11; cam=bpy.data.objects.new("c",cd); sc.collection.objects.link(cam); sc.camera=cam
c=mathutils.Vector((0,0.3,1.9))
for vn,(x,y,z) in {"sw":(-14,-14,11.4),"ne":(14,14,11.4)}.items():
    cam.location=c+mathutils.Vector((x,y,z)); cam.rotation_euler=(c-cam.location).to_track_quat('-Z','Y').to_euler()
    for show,tag,ct in [((scan,),"scan",'TEXTURE'),((wall,),"wall",'MATERIAL')]:
        for o in (scan,wall): o.hide_render = o not in show
        sh.color_type=ct; sh.light='FLAT' if tag=="scan" else 'STUDIO'
        sc.render.filepath=f"{out}/cmp-{vn}-{tag}.png"; bpy.ops.render.render(write_still=True)
