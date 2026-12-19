import bpy, sys, os, math
from mathutils import Vector
argv=sys.argv[sys.argv.index('--')+1:]; GLB, OUT = os.path.abspath(argv[0]), os.path.abspath(argv[1])
bpy.ops.wm.read_factory_settings(use_empty=True); scn=bpy.context.scene
bpy.ops.import_scene.gltf(filepath=GLB)
print('VERTS', sum(len(o.data.vertices) for o in scn.objects if o.type=='MESH'), 'OBJS', len([o for o in scn.objects if o.type=='MESH']))
bpy.ops.mesh.primitive_plane_add(size=60); g=bpy.context.object
gm=bpy.data.materials.new('g'); gm.use_nodes=True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(0.45,0.34,0.22,1); g.data.materials.append(gm)
w=bpy.data.worlds.new('w'); scn.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs['Color'].default_value=(0.55,0.7,0.95,1); w.node_tree.nodes['Background'].inputs['Strength'].default_value=1.2
sun=bpy.data.objects.new('sun',bpy.data.lights.new('sun','SUN')); sun.data.energy=4; sun.rotation_euler=(math.radians(50),0,math.radians(-30)); scn.collection.objects.link(sun)
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); scn.collection.objects.link(cam); scn.camera=cam; cam.data.lens=35
scn.view_settings.view_transform='Standard'; scn.render.engine='BLENDER_EEVEE'; scn.render.resolution_x=800; scn.render.resolution_y=500
acts=[a for a in bpy.data.actions]
for o in scn.objects:
    if o.animation_data and acts: o.animation_data.action=acts[0]
for tag,frame,pos in (('closed',1,(7,-9,3.5)),('open',17,(7,-9,3.5)),('rear',17,(-6,9,5))):
    scn.frame_set(frame); cam.location=pos; d=Vector((0,0,1.4))-Vector(pos); cam.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
    scn.render.filepath=f'{OUT}_{tag}.png'; bpy.ops.render.render(write_still=True)
