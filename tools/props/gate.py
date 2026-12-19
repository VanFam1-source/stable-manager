# Starting gate with opening front doors, built by script.
# Run: Blender -b --factory-startup --python scripts/gate.py -- out/starting_gate.glb [stalls] [pitch metres]
# glTF result: stalls side by side along X, centred on x = 0, stall 1 at +X; horses face +Z (front doors on +Z);
# ground at y = 0, metres. Clip "open": the front doors swing out in 0.45 s.
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'out/starting_gate.glb')
N = int(argv[1]) if len(argv) > 1 else 8
PITCH = float(argv[2]) if len(argv) > 2 else 1.5
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)

bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene; scn.render.fps = 30
D = bpy.data

SW = PITCH      # stall width, post centre to post centre
# Stall numbering: stall 1 is at +X (the inside rail when the track runs counter-clockwise), stall N at -X.
DEPTH = 3.2     # front (y = -DEPTH/2, toward -Y = forward) to back
H = 3.05        # top beam height
P = 0.10        # post size
W = N * SW
FY, BY = -DEPTH / 2, DEPTH / 2   # Blender -Y is the horse's forward

def mat(name, rgb, rough=0.5, metal=0.0, img=None):
    m = D.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if img:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = D.images.load(img)
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    return m
M_FRAME = mat('GateFrame', (0.86, 0.87, 0.88), 0.35, 0.6)
M_PAD = mat('GatePadding', (0.06, 0.16, 0.42), 0.6)
M_DOOR = mat('GateDoor', (0.93, 0.93, 0.93), 0.4, 0.3)
M_DOORPANEL = mat('GateDoorPanel', (0.06, 0.16, 0.42), 0.55)
M_TYRE = mat('GateTyre', (0.04, 0.04, 0.04), 0.8)
M_WALK = mat('GateWalkway', (0.35, 0.36, 0.38), 0.8, 0.4)

# number plates atlas: N cells across one strip
os.makedirs(os.path.join(ROOT, 'tex'), exist_ok=True)
atlas = os.path.join(ROOT, 'tex', 'gate_numbers.png')
import subprocess  # Blender's Python has no PIL: draw the number strip with the system python
subprocess.run(['python3', os.path.join(HERE, 'gate_numbers.py'), atlas, str(N)], check=True)
M_PLATE = mat('GateNumbers', (1, 1, 1), 0.5, img=atlas)

parts = {}   # material -> list of objects to join
def box(name, ctr, size, m, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=ctr); o = bpy.context.object; o.name = name
    o.scale = size; bpy.ops.object.transform_apply(scale=True)
    if bevel:
        bv = o.modifiers.new('B', 'BEVEL'); bv.width = bevel; bv.segments = 1
        bpy.ops.object.modifier_apply(modifier='B')
    o.data.materials.append(m); parts.setdefault(m.name, []).append(o); return o
def cyl(name, a, b, r, m, verts=12):
    d = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d.length, location=(a + b) / 2)
    o = bpy.context.object; o.name = name
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); bpy.ops.object.transform_apply(rotation=True)
    o.data.materials.append(m); parts.setdefault(m.name, []).append(o); return o

x0 = -W / 2
# posts at every partition, front and back, plus top beams
for i in range(N + 1):
    x = x0 + i * SW
    for y in (FY, BY):
        box(f'post{i}{y}', (x, y, H / 2), (P, P, H), M_FRAME, 0.01)
    # side rails along each partition (top and mid)
    box(f'topside{i}', (x, 0, H - 0.06), (P * 0.8, DEPTH, 0.1), M_FRAME, 0.01)
    # padded partition between stalls (and at the ends)
    box(f'pad{i}', (x, 0, 1.25), (0.16, DEPTH - 0.3, 1.5), M_PAD, 0.05)
for y in (FY, BY):
    box(f'beam{y}', (0, y, H - 0.06), (W + P, 0.14, 0.14), M_FRAME, 0.01)
    box(f'beam_low{y}', (0, y, H - 0.55), (W + P, 0.10, 0.10), M_FRAME, 0.01)
# roof-line truss: diagonal braces between the beams over each stall
for i in range(N):
    xa, xb = x0 + i * SW, x0 + (i + 1) * SW
    for y in (FY, BY):
        cyl(f'brace{i}{y}', Vector((xa, y, H - 0.55)), Vector((xb, y, H - 0.06)), 0.025, M_FRAME, 6)
# walkway on top, with handrail
box('walk', (0, 0, H + 0.04), (W + 0.4, DEPTH * 0.55, 0.05), M_WALK)
for y in (-DEPTH * 0.27, DEPTH * 0.27):
    cyl(f'hand{y}', Vector((-W / 2 - 0.2, y, H + 0.95)), Vector((W / 2 + 0.2, y, H + 0.95)), 0.025, M_FRAME, 6)
    for i in range(0, N + 1, 2):
        cyl(f'hp{i}{y}', Vector((x0 + i * SW, y, H + 0.05)), Vector((x0 + i * SW, y, H + 0.95)), 0.022, M_FRAME, 6)
# rear doors: closed bars
for i in range(N):
    xc = x0 + (i + 0.5) * SW
    for z in (1.0, 1.55):
        box(f'rear{i}{z}', (xc, BY, z), (SW - P - 0.04, 0.06, 0.08), M_FRAME, 0.01)
