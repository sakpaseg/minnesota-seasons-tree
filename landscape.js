// landscape.js — the open field around the maple: ground, grass blades,
// seasonal wildflowers, and the woodlots and spruce windbreaks on the horizon.

import * as THREE from 'three';
import {
  patchMaterial, mulberry32, createDeciduousVariant, makeBarkMaterial, makeLeafMaterial,
} from './tree.js';

/* ------------------------------------------------------------------ */
/* Wildflowers: when each kind blooms (progress 0..1)                  */
/* ------------------------------------------------------------------ */

// type index -> atlas cell. Bloom windows are [start, end] in progress.
export const FLOWERS = [
  { name: 'dandelion',        bloom: [0.1, 0.24],  stem: [0.14, 0.26], head: 0.085 },
  { name: 'dandelion seed',   bloom: [0.2, 0.3],   stem: [0.28, 0.38], head: 0.1 },
  { name: 'violet',           bloom: [0.08, 0.2],  stem: [0.06, 0.1],  head: 0.06 },
  { name: 'black-eyed susan', bloom: [0.33, 0.5],  stem: [0.45, 0.7],  head: 0.14 },
  { name: 'coneflower',       bloom: [0.36, 0.5],  stem: [0.55, 0.85], head: 0.15 },
  { name: 'yarrow',           bloom: [0.27, 0.46], stem: [0.3, 0.5],   head: 0.1 },
  { name: 'goldenrod',        bloom: [0.45, 0.62], stem: [0.65, 0.95], head: 0.2 },
  { name: 'aster',            bloom: [0.5, 0.66],  stem: [0.35, 0.6],  head: 0.1 },
];

/* ------------------------------------------------------------------ */
/* JS twin of the GLSL hill noise, so distant trees sit on the hills.  */
/* ------------------------------------------------------------------ */
const fract = (x) => x - Math.floor(x);
function msHash(x, y) {
  let a = fract(x * 0.1031), b = fract(y * 0.1031), c = fract(x * 0.1031);
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d; b += d; c += d;
  return fract((a + b) * c);
}
function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = msHash(ix, iy), b = msHash(ix + 1, iy), c = msHash(ix, iy + 1), d = msHash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
export function hillHeight(x, z) {
  const d = Math.hypot(x, z);
  return (vnoise(x * 0.012, z * 0.012) - 0.45) * 8 * smooth(90, 260, d)
       + (vnoise(x * 0.04, z * 0.04) - 0.5) * 1.5 * smooth(60, 160, d);
}

/* ------------------------------------------------------------------ */
/* Textures                                                            */
/* ------------------------------------------------------------------ */

