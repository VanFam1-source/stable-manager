# Jockey, tack and reins for the racehorse, built and animated by script.
# The jockey's bones live in the horse's armature (children of Back), so every horse clip carries
# the rider too. Meshes: Jockey (materials Silks, Sleeves, Breeches, Boots, Skin, Gloves, Cap, Goggles),
# Whip, Tack (SaddleCloth, Saddle, Girth, Leather, Iron), Reins.
# Coordinates: Blender armature space, metres, horse faces -Y, +X is the horse's left.
import bpy, bmesh, math
from mathutils import Vector, Matrix, Quaternion

V = Vector
D = bpy.data

# ---------------- riding pose (rest), two-point crouch ----------------
def joints(m):
    """m: measurements of the horse back. Returns joint positions for the jockey's rest pose."""
    sy, sz = m['saddle_y'], m['saddle_z']          # deepest point of the back
    J = {}
    J['pelvis'] = V((0, sy + 0.14, sz + 0.24))
    J['chest'] = V((0, sy - 0.28, sz + 0.40))
    J['neck'] = V((0, sy - 0.38, sz + 0.45))
    J['head'] = V((0, sy - 0.47, sz + 0.53))
    J['headtop'] = V((0, sy - 0.53, sz + 0.66))
    for s in (1, -1):
        k = 'L' if s > 0 else 'R'
        J['shoulder_' + k] = V((s * 0.18, sy - 0.30, sz + 0.41))
        J['elbow_' + k] = V((s * 0.24, sy - 0.42, sz + 0.20))
        J['hand_' + k] = V((s * 0.08, sy - 0.70, sz + 0.27))
        J['fingers_' + k] = V((s * 0.07, sy - 0.77, sz + 0.25))
        J['hip_' + k] = V((s * 0.11, sy + 0.12, sz + 0.18))
        J['knee_' + k] = V((s * 0.27, sy - 0.26, sz + 0.12))
        J['ankle_' + k] = V((s * 0.36, sy - 0.04, sz - 0.30))
        J['toe_' + k] = V((s * 0.37, sy - 0.19, sz - 0.33))
    return J

BONES = [  # name, head joint, tail joint, parent
    ('J_Pelvis', 'pelvis', 'chest', 'Back'),
    ('J_Neck', 'neck', 'head', 'J_Pelvis'),
    ('J_Head', 'head', 'headtop', 'J_Neck'),
]
for k in ('L', 'R'):
    BONES += [
        (f'J_UpperArm_{k}', f'shoulder_{k}', f'elbow_{k}', 'J_Pelvis'),
        (f'J_Forearm_{k}', f'elbow_{k}', f'hand_{k}', f'J_UpperArm_{k}'),
        (f'J_Hand_{k}', f'hand_{k}', f'fingers_{k}', f'J_Forearm_{k}'),
        (f'J_Thigh_{k}', f'hip_{k}', f'knee_{k}', 'J_Pelvis'),
        (f'J_Shin_{k}', f'knee_{k}', f'ankle_{k}', f'J_Thigh_{k}'),
        (f'J_Foot_{k}', f'ankle_{k}', f'toe_{k}', f'J_Shin_{k}'),
    ]

# ---------------- helpers ----------------
def mat(name, rgb, rough=0.6, metal=0.0, sheen=0.0):
    m = D.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    return m

def seg_dist(p, a, b):
    ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared)); return (a + ab * t - p).length, t

def link(obj, arm):
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = arm
    mod = obj.modifiers.new('Armature', 'ARMATURE'); mod.object = arm

def weight_nearest(obj, segs, power=6, top=2):
    """segs: list of (bone_name, a, b). Smooth weights to nearest bone segments."""
    groups = {}
    for n, _, _ in segs:
        groups[n] = obj.vertex_groups.get(n) or obj.vertex_groups.new(name=n)
    for v in obj.data.vertices:
        ds = sorted(((seg_dist(v.co, a, b)[0], n) for n, a, b in segs))[:top]
        ws = [(1.0 / max(d, 1e-3) ** power, n) for d, n in ds]
        tot = sum(w for w, _ in ws)
        for w, n in ws:
            if w / tot > 0.02: groups[n].add([v.index], w / tot, 'REPLACE')

