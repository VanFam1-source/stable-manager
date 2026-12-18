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
