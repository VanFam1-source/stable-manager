# Render a contact sheet of the exported GLB: one row per clip, N frames across, side view.
import bpy, sys, os, math
from mathutils import Vector
argv=sys.argv[sys.argv.index('--')+1:]
GLB, OUTDIR = os.path.abspath(argv[0]), os.path.abspath(argv[1])
CLIPS = argv[2].split(',') if len(argv)>2 else ['idle','walk','trot','canter','gallop']
N = int(argv[3]) if len(argv)>3 else 6
VIEW = argv[4] if len(argv)>4 else 'side'
bpy.ops.wm.read_factory_settings(use_empty=True)
scn=bpy.context.scene
bpy.ops.import_scene.gltf(filepath=GLB)
arm=[o for o in scn.objects if o.type=='ARMATURE'][0]
# ground + lights + camera
bpy.ops.mesh.primitive_plane_add(size=40); g=bpy.context.object
gm=bpy.data.materials.new('ground'); gm.use_nodes=True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(0.42,0.33,0.22,1); g.data.materials.append(gm)
w=bpy.data.worlds.new('w'); scn.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs['Color'].default_value=(0.55,0.7,0.95,1); w.node_tree.nodes['Background'].inputs['Strength'].default_value=1.3
sun=bpy.data.objects.new('sun',bpy.data.lights.new('sun','SUN')); sun.data.energy=4.5; sun.rotation_euler=(math.radians(50),math.radians(10),math.radians(-35)); scn.collection.objects.link(sun)
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); scn.collection.objects.link(cam); scn.camera=cam
cam.data.lens=75; scn.view_settings.view_transform='Standard'
target=Vector((0,-0.2,2.0)) if VIEW=='close' else Vector((0,0,1.25))  # glTF +Z forward becomes Blender -Y again
pos={'side':Vector((9,0,1.5)),'three':Vector((6.6,-6.0,2.2)),'chase':Vector((1.6,7.0,2.6)),'front':Vector((1.5,-7.5,1.4)),'close':Vector((3.2,-2.2,2.6))}[VIEW]
cam.location=pos; d=target-pos; cam.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
scn.render.engine='BLENDER_EEVEE'; scn.render.resolution_x=int(os.environ.get('RW',480)); scn.render.resolution_y=int(os.environ.get('RH',360)); scn.render.film_transparent=False
scn.render.image_settings.file_format='PNG'
os.makedirs(OUTDIR,exist_ok=True)
for c in CLIPS:
    act=bpy.data.actions.get(c) or next(a for a in bpy.data.actions if a.name.startswith(c))
    arm.animation_data.action=act
    if hasattr(arm.animation_data,'action_slot') and act.slots: arm.animation_data.action_slot=act.slots[0]
    f0,f1=act.frame_range
    for i in range(N):
        f=f0+(f1-f0)*i/N; scn.frame_set(int(f), subframe=f-int(f))
        scn.render.filepath=os.path.join(OUTDIR,f'{VIEW}_{c}_{i:02d}.png'); bpy.ops.render.render(write_still=True)
print('DONE')
