// app.js — the single progress value, input (drag, touch, wheel,
// keyboard, slider), camera reset, reduced motion, and the frame loop.

import * as THREE from 'three';
import { createScene } from './scene.js';
import { createTree, computeLook, uniforms as U } from './tree.js';
import { createWeather } from './weather.js';
import { createLandscape } from './landscape.js';

/* Scrub feel. A full year (0 -> 1) is one drag of ~85% of the screen
   width, ~2,200 px of wheel, or ~3 s holding an arrow key. */
const SCRUB = {
  dragPxPerYear: () => Math.max(420, Math.min(window.innerWidth, 1600) * 0.85),
  wheelPerPixel: 0.00045,
  keyStep: 0.01,       // arrow keys (Shift = 5x)
  pageStep: 1 / 12,    // Page Up / Page Down = one month
  smoothing: 9,        // higher = the scene catches up to input faster
};

const stage = document.getElementById('stage');
const slider = document.getElementById('year');
const seasonEl = document.getElementById('season-label');
const weatherEl = document.getElementById('weather-label');
const resetBtn = document.getElementById('reset-view');

const params = new URLSearchParams(location.search);
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let reduced = motionQuery.matches || params.get('reduced') === '1';

/* Build the world ------------------------------------------------------ */
const view = createScene(stage);
const landscape = createLandscape(view.scene);
const tree = createTree();
view.scene.add(tree.group);
view.setHitTargets(tree.hitTargets);
const weather = createWeather({ scene: view.scene, camera: view.camera, renderer: view.renderer, tree });
weather.setReduced(reduced);

motionQuery.addEventListener('change', (e) => {
  reduced = e.matches || params.get('reduced') === '1';
  weather.setReduced(reduced);
});

/* The progress value --------------------------------------------------- */
const clamp01 = (v) => Math.min(1, Math.max(0, v));
let target = clamp01(parseFloat(params.get('p')) || 0); // where input wants to be
let shown = target;                                     // what is drawn (eases toward target)

function setTarget(v, fromSlider = false) {
  target = clamp01(v);
  if (!fromSlider) slider.value = String(Math.round(target * 1000));
}
slider.value = String(Math.round(target * 1000));
slider.addEventListener('input', () => setTarget(slider.valueAsNumber / 1000, true));

/* Keyboard ------------------------------------------------------------- */
function keyDelta(e) {
  const m = e.shiftKey ? 5 : 1;
  switch (e.key) {
    case 'ArrowRight': case 'ArrowUp': return SCRUB.keyStep * m;
    case 'ArrowLeft': case 'ArrowDown': return -SCRUB.keyStep * m;
    case 'PageUp': return SCRUB.pageStep;
    case 'PageDown': return -SCRUB.pageStep;
    default: return 0;
  }
}
document.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const t = e.target;
  const free = t === slider || t === document.body || t === document.documentElement || t === stage;
  if (!free) return;
  if (e.key === 'Home') { setTarget(0); e.preventDefault(); return; }
  if (e.key === 'End') { setTarget(1); e.preventDefault(); return; }
  // A / D walk the camera around the tree.
  const k = e.key.toLowerCase();
  if (k === 'a' || k === 'd') { view.turn(k === 'a' ? -1 : 1, reduced); e.preventDefault(); return; }
  const d = keyDelta(e);
  if (d) { setTarget(target + d); e.preventDefault(); }
});

/* Pointer: drag on the tree scrubs; drag on sky or field circles the tree */
const canvas = view.renderer.domElement;
let drag = null;

stage.addEventListener('pointerdown', (e) => {
  if (e.target !== canvas || drag) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (!view.hitTest(e.clientX, e.clientY)) return; // let OrbitControls take it
  drag = { id: e.pointerId, x: e.clientX, start: target };
  view.controls.enabled = false;
  stage.setPointerCapture(e.pointerId);
  stage.classList.add('scrubbing');
  e.preventDefault();
}, { capture: true });

