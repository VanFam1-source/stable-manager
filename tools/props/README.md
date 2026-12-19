# Track props built in Blender

## Starting gate (`assets/models/starting_gate.glb`, 0.4 MB)
Build: `Blender -b --factory-startup --python tools/props/gate.py -- out/starting_gate.glb 8` (the last number is the stall count).
`gate.py` calls `gate_numbers.py` with the system `python3` (needs Pillow) to draw the number plates.

- Root node `StartingGate`. Stalls sit side by side along X, centred on x = 0. Horses face +Z, so the front doors are on the +Z side. Ground is y = 0 and units are metres.
- Stall pitch is 1.0 m, so 8 stalls are 8 m wide plus the wheels. The frame is 3.05 m tall with a walkway on top, and it is 3.2 m deep (z from -1.6 to +1.6).
- Static mesh `GateFrame`. Its materials are GateFrame, GatePadding, GateNumbers, GateTyre and GateWalkway.
- Doors are `Door_<stall>_L` / `Door_<stall>_R`, two leaves per stall, hinged at the posts.
- Clip `open` (0.53 s): the doors swing out to about 100 degrees, with a small bounce. Play it once with `clampWhenFinished`.
- A runner in stall k stands at x = -N/2 + k - 0.5 (k from 1), z = 0.
