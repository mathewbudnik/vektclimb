import bpy, sys, mathutils
argv = sys.argv[sys.argv.index("--")+1:]
src, out = argv
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src)
for o in bpy.data.objects:
    print("OBJ", o.name, o.type, tuple(round(v,3) for v in o.dimensions), "loc", tuple(round(v,3) for v in o.location), "rot", tuple(round(v,3) for v in o.rotation_euler), "scale", tuple(round(v,3) for v in o.scale))
    if o.type=='MESH':
        m=o.data; print("  verts",len(m.vertices),"faces",len(m.polygons),"uv",len(m.uv_layers),"mats",[s.material.name if s.material else None for s in o.material_slots])
        ws=[o.matrix_world@v.co for v in m.vertices]
        mn=[min(w[i] for w in ws) for i in range(3)]; mx=[max(w[i] for w in ws) for i in range(3)]
        print("  world min",[round(x,3) for x in mn],"max",[round(x,3) for x in mx])
for im in bpy.data.images: print("IMG", im.name, im.size[:], im.filepath, im.packed_file is not None)
bpy.ops.export_scene.gltf(filepath=out+"/scan.glb", export_format='GLB')