def tube(name, pts, radius, segs=8):
    """Polyline tube mesh through pts."""
    bm = bmesh.new(); rings = []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        u = d.orthogonal().normalized(); w = d.cross(u)
        rings.append([bm.verts.new(p + (u * math.cos(a) + w * math.sin(a)) * radius) for a in [j * 2 * math.pi / segs for j in range(segs)]])
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(segs):
            bm.faces.new((r0[j], r0[(j + 1) % segs], r1[(j + 1) % segs], r1[j]))
    me = D.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    return D.objects.new(name, me)

# ---------------- build ----------------
def measure(body):
    co = [v.co for v in body.data.vertices if abs(v.co.x) < 0.1]
    best = None
    for i in range(-6, 3):
        y = i * 0.05
        zs = [c.z for c in co if abs(c.y - y) < 0.03 and c.z > 1.3]
        if zs and (best is None or max(zs) < best[1]): best = (y, max(zs))
    return {'saddle_y': best[0], 'saddle_z': best[1]}

def build(arm, body, select_only):
    m = measure(body); J = joints(m)
    # bones
    select_only([arm]); bpy.ops.object.mode_set(mode='EDIT')
    eb = arm.data.edit_bones
    for name, h, t, parent in BONES:
        b = eb.new(name); b.head = J[h]; b.tail = J[t]
        b.roll = 0; b.parent = eb[parent]; b.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    rest = {n: (J[h].copy(), J[t].copy()) for n, h, t, _ in BONES}

    # body from a skin-modifier skeleton
    radius = {'pelvis': 0.13, 'chest': 0.15, 'neck': 0.055, 'head': 0.095, 'headtop': 0.03,
              'shoulder': 0.07, 'elbow': 0.045, 'hand': 0.04, 'fingers': 0.03, 'hip': 0.085, 'knee': 0.055,
              'ankle': 0.042, 'toe': 0.035}
    names = list(J); idx = {n: i for i, n in enumerate(names)}
    edges = [('pelvis', 'chest'), ('chest', 'neck'), ('neck', 'head'), ('head', 'headtop')]
    for k in ('L', 'R'):
        edges += [('chest', f'shoulder_{k}'), (f'shoulder_{k}', f'elbow_{k}'), (f'elbow_{k}', f'hand_{k}'), (f'hand_{k}', f'fingers_{k}'),
                  ('pelvis', f'hip_{k}'), (f'hip_{k}', f'knee_{k}'), (f'knee_{k}', f'ankle_{k}'), (f'ankle_{k}', f'toe_{k}')]
    me = D.meshes.new('Jockey'); me.from_pydata([J[n] for n in names], [(idx[a], idx[b]) for a, b in edges], [])
    jo = D.objects.new('Jockey', me); bpy.context.scene.collection.objects.link(jo)
    jo.modifiers.new('Skin', 'SKIN')
    for i, n in enumerate(names):
        r = radius[n.split('_')[0]]
        sv = me.skin_vertices[0].data[i]; sv.radius = (r, r)
        if n == 'pelvis': sv.use_root = True
    # flatten the torso a little: wider than deep
    for n in ('pelvis', 'chest'):
        me.skin_vertices[0].data[idx[n]].radius = (radius[n] * 1.15, radius[n] * 0.85)
    sub = jo.modifiers.new('Sub', 'SUBSURF'); sub.levels = 1; sub.render_levels = 1
    select_only([jo]); bpy.ops.object.modifier_apply(modifier='Skin'); bpy.ops.object.modifier_apply(modifier='Sub')
    for p in jo.data.polygons: p.use_smooth = True

    # helmet cap: upper hemisphere over the head, with a peak
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=10, radius=0.112, location=J['head'] + V((0, -0.01, 0.035)))
    cap = bpy.context.object; cap.name = 'cap_tmp'
    bm = bmesh.new(); bm.from_mesh(cap.data)
    ctr = J['head'] + V((0, -0.01, 0.035)); up = (J['headtop'] - J['head']).normalized()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if (v.co + cap.location - ctr).dot(up) < -0.01], context='VERTS')
    bm.to_mesh(cap.data); bm.free()
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.07, depth=0.012, location=J['head'] + V((0, -0.10, 0.03)))
    peak = bpy.context.object; peak.scale = (1.0, 0.6, 1.0); peak.name = 'peak_tmp'
    bpy.ops.mesh.primitive_torus_add(major_radius=0.098, minor_radius=0.013, major_segments=24, minor_segments=6,
                                     location=J['head'] + V((0, 0, 0.0)))
    gog = bpy.context.object; gog.name = 'gog_tmp'
    gog.rotation_euler = up.to_track_quat('Z', 'Y').to_euler()
    for o in (cap, peak, gog):
        select_only([o]); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        for p in o.data.polygons: p.use_smooth = True

    # materials by nearest bone
    M = {k: mat(k, c, r) for k, c, r in [
        ('Silks', (0.85, 0.1, 0.1), 0.38), ('Sleeves', (0.95, 0.85, 0.1), 0.38), ('Breeches', (0.93, 0.93, 0.9), 0.7),
        ('Boots', (0.03, 0.03, 0.03), 0.35), ('Skin', (0.78, 0.55, 0.42), 0.7), ('Gloves', (0.93, 0.93, 0.9), 0.7),
        ('Cap', (0.85, 0.1, 0.1), 0.25), ('Goggles', (0.05, 0.05, 0.06), 0.2)]}
    for k in ('Silks', 'Sleeves', 'Breeches', 'Boots', 'Skin', 'Gloves'): jo.data.materials.append(M[k])
    order = ['Silks', 'Sleeves', 'Breeches', 'Boots', 'Skin', 'Gloves']
    segs = [(n, *rest[n]) for n, _, _, _ in BONES]
    for p in jo.data.polygons:
        c = p.center
        n = min(segs, key=lambda s: seg_dist(c, s[1], s[2])[0])[0]
        t = seg_dist(c, rest[n][0], rest[n][1])[1]
        if n == 'J_Pelvis': k = 'Breeches' if (c.z < J['pelvis'].z - 0.06 and c.y > J['pelvis'].y - 0.05) else 'Silks'
        elif n.startswith(('J_UpperArm', 'J_Forearm')): k = 'Sleeves'
        elif n.startswith('J_Hand'): k = 'Gloves'
        elif n.startswith('J_Thigh'): k = 'Breeches'
        elif n.startswith('J_Shin'): k = 'Breeches' if t < 0.3 else 'Boots'
        elif n.startswith('J_Foot'): k = 'Boots'
        else: k = 'Skin'
        p.material_index = order.index(k)
    # silks UVs: wrap the torso so a 2D silks pattern can be painted on in code
    uv = jo.data.uv_layers.new(name='UVMap')
    ax0, ax1 = J['pelvis'], J['chest']; axis = (ax1 - ax0).normalized()
    for p in jo.data.polygons:
        for li in p.loop_indices:
            co = jo.data.vertices[jo.data.loops[li].vertex_index].co
            d, t = seg_dist(co, ax0, ax1); r = co - (ax0 + (ax1 - ax0) * t)
            ang = math.atan2(r.x, r.z - 0.0001)  # 0 on top of the back, +/-pi underneath
            if p.material_index in (order.index('Sleeves'),):
                side = 1 if co.x > 0 else -1
                sh = J['shoulder_L' if side > 0 else 'shoulder_R']; hd = J['hand_L' if side > 0 else 'hand_R']
                _, ta = seg_dist(co, sh, hd)
                uv.data[li].uv = (0.5 + side * 0.25, ta)
            else:
                uv.data[li].uv = (0.5 + ang / (2 * math.pi), t)
    for o, k in ((cap, 'Cap'), (peak, 'Cap')):
        o.data.materials.append(M[k])
    D.objects.remove(gog, do_unlink=True)
    select_only([jo, cap, peak], jo); bpy.ops.object.join()
    for a in ('sharp_edge', 'sharp_face'):
        if a in jo.data.attributes: jo.data.attributes.remove(jo.data.attributes[a])
    for p in jo.data.polygons: p.use_smooth = True
    select_only([jo]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    jo.parent = arm; mod = jo.modifiers.new('Armature', 'ARMATURE'); mod.object = arm
    weight_nearest(jo, segs)
    # head gear rides the head only
    hg = jo.vertex_groups['J_Head']
    for p in jo.data.polygons:
        if jo.data.materials[p.material_index].name in ('Cap', 'Goggles'):
            for vi in p.vertices:
                for g in jo.vertex_groups: g.remove([vi])
                hg.add([vi], 1.0, 'REPLACE')

    # whip, held in the right hand, pointing back and down
    hR = J['hand_R']
    whip = tube('Whip', [hR + V((0, 0.02, 0.0)), hR + V((-0.02, 0.30, -0.10)), hR + V((-0.03, 0.62, -0.24))], 0.007, 6)
    whip.data.materials.append(mat('WhipMat', (0.05, 0.05, 0.05), 0.4))
    link(whip, arm); g = whip.vertex_groups.new(name='J_Hand_R'); g.add([v.index for v in whip.data.vertices], 1.0, 'REPLACE')

    # tack: shells lifted off the horse's own surface, so they deform exactly with it
    tack = build_tack(arm, body, J, select_only)
    reins = build_reins(arm, J)
    return {'J': J, 'rest': rest, 'objects': [jo, whip, tack, reins], 'm': m}

def shell(body, name, pick, offset, select_only, thickness=0.0):
    select_only([body]); bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_mode(type='FACE'); bpy.ops.mesh.select_all(action='DESELECT')
    bm = bmesh.from_edit_mesh(body.data)
    coat_i = [i for i, ms in enumerate(body.material_slots) if ms.material and ms.material.name == 'Coat'][0]
    dl = bm.verts.layers.deform.active
    leg_ids = {g.index for g in body.vertex_groups if g.name.startswith(('Front', 'Hind'))}
    def legw(v): return sum(w for gi, w in v[dl].items() if gi in leg_ids)
    for f in bm.faces:
        if f.material_index != coat_i or not pick(f.calc_center_median(), f.normal): continue
        if max(legw(v) for v in f.verts) > 0.25: continue   # keep tack off the legs
        f.select_set(True)
    bm.select_flush_mode(); bmesh.update_edit_mesh(body.data)
    bpy.ops.mesh.duplicate(); bpy.ops.mesh.separate(type='SELECTED')
    bpy.ops.object.mode_set(mode='OBJECT')
    o = [x for x in bpy.context.selected_objects if x != body][0]; o.name = name
    for v in o.data.vertices: v.co += v.normal * offset
    if thickness:
        s = o.modifiers.new('S', 'SOLIDIFY'); s.thickness = thickness; s.offset = 1
        select_only([o]); bpy.ops.object.modifier_apply(modifier='S')
    o.data.materials.clear()
    return o

def wrap_pad(body, name, y0, y1, half_angle, cz, offset, ny, na, thickness=0.0, round_corners=False, taper=False):
    """A grid draped over the horse: rays from the barrel axis outward hit the body; weights copied from the hit face."""
    from mathutils.bvhtree import BVHTree
    from mathutils.interpolate import poly_3d_calc
    bm0 = bmesh.new(); bm0.from_mesh(body.data)
    coat_i = [i for i, ms in enumerate(body.material_slots) if ms.material and ms.material.name == 'Coat'][0]
    bmesh.ops.delete(bm0, geom=[f for f in bm0.faces if f.material_index != coat_i], context='FACES_ONLY')
    bm0.faces.ensure_lookup_table()
    tree = BVHTree.FromBMesh(bm0)
    dl = bm0.verts.layers.deform.active
    gnames = {g.index: g.name for g in body.vertex_groups}
    bm = bmesh.new(); grid = []; wts = {}
    for i in range(ny + 1):
        y = y0 + (y1 - y0) * i / ny; row = []
        for j in range(na + 1):
            a = -half_angle + 2 * half_angle * j / na
            ha = half_angle
            if taper: ha *= 1 - 0.35 * abs(2 * i / ny - 1) ** 2
            a = -ha + 2 * ha * j / na
            d = V((math.sin(a), 0, math.cos(a)))
            o = V((0, y, cz))
            hit = tree.ray_cast(o + d * 0.9, -d)   # from outside inward: first hit is the outer surface
            if hit[0] is None: row.append(None); continue
            loc, nrm, fi, _ = hit
            v = bm.verts.new(loc + d * offset)
            f = bm0.faces[fi]; ws = poly_3d_calc([vv.co for vv in f.verts], loc)
            acc = {}
            for vv, bw in zip(f.verts, ws):
                for gi, w in vv[dl].items(): acc[gnames[gi]] = acc.get(gnames[gi], 0) + w * bw
            wts[v] = acc; row.append(v)
        grid.append(row)
    for i in range(ny):
        for j in range(na):
            q = (grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j])
            if None in q: continue
            if round_corners:
                ci, cj = min(i, ny - 1 - i), min(j, na - 1 - j)
                if ci + cj < 2 and cj < 2 and ci < 2 and (j < 1 or j >= na - 1): continue
            bm.faces.new(q)
    for v in [v for v in bm.verts if not v.link_faces]: bm.verts.remove(v)
    me = D.meshes.new(name); bm.verts.index_update()
    vlist = list(bm.verts); bm.to_mesh(me)
    o = D.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    for idx, v in enumerate(vlist):
        for gname, w in wts.get(v, {}).items():
            if w < 0.01: continue
            g = o.vertex_groups.get(gname) or o.vertex_groups.new(name=gname)
            g.add([idx], w, 'REPLACE')
    bm.free(); bm0.free()
    if thickness:
        s_ = o.modifiers.new('S', 'SOLIDIFY'); s_.thickness = thickness; s_.offset = 1
        bpy.context.view_layer.objects.active = o
        for x in bpy.context.view_layer.objects: x.select_set(False)
        o.select_set(True); bpy.ops.object.modifier_apply(modifier='S')
    for p in o.data.polygons: p.use_smooth = True
    return o

