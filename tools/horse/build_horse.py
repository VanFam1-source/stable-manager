# Build the game horse from the CC0 "Rigged Horse" (Lyndon Daniels, OpenGameArt).
# Run: Blender -b --disable-autoexec downloads/oga/riggedHorse.blend --python scripts/build_horse.py -- out/horse.glb
# Steps: clean scene, rename + re-root the rig, skin mane/tail/eyes, rebuild materials,
# scale to metres, author procedural gait clips, export GLB.
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix, Quaternion

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import gaits  # procedural gait definitions
import importlib; importlib.reload(gaits)

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else os.path.join(ROOT, 'out', 'horse.glb'))
SAVE_BLEND = OUT.replace('.glb', '.blend')
FPS = 30
SCALE = 0.21  # source units -> metres (withers about 1.6 m)

D = bpy.data
scn = bpy.context.scene
scn.render.fps = FPS

# ---------- 1. clean up ----------
for o in list(D.objects):
    if o.type in ('CAMERA', 'LIGHT'):
        D.objects.remove(o, do_unlink=True)
arm = D.objects['Armature']
body = D.objects['Plane']
mane = D.objects['BezierCurve']
tail = D.objects['BezierCurve.005']
eyes = [D.objects['Sphere'], D.objects['Sphere.002']]
body.name, mane.name, tail.name = 'HorseBody', 'HorseMane', 'HorseTail'
arm.name = arm.data.name = 'HorseRig'

def select_only(objs, active=None):
    if bpy.context.object and bpy.context.object.mode != 'OBJECT':
        bpy.ops.object.mode_set(mode='OBJECT')
    for o in bpy.context.view_layer.objects: o.select_set(False)
    for o in objs:
        o.hide_set(False); o.hide_viewport = False; o.hide_select = False; o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]

# unparent body keeping transform, then bake all object transforms (plus the metre scale) into data
meshes = [body, mane, tail] + eyes
for o in meshes:
    mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
for o in meshes + [arm]:
    o.matrix_world = Matrix.Scale(SCALE, 4) @ o.matrix_world
select_only(meshes + [arm])
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# drop to ground and centre on x
zmin = min((v.co.z for v in body.data.vertices))
shift = Vector((0, 0, -zmin))
for o in meshes + [arm]:
    o.location += shift
select_only(meshes + [arm])
bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

# ---------- 2. rig: rename bones by real side, add a root ----------
# Horse faces -Y, so its left side is +X. The source names L/R inconsistently.
select_only([arm]); bpy.ops.object.mode_set(mode='EDIT')
eb = arm.data.edit_bones
def side(b): return 'L' if (b.head.x + b.tail.x) / 2 > 0 else 'R'
plan = {'Bone': 'Back', 'Bone.001': 'Neck', 'Bone.002': 'Head', 'Bone.003': 'TailBase', 'Bone.004': 'Tail'}
for src in ('Bone.001_L', 'Bone.001_R'): plan[src] = 'Ear_' + side(eb[src])
for s in ('L', 'R'):
    plan[f'Bone_{s}'] = 'FrontShoulder_' + side(eb[f'Bone_{s}.001'])
    plan[f'Bone_{s}.001'] = 'FrontForearm_' + side(eb[f'Bone_{s}.001'])
    plan[f'Bone_{s}.002'] = 'FrontCannon_' + side(eb[f'Bone_{s}.001'])
    plan[f'Bone_{s}.003'] = 'HindThigh_' + side(eb[f'Bone_{s}.004'])
    plan[f'Bone_{s}.004'] = 'HindGaskin_' + side(eb[f'Bone_{s}.004'])
    plan[f'Bone_{s}.005'] = 'HindCannon_' + side(eb[f'Bone_{s}.004'])
hip = eb['Bone'].head.copy()
root = eb.new('Root'); root.head = hip; root.tail = hip + Vector((0, 0, 0.35)); root.roll = 0
for n in ('Bone', 'Bone_L.003', 'Bone_R.003', 'Bone.003'):
    eb[n].parent = root; eb[n].use_connect = False
bpy.ops.object.mode_set(mode='OBJECT')
for src, dst in plan.items():
    arm.data.bones[src].name = dst  # renames matching vertex groups on skinned children too
# keep vertex groups in step even if the rename did not reach the mesh
for src, dst in plan.items():
    g = body.vertex_groups.get(src)
    if g: g.name = dst

