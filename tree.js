// tree.js — maple geometry, leaf layout, season colors, and the
// progress-to-look mapping. One progress value (0 = early March,
// 1 = end of February) drives everything through computeLook().

import * as THREE from 'three';

/* ------------------------------------------------------------------ */
/* Calendar                                                            */
/* ------------------------------------------------------------------ */

export const MONTHS = [
  'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December', 'January', 'February',
];
export const SEASONS = ['Spring', 'Summer', 'Fall', 'Winter'];

/* ------------------------------------------------------------------ */
/* Season timing. Each channel is a list of [progress, value] keys.    */
/* Values ease smoothly between keys, so nothing snaps while scrubbing. */
/* 1/12 of progress = one month. 0.25 = start of June, 0.5 = start of  */
/* September, 0.75 = start of December.                                */
/* ------------------------------------------------------------------ */

export const TIMELINE = {
  // tree
  bud:       [[0, 0.45], [0.05, 1], [0.13, 0.8], [0.2, 0], [0.72, 0], [0.82, 0.3], [1, 0.45]],
  grow:      [[0.08, 0], [0.14, 0.18], [0.2, 0.65], [0.26, 1]],          // share of leaves open
  green:     [[0.1, 0], [0.32, 1]],                                       // light spring green -> deep summer green
  turn:      [[0.48, 0], [0.54, 0.3], [0.6, 0.75], [0.65, 1]],            // fall color
  drop:      [[0.555, 0], [0.61, 0.18], [0.67, 0.55], [0.72, 0.88], [0.76, 1]], // share of leaves fallen
  leafFall:  [[0.54, 0], [0.58, 0.55], [0.62, 1], [0.71, 1], [0.755, 0.25], [0.78, 0]], // falling-leaf particles
  brown:     [[0.66, 0], [0.78, 1]],                                      // fallen leaves fade to brown
  snowDepth: [[0.75, 0], [0.79, 0.16], [0.86, 0.45], [0.94, 0.78], [1, 1]], // only grows through winter; 0 in spring
  dry:       [[0, 0.9], [0.07, 0.7], [0.15, 0.15], [0.38, 0.12], [0.48, 0.35], [0.6, 0.65], [0.74, 0.9], [1, 0.9]], // dormant grass
  // weather
  rain:      [[0.03, 0], [0.06, 0.45], [0.1, 0.95], [0.15, 1], [0.185, 0.55], [0.215, 0.9], [0.245, 0.25], [0.28, 0],
              [0.575, 0], [0.61, 0.35], [0.635, 0.6], [0.665, 0.15], [0.69, 0]],
  // Winter has a clear, bitterly cold stretch in mid-January between storms.
  snowfall:  [[0, 0.4], [0.03, 0.3], [0.055, 0], [0.735, 0], [0.77, 0.3], [0.81, 0.6], [0.84, 0.15], [0.855, 0],
              [0.895, 0], [0.925, 0.75], [0.95, 1], [1, 0.9]],
  lightning: [[0.06, 0], [0.095, 0.75], [0.14, 1], [0.185, 0.45], [0.215, 0.85], [0.245, 0]], // spring only
  wind:      [[0, 0.45], [0.1, 0.75], [0.2, 0.6], [0.27, 0.25], [0.33, 0.4], [0.38, 0.78], [0.44, 0.45], [0.5, 0.3],
              [0.57, 0.7], [0.63, 1], [0.69, 0.85], [0.75, 0.45], [0.81, 0.7], [0.855, 0.2], [0.89, 0.25], [0.93, 1], [1, 0.95]],
  cover:     [[0, 0.88], [0.08, 1], [0.2, 0.9], [0.235, 0.62], [0.29, 0.58], [0.37, 0.52], [0.45, 0.3], [0.52, 0.06],
              [0.555, 0.1], [0.6, 1], [0.66, 0.6], [0.7, 1], [0.76, 0.95], [0.79, 0.7], [0.83, 0.95], [0.855, 0.12],
              [0.89, 0.1], [0.92, 1], [1, 1]],
  storm:     [[0, 0.35], [0.08, 0.85], [0.14, 1], [0.2, 0.75], [0.245, 0.4], [0.28, 0.05], [0.47, 0.03], [0.52, 0],
              [0.56, 0.1], [0.6, 0.85], [0.65, 0.45], [0.7, 0.6], [0.76, 0.5], [0.79, 0.25], [0.83, 0.5], [0.855, 0],
              [0.89, 0], [0.925, 0.6], [1, 0.5]],
  haze:      [[0, 0.5], [0.25, 0.3], [0.375, 0.7], [0.46, 0.55], [0.54, 0.12], [0.75, 0.4], [0.87, 0.15], [1, 0.5]],  // summer humidity / winter haze
  // sky character
  puff:      [[0, 0.1], [0.17, 0.3], [0.22, 0.65], [0.29, 1], [0.4, 1], [0.47, 0.6], [0.53, 0.15], [0.6, 0.1], [1, 0.1]], // cumulus vs flat stratus
  cirrus:    [[0, 0.3], [0.08, 0.1], [0.45, 0.15], [0.52, 0.85], [0.57, 0.55], [0.6, 0.1], [0.77, 0.2], [0.8, 0.7], [0.83, 0.2], [0.86, 0.55], [0.9, 0.3], [1, 0.2]],
  warm:      [[0, 0.1], [0.3, 0.15], [0.42, 0.45], [0.48, 0.55], [0.54, 0.25], [0.64, 0.6], [0.7, 0.2], [0.79, 0.7], [0.83, 0.4], [0.87, 0.4], [0.9, 0.35], [0.93, 0.2], [1, 0.15]], // golden-hour glow at the horizon
};

// Sun height above the horizon, in radians. Low and raking, like late afternoon.
export const SUN_ELEVATION = [[0, 0.34], [0.3, 0.55], [0.38, 0.5], [0.46, 0.3], [0.54, 0.42], [0.64, 0.22], [0.72, 0.26], [0.79, 0.16], [0.87, 0.24], [1, 0.24]];

/* ------------------------------------------------------------------ */
/* Colors                                                              */
/* ------------------------------------------------------------------ */

export const LEAF_COLORS = {
  bud:        '#7c3a2c',
  spring:     '#a2cc3c', // new leaves
  summer:     '#4f8a2a', // full canopy
  fallRed:    '#c4221a',
  fallOrange: '#ee6a10',
  fallGold:   '#f4b818',
  fallen:     '#8f5a2c', // leaves on the ground late in fall
};