stage.addEventListener('pointermove', (e) => {
  if (drag) {
    if (e.pointerId === drag.id) setTarget(drag.start + (e.clientX - drag.x) / SCRUB.dragPxPerYear());
    return;
  }
  if (e.pointerType === 'mouse' && e.buttons === 0 && e.target === canvas) {
    stage.classList.toggle('over-tree', view.hitTest(e.clientX, e.clientY));
  }
});

function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  drag = null;
  if (!view.isResetting()) view.controls.enabled = true;
  stage.classList.remove('scrubbing');
}
stage.addEventListener('pointerup', endDrag);
stage.addEventListener('pointercancel', endDrag);
stage.addEventListener('lostpointercapture', endDrag);

/* Wheel / trackpad ----------------------------------------------------- */
stage.addEventListener('wheel', (e) => {
  e.preventDefault();
  let d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  if (e.deltaMode === 1) d *= 16; else if (e.deltaMode === 2) d *= 400;
  setTarget(target + d * SCRUB.wheelPerPixel);
}, { passive: false });

/* Camera reset --------------------------------------------------------- */
stage.addEventListener('dblclick', (e) => { if (e.target === canvas) view.resetCamera(reduced); });
resetBtn.addEventListener('click', () => view.resetCamera(reduced));

/* Labels --------------------------------------------------------------- */
let lastLabel = '';
function updateLabels(L) {
  const s = `${L.season}, ${L.month}`;
  const key = s + '|' + L.weather;
  if (key === lastLabel) return;
  lastLabel = key;
  seasonEl.textContent = s;
  weatherEl.textContent = L.weather;
  slider.setAttribute('aria-valuetext', `${s}. ${L.weather}`);
  document.body.dataset.season = L.season.toLowerCase();
}

/* Adaptive quality: step down if the frame rate stays low -------------- */
let perfTime = 0, perfFrames = 0, perfWarm = 3, tier = 0;
function watchPerformance(dt, rawDt) {
  // Ignore hidden or throttled tabs: those frames say nothing about the GPU.
  if (document.hidden || rawDt > 0.25) return;
  if (perfWarm > 0) { perfWarm -= dt; return; }
  perfTime += dt; perfFrames++;
  if (perfTime < 2.5) return;
  const avg = perfTime / perfFrames;
  perfTime = 0; perfFrames = 0;
  if (avg > 1 / 48 && tier < 3) {
    tier++;
    if (tier === 1) { view.setPixelRatio(Math.min(view.getPixelRatio(), 1.2)); landscape.setGrassFraction(0.7); }
    if (tier === 2) { view.setPixelRatio(1); view.setBloom(false); weather.setQuality(0.6); landscape.setGrassFraction(0.45); }
    if (tier === 3) { view.setShadowSize(2048); weather.setQuality(0.4); landscape.setGrassFraction(0.3); }
    perfWarm = 1;
  }
}

/* Frame loop ----------------------------------------------------------- */
const clock = new THREE.Clock();
const look = {};
let time = 0;
let wind = 0;

function frame() {
  if (capturing) return;
  requestAnimationFrame(frame);
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.05);
  shown = reduced ? target : shown + (target - shown) * (1 - Math.exp(-dt * SCRUB.smoothing));
  if (Math.abs(target - shown) < 1e-5) shown = target;
  step(dt);
  watchPerformance(dt, rawDt);
}

function step(dt) {
  time += dt;
  computeLook(shown, look);

  // Wind: base strength from the season, plus slow gusts.
  const gust = 0.5 + 0.5 * Math.sin(time * 0.63) * Math.sin(time * 1.71 + 0.4);
  const windTarget = look.wind * (0.5 + 0.65 * gust);
  wind += (windTarget - wind) * (1 - Math.exp(-dt * 2.5));
  const a = 0.22 * Math.sin(time * 0.05);
  U.uWindDir.value.set(Math.cos(a), Math.sin(a));
  U.uTime.value = time;
  U.uWind.value = wind;
  U.uMotion.value = reduced ? 0 : 1;

  tree.update(look);
  landscape.update(look, dt, reduced);
  const flash = weather.update(look, dt, time, wind, U.uWindDir.value);
  view.update(look, dt, time, flash, wind, reduced ? 0 : 1);
  weather.setYaw(view.yaw());
  updateLabels(look);
  view.render();
}

