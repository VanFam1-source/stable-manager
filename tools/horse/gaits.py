# Procedural gait cycles for the horse rig.
# Angles are radians about armature axes: x = pitch (positive swings a hanging limb backward),
# y = roll, z = yaw. Each bone's angle is relative to its parent. The horse faces -Y in Blender.
import math

TAU = math.pi * 2

def ease(s):  # smooth 0..1
    return 0.5 - 0.5 * math.cos(math.pi * s)

def leg(lp, duty, fwd, back, flex):
    """lp: this leg's phase 0..1, starting at hoof strike. Returns (upper, f) where f is swing flexion 0..1."""
    if lp < duty:                       # stance: hoof planted, leg sweeps forward -> back
        s = lp / duty
        return -fwd + (fwd + back) * s, 0.0
    s = (lp - duty) / (1 - duty)        # swing: lift, fold, reach forward
    return back - (fwd + back) * ease(s), math.sin(math.pi * min(1.0, s * 1.15)) * flex

def front(name_side, lp, g):
    up, f = leg(lp, g['duty'], g['ffwd'], g['fback'], g['fflex'])
    return {f'FrontShoulder_{name_side}': (up, 0, 0),
            f'FrontForearm_{name_side}': (-0.35 * f, 0, 0),
            f'FrontCannon_{name_side}': (1.1 * f, 0, 0)}

def hind(name_side, lp, g):
    up, f = leg(lp, g['duty'], g['hfwd'], g['hback'], g['hflex'])
    return {f'HindThigh_{name_side}': (up, 0, 0),
            f'HindGaskin_{name_side}': (0.75 * f, 0, 0),
            f'HindCannon_{name_side}': (-1.15 * f, 0, 0)}

# Footfall offsets (phase at hoof strike) per leg: LH, RH, LF, RF
GAITS = {
    'walk':   dict(seconds=1.10, stride=1.8, duty=0.62, offs=(0.0, 0.5, 0.25, 0.75), ffwd=0.30, fback=0.30, fflex=0.55,
                   hfwd=0.28, hback=0.30, hflex=0.5, bob=0.012, bobs=2, pitch=0.015, neck=0.07, necks=2, tail=0.1),
    'trot':   dict(seconds=0.70, stride=2.8, duty=0.42, offs=(0.0, 0.5, 0.5, 0.0), ffwd=0.42, fback=0.38, fflex=0.85,
                   hfwd=0.40, hback=0.40, hflex=0.75, bob=0.035, bobs=2, pitch=0.01, neck=0.03, necks=2, tail=0.3),
    'canter': dict(seconds=0.60, stride=4.2, duty=0.30, offs=(0.0, 0.25, 0.25, 0.5), ffwd=0.55, fback=0.48, fflex=0.95,
                   hfwd=0.52, hback=0.55, hflex=0.85, bob=0.05, bobs=1, pitch=0.05, neck=0.10, necks=1, tail=0.45),
    'gallop': dict(seconds=0.44, stride=6.6, duty=0.22, offs=(0.0, 0.11, 0.36, 0.47), ffwd=0.72, fback=0.62, fflex=0.95,
                   hfwd=0.65, hback=0.72, hflex=1.0, bob=0.06, bobs=1, pitch=0.07, neck=0.14, necks=1, tail=0.6),
}

def pose(clip, p):
    if clip['name'] == 'idle':
        return idle(p)
    reps = clip.get('strides', 1); p = (p * reps) % 1.0
    g = GAITS[clip.get('gait', clip['name'])]
    rot = {}
    lh, rh, lf, rf = ((p - o) % 1.0 for o in g['offs'])
    rot.update(hind('L', lh, g)); rot.update(hind('R', rh, g))
    rot.update(front('L', lf, g)); rot.update(front('R', rf, g))
    w = TAU * g['bobs'] * p
    # body: bob lowest just after the front lands, pitch rocks fore and aft
    bob = -g['bob'] * math.cos(w - 1.2)
    rot['Root'] = (g['pitch'] * math.sin(TAU * p - 0.6), 0, 0)
    rot['Back'] = (-0.5 * g['pitch'] * math.sin(TAU * p - 0.6), 0, 0)
    nw = TAU * g['necks'] * p
    rot['Neck'] = (g['neck'] * math.sin(nw - 0.4) - 0.05 * (g['necks'] == 1), 0, 0)
    rot['Head'] = (-0.6 * g['neck'] * math.sin(nw - 0.4), 0, 0)
    rot['TailBase'] = (g['tail'], 0, 0.06 * math.sin(TAU * p))
    rot['Tail'] = (0.4 * g['tail'] + 0.08 * math.sin(TAU * p * g['necks'] + 1.0), 0, 0.08 * math.sin(TAU * p + 0.7))
    rot['Ear_L'] = (-0.15, 0, 0); rot['Ear_R'] = (-0.15, 0, 0)
    legs = {'Hind_L': lh, 'Hind_R': rh, 'Front_L': lf, 'Front_R': rf}
    return {'rot': rot, 'root_loc': (0, 0, bob), 'legs': legs, 'duty': g['duty'], 'stride': g['stride']}

def idle(p):
    w = TAU * p
    rot = {
        'Root': (0.004 * math.sin(2 * w), 0, 0),
        'Back': (0.006 * math.sin(2 * w), 0, 0),            # breathing, two breaths per loop
        'Neck': (0.05 + 0.04 * math.sin(w), 0, 0.05 * math.sin(w + 0.5)),
        'Head': (0.03 * math.sin(w + 1.0), 0, 0.10 * math.sin(w)),
        'TailBase': (0.05, 0, 0.12 * math.sin(2 * w)),
        'Tail': (0.02, 0, 0.18 * math.sin(2 * w - 0.8)),
        'Ear_L': (0.25 * max(0, math.sin(3 * w)) ** 8, 0, 0),
        'Ear_R': (0.25 * max(0, math.sin(3 * w + 2.0)) ** 8, 0, 0),
    }
    return {'rot': rot, 'root_loc': (0, 0, 0.004 * math.sin(2 * w))}

CLIPS = [
    {'name': 'idle', 'seconds': 3.0},
    {'name': 'walk', 'seconds': GAITS['walk']['seconds']},
    {'name': 'trot', 'seconds': GAITS['trot']['seconds']},
    {'name': 'canter', 'seconds': GAITS['canter']['seconds']},
    {'name': 'gallop', 'seconds': GAITS['gallop']['seconds']},
    {'name': 'gallop_whip', 'gait': 'gallop', 'strides': 2, 'seconds': 2 * GAITS['gallop']['seconds']},
]