export const PALETTE = {
  grass:      [[0, '#7b7a52'], [0.08, '#6f7d45'], [0.16, '#5d8a3a'], [0.3, '#4f7d33'], [0.45, '#5d7a36'],
               [0.55, '#6f7638'], [0.65, '#7c7240'], [0.75, '#7a6c48'], [1, '#7a6c4c']],
  // Month by month: pale March, washed spring blue, deep June, hazy July, golden
  // August, crisp cobalt September, steely October, leaden November, pale pink
  // December, brittle blue January cold snap, white February.
  skyZenith:  [[0.04, '#7b8da3'], [0.125, '#5f86b6'], [0.21, '#4b85c8'], [0.29, '#2b6ccc'], [0.375, '#4f8ac6'],
               [0.46, '#6a93bd'], [0.54, '#2560c4'], [0.625, '#567aa6'], [0.71, '#7d8793'], [0.79, '#8fa0b8'],
               [0.87, '#3a70c2'], [0.96, '#9ba8b5']],
  haze:       [[0.04, '#c6cacc'], [0.125, '#c8d2d8'], [0.21, '#cfdde8'], [0.29, '#d4e5f2'], [0.375, '#e7e5d6'],
               [0.46, '#eed8b4'], [0.54, '#dce8f0'], [0.625, '#dcc9ab'], [0.71, '#b7babb'], [0.79, '#efd3c6'],
               [0.87, '#ece6df'], [0.96, '#dde2e6']],
  sun:        [[0, '#ffe7c9'], [0.29, '#fff0dc'], [0.375, '#ffe6c2'], [0.46, '#ffc47e'], [0.54, '#ffe9cc'],
               [0.64, '#ffb877'], [0.71, '#ffd6b0'], [0.79, '#ffb48c'], [0.87, '#ffc29a'], [1, '#ffe2c6']],
};
export const STORM = { haze: '#8a9298', cloudLight: '#9aa1a8', cloudDark: '#3b4248' };
export const BLIZZARD = { haze: '#dfe3e6', cloudLight: '#e6e9ec', cloudDark: '#a9b2ba' };
export const CLOUD = { light: '#ffffff', dark: '#9aa5b2' };
export const SNOW_COLOR = '#eef2f6';
export const GRASS_DRY = '#a89a6c';

/* ------------------------------------------------------------------ */
/* Easing helpers                                                      */
/* ------------------------------------------------------------------ */

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

export function ramp(stops, p) {
  if (p <= stops[0][0]) return stops[0][1];
  const last = stops[stops.length - 1];
  if (p >= last[0]) return last[1];
  for (let i = 1; i < stops.length; i++) {
    if (p <= stops[i][0]) {
      const [p0, v0] = stops[i - 1];
      const [p1, v1] = stops[i];
      let t = (p - p0) / (p1 - p0);
      t = t * t * (3 - 2 * t);
      return v0 + (v1 - v0) * t;
    }
  }
  return last[1];
}