def build_tack(arm, body, J, select_only):
    sy = J['pelvis'].y - 0.14
    sz = J['pelvis'].z - 0.24
    cz = sz - 0.42   # barrel axis height, rays start here
    cloth = wrap_pad(body, 'SaddleCloth', sy - 0.20, sy + 0.20, 1.30, cz, 0.024, 24, 12, round_corners=True)
    saddle = wrap_pad(body, 'Saddle', sy - 0.14, sy + 0.12, 0.55, cz, 0.03, 10, 6, thickness=0.025, taper=True)
    girth = wrap_pad(body, 'Girth', sy - 0.29, sy - 0.22, math.pi, cz, 0.012, 3, 28)
    # side-on planar UVs on the cloth so a number can be painted on it in code
    uv = cloth.data.uv_layers[0] if cloth.data.uv_layers else cloth.data.uv_layers.new()
    ys = [v.co.y for v in cloth.data.vertices]; zs = [v.co.z for v in cloth.data.vertices]
    for p in cloth.data.polygons:
        for li in p.loop_indices:
            co = cloth.data.vertices[cloth.data.loops[li].vertex_index].co
            u = (co.y - min(ys)) / (max(ys) - min(ys)); v = (co.z - min(zs)) / (max(zs) - min(zs))
            uv.data[li].uv = ((1 - u) if co.x > 0 else u, v)  # reads left-to-right from either side
    cloth.data.materials.append(mat('SaddleCloth', (0.95, 0.95, 0.95), 0.8))
    saddle.data.materials.append(mat('Saddle', (0.18, 0.09, 0.04), 0.45))
    girth.data.materials.append(mat('Girth', (0.85, 0.85, 0.82), 0.7))
    # stirrup leathers and irons
    parts = []
    for k, s in (('L', 1), ('R', -1)):
        top = V((s * 0.17, sy - 0.08, J['pelvis'].z - 0.27)); foot = J['ankle_' + k] + V((0, -0.02, -0.03))
        le = tube('leather_' + k, [top, top.lerp(foot, 0.5) + V((s * 0.03, 0, 0)), foot], 0.012, 6); bpy.context.scene.collection.objects.link(le)
        le.data.materials.append(mat('Leather', (0.12, 0.07, 0.04), 0.5))
        g1 = le.vertex_groups.new(name='Back'); g2 = le.vertex_groups.new(name='J_Foot_' + k)
        for v in le.data.vertices:
            t = max(0.0, min(1.0, (top.z - v.co.z) / (top.z - foot.z)))
            g1.add([v.index], 1 - t, 'REPLACE'); g2.add([v.index], t, 'REPLACE')
        bpy.ops.mesh.primitive_torus_add(major_radius=0.05, minor_radius=0.007, major_segments=16, minor_segments=6, location=foot + V((0, 0, -0.01)))
        ir = bpy.context.object; ir.name = 'iron_' + k; ir.rotation_euler = (0, math.pi / 2, 0)
        select_only([ir]); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        ir.data.materials.append(mat('Iron', (0.75, 0.75, 0.75), 0.25, 1.0))
        g = ir.vertex_groups.new(name='J_Foot_' + k); g.add([v.index for v in ir.data.vertices], 1.0, 'REPLACE')
        parts += [le, ir]
    for o in [cloth, saddle, girth] + parts:
        for mo in list(o.modifiers): o.modifiers.remove(mo)
        for p in o.data.polygons: p.use_smooth = True
    select_only([cloth, saddle, girth] + parts, cloth); bpy.ops.object.join()
    cloth.name = 'Tack'; cloth.parent = arm
    mo = cloth.modifiers.new('Armature', 'ARMATURE'); mo.object = arm
    return cloth

