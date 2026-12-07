// scene.js — Three.js setup: renderer and post-processing, a physical
// sky with a drifting cloud layer, sun and sky lighting, fog, and a camera
// that can circle all the way around the tree.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { uniforms as U } from './tree.js';

const TARGET = new THREE.Vector3(0, 5.6, 0);
const VIEW_DIR = new THREE.Vector3(0, -0.06, 1).normalize();
const MIN_DIST = 27;
const MAX_DIST = 36; // past this, tall screens get a wider lens instead
const BASE_FOV = 36;
const EXPOSURE = 1.15; // overall brightness (tone mapping exposure)
const SKY_GAIN = 1.5; // sky brightness relative to the lit scene
// The sun sits to the left and a little behind the tree: raking side light,
// glowing leaf edges, and long shadows reaching toward the viewer.
const SUN_AZIMUTH = new THREE.Vector2(-0.92, -0.22).normalize();
// Camera orbit: drag the sky or field to circle the tree.
const ORBIT = {
  tiltUp: 0.3,     // radians the camera can rise above the default view
  tiltDown: 0.05,  // radians it can drop below it (keeps it above the grass)
  keyTurn: 0.12,   // radians per press of A / D
};

const CLOUD_FRAG = /* glsl */`
  uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uLight; uniform vec3 uDark; uniform vec3 uHaze;
  uniform float uCover; uniform float uStorm; uniform float uHazeAmt; uniform float uFlash; uniform vec2 uOffset;
  uniform float uPuff; uniform float uCirrus; uniform vec3 uWarmCol; uniform float uWarm;
  varying vec3 vDir;
  float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float n2(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 6; i++) { s += a * n2(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
    return s;
  }
  void main() {
    vec3 d = normalize(vDir);
    vec3 cloudC = vec3(0.0); float cloudA = 0.0;
    if (d.y > 0.0) {
      // Cumulus (uPuff) are larger, crisper-edged and more strongly shaded;
      // otherwise the layer is soft, flat stratus.
      vec2 p = d.xz / (d.y + 0.06) * mix(0.9, 0.6, uPuff) + uOffset;
      float n = fbm(p);
      float th = 0.86 - uCover * 0.56;
      float dens = smoothstep(th, th + mix(0.22, 0.08, uPuff), n);
      vec2 sp = p + normalize(uSunDir.xz + vec2(1e-4)) * 0.12;
      float nS = fbm(sp);
      float lit = clamp(0.62 + (n - nS) * mix(3.2, 7.0, uPuff), 0.0, 1.0);
      cloudC = mix(uDark, uLight, lit);
      cloudC *= mix(1.0, 0.72 + 0.4 * lit, uPuff);
      cloudC *= mix(1.0, 0.6, uStorm * smoothstep(0.45, 0.9, n));
      float sd = max(dot(d, uSunDir), 0.0);
      cloudC += uSunCol * pow(sd, 10.0) * (1.0 - dens) * 0.9;
      cloudC += vec3(0.8, 0.82, 0.95) * uFlash;
      float far = 1.0 - smoothstep(0.0, mix(0.3, 0.12, uPuff), d.y);
      cloudC = mix(cloudC, uHaze, far * mix(0.65, 0.4, uPuff));
      cloudA = dens * smoothstep(0.0, 0.04, d.y);
      // High, wispy cirrus streaks on crisp days (skipped when there are none).
      if (uCirrus > 0.01) {
        vec2 q = d.xz / (d.y + 0.12);
        q = mat2(0.8, -0.6, 0.6, 0.8) * q;
        float ci = fbm(q * vec2(0.45, 1.5) + uOffset * vec2(0.6, 2.0) + 3.0);
        float cA = smoothstep(0.5, 0.82, ci) * uCirrus * 0.6 * smoothstep(0.02, 0.25, d.y) * (1.0 - cloudA);
        vec3 cC = mix(uLight, uSunCol + uLight * 0.6, pow(max(dot(d, uSunDir), 0.0), 3.0) * 0.5);
        cC = mix(cC, uHaze, far * 0.5);
        cloudC = (cloudC * cloudA + cC * cA) / max(cloudA + cA, 1e-4);
        cloudA = cloudA + cA;
      }
      // Golden-hour warmth on the cloud undersides toward the sun.
      float sa = pow(max(dot(normalize(d.xz + 1e-4), normalize(uSunDir.xz + 1e-4)), 0.0), 2.0);
      cloudC = mix(cloudC, cloudC * uWarmCol * 1.25, uWarm * sa * 0.5 * (1.0 - uStorm));
    }
    float hz = 1.0 - smoothstep(-0.015, 0.025 + 0.07 * uHazeAmt, d.y);
    float A = 1.0 - (1.0 - cloudA) * (1.0 - hz);
    vec3 col = (uHaze * hz + cloudC * cloudA * (1.0 - hz)) / max(A, 1e-4);
    gl_FragColor = vec4(col, A);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// Sky: deep blue overhead fading to a hazy horizon, with a warm glow and disc at the sun.
const SKY_FRAG = /* glsl */`
  uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uGlow;
  uniform vec3 uWarmCol; uniform float uWarm;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float h = max(d.y, 0.0);
    vec3 c = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.6, h), 0.5));
    // Warm band low in the sky, strongest toward the sun (and a softer,
    // pinker echo opposite it, like a winter afternoon).
    float sa = dot(normalize(d.xz + 1e-4), normalize(uSunDir.xz + 1e-4));
    float band = 1.0 - smoothstep(0.0, 0.18, h);
    c = mix(c, uWarmCol * length(uHorizon) * 0.6, uWarm * band * (0.12 + 0.55 * pow(max(sa, 0.0), 2.0)));
    float sd = max(dot(d, uSunDir), 0.0);
    c += uSunCol * (pow(sd, 5.0) * 0.22 + pow(sd, 48.0) * 0.55) * uGlow;
    c += uSunCol * smoothstep(0.99955, 0.99985, sd) * 40.0 * uGlow;
    c = mix(c, uHorizon, smoothstep(0.0, -0.08, d.y));
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const GRADE_FRAG = /* glsl */`
  uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; uniform float uVibrance;
  varying vec2 vUv;
  void main() {
    vec4 c = texture2D(tDiffuse, vUv);
    // Vibrance: lift muted colors more than already-saturated ones.
    float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
    float luma = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
    c.rgb = mix(vec3(luma), c.rgb, 1.0 + uVibrance * (1.0 - (mx - mn)));
    // Gentle S-curve for depth: deeper shadows, brighter mids.
    c.rgb = clamp(c.rgb, 0.0, 1.0);
    c.rgb = mix(c.rgb, c.rgb * c.rgb * (3.0 - 2.0 * c.rgb), 0.28);
    // Split tone: cool shadows, warm highlights.
    float l2 = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
    c.rgb += mix(vec3(-0.008, 0.0, 0.016), vec3(0.016, 0.006, -0.012), smoothstep(0.15, 0.75, l2));
    float d = distance(vUv, vec2(0.5));
    c.rgb *= mix(1.0, 0.8, smoothstep(0.38, 0.9, d));                       // vignette
    float g = fract(sin(dot(vUv * uRes + fract(uTime) * 91.7, vec2(12.9898, 78.233))) * 43758.5453);
    c.rgb += (g - 0.5) * 0.022;                                              // film grain
    gl_FragColor = c;
  }`;