const colorCache = new Map();
function colorStops(stops) {
  let c = colorCache.get(stops);
  if (!c) { c = stops.map(([p, hex]) => [p, new THREE.Color(hex)]); colorCache.set(stops, c); }
  return c;
}
export function rampColor(out, stops, p) {
  const s = colorStops(stops);
  if (p <= s[0][0]) return out.copy(s[0][1]);
  const last = s[s.length - 1];
  if (p >= last[0]) return out.copy(last[1]);
  for (let i = 1; i < s.length; i++) {
    if (p <= s[i][0]) {
      let t = (p - s[i - 1][0]) / (s[i][0] - s[i - 1][0]);
      t = t * t * (3 - 2 * t);
      return out.copy(s[i - 1][1]).lerp(s[i][1], t);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Progress -> look                                                    */
/* ------------------------------------------------------------------ */

const C = {
  stormHaze: new THREE.Color(STORM.haze), stormLight: new THREE.Color(STORM.cloudLight), stormDark: new THREE.Color(STORM.cloudDark),
  blizHaze: new THREE.Color(BLIZZARD.haze), blizLight: new THREE.Color(BLIZZARD.cloudLight), blizDark: new THREE.Color(BLIZZARD.cloudDark),
  cloudLight: new THREE.Color(CLOUD.light), cloudDark: new THREE.Color(CLOUD.dark),
};

function weatherLabel(L) {
  const s = L.seasonIndex;
  if (L.snowfall > 0.7 && L.wind > 0.7) return 'Blizzard';
  if (L.snowfall > 0.42) return 'Heavy snow';
  if (L.snowfall > 0.12) return s === 0 ? 'Snow flurries' : 'Light snow';
  if (L.lightning > 0.3 && L.rain > 0.4) return 'Thunderstorm';
  if (L.rain > 0.55) return 'Heavy rain';
  if (L.rain > 0.15) return s === 2 && L.wind > 0.6 ? 'Cold front, rain' : 'Rain showers';
  if (L.wind > 0.72) return 'Gusty wind';
  if (L.cover > 0.8) return s === 3 ? 'Gray and cold' : 'Overcast';
  if (s === 3 && L.cover < 0.4) return 'Clear, bitter cold';
  if (L.cover < 0.15) return 'Crisp and clear';
  if (L.cover > 0.4) return 'Partly cloudy';
  return 'Clear';
}

/** Everything the scene needs, derived from one progress value. */
export function computeLook(p, L = {}) {
  p = clamp01(p);
  L.p = p;
  const m = Math.min(11, Math.floor(p * 12));
  L.monthIndex = m;
  L.month = MONTHS[m];
  L.seasonIndex = Math.floor(m / 3);
  L.season = SEASONS[L.seasonIndex];
  for (const k in TIMELINE) L[k] = ramp(TIMELINE[k], p);
  L.sunElevation = ramp(SUN_ELEVATION, p);

  L.grass ??= new THREE.Color();
  L.hazeColor ??= new THREE.Color();
  L.sunColor ??= new THREE.Color();
  L.cloudLight ??= new THREE.Color();
  L.cloudDark ??= new THREE.Color();
  L.skyZenith ??= new THREE.Color();

  const stormSky = L.storm * (1 - L.snowfall);
  rampColor(L.grass, PALETTE.grass, p);
  rampColor(L.hazeColor, PALETTE.haze, p).lerp(C.stormHaze, stormSky * 0.75).lerp(C.blizHaze, L.snowfall * 0.85);
  rampColor(L.sunColor, PALETTE.sun, p);
  rampColor(L.skyZenith, PALETTE.skyZenith, p).lerp(C.stormDark, stormSky * 0.85).lerp(C.blizHaze, L.snowfall * 0.8);
  L.cloudLight.copy(C.cloudLight).lerp(C.stormLight, stormSky).lerp(C.blizLight, L.snowfall * 0.7);
  L.cloudDark.copy(C.cloudDark).lerp(C.stormDark, stormSky).lerp(C.blizDark, L.snowfall * 0.7);

  // How much direct sun reaches the ground.
  L.sunIntensity = 5.2 * (1 - 0.86 * L.storm) * (1 - 0.55 * L.snowfall) * (1 - 0.35 * Math.max(0, L.cover - 0.55));
  L.turbidity = 1.8 + L.haze * 3 + L.storm * 6;
  L.rayleigh = 2.2 + L.haze * 0.8;
  L.fogDensity = 0.0016 + L.haze * 0.0012 + L.storm * 0.0035 + L.rain * 0.004 + L.snowfall * (0.006 + 0.012 * L.wind);
  L.weather = weatherLabel(L);
  return L;
}

/* ------------------------------------------------------------------ */
/* Shared shader uniforms and GLSL                                     */
/* ------------------------------------------------------------------ */

export const uniforms = {
  uTime: { value: 0 }, uWind: { value: 0 }, uWindDir: { value: new THREE.Vector2(1, 0) }, uMotion: { value: 1 },
  uProgress: { value: 0 },
  uGrow: { value: 0 }, uDrop: { value: 0 }, uTurn: { value: 0 }, uGreen: { value: 0 },
  uBud: { value: 0 }, uBrown: { value: 0 }, uSnow: { value: 0 }, uWet: { value: 0 }, uDry: { value: 0 },
  uSnowCol: { value: new THREE.Color(SNOW_COLOR) }, uGrass: { value: new THREE.Color() },
  uGrassDry: { value: new THREE.Color(GRASS_DRY) },
  uSunDirView: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() },
  uLeafSpring: { value: new THREE.Color(LEAF_COLORS.spring) },
  uLeafSummer: { value: new THREE.Color(LEAF_COLORS.summer) },
  uFallRed: { value: new THREE.Color(LEAF_COLORS.fallRed) },
  uFallOrange: { value: new THREE.Color(LEAF_COLORS.fallOrange) },
  uFallGold: { value: new THREE.Color(LEAF_COLORS.fallGold) },
  uFallen: { value: new THREE.Color(LEAF_COLORS.fallen) },
  uSkyCol: { value: new THREE.Color() }, // sky fill light for the canopy (set in scene.js)
};

export const HEAD_GLSL = /* glsl */`
uniform float uTime; uniform float uWind; uniform vec2 uWindDir; uniform float uMotion; uniform float uProgress;
uniform float uGrow; uniform float uDrop; uniform float uTurn; uniform float uGreen;
uniform float uBud; uniform float uBrown; uniform float uSnow; uniform float uWet; uniform float uDry;
uniform vec3 uSnowCol; uniform vec3 uGrass; uniform vec3 uGrassDry;
uniform vec3 uSunDirView; uniform vec3 uSunCol;
uniform vec3 uLeafSpring; uniform vec3 uLeafSummer;
uniform vec3 uFallRed; uniform vec3 uFallOrange; uniform vec3 uFallGold; uniform vec3 uFallen; uniform vec3 uSkyCol;

float msHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(msHash(i), msHash(i + vec2(1.0, 0.0)), u.x), mix(msHash(i + vec2(0.0, 1.0)), msHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float snowRaise(vec2 xz) { return uSnow * 0.42 * (0.6 + 0.8 * vnoise(xz * 0.13)); }
float snowCover(vec2 xz) {
  float n = vnoise(xz * 0.35) * 0.7 + vnoise(xz * 1.7) * 0.3;
  return smoothstep(n * 0.45, n * 0.45 + 0.18, uSnow * 1.6);
}
float hillHeight(vec2 xz) {
  float d = length(xz);
  return (vnoise(xz * 0.012) - 0.45) * 8.0 * smoothstep(90.0, 260.0, d)
       + (vnoise(xz * 0.04) - 0.5) * 1.5 * smoothstep(60.0, 160.0, d);
}
vec3 windSway(vec3 p) {
  float h = max(p.y - 1.2, 0.0);
  float bend = pow(h / 11.0, 1.6);
  float reach = clamp(length(p.xz) / 7.0, 0.0, 1.4);
  float slow = sin(uTime * 0.9 + p.x * 0.12 + p.z * 0.08) * 0.5 + 0.5;
  float flut = sin(uTime * 3.4 + p.x * 1.7 + p.y * 1.1 + p.z * 1.3);
  vec3 d = vec3(uWindDir.x, 0.0, uWindDir.y);
  vec3 s = d * bend * (0.35 + 0.65 * slow) * 0.85;
  s += vec3(flut, flut * 0.5, flut * 0.7) * reach * 0.06;
  s.y -= bend * 0.1;
  return s * uWind * uMotion;
}
vec3 fallHue(float s) {
  return s < 0.4 ? mix(uFallRed, uFallOrange, s / 0.4) : mix(uFallOrange, uFallGold, (s - 0.4) / 0.6);
}
vec3 leafColor(vec4 a, float shift) {
  vec3 g = mix(uLeafSpring, uLeafSummer, clamp(uGreen + (a.z - 0.5) * 0.25, 0.0, 1.0));
  // Each leaf leans yellow-green or blue-green, and lighter or darker.
  g *= mix(vec3(1.12, 1.04, 0.7), vec3(0.86, 1.0, 1.12), fract(a.w * 13.7));
  g *= 0.84 + 0.3 * fract(a.w * 7.31);
  float th = clamp(a.z * 0.6 + shift, 0.0, 0.9);
  float t = smoothstep(th, th + 0.4, uTurn);
  vec3 f = fallHue(fract(a.w + max(shift, 0.0) * 1.7)) * (0.86 + 0.28 * fract(a.z * 5.3));
  vec3 mid = mix(g, vec3(0.78, 0.7, 0.12), 0.5);
  return t < 0.5 ? mix(g, mid, t * 2.0) : mix(mid, f, t * 2.0 - 1.0);
}
vec3 leafFlutter(vec4 a) {
  return vec3(sin(uTime * 7.0 + a.z * 40.0), cos(uTime * 6.3 + a.w * 31.0) * 0.6, sin(uTime * 8.1 + a.w * 53.0))
       * 0.035 * uWind * uMotion;
}
`;

/** Inject shared uniforms and GLSL snippets into a built-in material. */
export function patchMaterial(mat, key, o) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    if (o.uniforms) Object.assign(sh.uniforms, o.uniforms);
    let v = sh.vertexShader;
    let f = sh.fragmentShader;
    v = v.replace('#include <common>', '#include <common>\n' + HEAD_GLSL + (o.vHead || ''));
    if (o.begin) v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + o.begin);
    if (o.normal) v = v.replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n' + o.normal);
    f = f.replace('#include <common>', '#include <common>\n' + HEAD_GLSL + (o.fHead || ''));
    if (o.diffuse) f = f.replace('vec4 diffuseColor = vec4( diffuse, opacity );', o.diffuse);
    if (o.afterMap) f = f.replace('#include <map_fragment>', '#include <map_fragment>\n' + o.afterMap);
    if (o.afterNormal) f = f.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n' + o.afterNormal);
    if (o.beforeOpaque) f = f.replace('#include <opaque_fragment>', o.beforeOpaque + '\n#include <opaque_fragment>');
    sh.vertexShader = v;
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => 'ms-' + key;
  return mat;
}