# ---------- 2b. reshape the draft horse toward a thoroughbred ----------
# Longer, finer legs; narrower, shallower barrel; smaller head. Applied to rest mesh and bones alike.
RS = dict(LEG_Z=float(os.environ.get('LEG_Z', 0.95)), LEG_STRETCH=float(os.environ.get('LEG_STRETCH', 1.22)),
          BODY_W=float(os.environ.get('BODY_W', 0.84)), LEG_SLIM=float(os.environ.get('LEG_SLIM', 0.8)),
          HEAD=float(os.environ.get('HEAD', 0.86)), NECK_W=float(os.environ.get('NECK_W', 0.85)))
if os.environ.get('NO_RESHAPE') != '1':
    LZ, ST = RS['LEG_Z'], RS['LEG_STRETCH']
    def g_stretch(p):  # vertical: stretch everything below LEG_Z, lift the rest
        z = p.z * ST if p.z < LZ else p.z + LZ * (ST - 1)
        return Vector((p.x, p.y, z))
    def g_width(p):    # narrow the body above the legs, blending in over 0.25 m
        t = max(0.0, min(1.0, (p.z - (LZ - 0.25)) / 0.25))
        return Vector((p.x * (1 - t * (1 - RS['BODY_W'])), p.y, p.z))
    bones0 = {b.name: (b.head_local.copy(), b.tail_local.copy()) for b in arm.data.bones}
    head_pivot = bones0['Head'][0]
    leg_bones = [n for n in bones0 if n.startswith(('Front', 'Hind')) and not n.startswith(('FrontShoulder', 'HindThigh'))]
    def axis_closest(p, n):
        a, b = bones0[n]; ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared)); return a + ab * t
    def reshape_point(p, wmap):
        q = p.copy()
        # finer lower legs: pull toward the bone axis, weighted by leg-bone influence
        wl = sum(wmap.get(n, 0) for n in leg_bones)
        if wl > 0:
            ctr = sum((axis_closest(p, n) * wmap.get(n, 0) for n in leg_bones), Vector()) / wl
            off = q - ctr; off.z = 0
            q -= off * (1 - RS['LEG_SLIM']) * min(1.0, wl)
        # neck thinner side to side
        wn = wmap.get('Neck', 0)
        q.x -= q.x * (1 - RS['NECK_W']) * wn
        # smaller head about the poll
        wh = wmap.get('Head', 0) + wmap.get('Ear_L', 0) + wmap.get('Ear_R', 0)
        if wh > 0:
            q = q.lerp(head_pivot + (q - head_pivot) * RS['HEAD'], min(1.0, wh))
        return g_width(g_stretch(q))
    # mesh (body uses its weights; hair and eyes use nearest-bone guesses)
    names = {g.index: g.name for g in body.vertex_groups}
    for v in body.data.vertices:
        w = {}
        for ge in v.groups: w[names[ge.group]] = w.get(names[ge.group], 0) + ge.weight
        v.co = reshape_point(v.co, w)
    for o in [mane] + eyes:
        for v in o.data.vertices:
            d = (v.co - head_pivot).length
            v.co = reshape_point(v.co, {'Head': 1.0 if (o in eyes or v.co.y < head_pivot.y) else 0.0})
    for v in tail.data.vertices: v.co = reshape_point(v.co, {})
    # bones: same transform at head and tail
    select_only([arm]); bpy.ops.object.mode_set(mode='EDIT')
    for b in arm.data.edit_bones:
        if b.name not in bones0: continue
        hw = {'Head': 1.0} if b.name in ('Ear_L', 'Ear_R') else {}
        tw = {'Head': 1.0} if b.name in ('Head', 'Ear_L', 'Ear_R') else {}
        h, t = bones0[b.name]
        b.head = reshape_point(h, hw); b.tail = reshape_point(t, tw)
    bpy.ops.object.mode_set(mode='OBJECT')
    print('RESHAPE', RS)

# ---------- 3. skin mane, tail and eyes ----------
def seg_dist(p, a, b):
    ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared)); return (a + ab * t - p).length
