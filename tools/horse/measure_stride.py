import bpy, sys
sys.path.insert(0, bpy.path.abspath('//../scripts'))
arm=bpy.data.objects['HorseRig']; scn=bpy.context.scene
for name in ['walk','trot','canter','gallop']:
    act=bpy.data.actions[name]; arm.animation_data.action=act
    if act.slots: arm.animation_data.action_slot=act.slots[0]
    f0,f1=[int(x) for x in act.frame_range]; fps=scn.render.fps
    for leg in ['FrontCannon_L','HindCannon_L']:
        pts=[]
        for f in range(f0,f1):
            scn.frame_set(f); pb=arm.pose.bones[leg]
            t=(arm.matrix_world@pb.tail); pts.append((f,t.y,t.z))
        zmin=min(p[2] for p in pts)
        st=[p for p in pts if p[2]<zmin+0.03]
        # slope of y over stance frames (contiguous chunk)
        if len(st)>2:
            v=(st[-1][1]-st[0][1])/((st[-1][0]-st[0][0])/fps)
        else: v=0
        zs=[p[2] for p in pts]
        print('M',name,leg,'dur %.2f'%((f1-f0)/fps),'stance frames',len(st),'of',len(pts),'v %.2f m/s'%v,'stride %.2f m'%(abs(v)*(f1-f0)/fps),'zrange %.3f..%.3f'%(min(zs),max(zs)))
