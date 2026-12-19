# Credits and licenses

## three.js
`vendor/three/` is three.js r187 (build files plus GLTFLoader, BufferGeometryUtils, SkeletonUtils), MIT License. See `vendor/three/LICENSE`.

## Retired horse model
The first look test used the three.js example horse (mirada, ro.me). It was removed on 2026-12-18
when the racehorse below replaced it. Jockeys, track, grandstand and textures are built in code.

## Racehorse model (`assets/models/racehorse.glb`)
Built from "Rigged Horse" by Lyndon Daniels, published on OpenGameArt under CC0 1.0
(public domain): https://opengameart.org/content/rigged-horse. CC0 needs no credit; we give it anyway.

What we changed, all by script in Blender 5.3 (`tools/horse/`): re-rooted and renamed the skeleton,
reshaped the draft horse toward a thoroughbred (longer, finer legs, narrower body, smaller head),
skinned the mane, tail and eyes, made a grey recolourable coat texture, and wrote the idle, walk,
trot, canter and gallop animations procedurally. Our changes are released under the same CC0 terms.

`assets/models/racehorse_jockey.glb` is that horse plus a jockey, whip, tack and reins made from scratch
by script for this project (`tools/horse/jockey.py`). No outside assets.

## Fonts
`assets/fonts/`: Russo One (Jovanny Lemonad) and Barlow Condensed (The Barlow Project Authors), both SIL Open
Font License 1.1, taken from the @fontsource npm packages. Licence texts sit beside the font files.

## Starting gate (`assets/models/starting_gate.glb`)
Made from scratch by script in Blender for this project (`tools/props/gate.py`). No outside assets.

## PeerJS (`vendor/peerjs/peerjs.min.js`)
PeerJS 1.5.5, MIT License (see `vendor/peerjs/LICENSE`). Connects the phones to the TV on race
night. By default it uses the PeerJS project's free public broker (0.peerjs.com) to introduce
the browsers; race traffic then goes directly between them.

## QR code generator (`vendor/qrcode/qrcode.js`)
qrcode-generator 2.0.4 by Kazuhiko Arase, MIT License (notice at the top of the file). Draws the
race night join code on the TV. "QR Code" is a registered trademark of DENSO WAVE INCORPORATED.