function makeFlowerAtlas() {
  const S = 128, n = FLOWERS.length;
  const c = document.createElement('canvas'); c.width = S * n; c.height = S;
  const g = c.getContext('2d');
  const rnd = mulberry32(31);
  const petals = (cx, cy, count, len, wid, color, jitter = 0.1, rot = 0) => {
    for (let i = 0; i < count; i++) {
      const a = rot + (i / count) * Math.PI * 2 + (rnd() - 0.5) * jitter;
      g.save(); g.translate(cx, cy); g.rotate(a);
      g.fillStyle = typeof color === 'function' ? color() : color;
      g.beginPath(); g.ellipse(len * 0.5, 0, len * 0.5, wid, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  };
  const disc = (cx, cy, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill(); };
  const shade = (base, v) => { const k = 0.85 + rnd() * v; return `rgb(${base.map((x) => Math.min(255, x * k) | 0).join(',')})`; };
  for (let t = 0; t < n; t++) {
    const cx = t * S + S / 2, cy = S / 2;
    switch (t) {
      case 0: // dandelion
        petals(cx, cy, 70, 52, 3.2, () => shade([242, 190, 26], 0.25), 0.2);
        petals(cx, cy, 40, 32, 3, () => shade([236, 176, 18], 0.2), 0.3);
        disc(cx, cy, 9, '#d9a210');
        break;
      case 1: // seed head
        g.strokeStyle = 'rgba(245,245,240,0.75)'; g.lineWidth = 1;
        for (let i = 0; i < 140; i++) {
          const a = rnd() * Math.PI * 2, r = 40 + rnd() * 18;
          g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.stroke();
          disc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.2, 'rgba(250,250,246,0.9)');
        }
        disc(cx, cy, 6, '#b9b29a');
        break;
      case 2: // violet
        petals(cx, cy, 5, 50, 20, () => shade([104, 74, 168], 0.3), 0.15, -Math.PI / 2);
        disc(cx, cy, 8, '#f1efe6'); disc(cx, cy, 4, '#e8c13a');
        break;
      case 3: // black-eyed susan
        petals(cx, cy, 14, 56, 9, () => shade([232, 164, 26], 0.22), 0.12);
        disc(cx, cy, 15, '#3b2414'); disc(cx - 3, cy - 3, 6, '#5a3820');
        break;
      case 4: // purple coneflower
        petals(cx, cy, 15, 58, 9, () => shade([196, 104, 160], 0.25), 0.12);
        disc(cx, cy, 17, '#9c4f1c');
        for (let i = 0; i < 40; i++) disc(cx + (rnd() - 0.5) * 26, cy + (rnd() - 0.5) * 26, 1.8, '#c76a24');
        break;
      case 5: // yarrow
        for (let i = 0; i < 60; i++) {
          const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 48;
          disc(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.75, 4 + rnd() * 3, shade([244, 240, 228], 0.15));
        }
        break;
      case 6: // goldenrod plume
        for (let i = 0; i < 260; i++) {
          const yy = rnd(), spread = (1 - yy) * 34 + 6;
          const x = cx + (rnd() - 0.5) * 2 * spread + yy * 10, y = 10 + yy * (S - 20);
          disc(x, y, 2 + rnd() * 2.4, shade([222, 176, 38], 0.25));
        }
        break;
      case 7: // aster
        petals(cx, cy, 26, 46, 3.6, () => shade([170, 154, 214], 0.22), 0.18);
        disc(cx, cy, 9, '#e2b42c');
        break;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeNeedleTexture() {
  const W = 256, H = 128;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const rnd = mulberry32(77);
  const needles = (x0, y0, x1, y1, len, density) => {
    const L = Math.hypot(x1 - x0, y1 - y0), steps = Math.floor(L * density);
    for (let i = 0; i < steps; i++) {
      const t = i / steps, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      const taper = 1 - t * 0.6;
      for (const s of [-1, 1]) {
        const a = Math.atan2(y1 - y0, x1 - x0) + s * (0.9 + rnd() * 0.5);
        const l = len * taper * (0.7 + rnd() * 0.5);
        const v = 30 + rnd() * 45;
        g.strokeStyle = `rgba(${v * 0.55 | 0},${v * 1.05 + 20 | 0},${v * 0.75 + 10 | 0},0.95)`;
        g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      }
    }
  };
  needles(0, H / 2, W - 6, H / 2 + 4, 26, 0.9);
  for (let k = 0; k < 7; k++) {
    const x = 30 + k * 30, s = k % 2 ? 1 : -1;
    needles(x, H / 2, x + 40, H / 2 + s * (38 - k * 3), 16, 0.8);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}


/* ------------------------------------------------------------------ */
/* Bunny tracks in the snow                                            */
/* Each trail is drawn into a small height map around the tree:       */
/* R = print depth, G = when along the trail the print was made.      */
/* ------------------------------------------------------------------ */

export const TRACKS = {
  rect: { x0: -20, z0: -16, size: 40 }, // area of the field the tracks can cover (meters)
  res: 1024,                            // height-map pixels per side
  fillSeconds: [90, 35],                // seconds to fill in: calm air .. heavy snow
  freshAt: 0.6,                         // a new bunny comes by once the newest trail is this filled
  hopSeconds: 0.12,                     // how fast a new trail appears, per hop
};

function makeTrackSlot() {
  const c = document.createElement('canvas');
  c.width = c.height = TRACKS.res;
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  return { c, g, tex, fill: 1, reveal: 1.02, hops: 0 };
}

/** A wandering rabbit trail that visits the tree and hops on. */
function drawTrail(slot, seed) {
  const rng = mulberry32(seed);
  const { x0, z0, size } = TRACKS.rect;
  const R = TRACKS.res, k = R / size;
  const g = slot.g;
  g.fillStyle = '#000';
  g.fillRect(0, 0, R, R);

  // Waypoints: in from one side, a loop near the trunk, out the other side.
  const side = rng() < 0.5 ? -1 : 1;
  const pts = [
    [side * 22, -10 + rng() * 18],
    [side * (6 + rng() * 5), -4 + rng() * 10],
    [side * (1.5 + rng() * 2), 2.5 + rng() * 2],
    [-side * (2 + rng() * 2), -2 - rng() * 2],
    [-side * (7 + rng() * 6), -6 + rng() * 14],
    [-side * 22, -12 + rng() * 22],
  ];
  const prints = [];
  let x = pts[0][0], z = pts[0][1];
  let hx = pts[1][0] - x, hz = pts[1][1] - z;
  let wp = 1, hop = 0, onWp = 0;
  while (wp < pts.length && hop < 160) {
    const tx = pts[wp][0] - x, tz = pts[wp][1] - z;
    const d = Math.hypot(tx, tz);
    // close enough, or taking too long (never circle a waypoint)
    if (d < 1.8 || onWp > 14) { wp++; onWp = 0; continue; }
    onWp++;
    // steer toward the next waypoint, with a little wander
    let l = Math.hypot(hx, hz);
    hx = hx / l * 0.5 + (tx / d) * 0.5 + (rng() - 0.5) * 0.3;
    hz = hz / l * 0.5 + (tz / d) * 0.5 + (rng() - 0.5) * 0.3;
    l = Math.hypot(hx, hz); hx /= l; hz /= l;
    const step = rng() < 0.15 ? 0.5 + rng() * 0.3 : 1.1 + rng() * 0.5; // sometimes a short sniffing hop
    x += hx * step; z += hz * step;
    const nx = -hz, nz = hx;
    // Hind feet land side by side, ahead of the two front feet (one behind the other).
    // (Drawn about 1.5x life size so they read from the viewing distance.)
    prints.push({ x: x + nx * 0.12, z: z + nz * 0.12, hx, hz, L: 0.32, W: 0.12, hop });
    prints.push({ x: x - nx * 0.12, z: z - nz * 0.12, hx, hz, L: 0.32, W: 0.12, hop });
    prints.push({ x: x - hx * 0.4 + nx * 0.025, z: z - hz * 0.4 + nz * 0.025, hx, hz, L: 0.13, W: 0.11, hop });
    prints.push({ x: x - hx * 0.65 - nx * 0.03, z: z - hz * 0.65 - nz * 0.03, hx, hz, L: 0.13, W: 0.11, hop });
    hop++;
  }
  slot.hops = hop;
  for (const p of prints) {
    const px = (p.x - x0) * k, py = (p.z - z0) * k;
    if (px < -10 || py < -10 || px > R + 10 || py > R + 10) continue;
    const order = Math.round(1 + (p.hop / Math.max(1, hop)) * 250);
    g.save();
    g.translate(px, py);
    g.rotate(Math.atan2(p.hz, p.hx));
    g.scale((p.L * k) / 2, (p.W * k) / 2);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    gr.addColorStop(0, `rgba(255,${order},0,1)`);
    gr.addColorStop(0.55, `rgba(230,${order},0,0.9)`);
    gr.addColorStop(1, `rgba(0,${order},0,0)`);
    g.fillStyle = gr;
    g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  slot.tex.needsUpdate = true;
}

/* ------------------------------------------------------------------ */
/* Spruce                                                              */
/* ------------------------------------------------------------------ */

function buildSpruce(rng, H) {
  const P = [], N = [], UV = [], IDX = [];
  const tiers = 16;
  const quad = (a, b, c, d, n) => {
    const base = P.length / 3;
    for (const [p, uv] of [[a, [0, 0]], [b, [1, 0]], [c, [1, 1]], [d, [0, 1]]]) { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); UV.push(...uv); }
    IDX.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const y = H * (0.1 + 0.88 * t);
    const R = H * 0.27 * Math.pow(1 - t, 1.05) + 0.25;
    const m = 7;
    for (let k = 0; k < m; k++) {
      const a = (k / m) * Math.PI * 2 + i * 2.4 + rng() * 0.4;
      const d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const L = R * (0.85 + rng() * 0.3), W = Math.max(0.6, L * 0.6);
      const droop = -0.18 - rng() * 0.15;
      const tip = d.clone().multiplyScalar(L).add(new THREE.Vector3(0, y + droop * L, 0));
      const root = new THREE.Vector3(0, y + 0.15, 0);
      const side = new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(W * 0.5);
      // flat bough (needles face up) + a vertical card for volume
      const nUp = up.clone().addScaledVector(d, 0.25).normalize();
      quad(root.clone().sub(side), tip.clone().sub(side), tip.clone().add(side), root.clone().add(side), nUp);
      const vert = new THREE.Vector3(0, W * 0.45, 0);
      const nSide = new THREE.Vector3(-d.z, 0.3, d.x).normalize();
      quad(root.clone().sub(vert), tip.clone().sub(vert), tip.clone().add(vert), root.clone().add(vert), nSide);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setIndex(IDX);
  const trunk = new THREE.CylinderGeometry(0.05, 0.3, H, 6).translate(0, H / 2 - 0.3, 0);
  return { boughs: g, trunk };
}

/* ------------------------------------------------------------------ */
/* Landscape                                                           */
/* ------------------------------------------------------------------ */

const GROUND_FHEAD = /* glsl */`varying vec3 vGPos;
uniform sampler2D uTrackA; uniform sampler2D uTrackB; uniform vec4 uTrackRect; uniform vec4 uTrackState;
float trackDepth(vec2 xz) {
  vec2 uv = (xz - uTrackRect.xy) / uTrackRect.zw;
  float inside = step(0.0, uv.x) * step(0.0, uv.y) * step(uv.x, 1.0) * step(uv.y, 1.0);
  vec4 a = texture2D(uTrackA, uv), b = texture2D(uTrackB, uv);
  float da = a.r * step(a.g, uTrackState.y) * uTrackState.x;
  float db = b.r * step(b.g, uTrackState.w) * uTrackState.z;
  return max(da, db) * inside;
}
// Long, soft drifts shaped by the northwest wind.
float drift(vec2 p) {
  vec2 r = vec2(dot(p, vec2(0.83, 0.55)), dot(p, vec2(-0.55, 0.83)));
  return vnoise(r * vec2(0.1, 0.38)) * 0.65 + vnoise(p * 0.55) * 0.25 + vnoise(p * 2.3) * 0.1;
}`;

export function createLandscape(scene) {
  const rng = mulberry32(4242);
  const dummy = new THREE.Object3D();

  /* Ground ----------------------------------------------------------- */
  const slots = [makeTrackSlot(), makeTrackSlot()];
  const trackUniforms = {
    uTrackA: { value: slots[0].tex }, uTrackB: { value: slots[1].tex },
    uTrackRect: { value: new THREE.Vector4(TRACKS.rect.x0, TRACKS.rect.z0, TRACKS.rect.size, TRACKS.rect.size) },
    uTrackState: { value: new THREE.Vector4(0, 0, 0, 0) }, // depth A, reveal A, depth B, reveal B
  };
  const groundMat = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), 'ground', {
    uniforms: trackUniforms,
    vHead: 'varying vec3 vGPos;',
    begin: `transformed.y += hillHeight(transformed.xz) + snowRaise(transformed.xz); vGPos = transformed;`,
    fHead: GROUND_FHEAD,
    diffuse: `
      vec2 gp = vGPos.xz;
      float n1 = vnoise(gp * 0.05), n2 = vnoise(gp * 0.3), n3 = vnoise(gp * 1.6), n4 = vnoise(gp * vec2(7.0, 11.0));
      vec3 grassC = mix(uGrass, uGrassDry, clamp(uDry * 0.85 + (n1 - 0.5) * 0.7, 0.0, 1.0));
      grassC *= 0.66 + 0.26 * n2 + 0.14 * n3 + 0.1 * n4;
      float dirt = smoothstep(0.66, 0.82, vnoise(gp * 0.11 + 7.0)) * smoothstep(40.0, 10.0, length(gp));
      grassC = mix(grassC, vec3(0.2, 0.16, 0.11), dirt * 0.45);
      grassC *= 1.0 - 0.25 * uWet;
      float cover = snowCover(gp);
      // Snow: soft drifts, cool blue in the hollows and in fresh prints.
      float deep = cover * smoothstep(0.12, 0.3, uSnow);
      float dC = 0.5, t0 = 0.0, tx = 0.0, tz = 0.0;
      if (uSnow > 0.001) {           // snow-only work, skipped the rest of the year
        dC = drift(gp);
        if (uSnow > 0.12) {
          const float te = 0.035;
          t0 = trackDepth(gp) * deep;
          tx = trackDepth(gp + vec2(te, 0.0)) * deep;
          tz = trackDepth(gp + vec2(0.0, te)) * deep;
        }
      }
      vec3 snowC = uSnowCol * (0.96 + 0.04 * n3);
      snowC = mix(snowC, snowC * vec3(0.84, 0.9, 1.0), clamp((0.55 - dC) * 0.25, 0.0, 1.0));
      // In flat, sunless light prints show only by their shadowed hollows, so darken them more.
      float flatL = 1.0 - clamp(length(uSunCol) / 2.5, 0.0, 1.0);
      snowC *= 1.0 - (0.45 + 0.4 * flatL) * min(1.0, t0 * 1.4);
      snowC = mix(snowC, snowC * vec3(0.78, 0.86, 1.0), t0 * 0.8);
      vec4 diffuseColor = vec4(mix(grassC, snowC, cover), opacity);`,
    afterNormal: `
      {
        float e = 0.2;
        float hC = vnoise(vGPos.xz * 1.2), hX = vnoise((vGPos.xz + vec2(e, 0.0)) * 1.2), hZ = vnoise((vGPos.xz + vec2(0.0, e)) * 1.2);
        float k = 0.35 * (1.0 - cover);
        vec3 gN = vec3(-(hX - hC) / e * k, 1.0, -(hZ - hC) / e * k);
        // drifts
        if (uSnow > 0.001) {
          float de = 0.3;
          gN.xz -= vec2(drift(vGPos.xz + vec2(de, 0.0)) - dC, drift(vGPos.xz + vec2(0.0, de)) - dC) / de * 0.22 * cover;
          // footprints: pressed-in hollows with soft walls
          gN.xz += vec2(tx - t0, tz - t0) / 0.035 * 0.14;
        }
        normal = normalize((viewMatrix * vec4(normalize(gN), 0.0)).xyz);
        roughnessFactor = mix(1.0, 0.72, cover);
      }`,
    // Sun glints on the snow crystals (only where the sun actually reaches).
    beforeOpaque: `
      if (uSnow > 0.001) {
        float lit = dot(reflectedLight.directDiffuse, vec3(0.333)) / max(dot(diffuseColor.rgb, vec3(0.333)), 1e-3);
        vec3 V = normalize(vViewPosition);
        float r = msHash(floor(vGPos.xz * 36.0) + floor(V.xy * 40.0) * 7.13);
        float glint = smoothstep(0.9965, 0.9995, r) * deep * (1.0 - t0) * smoothstep(40.0, 8.0, length(vViewPosition));
        outgoingLight += vec3(1.0, 0.98, 0.95) * glint * lit * 0.9;
        // Keep snow white: soften the sky's color cast on it.
        outgoingLight = mix(outgoingLight, vec3(dot(outgoingLight, vec3(0.3, 0.45, 0.25))), 0.4 * cover);
      }`,
  });
  const near = new THREE.Mesh(new THREE.PlaneGeometry(120, 120, 180, 180).rotateX(-Math.PI / 2), groundMat);
  near.receiveShadow = true;
  const far = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000, 160, 160).rotateX(-Math.PI / 2), groundMat);
  far.position.y = -0.08;
  scene.add(near, far);

  // Soft contact shadow under the crown.
  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = aoCanvas.height = 128;
  const ag = aoCanvas.getContext('2d');
  const grad = ag.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,0.8)');
  grad.addColorStop(0.2, 'rgba(0,0,0,0.4)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ag.fillStyle = grad;
  ag.fillRect(0, 0, 128, 128);
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(aoCanvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  contact.position.y = 0.03;
  contact.renderOrder = 1;
  scene.add(contact);

  /* Grass blades ----------------------------------------------------- */
  const levels = [0, 0.3, 0.58, 0.82];
  const bP = [], bN = [], bI = [];
  levels.forEach((y) => {
    const w = 0.5 * Math.pow(1 - y, 0.7), z = 0.28 * y * y;
    bP.push(-w, y, z, w, y, z);
    bN.push(0, 0.85, 0.5, 0, 0.85, 0.5);
  });
  bP.push(0, 1, 0.28); bN.push(0, 0.85, 0.5);
  for (let i = 0; i < levels.length - 1; i++) { const a = i * 2; bI.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  const lastL = (levels.length - 1) * 2;
  bI.push(lastL, lastL + 1, lastL + 2);
  const bladeGeo = new THREE.BufferGeometry();
  bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute(bP, 3));
  bladeGeo.setAttribute('normal', new THREE.Float32BufferAttribute(bN, 3));
  bladeGeo.setIndex(bI);

  const GRASS = 100000;
  const gAttr = new Float32Array(GRASS * 4);
  const grassMat = patchMaterial(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), 'grass', {
    vHead: 'attribute vec4 aG; varying vec3 vGCol;',
    begin: `
      #ifdef USE_INSTANCING
        vec3 ip = instanceMatrix[3].xyz;
        float h = position.y;
        float cov = snowCover(ip.xz);
        transformed *= 1.0 - cov;
        // Fallen leaves flatten the grass under the crown so the leaf litter shows.
        float litter = smoothstep(0.0, 0.5, uDrop) * (1.0 - smoothstep(4.0, 15.0, length(ip.xz - vec2(1.4, 0.0) + (vnoise(ip.xz * 0.4) - 0.5) * 5.0)));
        transformed.y *= 1.0 - 0.8 * litter;
        float wave = sin(dot(ip.xz, vec2(0.21, 0.08)) - uTime * 1.6) * 0.5 + 0.5;
        float flick = sin(dot(ip.xz, vec2(-0.05, 0.31)) - uTime * 2.7 + aG.z * 6.28);
        vec3 wd = vec3(uWindDir.x, 0.0, uWindDir.y);
        vec3 off = wd * (0.06 + 0.45 * uWind * wave) * h * h + vec3(flick, 0.0, flick * 0.5) * 0.04 * h * (0.3 + uWind);
        transformed += inverse(mat3(instanceMatrix)) * (off * uMotion + vec3(0.0, snowRaise(ip.xz), 0.0));
        vec3 base = mix(uGrass, uGrassDry, clamp(uDry * (0.55 + aG.x * 0.9) + (aG.x - 0.5) * 0.25, 0.0, 1.0));
        base *= 0.78 + 0.45 * aG.y;
        vGCol = base * mix(0.38, 1.18, h);
      #endif`,
    fHead: 'varying vec3 vGCol;',
    diffuse: 'vec4 diffuseColor = vec4( vGCol, opacity );',
    afterNormal: 'normal = normalize(vNormal);',
    beforeOpaque: `
      float gBack = pow(clamp(dot(-normalize(vViewPosition), uSunDirView), 0.0, 1.0), 5.0);
      outgoingLight += diffuseColor.rgb * uSunCol * 0.45 * gBack;`,
  });
  const grass = new THREE.InstancedMesh(bladeGeo, grassMat, GRASS);
  // Grass fills a disc around the tree (the camera can circle it), densest
  // near the trunk and thinning toward the edge of the near field.
  let placed = 0;
  while (placed < GRASS) {
    const x = (rng() - 0.5) * 92, z = (rng() - 0.5) * 92;
    const r = Math.hypot(x, z);
    const density = r > 48 ? 0 : Math.min(1, Math.max(0.15, 1.5 - r / 40));
    if (rng() > density || r < 0.7) continue;
    const hgt = 0.3 + rng() * 0.45, wid = 0.035 + rng() * 0.03;
    dummy.position.set(x, 0, z);
    dummy.rotation.set((rng() - 0.5) * 0.3, rng() * Math.PI * 2, (rng() - 0.5) * 0.3);
    dummy.scale.set(wid, hgt, hgt);
    dummy.updateMatrix();
    grass.setMatrixAt(placed, dummy.matrix);
    gAttr.set([rng(), rng(), rng(), 0], placed * 4);
    placed++;
  }
  bladeGeo.setAttribute('aG', new THREE.InstancedBufferAttribute(gAttr, 4));
  grass.receiveShadow = true;
  grass.frustumCulled = false;
  scene.add(grass);

  /* Wildflowers ------------------------------------------------------ */
  const atlas = makeFlowerAtlas();
  const fGeo = new THREE.InstancedBufferGeometry();
  const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  const fPos = [], fCorner = [], fPart = [], fIdx = [];
  for (let part = 0; part < 2; part++) {
    const b = part * 4;
    corners.forEach(([x, y]) => { fPos.push(x, y, 0); fCorner.push(x, y); fPart.push(part); });
    fIdx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  fGeo.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
  fGeo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(8).fill([0, 1, 0]).flat(), 3));
  fGeo.setAttribute('aCorner', new THREE.Float32BufferAttribute(fCorner, 2));
  fGeo.setAttribute('aPart', new THREE.Float32BufferAttribute(fPart, 1));
  fGeo.setIndex(fIdx);

  const items = [];
  const addFlower = (type, x, z) => {
    const F = FLOWERS[type];
    const j = (rng() - 0.5) * 0.04;
    items.push({ x, z, fl: [type, F.stem[0] + rng() * (F.stem[1] - F.stem[0]), F.head * (0.8 + rng() * 0.4), rng()], win: [F.bloom[0] + j, F.bloom[1] + j * 0.5] });
  };
  for (let p = 0; p < 70; p++) {
    let cx, cz;
    do { cx = (rng() - 0.5) * 96; cz = (rng() - 0.5) * 96; } while (Math.hypot(cx, cz) < 7 || Math.hypot(cx, cz) > 48);
    const type = [2, 3, 4, 5, 6, 7, 3, 5, 6, 7][Math.floor(rng() * 10)];
    const r = 1.5 + rng() * 3.5, nF = 25 + Math.floor(rng() * 60);
    for (let k = 0; k < nF; k++) {
      const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * r;
      addFlower(rng() < 0.85 ? type : [3, 5, 7][Math.floor(rng() * 3)], cx + Math.cos(a) * rr, cz + Math.sin(a) * rr);
    }
  }
  for (let k = 0; k < 900; k++) { // dandelions scattered through the lawn
    let x, z;
    do { x = (rng() - 0.5) * 76; z = (rng() - 0.5) * 76; } while (Math.hypot(x, z) < 3 || Math.hypot(x, z) > 38);
    addFlower(0, x, z);
    if (rng() < 0.6) addFlower(1, x + 0.05, z + 0.05);
  }
  const FN = items.length;
  const aFl = new Float32Array(FN * 4), aWin = new Float32Array(FN * 4), aOff = new Float32Array(FN * 3);
  items.forEach((it, i) => { aFl.set(it.fl, i * 4); aWin.set([...it.win, 0, 0], i * 4); aOff.set([it.x, 0, it.z], i * 3); });
  fGeo.setAttribute('aFl', new THREE.InstancedBufferAttribute(aFl, 4));
  fGeo.setAttribute('aWin', new THREE.InstancedBufferAttribute(aWin, 4));
  fGeo.setAttribute('aOff', new THREE.InstancedBufferAttribute(aOff, 3));
  fGeo.instanceCount = FN;
  const flowerMat = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide }), 'flowers', {
    uniforms: { uAtlas: { value: atlas }, uStemCol: { value: new THREE.Color('#4a6a2e') } },
    vHead: `attribute vec2 aCorner; attribute float aPart; attribute vec4 aFl; attribute vec4 aWin; attribute vec3 aOff;
      varying vec2 vFUv; varying float vFPart;`,
    begin: `
      vec3 ip = aOff;
      float bloom = smoothstep(aWin.x, aWin.x + 0.02, uProgress) * (1.0 - smoothstep(aWin.y - 0.02, aWin.y, uProgress));
      float s = bloom * (1.0 - snowCover(ip.xz));
      vec3 R = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
      vec3 U = normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]));
      float stemH = aFl.y * s;
      vec3 sway = vec3(uWindDir.x, 0.0, uWindDir.y) * (0.04 + 0.22 * uWind) * sin(uTime * 2.0 + aFl.w * 6.28 + ip.x * 0.3) * uMotion;
      if (aPart < 0.5) {
        float y = aCorner.y + 0.5;
        transformed = R * aCorner.x * 0.016 * s + vec3(0.0, y * stemH, 0.0) + sway * y * y * stemH;
      } else {
        float tall = abs(aFl.x - 6.0) < 0.5 ? 1.8 : 1.0;
        vec3 c = vec3(0.0, stemH, 0.0) + sway * stemH;
        float hs = aFl.z * s;
        transformed = c + (R * aCorner.x + U * (aCorner.y * tall + (tall - 1.0) * 0.5)) * hs;
      }
      transformed += aOff + vec3(0.0, snowRaise(ip.xz), 0.0);
      vFUv = vec2((aFl.x + aCorner.x + 0.5) / ${FLOWERS.length.toFixed(1)}, aCorner.y + 0.5);
      vFPart = aPart;`,
    fHead: 'uniform sampler2D uAtlas; uniform vec3 uStemCol; varying vec2 vFUv; varying float vFPart;',
    diffuse: `
      vec4 diffuseColor = vec4(uStemCol, 1.0);
      if (vFPart > 0.5) { diffuseColor = texture2D(uAtlas, vFUv); if (diffuseColor.a < 0.45) discard; }`,
    afterNormal: 'normal = normalize(vNormal);',
  });
  const flowers = new THREE.Mesh(fGeo, flowerMat);
  flowers.frustumCulled = false;
  scene.add(flowers);

  /* Background trees ------------------------------------------------- */
  const bgBark = makeBarkMaterial('bgBark', { swayScale: 0.5 });
  const bgLeaf = makeLeafMaterial('bgLeaf', { bg: true, sway: 0.5 });
  const kinds = ['maple', 'oak', 'ash', 'oak', 'maple'];
  const variants = kinds.map((k, i) => ({ kind: k, ...createDeciduousVariant(900 + i * 17, k), spots: [] }));

  const deciduous = [];
  const addDeciduous = (x, z, s) => deciduous.push({ x, z, s, v: Math.floor(rng() * variants.length) });
  const woodlot = (cx, cz, r, n) => {
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * r;
      addDeciduous(cx + Math.cos(a) * rr, cz + Math.sin(a) * rr * 0.6, 0.85 + rng() * 0.45);
    }
  };
  woodlot(-78, -150, 34, 14);
  woodlot(96, -168, 38, 14);
  woodlot(-10, -188, 26, 8);
  woodlot(-190, -170, 50, 10);
  woodlot(210, -120, 40, 8);
  addDeciduous(-48, -70, 1.0);
  addDeciduous(62, -96, 1.15);
  addDeciduous(-120, -80, 1.1);
  // South, behind the default view: a farm woodlot, a creek line, lone trees.
  woodlot(80, 165, 36, 12);
  woodlot(-105, 185, 42, 12);
  woodlot(-15, 235, 30, 8);
  addDeciduous(44, 88, 1.1);
  addDeciduous(-72, 104, 1.0);
  // West and east
  woodlot(-200, 40, 40, 10);
  woodlot(185, 115, 34, 8);
  addDeciduous(-95, 20, 1.05);

  variants.forEach((V, vi) => {
    const mine = deciduous.filter((d) => d.v === vi);
    if (!mine.length) return;
    const branches = new THREE.InstancedMesh(V.branchGeo, bgBark.mat, mine.length);
    const leaves = new THREE.InstancedMesh(V.leafGeo, bgLeaf.mat, mine.length);
    const aVar = new Float32Array(mine.length * 2);
    mine.forEach((d, i) => {
      dummy.position.set(d.x, hillHeight(d.x, d.z) - 0.6, d.z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.setScalar(d.s);
      dummy.updateMatrix();
      branches.setMatrixAt(i, dummy.matrix);
      leaves.setMatrixAt(i, dummy.matrix);
      const kindShift = V.kind === 'ash' ? -0.12 : V.kind === 'oak' ? 0.12 : 0;
      aVar.set([kindShift + (rng() - 0.5) * 0.12, rng()], i * 2);
    });
    V.leafGeo.setAttribute('aVar', new THREE.InstancedBufferAttribute(aVar, 2));
    for (const m of [branches, leaves]) { m.frustumCulled = false; scene.add(m); }
  });

  // Spruce windbreaks
  const needleTex = makeNeedleTexture();
  const spruceMat = patchMaterial(new THREE.MeshStandardMaterial({
    map: needleTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9, color: '#9fb39a',
  }), 'spruce', {
    vHead: 'varying vec3 vWN; varying vec3 vSP;',
    begin: 'vWN = objectNormal; vSP = position; transformed += windSway(position) * 0.15;',
    fHead: 'varying vec3 vWN; varying vec3 vSP;',
    afterMap: `
      float faceUp = vWN.y * (gl_FrontFacing ? 1.0 : -1.0);
      float sn = smoothstep(0.25, 0.75, faceUp + (vnoise(vSP.xz * 3.0 + vSP.y) - 0.5) * 0.4) * smoothstep(0.05, 0.45, uSnow);
      diffuseColor.rgb = mix(diffuseColor.rgb, uSnowCol, sn * 0.9);
      { // keep alpha-tested foliage full at a distance (mip-aware alpha)
        vec2 tsz = vec2(textureSize(map, 0));
        vec2 dx = dFdx(vMapUv * tsz), dy = dFdy(vMapUv * tsz);
        float mip = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
        diffuseColor.a *= 1.0 + mip * 0.3;
      }`,
  });
  spruceMat.alphaToCoverage = true;
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4a3a2e', roughness: 0.95 });
  const spruceVariants = [0, 1, 2].map((i) => buildSpruce(mulberry32(300 + i), 11 + i * 2.5));
  const conifers = [];
  for (let x = -330; x <= 330; x += 6.5) {
    if (Math.abs(x - 40) < 30 || Math.abs(x + 150) < 22) continue; // gaps in the windbreak
    const s = 0.7 + rng() * 0.6;
    conifers.push({ x: x + (rng() - 0.5) * 4, z: -222 + (rng() - 0.5) * 6, s });
    if (rng() < 0.55) conifers.push({ x: x + 3 + (rng() - 0.5) * 3, z: -230 + (rng() - 0.5) * 6, s: 0.7 + rng() * 0.5 });
  }
  // East windbreak (north to south, with a gap), and a west one with a gap too.
  for (let z = -195; z <= 160; z += 7) {
    if (Math.abs(z - 30) < 25) continue;
    conifers.push({ x: 215 + (rng() - 0.5) * 4, z, s: 0.85 + rng() * 0.3 });
  }
  for (let z = -200; z <= 210; z += 7) {
    if (Math.abs(z + 60) < 22 || Math.abs(z - 120) < 18) continue;
    conifers.push({ x: -245 + (rng() - 0.5) * 4, z, s: 0.8 + rng() * 0.4 });
  }
  // A distant shelterbelt to the south.
  for (let x = -230; x <= 230; x += 8) {
    if (Math.abs(x - 60) < 26) continue;
    conifers.push({ x: x + (rng() - 0.5) * 4, z: 285 + (rng() - 0.5) * 6, s: 0.75 + rng() * 0.5 });
  }
  for (let i = 0; i < 8; i++) conifers.push({ x: -125 + (rng() - 0.5) * 60, z: -150 + (rng() - 0.5) * 30, s: 0.9 + rng() * 0.3 });
  spruceVariants.forEach((V, vi) => {
    const mine = conifers.filter((_, i) => i % 3 === vi);
    const boughs = new THREE.InstancedMesh(V.boughs, spruceMat, mine.length);
    const trunks = new THREE.InstancedMesh(V.trunk, trunkMat, mine.length);
    mine.forEach((c, i) => {
      dummy.position.set(c.x, hillHeight(c.x, c.z) - 0.4, c.z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.setScalar(c.s);
      dummy.updateMatrix();
      boughs.setMatrixAt(i, dummy.matrix);
      trunks.setMatrixAt(i, dummy.matrix);
    });
    for (const m of [boughs, trunks]) { m.frustumCulled = false; scene.add(m); }
  });

  /* Bunny tracks: fresh when winter snow arrives, filling in the longer you
     stay. When the newest trail is mostly filled, another bunny hops by. */
  let trackSeed = 101, armed = true, cur = 0;
  const ease = (t) => t * t * (3 - 2 * t);
  function updateTracks(look, dt, reduced) {
    const st = trackUniforms.uTrackState.value;
    if (look.snowDepth < 0.14) {
      armed = true;
      st.set(0, 0, 0, 0);
      return;
    }
    if (armed) {
      armed = false; cur = 0;
      drawTrail(slots[0], trackSeed++);
      slots[0].fill = 0; slots[0].reveal = 1.02;
      slots[1].fill = 1;
    }
    const [calm, heavy] = TRACKS.fillSeconds;
    const rate = 1 / (calm + (heavy - calm) * Math.min(1, look.snowfall));
    for (const s of slots) {
      s.fill = Math.min(1, s.fill + rate * dt);
      s.reveal = reduced ? 1.02 : Math.min(1.02, s.reveal + dt / Math.max(1, s.hops * TRACKS.hopSeconds));
    }
    const other = slots[1 - cur];
    if (slots[cur].fill > TRACKS.freshAt && other.fill >= 1) {
      cur = 1 - cur;
      drawTrail(slots[cur], trackSeed++);
      slots[cur].fill = 0;
      slots[cur].reveal = reduced ? 1.02 : 0;
    }
    st.set(1 - ease(slots[0].fill), slots[0].reveal, 1 - ease(slots[1].fill), slots[1].reveal);
  }

  return {
    grassTotal: GRASS,
    trackState: () => ({ fills: slots.map((s) => +s.fill.toFixed(3)), reveals: slots.map((s) => +s.reveal.toFixed(3)), cur }),
    setGrassFraction(f) { grass.count = Math.max(1000, Math.floor(GRASS * f)); },
    update(look, dt = 0, reduced = false) {
      updateTracks(look, dt, reduced);
      contact.position.y = 0.03 + look.snowDepth * 0.42;
      contact.material.opacity = 0.6 * (1 - 0.45 * look.storm);
    },
  };
}