# end frames: big wheels (the gate is towed into place)
for side in (-1, 1):
    xe = side * (W / 2 + 0.35)
    box(f'endframe{side}', (xe - side * 0.15, 0, 0.75), (0.12, DEPTH * 0.9, 0.12), M_FRAME, 0.01)
    for y in (FY + 0.6, BY - 0.6):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.42, minor_radius=0.16, major_segments=18, minor_segments=6, location=(xe, y, 0.58))
        t = bpy.context.object; t.rotation_euler = (0, math.pi / 2, 0); bpy.ops.object.transform_apply(rotation=True)
        t.data.materials.append(M_TYRE); parts.setdefault(M_TYRE.name, []).append(t)
        cyl(f'hub{side}{y}', Vector((xe - 0.12, y, 0.58)), Vector((xe + 0.12, y, 0.58)), 0.28, M_FRAME, 16)
# number plates over each front stall, facing forward (-Y), UV into the atlas
for i in range(N):
    xc = x0 + (i + 0.5) * SW
    bpy.ops.mesh.primitive_plane_add(size=1, location=(xc, FY - 0.08, H - 0.3))
    pl = bpy.context.object; pl.scale = (0.5, 0.42, 1); pl.rotation_euler = (math.pi / 2, 0, 0)
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    uv = pl.data.uv_layers[0]
    for li, loop in enumerate(pl.data.loops):
        co = pl.data.vertices[loop.vertex_index].co
        u = (co.x - (xc - 0.25)) / 0.5; v = (co.z - (H - 0.3 - 0.21)) / 0.42
        uv.data[li].uv = ((N - 1 - i + u) / N, v)  # position i (from -X) is stall N - i
    pl.data.materials.append(M_PLATE); parts.setdefault(M_PLATE.name, []).append(pl)

# join static parts into one mesh
static = []
for mname, objs in parts.items():
    for o in objs:
        for p in o.data.polygons: p.use_smooth = False
    static += objs
bpy.ops.object.select_all(action='DESELECT')
for o in static: o.select_set(True)
bpy.context.view_layer.objects.active = static[0]; bpy.ops.object.join()
gate = bpy.context.object; gate.name = 'GateFrame'

# front doors: two leaves per stall, hinged at the posts, swinging outward (forward)
root = D.objects.new('StartingGate', None); scn.collection.objects.link(root)
gate.parent = root
leaf_w = (SW - P) / 2 - 0.01
doors = []
def make_leaf(name):
    bm = bmesh.new()
    def add_box(c, s):
        r = bmesh.ops.create_cube(bm, size=1.0)
        for v in r['verts']: v.co = Vector((v.co.x * s[0] + c[0], v.co.y * s[1] + c[1], v.co.z * s[2] + c[2]))
    z0, z1 = 0.35, 2.05
    add_box((leaf_w / 2, 0, z0 + 0.03), (leaf_w, 0.05, 0.06))          # bottom rail
    add_box((leaf_w / 2, 0, z1 - 0.03), (leaf_w, 0.05, 0.06))          # top rail
    add_box((0.03, 0, (z0 + z1) / 2), (0.06, 0.05, z1 - z0))           # hinge stile
    add_box((leaf_w - 0.03, 0, (z0 + z1) / 2), (0.06, 0.05, z1 - z0))  # closing stile
    for z in (1.25, 1.55, 1.8):
        add_box((leaf_w / 2, 0, z), (leaf_w - 0.06, 0.03, 0.035))       # upper bars
    me = D.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(M_DOOR)
    # padded lower panel, second material
    bm = bmesh.new(); bm.from_mesh(me)
    r = bmesh.ops.create_cube(bm, size=1.0)
    for v in r['verts']: v.co = Vector((v.co.x * (leaf_w - 0.08) + leaf_w / 2, v.co.y * 0.06, v.co.z * 0.7 + 0.75))
    for f in bm.faces:
        if all(v in r['verts'] for v in f.verts): f.material_index = 1
    bm.to_mesh(me); bm.free(); me.materials.append(M_DOORPANEL)
    return D.objects.new(name, me)
for i in range(N):
    xl, xr = x0 + i * SW + P / 2 + 0.005, x0 + (i + 1) * SW - P / 2 - 0.005
    for side, hx in (('L', xl), ('R', xr)):
        o = make_leaf(f'Door_{N - i}_{side}'); scn.collection.objects.link(o)
        o.parent = root; o.location = (hx, FY - 0.04, 0)
        if side == 'R': o.scale = (-1, 1, 1)   # mirrored leaf, extends toward -X
        o.rotation_mode = 'XYZ'; doors.append((o, side))
# mirrored leaves: bake the mirror into the mesh so glTF gets a clean transform
for o, side in doors:
    if side == 'R':
        me = o.data.copy(); o.data = me
        for v in me.vertices: v.co.x = -v.co.x
        me.flip_normals(); o.scale = (1, 1, 1)

# clip: closed at 0, open by 0.45 s (14 frames), with a small bounce
act = D.actions.new('open')
keys = [(0, 0.0), (2, 0.0), (10, 1.0), (13, 0.94), (16, 1.0)]
for o, side in doors:
    o.animation_data_create(); o.animation_data.action = act
    for f, k in keys:
        a = k * math.radians(100) * (-1 if side == 'L' else 1)   # both leaves swing forward (-Y)
        o.rotation_euler = (0, 0, a); o.keyframe_insert('rotation_euler', frame=f + 1)
scn.frame_start, scn.frame_end = 1, 17
for o, _ in doors: o.rotation_euler = (0, 0, 0)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=OUT.replace('.glb', '.blend'))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_animations=True,
                          export_animation_mode='ACTIONS', export_merge_animation='ACTION', export_force_sampling=True, export_yup=True)
print('WROTE', OUT, os.path.getsize(OUT))
