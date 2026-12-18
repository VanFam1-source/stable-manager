# Credits and licenses

## three.js
`vendor/three/` is three.js r187 (build files plus GLTFLoader, BufferGeometryUtils, SkeletonUtils), MIT License. See `vendor/three/LICENSE`.

## Horse model
`assets/models/horse.glb` is the animated horse from the three.js examples
(`examples/models/gltf/Horse.glb`, fetched from the mrdoob/three.js repo at tag r170).
It was made by mirada for the ro.me project (https://rome.mrdoob.com), and three.js
distributes it inside its MIT-licensed repository with that credit in its examples.

Note for review: three.js does not publish a separate license file for its example models,
so "covered by the repo's MIT license" is our reading, not a statement from the original
authors. Fine for a private game among friends. Before anything commercial, replace it or
confirm terms with the original authors.

The model is recoloured per horse in code (`js/horses.js`). Jockeys, track, grandstand,
textures and everything else are built in code for this project.

## Racehorse model (`assets/models/racehorse.glb`)
Built from "Rigged Horse" by Lyndon Daniels, published on OpenGameArt under CC0 1.0
(public domain): https://opengameart.org/content/rigged-horse. CC0 needs no credit; we give it anyway.

What we changed, all by script in Blender 5.3 (`tools/horse/`): re-rooted and renamed the skeleton,
reshaped the draft horse toward a thoroughbred (longer, finer legs, narrower body, smaller head),
skinned the mane, tail and eyes, made a grey recolourable coat texture, and wrote the idle, walk,
trot, canter and gallop animations procedurally. Our changes are released under the same CC0 terms.