def skin_by_distance(obj, bone_names, power=4):
    bones = [(n, arm.data.bones[n].head_local.copy(), arm.data.bones[n].tail_local.copy()) for n in bone_names]
    groups = {n: obj.vertex_groups.new(name=n) for n in bone_names}
    for v in obj.data.vertices:
        ds = sorted(((seg_dist(v.co, a, b), n) for n, a, b in bones))[:2]
        ws = [(1.0 / max(d, 1e-4) ** power, n) for d, n in ds]
        tot = sum(w for w, _ in ws)
        for w, n in ws: groups[n].add([v.index], w / tot, 'REPLACE')
skin_by_distance(mane, ['Back', 'Neck', 'Head'])
skin_by_distance(tail, ['TailBase', 'Tail'])
for e in eyes:
    g = e.vertex_groups.new(name='Head'); g.add([v.index for v in e.data.vertices], 1.0, 'REPLACE')

# ---------- 4. materials ----------
def tex_material(name, img_file, normal_file=None, alpha=False, rough=0.55, tint=None):
    m = D.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    bsdf.inputs['Roughness'].default_value = rough
    img = D.images.load(os.path.join(ROOT, 'tex', img_file)); tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = img
    if tint:  # exported as baseColorFactor: the game can swap it per horse
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1.0; mix.inputs[7].default_value = (*tint, 1.0)
        nt.links.new(tx.outputs['Color'], mix.inputs[6]); nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
    else:
        nt.links.new(tx.outputs['Color'], bsdf.inputs['Base Color'])
    if alpha:
        nt.links.new(tx.outputs['Alpha'], bsdf.inputs['Alpha'])
        m.surface_render_method = 'DITHERED'
    if normal_file:
        n_img = D.images.load(os.path.join(ROOT, 'tex', normal_file)); n_img.colorspace_settings.name = 'Non-Color'
        ntx = nt.nodes.new('ShaderNodeTexImage'); ntx.image = n_img
        nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = 0.8
        nt.links.new(ntx.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    return m
m_coat = tex_material('Coat', 'horse_coat.jpg', 'horse_normal.jpg', rough=0.5, tint=(0.50, 0.21, 0.08))  # bay
m_hair = tex_material('ManeTail', 'horse_hair.png', alpha=True, rough=0.7, tint=(0.16, 0.10, 0.07))  # black points
m_eye = tex_material('Eye', 'horse_eye.jpg', rough=0.15)
for o, m in ((body, m_coat), (mane, m_hair), (tail, m_hair), (eyes[0], m_eye), (eyes[1], m_eye)):
    o.data.materials.clear(); o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth = True

# one skinned mesh: body + eyes + mane + tail
for o in meshes:
    for mod in list(o.modifiers): o.modifiers.remove(mod)
select_only(meshes, body); bpy.ops.object.join()
body.name = 'Horse'
body.parent = arm
mod = body.modifiers.new('Armature', 'ARMATURE'); mod.object = arm
# drop empty/orphan groups
for g in list(body.vertex_groups):
    if g.name not in arm.data.bones: body.vertex_groups.remove(g)

# ---------- 4b. jockey, tack, reins ----------
import jockey; importlib.reload(jockey)
WITH_JOCKEY = os.environ.get('NO_JOCKEY') != '1'
rider = jockey.build(arm, body, select_only) if WITH_JOCKEY else None

# ---------- 5. animation ----------
# Hoof planting: during stance each hoof slides back in a straight line on the ground at the
# gait's ground speed (stride / clip length), so the game can match leg speed to run speed.
LEGS = {'Front_L': ('FrontForearm_L', 'FrontCannon_L', -1), 'Front_R': ('FrontForearm_R', 'FrontCannon_R', -1),
        'Hind_L': ('HindGaskin_L', 'HindCannon_L', 1), 'Hind_R': ('HindGaskin_R', 'HindCannon_R', 1)}
def _two_bone(root, target, l1, l2, pole):
    d = target - root; dist = min(d.length, l1 + l2 - 1e-4); dn = d.normalized()
    a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist); h = math.sqrt(max(l1 * l1 - a * a, 0))
    side = pole - dn * pole.dot(dn); side.normalize()
    return root + dn * a + side * h, root + dn * dist
def _place(pb, head, tail):
    R0 = pb.bone.matrix_local.to_3x3(); q = R0.col[1].normalized().rotation_difference((tail - head).normalized())
    M = (q.to_matrix() @ R0).to_4x4(); M.translation = head; pb.matrix = M