/** JS twin of the GLSL leaf color, used for falling-leaf particles. */
const _g = new THREE.Color(), _f = new THREE.Color(), _m = new THREE.Color();
const _mid = new THREE.Color().setRGB(0.78, 0.7, 0.12, THREE.LinearSRGBColorSpace);
export function leafColorJS(seed, seed2, look, out) {
  const u = uniforms;
  _g.copy(u.uLeafSpring.value).lerp(u.uLeafSummer.value, clamp01(look.green + (seed - 0.5) * 0.25));
  const hv = fractJS(seed2 * 13.7);
  _g.r *= 1.12 + (0.86 - 1.12) * hv; _g.g *= 1.04 + (1.0 - 1.04) * hv; _g.b *= 0.7 + (1.12 - 0.7) * hv;
  _g.multiplyScalar(0.84 + 0.3 * fractJS(seed2 * 7.31));
  if (seed2 < 0.4) _f.copy(u.uFallRed.value).lerp(u.uFallOrange.value, seed2 / 0.4);
  else _f.copy(u.uFallOrange.value).lerp(u.uFallGold.value, (seed2 - 0.4) / 0.6);
  _f.multiplyScalar(0.86 + 0.28 * fractJS(seed * 5.3));
  const t = smooth(seed * 0.6, seed * 0.6 + 0.4, look.turn);
  _m.copy(_g).lerp(_mid, 0.5);
  return t < 0.5 ? out.copy(_g).lerp(_m, t * 2) : out.copy(_m).lerp(_f, t * 2 - 1);
}

/* ------------------------------------------------------------------ */
/* Procedural textures (no external images)                           */
/* ------------------------------------------------------------------ */

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fractJS = (x) => x - Math.floor(x);
const modJS = (a, n) => ((a % n) + n) % n;
function hash2(ix, iy, seed) { return fractJS(Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453); }
/** Tileable value noise: lattice wraps every px by py cells. */
function tnoise(x, y, px, py, seed) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const x0 = modJS(ix, px), x1 = modJS(ix + 1, px), y0 = modJS(iy, py), y1 = modJS(iy + 1, py);
  const a = hash2(x0, y0, seed), b = hash2(x1, y0, seed), c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function tfbm(x, y, px, py, oct, seed) {
  let s = 0, amp = 0.5, norm = 0;
  for (let o = 0; o < oct; o++) {
    s += amp * tnoise(x, y, px, py, seed + o * 13);
    norm += amp; x *= 2; y *= 2; px *= 2; py *= 2; amp *= 0.5;
  }
  return s / norm;
}