export function createScene(container) {
  /* Renderer + post ----------------------------------------------------- */
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  let pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Neutral tone mapping keeps hues true and saturated (ACES shifts and mutes them).
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'A maple tree in an open Minnesota field under a wide sky.');
  container.prepend(canvas);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xd0d6d8, 0.002);

  const camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.3, 12000);
  let viewDist = MIN_DIST;
  const defaultPosition = () => TARGET.clone().addScaledVector(VIEW_DIR, viewDist);
  camera.position.copy(defaultPosition());

  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.2, 0.55, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uVibrance: { value: 0.35 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: GRADE_FRAG,
  });
  composer.addPass(grade);

  /* Camera: a full circle around the tree, with a little up/down tilt -- */
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(TARGET);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.rotateSpeed = 0.45;
  const basePolar = Math.acos(VIEW_DIR.y);
  // No azimuth limits: the camera can go all the way around.
  controls.minPolarAngle = basePolar - ORBIT.tiltUp;
  controls.maxPolarAngle = basePolar + ORBIT.tiltDown;
  controls.update();

  let resetting = false;
  function settle() {
    // Flush queued orbit input and momentum, then pin the default view.
    controls.enableDamping = false;
    controls.update();
    camera.position.copy(defaultPosition());
    controls.target.copy(TARGET);
    controls.update();
    controls.enableDamping = true;
  }
  function resetCamera(instant) {
    pendingYaw = 0;
    if (instant) { settle(); resetting = false; } else { resetting = true; }
  }
  // Keyboard orbit: queue a turn around the tree, eased over a few frames.
  let pendingYaw = 0;
  function turn(dir, instant) {
    if (resetting) return;
    pendingYaw += dir * ORBIT.keyTurn;
    if (instant) { applyYaw(pendingYaw); pendingYaw = 0; }
  }
  const yAxis = new THREE.Vector3(0, 1, 0);
  const off = new THREE.Vector3();
  function applyYaw(a) {
    off.copy(camera.position).sub(controls.target).applyAxisAngle(yAxis, a);
    camera.position.copy(controls.target).add(off);
  }
  const sph = new THREE.Spherical(), homeSph = new THREE.Spherical();

  /* Sky + clouds -------------------------------------------------------- */
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uGlow: { value: 1 },
      uWarmCol: { value: new THREE.Color('#ff9a6a') }, uWarm: { value: 0 },
    },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: SKY_FRAG,
  });
  const skyGeo = new THREE.SphereGeometry(9000, 48, 24);
  const makeSky = () => new THREE.Mesh(skyGeo, skyMat);
  const cloudMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
    uniforms: {
      uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() },
      uLight: { value: new THREE.Color() }, uDark: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() },
      uCover: { value: 0.5 }, uStorm: { value: 0 }, uHazeAmt: { value: 0.3 }, uFlash: { value: 0 }, uOffset: { value: new THREE.Vector2() },
      uPuff: { value: 0 }, uCirrus: { value: 0 }, uWarmCol: { value: new THREE.Color('#ffb08a') }, uWarm: { value: 0 },
    },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: CLOUD_FRAG,
  });
  const makeClouds = () => { const m = new THREE.Mesh(new THREE.SphereGeometry(8000, 48, 24), cloudMat); m.renderOrder = -9; return m; };
  const sky = makeSky();
  sky.renderOrder = -10;
  const clouds = makeClouds();
  scene.add(sky, clouds);

  // Environment lighting comes from the same sky, re-baked as the season changes.
  const envScene = new THREE.Scene();
  const envGroundMat = new THREE.MeshBasicMaterial({ color: 0x556644, side: THREE.DoubleSide });
  const envGround = new THREE.Mesh(new THREE.CircleGeometry(6000, 32).rotateX(-Math.PI / 2), envGroundMat);
  envGround.position.y = -30;
  envScene.add(makeSky(), makeClouds(), envGround);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;
  let envKey = -1, envTime = -1;
  function bakeEnvironment(look, time, force) {
    const key = look.p + look.cover * 0.3 + look.storm * 0.2 + look.snowDepth * 0.1;
    if (!force && (Math.abs(key - envKey) < 0.004 || time - envTime < 0.15)) return;
    envKey = key; envTime = time;
    const next = pmrem.fromScene(envScene, 0, 1, 20000);
    if (envRT) envRT.dispose();
    envRT = next;
    scene.environment = envRT.texture;
  }

  /* Sun ---------------------------------------------------------------- */
  const sun = new THREE.DirectionalLight(0xffeedd, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 200 });
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.025;
  sun.target.position.set(0, 4, 0);
  scene.add(sun, sun.target);

  /* Resize ---------------------------------------------------------------- */
  function resize() {
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(w, h);
    grade.uniforms.uRes.value.set(w * pixelRatio, h * pixelRatio);
    camera.aspect = w / h;
    // Fit the crown's width. On tall screens, widen the lens instead of
    // backing far off, so the camera stays in the grass near the tree.
    camera.fov = BASE_FOV;
    const halfH = Math.atan(Math.tan(THREE.MathUtils.degToRad(BASE_FOV / 2)) * camera.aspect);
    viewDist = Math.max(MIN_DIST, 9.5 / Math.tan(halfH));
    if (viewDist > MAX_DIST) {
      viewDist = MAX_DIST;
      camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan((9.5 / MAX_DIST) / camera.aspect));
    }
    const off = camera.position.clone().sub(controls.target).setLength(viewDist);
    camera.position.copy(controls.target).add(off);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);
  resize();

  /* Picking ---------------------------------------------------------------- */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let hitTargets = [];
  function hitTest(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return raycaster.intersectObjects(hitTargets, false).length > 0;
  }

  /* Per-frame -------------------------------------------------------------- */
  const sunDir = new THREE.Vector3();
  const tmp = new THREE.Color();
  const cloudOffset = new THREE.Vector2(3.1, 7.4);

  function update(look, dt, time, flash, wind, motion) {
    // Sun position from the season
    const el = look.sunElevation;
    sunDir.set(SUN_AZIMUTH.x * Math.cos(el), Math.sin(el), SUN_AZIMUTH.y * Math.cos(el)).normalize();
    sun.position.copy(sun.target.position).addScaledVector(sunDir, 90);
    sun.color.copy(look.sunColor);
    sun.intensity = look.sunIntensity;

    // Sky
    const su = skyMat.uniforms;
    su.uZenith.value.copy(look.skyZenith).multiplyScalar(SKY_GAIN);
    su.uHorizon.value.copy(look.hazeColor).multiplyScalar(SKY_GAIN * (1 - 0.35 * look.storm));
    su.uSunDir.value.copy(sunDir);
    su.uSunCol.value.copy(look.sunColor).multiplyScalar(SKY_GAIN);
    su.uGlow.value = (1 - look.storm * 0.9) * (1 - look.snowfall * 0.8);
    su.uWarm.value = look.warm * (1 - 0.8 * look.storm) * (1 - 0.8 * look.snowfall);

    // Clouds
    cloudOffset.x += U.uWindDir.value.x * (0.004 + wind * 0.02) * dt * motion;
    cloudOffset.y += U.uWindDir.value.y * (0.004 + wind * 0.02) * dt * motion;
    const cu = cloudMat.uniforms;
    cu.uSunDir.value.copy(sunDir);
    cu.uSunCol.value.copy(look.sunColor).multiplyScalar(1 - look.storm);
    cu.uLight.value.copy(look.cloudLight).multiplyScalar(1.6 * (1 - 0.45 * look.storm));
    cu.uDark.value.copy(look.cloudDark).multiplyScalar(1.1 * (1 - 0.4 * look.storm));
    cu.uHaze.value.copy(look.hazeColor).multiplyScalar(SKY_GAIN * (1 - 0.35 * look.storm));
    cu.uCover.value = look.cover;
    cu.uPuff.value = look.puff * (1 - look.storm);
    cu.uCirrus.value = look.cirrus * (1 - look.storm) * (1 - look.snowfall);
    cu.uWarm.value = su.uWarm.value;
    cu.uStorm.value = look.storm;
    cu.uHazeAmt.value = look.haze + look.storm * 0.5 + look.snowfall;
    cu.uFlash.value = flash;
    cu.uOffset.value.copy(cloudOffset);

    // Fog matches the haze at the horizon (aerial perspective)
    scene.fog.color.copy(look.hazeColor).multiplyScalar(1 - 0.3 * look.storm);
    scene.fog.density = look.fogDensity;

    // Ground bounce for the environment light: grass, or snow in winter
    envGroundMat.color.copy(look.grass).multiplyScalar(0.35).lerp(tmp.set(0xc8ced4), Math.min(1, look.snowDepth * 1.6));
    bakeEnvironment(look, time, false);
    scene.environmentIntensity = 0.55 + 0.25 * look.storm + 0.15 * look.snowfall + flash * 2.5;
    renderer.toneMappingExposure = EXPOSURE * (1 + 0.1 * look.storm - 0.2 * look.snowDepth);
    // Less vibrance in gray weather, so storms and snow stay moody.
    grade.uniforms.uVibrance.value = 0.38 * (1 - 0.5 * look.storm) * (1 - 0.6 * look.snowfall) * (1 - 0.7 * look.snowDepth);

    // Sky fill for the canopy: blue from above, dimmer under storm clouds.
    U.uSkyCol.value.copy(look.skyZenith).lerp(look.hazeColor, 0.35).multiplyScalar(0.22 * (1 - 0.4 * look.storm));

    // Sun direction for the leaf and grass back-light glow
    U.uSunDirView.value.copy(sunDir).transformDirection(camera.matrixWorldInverse);
    U.uSunCol.value.copy(look.sunColor).multiplyScalar(look.sunIntensity * 0.5);

    // Camera
    if (resetting) {
      // Swing back around the tree (the short way), never through the trunk.
      controls.enabled = false;
      const k = 1 - Math.exp(-dt * 5);
      controls.target.lerp(TARGET, k);
      sph.setFromVector3(off.copy(camera.position).sub(controls.target));
      homeSph.setFromVector3(defaultPosition().sub(TARGET));
      const dTh = Math.atan2(Math.sin(homeSph.theta - sph.theta), Math.cos(homeSph.theta - sph.theta));
      sph.theta += dTh * k;
      sph.phi += (homeSph.phi - sph.phi) * k;
      sph.radius += (homeSph.radius - sph.radius) * k;
      camera.position.setFromSpherical(sph).add(controls.target);
      if (Math.abs(dTh) < 0.002 && camera.position.distanceTo(defaultPosition()) < 0.02) { settle(); resetting = false; controls.enabled = true; }
    } else if (pendingYaw) {
      const step = Math.abs(pendingYaw) < 1e-4 ? pendingYaw : pendingYaw * (1 - Math.exp(-dt * 8));
      applyYaw(step);
      pendingYaw -= step;
    }
    controls.update();
    sky.position.copy(camera.position);
    clouds.position.copy(camera.position);
    grade.uniforms.uTime.value = time;
  }

  return {
    renderer, scene, camera, controls,
    setHitTargets(t) { hitTargets = t; },
    hitTest, resetCamera, turn, update,
    // Place the camera `yaw` radians around the tree from the default view.
    setOrbit(yaw) {
      controls.enableDamping = false;
      camera.position.copy(defaultPosition()).sub(TARGET).applyAxisAngle(yAxis, yaw).add(TARGET);
      controls.target.copy(TARGET);
      controls.update();
    },
    yaw: () => controls.getAzimuthalAngle(),
    isResetting: () => resetting,
    render() { composer.render(); },
    setPixelRatio(r) { pixelRatio = r; resize(); },
    getPixelRatio: () => pixelRatio,
    setBloom(on) { bloom.enabled = on; },
    setShadowSize(s) { sun.shadow.mapSize.set(s, s); sun.shadow.map?.dispose(); sun.shadow.map = null; },
  };
}
