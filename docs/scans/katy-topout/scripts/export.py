import bpy, sys, numpy as np
argv = sys.argv[sys.argv.index("--")+1:]
src, out = argv
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src)
o=[o for o in bpy.data.objects if o.type=='MESH'][0]; m=o.data
v=np.empty(len(m.vertices)*3); m.vertices.foreach_get('co',v); v=v.reshape(-1,3)
M=np.array(o.matrix_world); v=(np.c_[v,np.ones(len(v))]@M.T)[:,:3]
m.calc_loop_triangles(); t=np.empty(len(m.loop_triangles)*3,dtype=np.int64); m.loop_triangles.foreach_get('vertices',t)
np.savez(out+"/mesh.npz",v=v,f=t.reshape(-1,3))
