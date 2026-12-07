// weather.js — rain streaks, snowflakes, falling leaves, and spring
// lightning. Rain and snow run on the GPU (one draw call each); their
// visible share follows the weather intensity from computeLook().

import * as THREE from 'three';
import { leafColorJS, uniforms as U } from './tree.js';

// Particle volume around the tree, in front of the camera. It turns with
// the camera (setYaw), so rain and snow fill the view from any side.
const BOX_MIN = new THREE.Vector3(-38, -0.5, -34);
const BOX_SIZE = new THREE.Vector3(76, 34, 54);

// Caps that keep a mid-range laptop at 60 fps. Quality scales them down.
export const LIMITS = { rain: 2600, snow: 6500, leaves: 160, landed: 1400 };

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createWeather({ scene, camera, renderer, tree }) {
  const rng = mulberry32(42);
  let reduced = false;
  let quality = 1;

  /* Rain: line streaks ---------------------------------------------- */
  const RN = LIMITS.rain;
  const rPos = new Float32Array(RN * 6), rEnd = new Float32Array(RN * 2), rRank = new Float32Array(RN * 2), rSpeed = new Float32Array(RN * 2);
  for (let i = 0; i < RN; i++) {
    const x = BOX_MIN.x + rng() * BOX_SIZE.x, y = BOX_MIN.y + rng() * BOX_SIZE.y, z = BOX_MIN.z + rng() * BOX_SIZE.z;
    const s = rng();
    for (let e = 0; e < 2; e++) {
      const k = i * 2 + e;
      rPos.set([x, y, z], k * 3);
      rEnd[k] = e; rRank[k] = i / RN; rSpeed[k] = s;
    }
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
  rainGeo.setAttribute('aEnd', new THREE.BufferAttribute(rEnd, 1));
  rainGeo.setAttribute('aRank', new THREE.BufferAttribute(rRank, 1));
  rainGeo.setAttribute('aSpeed', new THREE.BufferAttribute(rSpeed, 1));
  const rainMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: {
      uIntensity: { value: 0 }, uFallT: { value: 0 }, uDriftX: { value: 0 }, uSlant: { value: 0 },
      uBoxMin: { value: BOX_MIN }, uBoxSize: { value: BOX_SIZE },
      uColor: { value: new THREE.Color('#c9d3dc') }, uOpacity: { value: 0.5 },
    },
    vertexShader: /* glsl */`
      attribute float aEnd; attribute float aRank; attribute float aSpeed;
      uniform float uIntensity; uniform float uFallT; uniform float uDriftX; uniform float uSlant;
      uniform vec3 uBoxMin; uniform vec3 uBoxSize;
      varying float vA;
      void main() {
        float sp = 0.75 + aSpeed * 0.5;
        float y = mod(position.y - uBoxMin.y - uFallT * sp, uBoxSize.y);
        float x = mod(position.x - uBoxMin.x + uDriftX * sp, uBoxSize.x);
        vec3 p = vec3(uBoxMin.x + x, uBoxMin.y + y, position.z);
        vec3 dir = normalize(vec3(uSlant, -1.0, 0.0));
        p -= dir * aEnd * (0.6 + 0.7 * aSpeed);
        vA = smoothstep(aRank, aRank + 0.06, uIntensity) * mix(0.95, 0.12, aEnd) * smoothstep(0.0, 1.5, y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uOpacity; varying float vA;
      void main() {
        gl_FragColor = vec4(uColor, vA * uOpacity);
        #include <colorspace_fragment>
      }`,
  });
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false;
  rain.renderOrder = 5;
  scene.add(rain);

  /* Snow: soft points ----------------------------------------------- */
  const SN = LIMITS.snow;
  const sPos = new Float32Array(SN * 3), sRank = new Float32Array(SN), sSize = new Float32Array(SN), sPhase = new Float32Array(SN);
  for (let i = 0; i < SN; i++) {
    sPos.set([BOX_MIN.x + rng() * BOX_SIZE.x, BOX_MIN.y + rng() * BOX_SIZE.y, BOX_MIN.z + rng() * BOX_SIZE.z], i * 3);
    sRank[i] = i / SN; sSize[i] = rng(); sPhase[i] = rng() * Math.PI * 2;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  snowGeo.setAttribute('aRank', new THREE.BufferAttribute(sRank, 1));
  snowGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
  snowGeo.setAttribute('aPhase', new THREE.BufferAttribute(sPhase, 1));
  const snowMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: {
      uIntensity: { value: 0 }, uFallT: { value: 0 }, uDriftX: { value: 0 }, uTime: { value: 0 },
      uScale: { value: 1000 }, uSway: { value: 1 },
      uBoxMin: { value: BOX_MIN }, uBoxSize: { value: BOX_SIZE }, uColor: { value: new THREE.Color('#f7f9fb') },
    },
    vertexShader: /* glsl */`
      attribute float aRank; attribute float aSize; attribute float aPhase;
      uniform float uIntensity; uniform float uFallT; uniform float uDriftX; uniform float uTime;
      uniform float uScale; uniform float uSway; uniform vec3 uBoxMin; uniform vec3 uBoxSize;
      varying float vA;
      void main() {
        float sp = 0.6 + aSize * 0.8;
        float y = mod(position.y - uBoxMin.y - uFallT * sp, uBoxSize.y);
        float wob = sin(uTime * 0.8 + aPhase) * 0.8 * uSway;
        float x = mod(position.x - uBoxMin.x + uDriftX * (0.7 + aSize * 0.6) + wob, uBoxSize.x);
        float z = position.z + cos(uTime * 0.6 + aPhase * 1.3) * 0.6 * uSway;
        vec4 mv = modelViewMatrix * vec4(uBoxMin.x + x, uBoxMin.y + y, z, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(1.0, (0.05 + aSize * 0.09) * uScale / -mv.z);
        vA = smoothstep(aRank, aRank + 0.05, uIntensity) * smoothstep(0.0, 1.5, y);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(uColor, smoothstep(0.5, 0.15, d) * vA * 0.95);
        #include <colorspace_fragment>
      }`,
  });
  const snow = new THREE.Points(snowGeo, snowMat);
  snow.frustumCulled = false;
  snow.renderOrder = 6;
  scene.add(snow);

  /* Falling leaves: real leaf meshes, pooled ------------------------ */
  const LN = LIMITS.leaves;
  const fallingMat = new THREE.MeshStandardMaterial({ map: tree.leafTexture, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6 });
  fallingMat.alphaToCoverage = true;
  const leafMesh = new THREE.InstancedMesh(tree.leafCardGeometry, fallingMat, LN);
  leafMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  leafMesh.setColorAt(0, new THREE.Color());
  leafMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  leafMesh.count = 0;
  leafMesh.frustumCulled = false;
  scene.add(leafMesh);
  const active = [];
  const pool = Array.from({ length: LN }, () => ({
    p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), axis: new THREE.Vector3(),
    spin: 0, s: 0, phase: 0, color: new THREE.Color(),
  }));
  let spawnAcc = 0;

  /* Landed leaves: each falling leaf settles flat where it lands and stays.
     A ring buffer, so the oldest are recycled once the cap is reached. */
  const LD = LIMITS.landed;
  const landedMat = new THREE.MeshStandardMaterial({ map: tree.leafTexture, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 });
  landedMat.alphaToCoverage = true;
  const landedMesh = new THREE.InstancedMesh(tree.leafCardGeometry, landedMat, LD);
  landedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  landedMesh.setColorAt(0, new THREE.Color());
  landedMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  landedMesh.count = 0;
  landedMesh.frustumCulled = false;
  landedMesh.receiveShadow = true;
  scene.add(landedMesh);
  const landed = Array.from({ length: LD }, () => ({
    p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 0, color: new THREE.Color(), brown: 0,
  }));
  let landedCount = 0, landedNext = 0, landedScale = 1;
  const eul = new THREE.Euler(), tmpC = new THREE.Color();
  function land(L, groundY) {
    const D = landed[landedNext];
    landedNext = (landedNext + 1) % LD;
    landedCount = Math.min(LD, landedCount + 1);
    // Rest on the ground or caught on top of the grass, lying nearly flat.
    D.p.set(L.p.x, groundY + rng() * rng() * 0.22, L.p.z);
    D.q.setFromEuler(eul.set(-Math.PI / 2 + (rng() - 0.5) * 0.7, (rng() - 0.5) * 0.5, rng() * Math.PI * 2));
    D.s = L.s;
    D.color.copy(L.color);
    D.brown = 0.35 + rng() * 0.55;
  }

  const { positions, seeds, seeds2, drops, count: leafCount } = tree.leafData;
  const mtx = new THREE.Matrix4(), scl = new THREE.Vector3(), dq = new THREE.Quaternion();

  function spawnLeaf(look) {
    const L = pool.pop();
    if (!L) return;
    let i = 0;
    for (let t = 0; t < 8; t++) {
      i = Math.floor(rng() * leafCount);
      if (drops[i] > look.drop - 0.2 && drops[i] < look.drop + 0.12) break;
    }
    L.p.set(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
    L.v.set(0, -0.3, 0);
    L.axis.set(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
    L.q.setFromAxisAngle(L.axis, rng() * Math.PI * 2);
    L.axis.set(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
    L.spin = 2 + rng() * 4;
    L.s = 0.26 + rng() * 0.1;
    L.phase = rng() * 10;
    leafColorJS(seeds[i], seeds2[i], look, L.color);
    active.push(L);
  }

  /* Lightning (spring storms only) ---------------------------------- */
  const MAXV = 1200;
  function ribbon(width) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAXV * 3), 3));
    g.setDrawRange(0, 0);
    g.userData.width = width;
    return g;
  }
  const boltCoreGeo = ribbon(1.5), boltGlowGeo = ribbon(8);
  const boltCoreMat = new THREE.MeshBasicMaterial({ color: '#eef0ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const boltGlowMat = boltCoreMat.clone();
  boltGlowMat.color.set('#9aa6ff');
  const boltCore = new THREE.Mesh(boltCoreGeo, boltCoreMat);
  const boltGlow = new THREE.Mesh(boltGlowGeo, boltGlowMat);
  for (const b of [boltCore, boltGlow]) { b.frustumCulled = false; b.visible = false; b.renderOrder = -4; scene.add(b); }

  function buildBolt() {
    const x0 = (rng() - 0.5) * 300, z0 = -170 - rng() * 130;
    const paths = [];
    const main = [[x0, 92]];
    let x = x0, y = 92;
    while (y > 0) { y = Math.max(0, y - (5 + rng() * 7)); x += (rng() - 0.5) * 10; main.push([x, y]); }
    paths.push(main);
    for (let b = 0; b < 3; b++) {
      const start = main[1 + Math.floor(rng() * (main.length / 2))];
      const br = [start.slice()];
      let bx = start[0], by = start[1];
      const dirx = rng() < 0.5 ? -1 : 1;
      for (let s = 0; s < 4; s++) { by -= 4 + rng() * 5; bx += dirx * (3 + rng() * 5); br.push([bx, by]); }
      paths.push(br);
    }
    for (const g of [boltCoreGeo, boltGlowGeo]) {
      const arr = g.attributes.position.array;
      const w = g.userData.width;
      let v = 0;
      for (const path of paths) {
        const taper = path === main ? 1 : 0.5;
        for (let i = 0; i < path.length - 1 && v + 6 <= MAXV; i++) {
          const [ax, ay] = path[i], [bx, by] = path[i + 1];
          let nx = -(by - ay), ny = bx - ax;
          const l = Math.hypot(nx, ny) || 1;
          nx = (nx / l) * w * 0.5 * taper; ny = (ny / l) * w * 0.5 * taper;
          const quad = [ax - nx, ay - ny, ax + nx, ay + ny, bx + nx, by + ny, ax - nx, ay - ny, bx + nx, by + ny, bx - nx, by - ny];
          for (let k = 0; k < 6; k++) arr.set([quad[k * 2], quad[k * 2 + 1], z0], (v + k) * 3);
          v += 6;
        }
      }
      g.setDrawRange(0, v);
      g.attributes.position.needsUpdate = true;
      g.computeBoundingSphere();
    }
  }

  let nextStrike = 1.5;
  let strikeAt = -10;
  let pulses = [];
  function flashAt(time) {
    let f = 0;
    for (const [dt, amp] of pulses) {
      const t = time - strikeAt - dt;
      if (t >= 0) f += amp * Math.exp(-t / 0.07);
    }
    return f;
  }

  /* Update ---------------------------------------------------------- */
  function update(look, dt, time, wind, windDir) {
    const on = !reduced;
    rain.visible = on && look.rain > 0.001;
    snow.visible = on && look.snowfall > 0.001;

    // Rain
    const rI = Math.min(1, look.rain * quality);
    rainMat.uniforms.uIntensity.value = rI;
    const rDrift = windDir.x * (1.5 + wind * 8);
    rainMat.uniforms.uFallT.value += 24 * dt;
    rainMat.uniforms.uDriftX.value += rDrift * dt;
    rainMat.uniforms.uSlant.value = rDrift / 24;
    rainGeo.setDrawRange(0, Math.ceil(Math.min(1, rI + 0.07) * RN) * 2);

    // Snow: heavier and more sideways deeper into winter
    const sI = Math.min(1, look.snowfall * quality);
    const su = snowMat.uniforms;
    su.uIntensity.value = sI;
    su.uTime.value = time;
    su.uFallT.value += (1.1 + wind * 0.7) * dt;
    su.uDriftX.value += windDir.x * (0.4 + wind * wind * 11 * look.snowfall) * dt;
    su.uSway.value = 1 - Math.min(0.7, wind * look.snowfall * 0.7);
    su.uScale.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    snowGeo.setDrawRange(0, Math.ceil(Math.min(1, sI + 0.06) * SN));

    // Falling leaves
    if (on) {
      spawnAcc += look.leafFall * (5 + 36 * wind) * quality * dt;
      while (spawnAcc >= 1) { spawnAcc -= 1; spawnLeaf(look); }
    } else {
      spawnAcc = 0;
    }
    const groundY = 0.05 + look.snowDepth * 0.42;
    const pushX = windDir.x * wind * 4.5, pushZ = windDir.y * wind * 4.5;
    const kx = Math.min(1, dt * 1.2), ky = Math.min(1, dt * 2);
    for (let i = active.length - 1; i >= 0; i--) {
      const L = active[i];
      L.v.x += (pushX - L.v.x) * kx;
      L.v.z += (pushZ - L.v.z) * kx;
      L.v.y += (-1.15 - L.v.y) * ky;
      L.p.addScaledVector(L.v, dt);
      L.p.x += Math.sin(time * 2.7 + L.phase) * 0.7 * dt;
      L.p.z += Math.cos(time * 2.1 + L.phase) * 0.5 * dt;
      L.q.multiply(dq.setFromAxisAngle(L.axis, L.spin * dt));
      // Out of the leaf-fall window (scrubbed into winter or back to summer): shrink away.
      if (look.leafFall <= 0.001) L.s *= Math.exp(-dt * 5);
      if (L.p.y < groundY && L.s > 0.1 && look.leafFall > 0.001) land(L, groundY);
      if (!on || L.s < 0.03 || L.p.y < groundY || Math.abs(L.p.x) > 45 || Math.abs(L.p.z) > 40) {
        active.splice(i, 1);
        pool.push(L);
      }
    }
    for (let i = 0; i < active.length; i++) {
      const L = active[i];
      mtx.compose(L.p, L.q, scl.setScalar(L.s));
      leafMesh.setMatrixAt(i, mtx);
      leafMesh.setColorAt(i, L.color);
    }
    leafMesh.count = active.length;
    leafMesh.instanceMatrix.needsUpdate = true;
    leafMesh.instanceColor.needsUpdate = true;

    // Landed leaves brown with time, and go away under snow or when the
    // year is scrubbed back before leaf drop.
    const keep = look.drop > 0.02 && look.snowDepth < 0.3;
    landedScale += ((keep ? 1 : 0) - landedScale) * Math.min(1, dt * 4);
    const bury = 1 - Math.min(1, look.snowDepth / 0.3);
    if (landedScale < 0.02 && !keep) { landedCount = 0; landedNext = 0; }
    const fallen = U.uFallen.value;
    for (let i = 0; i < landedCount; i++) {
      const D = landed[i];
      mtx.compose(D.p, D.q, scl.setScalar(D.s * landedScale * bury));
      landedMesh.setMatrixAt(i, mtx);
      landedMesh.setColorAt(i, tmpC.copy(D.color).lerp(fallen, Math.min(1, look.brown * D.brown)));
    }
    landedMesh.count = landedCount;
    landedMesh.instanceMatrix.needsUpdate = true;
    landedMesh.instanceColor.needsUpdate = true;

    // Lightning: only while the spring storm channel is above zero.
    let flash = 0;
    if (on && look.lightning > 0.02) {
      if (time >= nextStrike) {
        buildBolt();
        strikeAt = time;
        pulses = [[0, 1], [0.08 + rng() * 0.06, 0.55 + rng() * 0.3], [0.22 + rng() * 0.12, 0.3 + rng() * 0.3]];
        nextStrike = time + (7.5 - 5.5 * look.lightning) * (0.5 + rng());
      }
      flash = flashAt(time);
    } else {
      nextStrike = Math.max(nextStrike, time + 0.8 + rng() * 1.5);
    }
    const boltA = Math.min(1, flash * 1.4);
    boltCore.visible = boltGlow.visible = boltA > 0.02;
    boltCoreMat.opacity = boltA;
    boltGlowMat.opacity = boltA * 0.28;
    return Math.min(1.2, flash);
  }

  return {
    update,
    setReduced(r) {
      reduced = r;
      if (r) { boltCore.visible = boltGlow.visible = false; }
    },
    setQuality(q) { quality = q; },
    setYaw(a) { rain.rotation.y = a; snow.rotation.y = a; },
  };
}
