# Racehorse build scripts

Rebuilds `assets/models/racehorse.glb` from the CC0 source in Blender (tested with 5.3). Nothing here runs in the game.

1. Download `riggedHorse.blend` from https://opengameart.org/content/rigged-horse (CC0) into `downloads/oga/`.
2. Textures: `Blender -b --disable-autoexec downloads/oga/riggedHorse.blend --python tools/horse/prep_textures.py` (writes `tex/`).
3. Model: `Blender -b --disable-autoexec downloads/oga/riggedHorse.blend --python tools/horse/build_horse.py -- out/horse.glb`.
4. Preview renders: `Blender -b --python tools/horse/render_sheet.py -- out/horse.glb renders gallop 8 side`, then `python3 tools/horse/sheet.py renders sheet.png`.

`tex/` and `out/` resolve next to the folder holding these scripts (I ran them from a scratch `horse-lab/scripts/` folder). Gait timing and leg swing live in `gaits.py`.
Reshape amounts can be overridden with env vars: `LEG_STRETCH`, `LEG_SLIM`, `BODY_W`, `HEAD`, `NECK_W` (or `NO_RESHAPE=1`).

## Hooves stay planted
During stance each hoof slides straight back along the ground at the gait's ground speed, so one clip
loop covers exactly one stride: walk 1.8 m, trot 2.8 m, canter 4.2 m, gallop 6.6 m (the `stride` values
in `js/data.js` ART.gaits). Set `timeScale = speed / (stride / clipDuration)` and the hooves won't skate.
`measure_stride.py` prints the hoof track per clip.

## Two files
- `racehorse.glb`: the horse alone (build with `NO_JOCKEY=1`). For the stable screen.
- `racehorse_jockey.glb`: the same horse plus jockey, whip, tack and reins, all on one skeleton, so every clip moves the rider too. For racing.

## Jockey file (`racehorse_jockey.glb`)
- Extra meshes: `Jockey`, `Whip`, `Tack`, `Reins`. Hide any of them by object name (e.g. hide `Whip` until the drive).
- Recolour by material name: `Silks` (body), `Sleeves`, `Cap`. `Breeches`, `Gloves`, `Boots`, `Skin` are fixed.
- `Silks` has a UV wrap around the torso (u = around, v = hips to shoulders), so a canvas pattern can go on it as `map`.
- `SaddleCloth` (in `Tack`) is white with side-on UVs, so a number texture can go on it as `map`.
- Extra clip: `gallop_whip` (0.88 s, two gallop strides): the right hand raises the whip, then strikes. Crossfade into it from `gallop` at the same phase.
- Jockey bones start with `J_` and hang off `Back`.

## What the GLB holds
- One skinned mesh, 3 materials: `Coat` (grey texture x colour factor), `ManeTail` (alpha texture x colour factor), `Eye`.
- Skeleton root `Root` at the hip. Faces +Z, +Y up, metres, hooves on y = 0, about 1.6 m at the withers.
- Clips (loop, in place, no root travel): `idle` 3.0 s, `walk` 1.1 s, `trot` 0.7 s, `canter` 0.6 s, `gallop` 0.44 s, `gallop_whip` 0.88 s.
- Recolour: set `Coat.color` and `ManeTail.color`. `viewer/viewer.js` `tintCoat()` keeps pale texels white for markings.
- Give `ManeTail` `alphaTest` about 0.4 and `side: DoubleSide`.
