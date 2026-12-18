// Lighting, sky, environment reflections and post-processing for the race view.
// ?quality=low turns off the post stack and uses smaller shadows, for weak TVs.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { LOOK } from './data.js';

// Colour grade + vignette, applied after tone mapping (display space).
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, vignette: { value: LOOK.vignette }, saturation: { value: LOOK.saturation }, contrast: { value: LOOK.contrast }, warmth: { value: LOOK.warmth } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float vignette, saturation, contrast, warmth; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      c.rgb = mix(vec3(l), c.rgb, saturation);
      c.rgb = (c.rgb - 0.5) * contrast + 0.5;
      c.rgb *= vec3(1.0 + warmth, 1.0, 1.0 - warmth);
      vec2 d = vUv - 0.5; d.x *= 1.25;
      c.rgb *= 1.0 - vignette * smoothstep(0.35, 0.95, length(d) * 1.35);
      gl_FragColor = vec4(clamp(c.rgb, 0.0, 1.0), c.a);
    }`,
};

export function setupLook(renderer, scene, camera, quality = 'high') {
  const high = quality !== 'low';

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = LOOK.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // Sun position from elevation and azimuth.
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - LOOK.sunElevation), THREE.MathUtils.degToRad(LOOK.sunAzimuth));

  // Physical sky.
  const sky = new Sky();
  sky.scale.setScalar(3500);
  const u = sky.material.uniforms;
  u.turbidity.value = LOOK.turbidity; u.rayleigh.value = LOOK.rayleigh;
  u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8;
  u.sunPosition.value.copy(sunDir);
  scene.add(sky);

  // Image-based light from the same sky, so coats, rails and silks pick up soft reflections.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSky = new Sky(); envSky.scale.setScalar(1000);
  Object.assign(envSky.material.uniforms.sunPosition.value, sunDir);
  envSky.material.uniforms.turbidity.value = LOOK.turbidity; envSky.material.uniforms.rayleigh.value = LOOK.rayleigh;
  envScene.add(envSky);
  // A green ground disc so reflections below the horizon read as grass, not sky.
  const gnd = new THREE.Mesh(new THREE.CircleGeometry(900, 32), new THREE.MeshBasicMaterial({ color: '#3b6b2c', side: THREE.DoubleSide }));
  gnd.rotation.x = -Math.PI / 2; gnd.position.y = -5; envScene.add(gnd);
  scene.environment = pmrem.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = LOOK.envIntensity;
  pmrem.dispose();

  scene.fog = new THREE.Fog(LOOK.fog, 260, 1500);

  const hemi = new THREE.HemisphereLight('#dcecff', '#4d5f32', LOOK.hemi);
  const sun = new THREE.DirectionalLight('#fff0d8', LOOK.sun);
  sun.castShadow = true;
  const size = high ? 4096 : 1024;
  sun.shadow.mapSize.set(size, size);
  const sc = sun.shadow.camera; sc.left = -55; sc.right = 55; sc.top = 55; sc.bottom = -55; sc.near = 10; sc.far = 320;
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
  scene.add(hemi, sun, sun.target);

  let composer = null;
  if (high) {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, target);
    composer.addPass(new RenderPass(scene, camera));
    // Bloom was tried and dropped: the physical sky is so bright it fogged the whole frame.
    composer.addPass(new OutputPass());
    composer.addPass(new ShaderPass(GradeShader));
  }

  return {
    sun, sunDir,
    setSize(w, h) { if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); } },
    // Keep the shadow box centred on the action.
    follow(x, z) { sun.target.position.set(x, 0, z); sun.position.copy(sun.target.position).addScaledVector(sunDir, 180); },
    render() { if (composer) composer.render(); else renderer.render(scene, camera); },
  };
}