let capturing = params.has('capture');
computeLook(shown, look);
updateLabels(look);
if (!capturing) requestAnimationFrame(frame);

// Small hook for testing and demo capture: window.seasons.set(0.4)
window.seasons = {
  set: (p) => setTarget(p),
  get: () => ({ target, shown, season: look.season, month: look.month, weather: look.weather, tier }),
};
if (params.has('debug')) { window.seasons.view = view; window.seasons.landscape = landscape; }

/* Video capture (?capture=1): render exact frames at a fixed size for social
   video. tools/capture.html drives this; see "Make a video" in the README. */
if (capturing) {
  const out = document.createElement('canvas');
  const g = out.getContext('2d');
  let W = 1080, H = 1920, labelTop = 250;
  window.seasons.capture = {
    size(w, h, top) {
      W = w; H = h; labelTop = top;
      Object.assign(stage.style, { position: 'absolute', inset: 'auto', left: '0', top: '0', width: w + 'px', height: h + 'px' });
      view.setPixelRatio(1);
      out.width = w; out.height = h;
    },
    // Draw one frame at progress p, camera turned `yaw` radians, after dt seconds.
    frame(p, yaw, dt, overlay) {
      target = shown = clamp01(p);
      view.setOrbit(yaw);
      step(dt);
      g.drawImage(canvas, 0, 0, W, H);
      drawLabel();
      if (overlay) overlay(g, W, H);
      return new Promise((res) => out.toBlob(res, 'image/jpeg', 0.93));
    },
  };
  function drawLabel() {
    const s = W / 1080 * (W > H ? 0.66 : 1);
    const pad = 26 * s, x = 56 * s, y = labelTop;
    const font = 'ui-sans-serif, system-ui, -apple-system, "Helvetica Neue", sans-serif';
    const top = `${look.season}, ${look.month}`;
    g.font = `600 ${40 * s}px ${font}`;
    const w1 = g.measureText(top).width;
    g.font = `400 ${31 * s}px ${font}`;
    const w2 = g.measureText(look.weather).width + 28 * s;
    const bw = Math.max(w1, w2, 300 * s) + pad * 2, bh = 128 * s;
    g.save();
    g.shadowColor = 'rgba(36,46,52,0.16)'; g.shadowBlur = 30 * s; g.shadowOffsetY = 8 * s;
    g.fillStyle = 'rgba(246,244,238,0.74)';
    g.beginPath(); g.roundRect(x, y, bw, bh, 30 * s); g.fill();
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 2 * s; g.stroke();
    g.fillStyle = '#2e383d'; g.font = `600 ${40 * s}px ${font}`;
    g.fillText(top, x + pad, y + 56 * s);
    g.fillStyle = '#d4844f';
    g.beginPath(); g.arc(x + pad + 8 * s, y + 92 * s, 8 * s, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#55626a'; g.font = `400 ${31 * s}px ${font}`;
    g.fillText(look.weather, x + pad + 28 * s, y + 103 * s);
  }
  document.querySelector('.controls').style.display = 'none';
  document.querySelector('.hud').style.display = 'none';

  /* "How it works" demo: a cursor drags the tree (seasons), drags the sky
     (walks around), uses the slider, then resets the view. The page's
     slider bar and short hints are drawn into each frame. */
  const DEMOS = {
    storydemo:     { w: 1080, h: 1920, labelTop: 250, ui: 2.4, cursor: 104, barBottom: 300, field: [0.84, 0.66] },
    landscapedemo: { w: 1920, h: 1080, labelTop: 44, ui: 1.5, cursor: 76, barBottom: 33, field: [0.86, 0.7] },
  };
  async function runDemo(name, D) {
    const fps = 30, T = 31, n = T * fps;
    const { w: W, h: H, ui: k } = D;
    window.seasons.capture.size(W, H, D.labelTop);
    await new Promise((r) => setTimeout(r, 1500));
    for (let i = 0; i < 90; i++) await window.seasons.capture.frame(0, 0, 1 / fps);

    // Where things are on screen
    const v = new THREE.Vector3(0, 8.5, 0).project(view.camera);
    const tree = [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H];
    const sky = [D.field[0] * W, D.field[1] * H]; // drag the open field to turn
    const barW = Math.min(640 * k, W - 40 * k), barH = 48 * k;
    const barX = (W - barW) / 2, barY = H - D.barBottom - barH;
    const resetC = [barX + barW - 8 * k - 18 * k, barY + barH / 2];
    const tr0 = barX + 18 * k + 11 * k, tr1 = resetC[0] - 18 * k - 12 * k - 11 * k;
    const knobX = (p) => tr0 + (tr1 - tr0) * p;

    const clamp = (x) => Math.min(1, Math.max(0, x));
    const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
    const seg = (t, a, b) => ease((t - a) / (b - a));
    const mix = (a, b, x) => a + (b - a) * x;
    const mixP = (a, b, x) => [mix(a[0], b[0], x), mix(a[1], b[1], x)];

    // The script, in seconds
    const P1 = 0.55, P2 = 0.86, YAW = Math.PI * 0.95;
    const treeA = [tree[0] - 0.14 * W, tree[1]], treeB = [tree[0] + 0.16 * W, tree[1] + 0.02 * H];
    const skyB = [sky[0] - 0.5 * W, sky[1] + 0.01 * H];
    const knobA = [knobX(P1), barY + barH / 2], knobB = [knobX(P2), barY + barH / 2];
    function at(t) {
      let c, cur = 'arrow', down = false, hint = '', p = 0, yaw = 0;
      if (t < 1.4) c = mixP([W * 1.05, H * 0.85], treeA, seg(t, 0, 1.4));
      else if (t < 9.2) { c = mixP(treeA, treeB, seg(t, 1.8, 8.8)); cur = 'ew'; down = t > 1.7 && t < 8.9; hint = 'Drag across the tree to move through the year'; }
      else if (t < 10.6) { c = mixP(treeB, sky, seg(t, 9.2, 10.6)); hint = ''; }
      else if (t < 17.6) { c = mixP(sky, skyB, seg(t, 11, 17)); down = t > 10.9 && t < 17.2; cur = down ? 'grab' : 'arrow'; hint = 'Drag the field or sky to walk around the tree'; }
      else if (t < 19.4) c = mixP(skyB, knobA, seg(t, 17.6, 19.4));
      else if (t < 26) { c = mixP(knobA, knobB, seg(t, 19.9, 25.4)); down = t > 19.7 && t < 25.7; hint = 'Or slide through the seasons'; }
      else c = mixP(knobB, resetC, seg(t, 26, 27.2));
      if (t >= 27.2) { hint = 'Reset brings you back to the front'; down = t > 27.4 && t < 27.6; }
      p = mix(0, P1, seg(t, 1.8, 8.8));
      p = mix(p, P2, seg(t, 19.9, 25.4));
      yaw = mix(0, YAW, seg(t, 11, 17)) * (1 - seg(t, 27.6, 29.6));
      return { c, cur, down, hint, p, yaw };
    }

    for (let i = 0; i < n; i++) {
      const t = i / fps, s = at(t);
      // press ripple: time since the last press started
      let pressAge = -1;
      for (let j = i; j >= 0 && j > i - fps; j--) { const a = at(j / fps).down, b = j > 0 && at((j - 1) / fps).down; if (a && !b) { pressAge = (i - j) / fps; break; } }
      const hintA = Math.min(seg(t, hintStart(t), hintStart(t) + 0.4), 1 - seg(t, hintEnd(t) - 0.4, hintEnd(t)));
      const blob = await window.seasons.capture.frame(s.p, s.yaw, 1 / fps, (g) => {
        drawBar(g, s.p, t >= 27.2 && t < 28);
        if (s.hint) drawHint(g, s.hint, hintA);
        if (pressAge >= 0 && pressAge < 0.6) drawRipple(g, s.c, pressAge / 0.6);
        drawCursor(g, s.c, s.cur, s.down);
      });
      await fetch(`/frame/${name}/${i}`, { method: 'POST', body: blob });
      window.seasons.captureProgress = (i + 1) / n;
    }
    await fetch(`/done/${name}/${fps}`, { method: 'POST' });

    function hintStart(t) { return t < 9.2 ? 1.5 : t < 17.6 ? 10.7 : t < 27 ? 19.5 : 27.2; }
    function hintEnd(t) { return t < 9.2 ? 9.2 : t < 17.6 ? 17.6 : t < 27 ? 26 : 31.5; }

    function drawBar(g, p, resetHot) {
      g.save();
      g.shadowColor = 'rgba(36,46,52,0.14)'; g.shadowBlur = 24 * k; g.shadowOffsetY = 6 * k;
      g.fillStyle = 'rgba(246,244,238,0.74)';
      g.beginPath(); g.roundRect(barX, barY, barW, barH, barH / 2); g.fill();
      g.restore();
      g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1 * k; g.stroke();
      // season track
      const ty = barY + barH / 2, th = 6 * k, cols = ['#a7c27a', '#6f9a5a', '#cf9656', '#b8c3cb'];
      g.save(); g.globalAlpha = 0.85;
      g.beginPath(); g.roundRect(tr0 - 11 * k, ty - th / 2, tr1 - tr0 + 22 * k, th, th / 2); g.clip();
      const x0 = tr0 - 11 * k, tw = tr1 - tr0 + 22 * k;
      cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(x0 + tw * i / 4, ty - th / 2, tw / 4 + 1, th); });
      g.restore();
      // knob
      const kx = knobX(p);
      g.save(); g.shadowColor = 'rgba(36,46,52,0.25)'; g.shadowBlur = 8 * k; g.shadowOffsetY = 2 * k;
      g.fillStyle = '#fbf8f2'; g.beginPath(); g.arc(kx, ty, 11 * k, 0, Math.PI * 2); g.fill(); g.restore();
      g.fillStyle = '#d4844f'; g.beginPath(); g.arc(kx, ty, 8 * k, 0, Math.PI * 2); g.fill();
      // reset button
      const [rx, ry] = resetC;
      if (resetHot) { g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(rx, ry, 18 * k, 0, Math.PI * 2); g.fill(); }
      g.strokeStyle = 'rgba(46,56,61,0.18)'; g.lineWidth = 1 * k; g.beginPath(); g.arc(rx, ry, 18 * k, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = resetHot ? '#2e383d' : '#55626a'; g.lineWidth = 1.8 * k * 0.75; g.lineCap = 'round'; g.lineJoin = 'round';
      const u = 0.75 * k; // the 24-unit icon, drawn at 18 css px
      g.beginPath(); g.arc(rx, ry, 7.5 * u, Math.PI, Math.PI + 5.2, false); g.stroke();
      g.beginPath(); g.moveTo(rx - 8 * u, ry - 7.5 * u); g.lineTo(rx - 8 * u, ry - 3.5 * u); g.lineTo(rx - 4 * u, ry - 3.5 * u); g.stroke();
    }
    function drawHint(g, text, a) {
      if (a <= 0) return;
      const font = 'ui-sans-serif, system-ui, -apple-system, "Helvetica Neue", sans-serif';
      g.save(); g.globalAlpha = a;
      let fs = 21 * k;
      g.font = `500 ${fs}px ${font}`;
      const fit = (W * 0.86 - 44 * k) / g.measureText('Drag the field or sky to walk around the tree').width; // longest hint
      if (fit < 1) { fs *= fit; g.font = `500 ${fs}px ${font}`; }
      const tw = g.measureText(text).width, hw = tw + 44 * k, hh = 46 * k;
      const hx = (W - hw) / 2, hy = barY - 16 * k - hh;
      g.fillStyle = 'rgba(36,46,52,0.62)';
      g.beginPath(); g.roundRect(hx, hy, hw, hh, hh / 2); g.fill();
      g.fillStyle = '#fbf8f2'; g.textBaseline = 'middle';
      g.fillText(text, hx + 22 * k, hy + hh / 2 + 1);
      g.restore();
    }
    function drawRipple(g, [x, y], u) {
      g.save(); g.globalAlpha = (1 - u) * 0.7;
      g.strokeStyle = '#d4844f'; g.lineWidth = D.cursor * 0.08;
      g.beginPath(); g.arc(x, y, D.cursor * (0.2 + 0.6 * u), 0, Math.PI * 2); g.stroke();
      g.restore();
    }
    function drawCursor(g, [x, y], kind, down) {
      const S = D.cursor * (down ? 0.92 : 1);
      g.save(); g.translate(x, y);
      g.lineJoin = 'round'; g.lineCap = 'round';
      g.shadowColor = 'rgba(0,0,0,0.3)'; g.shadowBlur = S * 0.12; g.shadowOffsetY = S * 0.04;
      if (kind === 'ew') {
        // horizontal double arrow, centered on the pointer
        const L = S * 0.5, hd = S * 0.2;
        const path = () => { g.beginPath(); g.moveTo(-L, 0); g.lineTo(L, 0); g.moveTo(-L + hd, -hd); g.lineTo(-L, 0); g.lineTo(-L + hd, hd); g.moveTo(L - hd, -hd); g.lineTo(L, 0); g.lineTo(L - hd, hd); };
        path(); g.strokeStyle = '#fff'; g.lineWidth = S * 0.16; g.stroke();
        g.shadowColor = 'transparent'; path(); g.strokeStyle = '#111'; g.lineWidth = S * 0.07; g.stroke();
      } else if (kind === 'grab') {
        // closed hand: a rounded fist
        g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.lineWidth = S * 0.07;
        g.beginPath(); g.roundRect(-S * 0.3, -S * 0.24, S * 0.6, S * 0.52, S * 0.16); g.fill(); g.stroke();
        g.shadowColor = 'transparent'; g.lineWidth = S * 0.055;
        for (let f = 0; f < 3; f++) { const fx = -S * 0.15 + f * S * 0.15; g.beginPath(); g.moveTo(fx, -S * 0.24); g.lineTo(fx, -S * 0.05); g.stroke(); }
      } else {
        const pts = [[0, 0], [0, 0.78], [0.19, 0.6], [0.32, 0.9], [0.44, 0.85], [0.31, 0.56], [0.55, 0.56]];
        g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo : g.moveTo).call(g, px * S, py * S)); g.closePath();
        g.fillStyle = '#111'; g.fill();
        g.shadowColor = 'transparent'; g.strokeStyle = '#fff'; g.lineWidth = S * 0.06; g.stroke();
      }
      g.restore();
    }
  }

  // The shot: one full year while the camera walks once around the tree.
  const SHOTS = {
    story:     { w: 1080, h: 1920, labelTop: 250, seconds: 28 }, // Instagram / Threads stories, 9:16
    landscape: { w: 1920, h: 1080, labelTop: 44,  seconds: 28 }, // X feed, 16:9
  };
  const shot = SHOTS[params.get('capture')];
  const demo = DEMOS[params.get('capture')];
  if (demo) runDemo(params.get('capture'), demo);
  if (shot) {
    (async () => {
      const fps = 30, n = Math.round(shot.seconds * fps), name = params.get('capture');
      window.seasons.capture.size(shot.w, shot.h, shot.labelTop);
      await new Promise((r) => setTimeout(r, 1500)); // let textures and the sky settle
      for (let i = 0; i < 90; i++) await window.seasons.capture.frame(0, -0.4, 1 / fps); // warm up weather
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        const p = Math.min(1, u * 1.02);                 // a brief hold on February at the end
        const yaw = -0.4 + u * Math.PI * 2;              // one full turn
        const blob = await window.seasons.capture.frame(p * 0.999, yaw, 1 / fps);
        await fetch(`/frame/${name}/${i}`, { method: 'POST', body: blob });
        window.seasons.captureProgress = (i + 1) / n;
      }
      await fetch(`/done/${name}/${fps}`, { method: 'POST' });
    })();
  }
}
