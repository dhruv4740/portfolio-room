import * as THREE from 'three';
import { DESK, SCREEN } from './cinematicLayout.js';

// Night-only atmosphere for the desktop room: a lit city beyond the window,
// a glowing desk lamp, a faint monitor spill on the desk, and a small
// value separation between wall, floor and desk.
//
// Budget rules: no lights, no post-processing, no shadow casters. Everything
// is an unlit mesh or sprite (MeshBasicMaterial / SpriteMaterial, additive,
// depthWrite off) with a canvas texture <= 1024px. On tier 'low' nothing is
// created and no material is touched, so that tier renders as it did before.

// Plane behind the window. The seated and overview sightlines through the
// aperture cross z = -8 at roughly x 3..10, y -2..6, so the plane is centred
// there rather than on the window's own x. It sits behind the rain volume
// (z -1.25..-4.45) and the near parapet (z -2.6).
const CITY = { center: [8, 2.5, -8], size: [16, 13] };

// Runtime "before" values are what afterHours.js leaves on the materials once
// its texture sets load (colour #ffffff, roughness .86, lightMapIntensity .7).
const SURFACE_TWEAKS = {
  back: { color: '#fff0dc', lightMapIntensity: 0.85 },
  left: { color: '#fff0dc', lightMapIntensity: 0.85 },
  right: { color: '#fff0dc', lightMapIntensity: 0.85 },
  floor: { color: '#8a8782', roughness: 0.7 },
};