def plant_hooves(pose, clip):
    duty, stride = pose['duty'], pose['stride']
    travel = stride * duty
    bpy.context.view_layer.update()
    pbs = arm.pose.bones
    for leg, (b1, b2, pole_y) in LEGS.items():
        lp = pose['legs'][leg]
        if lp < duty: w, s = 1.0, lp / duty                       # stance
        elif lp > 1 - 0.15: w, s = gaits.ease((lp - (1 - 0.15)) / 0.15), 0.0   # reaching for the next strike
        elif lp < duty + 0.18: w, s = 1 - gaits.ease((lp - duty) / 0.18), 1.0  # lifting off
        else: continue
        p1, p2 = pbs[b1], pbs[b2]
        rest_hoof = p2.bone.tail_local
        target = Vector((rest_hoof.x, rest_hoof.y - travel / 2 + travel * s, rest_hoof.z))
        fk = (p1.rotation_quaternion.copy(), p2.rotation_quaternion.copy())
        root = p1.head.copy()
        l1 = (p1.bone.tail_local - p1.bone.head_local).length; l2 = (p2.bone.tail_local - p2.bone.head_local).length
        knee, end = _two_bone(root, target, l1, l2, Vector((0, pole_y, 0)))
        _place(p1, root, knee); bpy.context.view_layer.update()
        _place(p2, knee, end); bpy.context.view_layer.update()
        ik = (p1.rotation_quaternion.copy(), p2.rotation_quaternion.copy())
        p1.rotation_quaternion = fk[0].slerp(ik[0], w); p2.rotation_quaternion = fk[1].slerp(ik[1], w)
        p1.location = Vector(); p2.location = Vector()
    bpy.context.view_layer.update()

arm.rotation_mode = 'QUATERNION'
for pb in arm.pose.bones:
    for c in list(pb.constraints): pb.constraints.remove(c)  # leftover target-less IK
for pb in arm.pose.bones: pb.rotation_mode = 'QUATERNION'
for a in list(D.actions): D.actions.remove(a)
arm.animation_data_create()
for clip in gaits.CLIPS:
    act = D.actions.new(clip['name']); act.use_fake_user = True
    arm.animation_data.action = act
    n = int(round(clip['seconds'] * FPS))
    for f in range(n + 1):
        pose = gaits.pose(clip, (f % n) / n)
        for pb in arm.pose.bones:
            if pb.name.startswith('J_'): continue
            rest = pb.bone.matrix_local.to_3x3()
            ang = pose['rot'].get(pb.name, (0, 0, 0))  # armature-space euler (x pitch, y roll, z yaw)
            q_arm = (Quaternion((0, 0, 1), ang[2]) @ Quaternion((0, 1, 0), ang[1]) @ Quaternion((1, 0, 0), ang[0]))
            pb.rotation_quaternion = (rest.inverted() @ q_arm.to_matrix() @ rest).to_quaternion()
            if pb.name == 'Root':
                pb.location = rest.inverted() @ Vector(pose['root_loc'])
        if 'legs' in pose and os.environ.get('NO_FOOTLOCK') != '1':
            plant_hooves(pose, clip)
        for pb in arm.pose.bones:
            if pb.name.startswith('J_'): continue
            pb.keyframe_insert('rotation_quaternion', frame=f + 1)
            if pb.name == 'Root': pb.keyframe_insert('location', frame=f + 1)
        if rider:
            bpy.context.view_layer.update()
            for jn in jockey.pose(arm, rider, clip['name'], (f % n) / n, pose, clip.get('gait', clip['name'])):
                pbj = arm.pose.bones[jn]
                pbj.keyframe_insert('rotation_quaternion', frame=f + 1); pbj.keyframe_insert('location', frame=f + 1)
    arm.pose.bones['Root'].location = Vector()
    print('CLIP', clip['name'], n, 'frames')
arm.animation_data.action = D.actions['gallop']
scn.frame_start, scn.frame_end = 1, int(round(gaits.CLIPS[-1]['seconds'] * FPS)) + 1

# ---------- 6. export ----------
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=SAVE_BLEND)
select_only([arm, body] + (rider['objects'] if rider else []), arm)
bpy.ops.export_scene.gltf(
    filepath=OUT, export_format='GLB', use_selection=True,
    export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True,
    export_frame_range=False, export_anim_single_armature=True,
    export_image_format='AUTO', export_yup=True, export_apply=False,
    export_def_bones=False, export_optimize_animation_size=True,
)
print('WROTE', OUT, os.path.getsize(OUT))