def build_reins(arm, J):
    hb = arm.data.bones['Head']
    bit = hb.head_local.lerp(hb.tail_local, 0.88)
    pts_all = []; objs = []
    bm = bmesh.new(); me = D.meshes.new('Reins')
    for k, s in (('L', 1), ('R', -1)):
        a = J['hand_' + k] + V((0, -0.03, 0)); b = bit + V((s * 0.07, 0, 0))
        pts = [a.lerp(b, t) + V((0, 0, -0.06 * math.sin(math.pi * t))) for t in [i / 10 for i in range(11)]]
        o = tube('rein_' + k, pts, 0.008, 6); objs.append((o, a, b, k))
    first = objs[0][0]
    for o, a, b, k in objs:
        bpy.context.scene.collection.objects.link(o)
        gh = o.vertex_groups.new(name='J_Hand_' + k); gd = o.vertex_groups.new(name='Head')
        for v in o.data.vertices:
            t = max(0.0, min(1.0, (v.co - a).dot(b - a) / (b - a).length_squared))
            t = t * t * (3 - 2 * t)
            gh.add([v.index], 1 - t, 'REPLACE'); gd.add([v.index], t, 'REPLACE')
        o.data.materials.append(D.materials.get('Leather') or mat('Leather', (0.12, 0.07, 0.04), 0.5))
    bpy.ops.object.select_all(action='DESELECT')
    for o, *_ in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = first; bpy.ops.object.join()
    first.name = 'Reins'; first.parent = arm
    mo = first.modifiers.new('Armature', 'ARMATURE'); mo.object = arm
    return first

