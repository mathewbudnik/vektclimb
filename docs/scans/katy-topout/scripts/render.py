import bpy, sys, math, mathutils
argv = sys.argv[sys.argv.index("--")+1:]
src, out = argv
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src)
sc=bpy.context.scene; sc.render.engine='BLENDER_WORKBENCH'
sc.display.shading.light='FLAT'; sc.display.shading.color_type='TEXTURE'
sc.render.resolution_x=900; sc.render.resolution_y=900
cam_d=bpy.data.cameras.new("c"); cam_d.type='ORTHO'; cam_d.ortho_scale=10
cam=bpy.data.objects.new("c",cam_d); sc.collection.objects.link(cam); sc.camera=cam
c=mathutils.Vector((-0.3,-0.1,3.6))
views={"top":(0,0,20),"front":(0,-20,0),"back":(0,20,0),"left":(-20,0,0),"right":(20,0,0),"iso":(14,-14,12)}
for n,(x,y,z) in views.items():
    cam.location=c+mathutils.Vector((x,y,z))
    d=c-cam.location; cam.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=f"{out}/view-{n}.png"; bpy.ops.render.render(write_still=True)