function canvasTexture(size, draw, srgb = true) {
  const [w, h] = Array.isArray(size) ? size : [size, size];
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function radialTexture(stops) {
  return canvasTexture(128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    stops.forEach(([at, color]) => g.addColorStop(at, color));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}

function cityTexture() {
  return canvasTexture([1024, 1024], (ctx, w, h) => {
    let seed = 1926;
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#04070f'); sky.addColorStop(0.35, '#0a1226');
    sky.addColorStop(0.62, '#1b2440'); sky.addColorStop(0.78, '#3a3248'); sky.addColorStop(1, '#2a2430');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    // Faint warm haze where the city light meets the sky.
    const glow = ctx.createRadialGradient(w * 0.5, h * 0.7, 0, w * 0.5, h * 0.7, w * 0.75);
    glow.addColorStop(0, 'rgba(255,150,80,0.38)'); glow.addColorStop(0.5, 'rgba(200,90,70,0.14)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save(); ctx.translate(0, h * 0.7); ctx.scale(1, 0.55); ctx.translate(0, -h * 0.7);
    ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h * 1.8); ctx.restore();
    // Three silhouette layers, far to near. Nearer layers are darker and
    // carry brighter, sparser windows.
    const layers = [
      { top: [330, 560], width: [26, 60], fill: '#141b30', lit: 0.16, glow: 0.45 },
      { top: [470, 700], width: [34, 78], fill: '#0c1222', lit: 0.2, glow: 0.65 },
      { top: [620, 840], width: [44, 100], fill: '#070b16', lit: 0.24, glow: 0.9 },
    ];
    const palette = ['#ffcf8a', '#ffb866', '#ffe2b0', '#9fd0ff', '#d8ecff', '#ff9d5c'];
    for (const layer of layers) {
      let x = -20;
      while (x < w) {
        const bw = layer.width[0] + random() * (layer.width[1] - layer.width[0]);
        const top = layer.top[0] + random() * (layer.top[1] - layer.top[0]);
        ctx.fillStyle = layer.fill; ctx.fillRect(x, top, bw, h - top);
        if (random() > 0.55) ctx.fillRect(x + bw * 0.2, top - 10, bw * 0.4, 10);
        if (random() > 0.85) ctx.fillRect(x + bw * 0.48, top - 34, 2, 34);
        for (let y = top + 8; y < h - 6; y += 9) {
          for (let wx = x + 4; wx < x + bw - 6; wx += 7) {
            if (random() > layer.lit) continue;
            ctx.globalAlpha = (0.55 + random() * 0.45) * layer.glow;
            ctx.fillStyle = palette[Math.floor(random() * palette.length)];
            ctx.fillRect(wx, y, 3, 4);
          }
        }
        ctx.globalAlpha = 1;
        x += bw + random() * 6;
      }
    }
  });
}

export function createRoomAtmosphere({ scene, model, tier, ready, invalidate }) {
  // The low tier gets nothing: no meshes, no canvases, no material edits.
  if (tier === 'low') {
    return { stub: true, enabled: false, setEnabled() { return false; }, setSky() {}, update() {}, dispose() {} };
  }

  const group = new THREE.Group(); group.name = 'Room atmosphere';
  const textures = [], geometries = [], materials = [];
  const track = (list, item) => { list.push(item); return item; };
  const inert = o => { o.raycast = () => {}; return o; };
  const additive = (map, color, opacity) => track(materials, new THREE.MeshBasicMaterial({
    map, color, transparent: true, opacity, blending: THREE.AdditiveBlending,
    depthWrite: false, toneMapped: false, fog: false,
  }));
  const flatQuad = (name, w, h, material, position, order) => {
    const mesh = inert(new THREE.Mesh(track(geometries, new THREE.PlaneGeometry(w, h)), material));
    mesh.name = name; mesh.rotation.x = -Math.PI / 2; mesh.position.set(...position);
    mesh.renderOrder = order; mesh.frustumCulled = true; group.add(mesh); return mesh;
  };

  // 2. Night city seen through the window slats. Opaque, unlit, no fog.
  const cityMap = track(textures, cityTexture());
  const city = inert(new THREE.Mesh(track(geometries, new THREE.PlaneGeometry(...CITY.size)),
    track(materials, new THREE.MeshBasicMaterial({ map: cityMap, toneMapped: false, fog: false }))));
  city.name = 'Night city'; city.position.set(...CITY.center); group.add(city);

  // 3. Desk lamp: halo at the shade opening, pool on the desk beneath.
  const warm = track(textures, radialTexture([[0, 'rgba(255,214,150,1)'], [0.25, 'rgba(255,170,90,0.55)'], [1, 'rgba(255,140,60,0)']]));
  const haloMaterial = track(materials, new THREE.SpriteMaterial({
    map: warm, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending,
    depthWrite: false, toneMapped: false, fog: false,
  }));
  const halo = inert(new THREE.Sprite(haloMaterial)); halo.name = 'Lamp halo'; halo.scale.set(0.42, 0.42, 1);
  halo.visible = false; group.add(halo);
  const poolMap = track(textures, radialTexture([[0, 'rgba(255,190,110,1)'], [0.4, 'rgba(255,160,80,0.45)'], [1, 'rgba(255,130,50,0)']]));
  const POOL_OPACITY = 0.34, HALO_OPACITY = 0.8;
  const pool = flatQuad('Lamp light pool', 0.95, 0.95, additive(poolMap, '#ffffff', POOL_OPACITY),
    [0, DESK.topY + 0.005, 0], 3);
  pool.visible = false;

  // 4. Monitor spill: broad, faint, cool ellipse on the desk in front of the screen.
  const coolMap = track(textures, radialTexture([[0, 'rgba(150,200,255,1)'], [0.5, 'rgba(110,160,230,0.4)'], [1, 'rgba(80,120,200,0)']]));
  const spill = flatQuad('Monitor desk spill', 1.1, 0.7, additive(coolMap, '#ffffff', 0.15),
    [SCREEN.center[0], DESK.topY + 0.006, SCREEN.center[2] + 0.28], 3);

  scene.add(group);

  let sky = 'night', enabled = true, lampReady = false, lastLamp = -1, disposed = false, tweaked = false, materialsReady = false;
  const saved = new Map();

  function placeLamp() {
    const b = model.taskLamp.state.status === 'ready' ? model.bulb : null;
    if (!b) return;
    halo.position.copy(b.position);
    const margin = 0.2;
    pool.position.x = THREE.MathUtils.clamp(b.target.position.x, DESK.center[0] - DESK.size[0] / 2 + margin, DESK.center[0] + DESK.size[0] / 2 - margin);
    pool.position.z = THREE.MathUtils.clamp(b.target.position.z, DESK.center[1] - DESK.size[1] / 2 + margin, DESK.center[1] + DESK.size[1] / 2 - margin);
    lampReady = true; lastLamp = -1;
  }

  function applyTweaks() {
    if (tweaked || !materialsReady) return; tweaked = true;
    for (const [key, tweak] of Object.entries(SURFACE_TWEAKS)) {
      const m = model.bakedMaterials[key]; if (!m) continue;
      const before = {};
      for (const prop of Object.keys(tweak)) before[prop] = prop === 'color' ? m.color.getHex() : m[prop];
      saved.set(m, before);
      if (tweak.color) m.color.set(tweak.color);
      if (tweak.roughness !== undefined) m.roughness = tweak.roughness;
      if (tweak.lightMapIntensity !== undefined && m.lightMap) m.lightMapIntensity = tweak.lightMapIntensity;
    }
  }
  function revertTweaks() {
    if (!tweaked) return; tweaked = false;
    for (const [m, before] of saved) {
      if ('color' in before) m.color.setHex(before.color);
      if ('roughness' in before) m.roughness = before.roughness;
      if ('lightMapIntensity' in before && m.lightMap) m.lightMapIntensity = before.lightMapIntensity;
    }
    saved.clear();
  }

  function refresh() {
    const on = enabled && sky === 'night';
    city.visible = spill.visible = on;
    halo.visible = pool.visible = on && lampReady;
    if (on) applyTweaks(); else revertTweaks();
    lastLamp = -1; invalidate?.();
  }

  model.taskLamp.ready.then(() => { if (!disposed) { placeLamp(); refresh(); } });
  // The material tweaks must land after afterHours has installed its texture sets.
  Promise.resolve(ready).then(() => { if (!disposed) { materialsReady = true; refresh(); } });

  const api = {
    get enabled() { return enabled; },
    toggle() { enabled = !enabled; refresh(); return enabled; },
    setEnabled(value) { if (enabled !== !!value) { enabled = !!value; refresh(); } return enabled; },
    setSky(value) {
      sky = value;
      if (tweaked) revertTweaks();
      refresh();
    },
    update() {
      if (!lampReady || !enabled || sky !== 'night') return;
      const lamp = model.roomActions.state.lamp;
      if (lamp === lastLamp) return;
      lastLamp = lamp;
      haloMaterial.opacity = HALO_OPACITY * lamp; pool.material.opacity = POOL_OPACITY * lamp;
      halo.visible = pool.visible = lamp > 0.01;
    },
    dispose() {
      disposed = true; revertTweaks(); scene.remove(group);
      geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); textures.forEach(t => t.dispose());
      if (typeof window !== 'undefined' && window.__roomAtmosphere === debug) delete window.__roomAtmosphere;
    },
  };

  // ?debug exposes a before/after switch for screenshots.
  const debug = { get enabled() { return api.enabled; }, toggle: () => api.toggle() };
  try {
    if (typeof window !== 'undefined' && new URLSearchParams(location.search).has('debug')) window.__roomAtmosphere = debug;
  } catch { /* ignore */ }
  return api;
}