# ---------------- animation ----------------
def two_bone(root, target, l1, l2, pole):
    """Knee/elbow position for a 2-bone chain from root reaching target, bending toward pole."""
    d = target - root; dist = min(d.length, l1 + l2 - 1e-4); dn = d.normalized()
    a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist); h = math.sqrt(max(l1 * l1 - a * a, 0))
    side = (pole - root); side = (side - dn * side.dot(dn)).normalized()
    return root + dn * a + side * h, root + dn * dist

def place(arm, pb, head, tail):
    """Pose bone so it runs head->tail in armature space, keeping its rest roll as closely as possible."""
    R0 = pb.bone.matrix_local.to_3x3()
    d0 = R0.col[1].normalized(); d1 = (tail - head).normalized()
    q = d0.rotation_difference(d1)
    Mx = (q.to_matrix() @ R0).to_4x4(); Mx.translation = head
    pb.matrix = Mx

def pose(arm, rig, clip_name, p, horse_pose, gait):
    """Pose the jockey for phase p. Positions are chosen in the Back bone's frame, then posed."""
    J = rig['J']; rest = rig['rest']; pbs = arm.pose.bones
    back = pbs['Back']; T = back.matrix @ back.bone.matrix_local.inverted()   # rest-armature -> posed
    w = 2 * math.pi * p
    bob = horse_pose['root_loc'][2]
    fast = gait in ('canter', 'gallop')
    # pelvis floats: cancel most of the horse's bob, slight fore-aft rock
    pel_off = V((0, 0.02 * math.sin(w + 0.4) * fast, -0.7 * bob + (0.012 * math.sin(2 * w) if gait == 'trot' else 0)))
    lean = (0.05 * math.sin(w - 0.4) if fast else 0.0)
    pel = J['pelvis'] + pel_off
    spine_dir = (J['chest'] - J['pelvis'])
    spine_dir = Quaternion((1, 0, 0), lean) @ spine_dir
    chest = pel + spine_dir
    # hands follow the horse's head nod
    neck_rot = horse_pose['rot'].get('Neck', (0, 0, 0))[0]
    push = 0.05 * math.sin(w - 0.4) if fast else 0.015 * math.sin(2 * w)
    hands = {k: J['hand_' + k] + V((0, -push, 0.25 * neck_rot * 0.3)) for k in ('L', 'R')}
    whip_t = None
    if clip_name == 'gallop_whip':
        # two strides: raise on the first, strike down past the hip on the second
        u = p
        lift = math.sin(math.pi * min(1, u / 0.55)) if u < 0.55 else 0.0
        strike = math.sin(math.pi * (u - 0.55) / 0.45) if u >= 0.55 else 0.0
        hands['R'] = hands['R'] + V((-0.10 * lift - 0.12 * strike, 0.25 * lift + 0.30 * strike, 0.38 * lift - 0.05 * strike))
        whip_t = (lift, strike)
    sets = []
    sets.append(('J_Pelvis', pel, chest))
    neck = chest + (J['neck'] - J['chest'])
    sets.append(('J_Neck', neck, neck + (J['head'] - J['neck'])))
    for k, s in (('L', 1), ('R', -1)):
        sh = chest + (J['shoulder_' + k] - J['chest'])
        l1 = (J['elbow_' + k] - J['shoulder_' + k]).length; l2 = (J['hand_' + k] - J['elbow_' + k]).length
        el, hd = two_bone(sh, hands[k], l1, l2, sh + V((s * 0.4, 0.1, -0.6)))
        fdir = (J['fingers_' + k] - J['hand_' + k])
        if k == 'R' and whip_t: fdir = Quaternion((1, 0, 0), -1.2 * whip_t[0] + 0.6 * whip_t[1]) @ fdir
        sets += [(f'J_UpperArm_{k}', sh, el), (f'J_Forearm_{k}', el, hd), (f'J_Hand_{k}', hd, hd + fdir)]
        hip = pel + (J['hip_' + k] - J['pelvis'])
        l1 = (J['knee_' + k] - J['hip_' + k]).length; l2 = (J['ankle_' + k] - J['knee_' + k]).length
        kn, an = two_bone(hip, J['ankle_' + k], l1, l2, hip + V((s * 0.5, -0.8, 0.1)))
        sets += [(f'J_Thigh_{k}', hip, kn), (f'J_Shin_{k}', kn, an), (f'J_Foot_{k}', an, an + (J['toe_' + k] - J['ankle_' + k]))]
    # head stays level-ish, looking ahead
    hn = neck + (J['head'] - J['neck'])
    sets.append(('J_Head', hn, hn + (J['headtop'] - J['head'])))
    # apply parent-first, mapping rest-frame positions through the Back bone's pose
    order = ['J_Pelvis', 'J_Neck', 'J_Head'] + [f'J_{b}_{k}' for b in ('UpperArm', 'Forearm', 'Hand', 'Thigh', 'Shin', 'Foot') for k in ('L', 'R')]
    by = {n: (h, t) for n, h, t in sets}
    for n in order:
        h, t = by[n]
        place(arm, pbs[n], T @ h, T @ t)
        bpy.context.view_layer.update()
    return order