/** Maple bark: gray plates split by long vertical furrows, some lichen. */
function makeBarkTextures() {
  const W = 256, H = 512;
  const h = new Float32Array(W * H);
  const lich = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const plates = tfbm(u * 5, v * 2, 5, 2, 4, 1);
      const ridge = 1 - Math.abs(2 * tfbm(u * 9, v * 2, 9, 2, 3, 7) - 1);
      const fur = smooth(0.72, 0.97, ridge);
      const det = tfbm(u * 32, v * 32, 32, 32, 2, 3);
      h[y * W + x] = 0.5 * plates + 0.35 * (1 - fur) + 0.15 * det;
      lich[y * W + x] = tfbm(u * 4, v * 4, 4, 4, 3, 19);
    }
  }
  const cc = document.createElement('canvas'); cc.width = W; cc.height = H;
  const nc = document.createElement('canvas'); nc.width = W; nc.height = H;
  const ci = cc.getContext('2d').createImageData(W, H);
  const ni = nc.getContext('2d').createImageData(W, H);
  const dark = [58, 51, 45], light = [150, 142, 130], lichen = [120, 132, 100];
  const S = 5.5;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const k = smooth(0.32, 0.78, h[i]);
      let r = dark[0] + (light[0] - dark[0]) * k, g = dark[1] + (light[1] - dark[1]) * k, b = dark[2] + (light[2] - dark[2]) * k;
      const l = smooth(0.6, 0.7, lich[i]) * 0.55 * k;
      r += (lichen[0] - r) * l; g += (lichen[1] - g) * l; b += (lichen[2] - b) * l;
      ci.data.set([r, g, b, 255], i * 4);
      const hx = h[y * W + modJS(x + 1, W)] - h[y * W + modJS(x - 1, W)];
      const hy = h[modJS(y + 1, H) * W + x] - h[modJS(y - 1, H) * W + x];
      let nx = -hx * S, ny = hy * S, nz = 1;
      const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
      ni.data.set([(nx * 0.5 + 0.5) * 255, (ny * 0.5 + 0.5) * 255, (nz * 0.5 + 0.5) * 255, 255], i * 4);
    }
  }
  cc.getContext('2d').putImageData(ci, 0, 0);
  nc.getContext('2d').putImageData(ni, 0, 0);
  const map = new THREE.CanvasTexture(cc);
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = new THREE.CanvasTexture(nc);
  for (const t of [map, normalMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  return { map, normalMap };
}

// Maple leaf outline in leaf space: x in [-1.05, 1.05], y in [-0.08, 1.36] (stem at the bottom).
const LEAF_X = [-1.05, 1.05], LEAF_Y = [-0.08, 1.36];
export const LEAF_ASPECT = (LEAF_X[1] - LEAF_X[0]) / (LEAF_Y[1] - LEAF_Y[0]);
function leafOutline(N = 120) {
  const H = Math.PI / 2;
  const lobes = [[H, 1.0, 0.62], [H + 1.08, 0.86, 0.55], [H - 1.08, 0.86, 0.55], [H + 2.1, 0.5, 0.45], [H - 2.1, 0.5, 0.45]];
  const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  const pts = [];
  for (let i = 0; i < N; i++) {
    const th = -H + (i / N) * Math.PI * 2;
    let m = 0;
    for (const [a, s, w] of lobes) {
      const d = Math.abs(angDiff(th, a));
      if (d < w) m = Math.max(m, s * Math.pow(1 - d / w, 1.35));
    }
    let r = 0.3 + 0.7 * m;
    r *= 1 + 0.07 * Math.sin(th * 26) * m;           // toothed margin
    r *= 1 - 0.75 * Math.exp(-Math.pow(angDiff(th, -H) / 0.28, 2)); // notch at the stem
    pts.push([Math.cos(th) * r, Math.sin(th) * r + 0.32]);
  }
  return { pts, lobes };
}

/** Grayscale leaf with veins and alpha; tinted per leaf in the shader. */
export function makeLeafTexture() {
  const W = 192, H = Math.round(W / LEAF_ASPECT);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const X = (x) => ((x - LEAF_X[0]) / (LEAF_X[1] - LEAF_X[0])) * W;
  const Y = (y) => H - ((y - LEAF_Y[0]) / (LEAF_Y[1] - LEAF_Y[0])) * H;
  const { pts, lobes } = leafOutline();
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))));
  g.closePath();
  const grad = g.createRadialGradient(X(0), Y(0.55), 4, X(0), Y(0.55), W * 0.55);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(1, '#dcddd0');
  g.fillStyle = grad;
  g.fill();
  g.save();
  g.clip();
  // primary veins
  g.strokeStyle = 'rgba(150,152,128,0.85)';
  g.lineCap = 'round';
  for (const [a, s] of lobes) {
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(X(0), Y(0.28));
    g.lineTo(X(Math.cos(a) * s * 0.95), Y(Math.sin(a) * s * 0.95 + 0.32));
    g.stroke();
    // secondary veins
    g.lineWidth = 0.9;
    for (let k = 1; k <= 4; k++) {
      const t = k / 5;
      const bx = Math.cos(a) * s * 0.95 * t, by = Math.sin(a) * s * 0.95 * t + 0.32;
      for (const side of [-1, 1]) {
        const aa = a + side * 0.75;
        g.beginPath();
        g.moveTo(X(bx), Y(by));
        g.lineTo(X(bx + Math.cos(aa) * 0.22 * (1 - t * 0.5)), Y(by + Math.sin(aa) * 0.22 * (1 - t * 0.5)));
        g.stroke();
      }
    }
  }
  // fine mottling
  const rnd = mulberry32(5);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(${rnd() < 0.5 ? '90,90,70' : '255,255,245'},${0.04 + rnd() * 0.06})`;
    g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  g.restore();
  // edge darkening
  g.strokeStyle = 'rgba(110,110,90,0.5)';
  g.lineWidth = 1.2;
  g.stroke();
  // petiole
  g.strokeStyle = '#b4b19a';
  g.lineWidth = 2.4;
  g.beginPath(); g.moveTo(X(0), Y(-0.08)); g.lineTo(X(0), Y(0.3)); g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** One leaf card for particles and the ground carpet (stem at origin, blade along +Y, facing +Z). */
export function makeLeafCardGeometry() {
  const g = new THREE.PlaneGeometry(LEAF_ASPECT, 1, 2, 1);
  g.translate(0, 0.5, 0);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, -Math.abs(pos.getX(i)) * 0.18);
  g.computeVertexNormals();
  return g;
}

let SHARED = null;
/** Textures and materials shared by the main tree and the background trees. */
export function treeAssets() {
  if (SHARED) return SHARED;
  const bark = makeBarkTextures();
  const leafTex = makeLeafTexture();
  SHARED = { bark, leafTex };
  return SHARED;
}

/* ------------------------------------------------------------------ */
/* Materials                                                           */
/* ------------------------------------------------------------------ */

export function makeBarkMaterial(key, { swayScale = 1 } = {}) {
  const { bark } = treeAssets();
  const mat = patchMaterial(new THREE.MeshStandardMaterial({
    map: bark.map, normalMap: bark.normalMap, normalScale: new THREE.Vector2(1.4, 1.4),
    roughness: 0.93, metalness: 0, vertexColors: true,
  }), key, {
    vHead: 'varying vec3 vSPos; varying vec3 vSNorm;',
    begin: `vSPos = position; vSNorm = objectNormal;
      transformed += windSway(position) * ${swayScale.toFixed(2)};
      transformed.y += max(objectNormal.y, 0.0) * uSnow * 0.09;`,
    fHead: 'varying vec3 vSPos; varying vec3 vSNorm;',
    afterMap: `
      diffuseColor.rgb *= 1.0 - 0.38 * uWet;
      float sn = vSNorm.y + (vnoise(vSPos.xz * 4.0 + vSPos.y * 3.0) - 0.5) * 0.5;
      float sAmt = smoothstep(0.12, 0.5, sn) * smoothstep(0.03, 0.35, uSnow);
      diffuseColor.rgb = mix(diffuseColor.rgb, uSnowCol, sAmt);`,
    // Open-sky fill so shaded bark reads gray-brown, not black.
    beforeOpaque: 'outgoingLight += diffuseColor.rgb * mix(vec3(dot(uSkyCol, vec3(0.333))), uSkyCol, 0.3) * 3.0 * (0.6 + 0.4 * vSNorm.y);',
  });
  const depth = patchMaterial(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), key + 'D',
    { begin: `transformed += windSway(position) * ${swayScale.toFixed(2)};` });
  return { mat, depth };
}

// Leaf cards store their attach point (aPivot), per-leaf params, and an
// outward normal + ambient occlusion (aOutward). Background trees add aVar
// per instance so they turn a little earlier or later than the maple.
function leafBegin(bg, sway) {
  return `
    float shift = ${bg ? 'aVar.x' : '0.0'};
    float born = smoothstep(aParams.x * 0.8, aParams.x * 0.8 + 0.2, uGrow);
    float dth = clamp(aParams.y * 0.92 + shift * 0.6, 0.0, 0.92);
    float gone = smoothstep(dth, dth + 0.08, uDrop);
    float ls = born * (1.0 - gone);
    transformed = aPivot + (transformed - aPivot) * ls;
    transformed += windSway(aPivot) * ${sway.toFixed(2)} + leafFlutter(aParams) * ls;`;
}

export function makeLeafMaterial(key, { bg = false, sway = 1 } = {}) {
  const { leafTex } = treeAssets();
  const mat = new THREE.MeshStandardMaterial({
    map: leafTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.58, metalness: 0,
  });
  mat.alphaToCoverage = true;
  const vHead = `attribute vec4 aParams; attribute vec4 aOutward; attribute vec3 aPivot; ${bg ? 'attribute vec2 aVar;' : ''}
    varying vec3 vLeafCol; varying float vAO;`;
  patchMaterial(mat, key, {
    vHead,
    begin: leafBegin(bg, sway) + `
      vLeafCol = leafColor(aParams, shift) ${bg ? '* (0.9 + aVar.y * 0.2)' : ''};
      vAO = aOutward.w;`,
    normal: `
      vec3 lnrm = normalize(mix(objectNormal, aOutward.xyz, 0.55));
      #ifdef USE_INSTANCING
        lnrm = mat3(instanceMatrix) * lnrm;
      #endif
      transformedNormal = normalize(normalMatrix * lnrm);`,
    fHead: 'varying vec3 vLeafCol; varying float vAO;',
    diffuse: 'vec4 diffuseColor = vec4( vLeafCol, opacity );',
    afterMap: `diffuseColor.rgb *= vAO;
      { // keep alpha-tested foliage full at a distance (mip-aware alpha)
        vec2 tsz = vec2(textureSize(map, 0));
        vec2 dx = dFdx(vMapUv * tsz), dy = dFdy(vMapUv * tsz);
        float mip = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
        diffuseColor.a *= 1.0 + mip * 0.3;
      }`,
    afterNormal: 'normal = normalize(vNormal);',
    // Light passing through the leaf when the sun is behind it.
    beforeOpaque: `
      // ...and sunlight shining through leaves that face away from the sun,
      // plus soft blue fill from the open sky on the outer leaves.
      float backLit = pow(clamp(dot(-normalize(vViewPosition), uSunDirView), 0.0, 1.0), 4.0);
      float thru = clamp(-dot(normal, uSunDirView), 0.0, 1.0);
      outgoingLight += diffuseColor.rgb * uSunCol * (0.04 + 0.4 * backLit + 0.16 * thru) * vAO * vAO;
      outgoingLight += diffuseColor.rgb * uSkyCol * vAO;`,
  });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafTex, alphaTest: 0.5, side: THREE.DoubleSide });
  patchMaterial(depth, key + 'D', {
    vHead: `attribute vec4 aParams; attribute vec3 aPivot; ${bg ? 'attribute vec2 aVar;' : ''}`,
    begin: leafBegin(bg, sway),
  });
  return { mat, depth };
}

/* ------------------------------------------------------------------ */
/* Skeleton                                                            */
/* ------------------------------------------------------------------ */

// Broad, rounded maple crown.
export const CANOPY = { center: new THREE.Vector3(0, 8.1, 0), radii: new THREE.Vector3(7.4, 5.0, 7.4) };

function sampleAt(pts, t) {
  const f = t * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(f));
  const k = f - i;
  const pos = pts[i].clone().lerp(pts[i + 1], k);
  const tan = pts[i + 1].clone().sub(pts[i]).normalize();
  return { pos, tan };
}
function perpendicular(d) {
  const a = Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  return new THREE.Vector3().crossVectors(d, a).normalize();
}

const MAIN_SHAPE = {
  maxDepth: 5,
  canopy: CANOPY,
  trunk: { len: 4.0, r0: 0.64, r1: 0.44, lean: new THREE.Vector3(0.04, 1, 0.02) },
  kids: [5, 4, 3, 2, 2],
  segCount: [7, 6, 5, 4, 3, 2],
  wobble: [0.05, 0.16, 0.2, 0.24, 0.28, 0.32],
  lift: [0, 0.035, 0.06, 0.08, 0.1, 0.06],
  scaffoldAngle: [0.78, 0.3],
  scaffoldLen: [1.35, 0.3],
};

/** Recursive skeleton steered inside a crown envelope. */
export function generateSkeleton(rng, S = MAIN_SHAPE) {
  const { center, radii } = S.canopy;
  const envelope = (p) => (p.x / radii.x) ** 2 + ((p.y - center.y) / radii.y) ** 2 + (p.z / radii.z) ** 2;
  const branches = [];
  const rv = () => new THREE.Vector3(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1);
  const GOLDEN = 2.39996;

  function grow(start, dir, len, r0, r1, depth) {
    const n = S.segCount[depth];
    const pts = [start.clone()];
    let p = start.clone();
    const d = dir.clone().normalize();
    const seg = len / n;
    for (let i = 1; i <= n; i++) {
      d.addScaledVector(rv(), S.wobble[depth]);
      d.y += S.lift[depth];
      const e = envelope(p);
      if (depth > 0 && e > 0.8) d.addScaledVector(center.clone().sub(p).normalize(), (e - 0.8) * 0.9);
      d.normalize();
      p = p.clone().addScaledVector(d, seg);
      pts.push(p);
    }
    branches.push({ pts, r0, r1, depth, len, envelope: envelope(p) });
    if (depth === S.maxDepth) return;

    const kids = S.kids[depth];
    let az = rng() * Math.PI * 2;
    for (let k = 0; k < kids; k++) {
      const t = depth === 0 ? 0.72 + 0.26 * (k / kids) : 0.28 + (0.62 * (k + rng() * 0.6)) / kids;
      const { pos, tan } = sampleAt(pts, t);
      az += GOLDEN + (rng() - 0.5) * 0.4;
      const axis = perpendicular(tan).applyAxisAngle(tan, az);
      const ang = depth === 0 ? S.scaffoldAngle[0] + rng() * S.scaffoldAngle[1] : 0.6 + rng() * 0.35;
      const cd = tan.clone().applyAxisAngle(axis, ang);
      let cl = depth === 0 ? len * (S.scaffoldLen[0] + rng() * S.scaffoldLen[1]) : len * (0.62 + rng() * 0.18);
      for (let s = 0; s < 7; s++) {
        if (envelope(pos.clone().addScaledVector(cd, cl)) <= 1.0) break;
        cl *= 0.82;
      }
      if (cl < 0.3) continue;
      const rAt = r0 + (r1 - r0) * t;
      const cr = rAt * (depth === 0 ? 0.62 : 0.64);
      grow(pos.clone().addScaledVector(cd, -rAt * 0.4), cd, cl, cr, cr * 0.42, depth + 1);
    }
    // leader: the branch carries on past its tip
    const { tan } = sampleAt(pts, 1);
    const lead = tan.clone().addScaledVector(rv(), 0.25).normalize();
    let ll = len * (depth === 0 ? 1.0 : 0.62);
    const tip = pts[pts.length - 1];
    for (let s = 0; s < 7; s++) {
      if (envelope(tip.clone().addScaledVector(lead, ll)) <= 1.0) break;
      ll *= 0.8;
    }
    if (ll >= 0.3) grow(tip.clone(), lead, ll, r1, r1 * 0.45, depth + 1);
  }

  const T = S.trunk;
  grow(new THREE.Vector3(0, -0.6, 0), T.lean, T.len, T.r0, T.r1, 0);
  return { branches, envelope };
}

export function buildBranchGeometry(branches, radialFor = [14, 9, 7, 5, 4, 3]) {
  const P = [], N = [], UV = [], COL = [], IDX = [];
  const tmp = new THREE.Vector3();
  for (const b of branches) {
    const radial = radialFor[b.depth];
    const pts = b.depth <= 1 ? new THREE.CatmullRomCurve3(b.pts).getPoints((b.pts.length - 1) * 3) : b.pts;
    const n = pts.length;
    const T = [];
    for (let i = 0; i < n; i++) T.push(pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize());
    const nrm = perpendicular(T[0]);
    const base = P.length / 3;
    const uRep = Math.max(1, Math.round(b.r0 * 7));
    const circ = 2 * Math.PI * b.r0;
    let dist = 0;
    for (let i = 0; i < n; i++) {
      if (i > 0) {
        dist += pts[i].distanceTo(pts[i - 1]);
        nrm.sub(tmp.copy(T[i]).multiplyScalar(nrm.dot(T[i]))).normalize();
      }
      const bin = new THREE.Vector3().crossVectors(T[i], nrm);
      const t = i / (n - 1);
      const p = pts[i];
      let r = b.r0 + (b.r1 - b.r0) * t;
      let ao;
      if (b.depth === 0) {
        r *= 1 + 0.9 * Math.exp(-(p.y + 0.6) * 2.2);
        ao = 0.45 + 0.55 * smooth(-0.3, 1.6, p.y);
      } else {
        ao = 0.5 + 0.5 * smooth(0, Math.max(0.3, b.r0 * 4), dist);
      }
      const tint = 1 + b.depth * 0.03;
      for (let j = 0; j <= radial; j++) {
        const a = (j / radial) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const nx = nrm.x * ca + bin.x * sa, ny = nrm.y * ca + bin.y * sa, nz = nrm.z * ca + bin.z * sa;
        let rr = r;
        if (b.depth === 0) rr *= 1 + 0.07 * Math.sin(a * 5 + p.y * 1.3) + 0.03 * Math.sin(a * 13 + p.y * 3);
        P.push(p.x + nx * rr, p.y + ny * rr, p.z + nz * rr);
        N.push(nx, ny, nz);
        UV.push((j / radial) * uRep, (dist / circ) * uRep * 0.5);
        COL.push(ao * tint, ao * tint, ao * tint);
      }
    }
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < radial; j++) {
        const a = base + i * (radial + 1) + j;
        const c = a + radial + 1;
        IDX.push(a, a + 1, c, a + 1, c + 1, c);
      }
    }
    const tipIdx = P.length / 3;
    const tip = pts[n - 1].clone().addScaledVector(T[n - 1], b.r1 * 0.8);
    P.push(tip.x, tip.y, tip.z);
    N.push(T[n - 1].x, T[n - 1].y, T[n - 1].z);
    UV.push(0.5, ((dist + b.r1) / circ) * uRep * 0.5);
    COL.push(1, 1, 1);
    const ring = base + (n - 1) * (radial + 1);
    for (let j = 0; j < radial; j++) IDX.push(ring + j, ring + j + 1, tipIdx);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(COL, 3));
  g.setIndex(IDX);
  g.computeBoundingSphere();
  return g;
}

/** Scatter leaf spots along the outer branches. */
function leafSpots(rng, skel, canopy, { perDepth, size }) {
  const { center, radii } = canopy;
  const spots = [];
  const up = new THREE.Vector3(0, 1, 0);
  const rv = () => new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5);
  for (const b of skel.branches) {
    const cfg = perDepth[b.depth];
    if (!cfg) continue;
    const [count, t0] = cfg;
    for (let i = 0; i < count; i++) {
      const { pos, tan } = sampleAt(b.pts, t0 + (1 - t0) * rng());
      const pivot = pos.addScaledVector(rv().normalize(), 0.05 + rng() * 0.14);
      const out = new THREE.Vector3(pivot.x / radii.x, (pivot.y - center.y) / radii.y + 0.25, pivot.z / radii.z).normalize();
      const blade = out.clone().multiplyScalar(0.55).addScaledVector(tan, 0.35).add(new THREE.Vector3(0, -0.4, 0))
        .addScaledVector(rv(), 0.9).normalize();
      const face = out.clone().multiplyScalar(0.6).addScaledVector(up, 0.75).addScaledVector(rv(), 0.9).normalize();
      const e = skel.envelope(pivot);
      const ao = 0.52 + 0.48 * smooth(0.25, 0.95, e) * (0.85 + 0.15 * smooth(2, 10, pivot.y));
      const h = size * (0.8 + 0.4 * rng());
      const heightN = clamp01((pivot.y - 3) / 11);
      const s = clamp01(0.8 * rng() + 0.2 * (1 - heightN));
      spots.push({ pivot, blade, face, h, out, ao, params: [rng(), clamp01(s * 0.65 + rng() * 0.35), s, rng()] });
    }
  }
  return spots;
}

/** Merge leaf cards into one geometry with per-vertex leaf attributes. */
export function buildLeafCards(spots, { fold = true } = {}) {
  const cols = fold ? [-0.5, 0, 0.5] : [-0.5, 0.5];
  const per = cols.length * 2;
  const n = spots.length;
  const P = new Float32Array(n * per * 3), N = new Float32Array(n * per * 3), UV = new Float32Array(n * per * 2);
  const PAR = new Float32Array(n * per * 4), OUT = new Float32Array(n * per * 4), PIV = new Float32Array(n * per * 3);
  const IDX = [];
  const right = new THREE.Vector3(), face = new THREE.Vector3(), v = new THREE.Vector3();
  spots.forEach((s, li) => {
    right.crossVectors(s.blade, s.face).normalize();
    face.crossVectors(right, s.blade).normalize();
    const w = s.h * LEAF_ASPECT;
    const base = li * per;
    let k = 0;
    for (let iy = 0; iy <= 1; iy++) {
      for (const ix of cols) {
        const vi = base + k;
        v.copy(s.pivot).addScaledVector(right, ix * w).addScaledVector(s.blade, iy * s.h)
          .addScaledVector(face, -Math.abs(ix) * 0.2 * w - iy * iy * 0.1 * s.h);
        P.set([v.x, v.y, v.z], vi * 3);
        N.set([face.x, face.y, face.z], vi * 3);
        UV.set([ix + 0.5, iy], vi * 2);
        PAR.set(s.params, vi * 4);
        OUT.set([s.out.x, s.out.y, s.out.z, s.ao], vi * 4);
        PIV.set([s.pivot.x, s.pivot.y, s.pivot.z], vi * 3);
        k++;
      }
    }
    if (fold) IDX.push(base, base + 1, base + 4, base, base + 4, base + 3, base + 1, base + 2, base + 5, base + 1, base + 5, base + 4);
    else IDX.push(base, base + 1, base + 3, base, base + 3, base + 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  g.setAttribute('aParams', new THREE.BufferAttribute(PAR, 4));
  g.setAttribute('aOutward', new THREE.BufferAttribute(OUT, 4));
  g.setAttribute('aPivot', new THREE.BufferAttribute(PIV, 3));
  g.setIndex(IDX);
  g.computeBoundingSphere();
  return g;
}

/** Lower-detail deciduous tree for the background (oak, ash, maple shapes). */
export function createDeciduousVariant(seed, kind = 'maple') {
  const rng = mulberry32(seed);
  const shapes = {
    maple: { canopy: { center: new THREE.Vector3(0, 8.4, 0), radii: new THREE.Vector3(6.6, 5.2, 6.6) }, trunk: 4.0, ang: 0.75 },
    oak:   { canopy: { center: new THREE.Vector3(0, 7.6, 0), radii: new THREE.Vector3(8.2, 4.6, 8.2) }, trunk: 3.4, ang: 0.95 },
    ash:   { canopy: { center: new THREE.Vector3(0, 9.6, 0), radii: new THREE.Vector3(5.0, 6.2, 5.0) }, trunk: 5.0, ang: 0.55 },
  };
  const sh = shapes[kind];
  const S = {
    ...MAIN_SHAPE, maxDepth: 3, canopy: sh.canopy,
    trunk: { len: sh.trunk, r0: 0.55, r1: 0.38, lean: new THREE.Vector3(rng() * 0.1 - 0.05, 1, rng() * 0.1 - 0.05) },
    kids: [5, 4, 3], scaffoldAngle: [sh.ang, 0.3],
  };
  const skel = generateSkeleton(rng, S);
  const branchGeo = buildBranchGeometry(skel.branches, [8, 6, 4, 3]);
  const spots = leafSpots(rng, skel, sh.canopy, { perDepth: { 2: [4, 0.6], 3: [16, 0.15] }, size: 0.85 });
  const leafGeo = buildLeafCards(spots, { fold: false });
  return { branchGeo, leafGeo };
}

/* ------------------------------------------------------------------ */
/* The maple                                                           */
/* ------------------------------------------------------------------ */

export function createTree(seed = 20251) {
  const rng = mulberry32(seed);
  const group = new THREE.Group();
  group.name = 'maple';
  const { leafTex } = treeAssets();

  // Branches
  const skel = generateSkeleton(rng, MAIN_SHAPE);
  const bark = makeBarkMaterial('bark');
  const branchMesh = new THREE.Mesh(buildBranchGeometry(skel.branches), bark.mat);
  branchMesh.castShadow = true;
  branchMesh.receiveShadow = true;
  branchMesh.customDepthMaterial = bark.depth;
  group.add(branchMesh);

  // Leaves: laid out once, then only recolored and shown/hidden by season.
  const spots = leafSpots(rng, skel, CANOPY, { perDepth: { 3: [4, 0.6], 4: [9, 0.35], 5: [16, 0.05] }, size: 0.4 });
  const leafGeo = buildLeafCards(spots);
  const leafMat = makeLeafMaterial('leaf');
  const leaves = new THREE.Mesh(leafGeo, leafMat.mat);
  leaves.castShadow = true;
  leaves.receiveShadow = true;
  leaves.customDepthMaterial = leafMat.depth;
  group.add(leaves);

  const count = spots.length;
  const positions = new Float32Array(count * 3), seeds = new Float32Array(count), seeds2 = new Float32Array(count), drops = new Float32Array(count);
  spots.forEach((s, i) => {
    positions.set([s.pivot.x, s.pivot.y, s.pivot.z], i * 3);
    drops[i] = s.params[1]; seeds[i] = s.params[2]; seeds2[i] = s.params[3];
  });

  // Buds at the twig tips (early spring, and small through winter)
  const tips = skel.branches.filter((b) => b.depth >= 4).map((b) => b.pts[b.pts.length - 1]);
  const budMat = patchMaterial(new THREE.MeshStandardMaterial({ color: LEAF_COLORS.bud, roughness: 0.7 }), 'bud', {
    begin: `transformed *= uBud;
      #ifdef USE_INSTANCING
        transformed += inverse(mat3(instanceMatrix)) * windSway(instanceMatrix[3].xyz);
      #endif`,
  });
  const buds = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.04, 0), budMat, tips.length);
  const dummy = new THREE.Object3D();
  tips.forEach((p, i) => { dummy.position.copy(p); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1.5, 1); dummy.updateMatrix(); buds.setMatrixAt(i, dummy.matrix); });
  group.add(buds);

  // Fallen-leaf carpet on the ground
  const carpetCount = 9000;
  const carpetGeo = makeLeafCardGeometry();
  const cParams = new Float32Array(carpetCount * 4);
  const carpetMat = patchMaterial(new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 }), 'carpet', {
    vHead: 'attribute vec4 aParams; varying vec3 vLeafCol;',
    begin: `
      #ifdef USE_INSTANCING
        vec3 ip = instanceMatrix[3].xyz;
        float on = smoothstep(aParams.y * 0.95, aParams.y * 0.95 + 0.05, uDrop);
        float hide = clamp(snowCover(ip.xz) * 1.3, 0.0, 1.0);
        transformed *= on * (1.0 - hide);
        transformed += inverse(mat3(instanceMatrix)) * vec3(0.0, snowRaise(ip.xz), 0.0);
      #endif
      vLeafCol = mix(fallHue(aParams.w) * (0.8 + 0.3 * aParams.x), uFallen * (0.75 + 0.5 * aParams.x),
                     clamp(uBrown * (0.35 + 0.55 * aParams.z), 0.0, 1.0));`,
    fHead: 'varying vec3 vLeafCol;',
    diffuse: 'vec4 diffuseColor = vec4( vLeafCol, opacity );',
  });
  carpetMat.alphaToCoverage = true;
  const carpet = new THREE.InstancedMesh(carpetGeo, carpetMat, carpetCount);
  for (let i = 0; i < carpetCount; i++) {
    // Thickest under the crown, thinning out to about 12 m, a little downwind.
    const r = Math.pow(rng(), 0.55) * 13, a = rng() * Math.PI * 2;
    dummy.position.set(Math.cos(a) * r + 1.4, 0.03 + rng() * rng() * 0.16, Math.sin(a) * r * 0.9);
    dummy.rotation.set(-Math.PI / 2 + (rng() - 0.5) * 1.1, (rng() - 0.5) * 0.8, rng() * Math.PI * 2);
    dummy.scale.setScalar(0.26 + rng() * 0.12);
    dummy.updateMatrix();
    carpet.setMatrixAt(i, dummy.matrix);
    cParams.set([rng(), rng(), rng(), rng()], i * 4);
  }
  carpetGeo.setAttribute('aParams', new THREE.InstancedBufferAttribute(cParams, 4));
  carpet.receiveShadow = true;
  group.add(carpet);

  // Invisible hit volumes: dragging on the tree scrubs the year.
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitCanopy = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), hitMat);
  hitCanopy.position.copy(CANOPY.center);
  hitCanopy.scale.copy(CANOPY.radii).multiplyScalar(1.08);
  const hitTrunk = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.2, 5, 12), hitMat);
  hitTrunk.position.set(0, 2.2, 0);
  group.add(hitCanopy, hitTrunk);

  return {
    group,
    hitTargets: [hitCanopy, hitTrunk],
    leafCardGeometry: makeLeafCardGeometry(),
    leafTexture: leafTex,
    leafData: { count, positions, seeds, seeds2, drops },
    update(look) {
      const u = uniforms;
      u.uProgress.value = look.p;
      u.uGrow.value = look.grow;
      u.uDrop.value = look.drop;
      u.uTurn.value = look.turn;
      u.uGreen.value = look.green;
      u.uBud.value = look.bud;
      u.uBrown.value = look.brown;
      u.uSnow.value = look.snowDepth;
      u.uDry.value = look.dry;
      u.uWet.value = Math.min(1, look.rain * 1.3);
      u.uGrass.value.copy(look.grass);
    },
  };
}
