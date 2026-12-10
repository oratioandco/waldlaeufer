/* ---------- GLTF-Modelle laden (lokal aus public/assets/models/) ----------
   Lade-Fehler → Blob-Fallback bleibt aktiv. Nur 1 Gegner gleichzeitig →
   Modell-Instanzen werden wiederverwendet (kein SkeletonUtils-Clone).
   Quaternius-Tiere (animals/) haben benannte Clips (Idle, Gallop, …)
   und Farb-Materialien → werden auf den Welt-Toon-Look umgezogen. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ENEMY_ANIMALS, BOSSES } from './data.js';
import { CURSED_KEYS } from './cursed.js';
import { toonMat } from '../engine/materials.js';

export const MODELS = {};
const pending = {};

/* Toon-Materialien pro Farbe cachen (weniger Shader-Programme) */
const toonCache = {};
function toonFor(srcMat, vc = false) {
  const c = (srcMat && srcMat.color) ? srcMat.color.getHex() : 0xaaaaaa;
  const key = c + (vc ? 'v' : '');
  if (!toonCache[key]) {
    toonCache[key] = toonMat({ color: c });
    toonCache[key].side = THREE.DoubleSide;
    toonCache[key].vertexColors = vc; /* Morph-Tiere (Bär, Adler, Papagei …) färben per Vertex */
  }
  return toonCache[key];
}

export function prepModel(root, opts = {}) {
  root.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true;
      /* Morph-Modelle (3 Dreams of Black) kommen ohne Normalen → Licht wäre NaN */
      if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
      if (opts.recolor && o.geometry.attributes.color) recolorVertices(o.geometry.attributes.color, opts.recolor);
      o.frustumCulled = false; /* skinned: Bind-Pose-Bounds ≠ Anim-Pose */
      if (opts.toon && o.material) {
        const vc = !!o.geometry.attributes.color;
        o.material = Array.isArray(o.material)
          ? o.material.map(m => toonFor(m, vc)) : toonFor(o.material, vc);
      } else if (o.material) o.material.side = THREE.DoubleSide;
    }
  });
}

/* Vertex-Farben umfärben: dunkles Fell → warmes Braun (Bärin, Steinadler),
   rote Augen → dunkel; helle Partien (Kopf, Schnabel) bleiben */
function recolorVertices(attr, hex) {
  const base = new THREE.Color(hex), c = new THREE.Color();
  for (let i = 0; i < attr.count; i++) {
    c.fromBufferAttribute(attr, i);
    const l = c.r * .3 + c.g * .59 + c.b * .11;
    if (c.r > .4 && c.g < .2 && c.b < .2) c.setRGB(.06, .04, .03);
    else if (l < .35) c.copy(base).multiplyScalar(.75 + l * 1.4);
    attr.setXYZ(i, c.r, c.g, c.b);
  }
  attr.needsUpdate = true;
}

/* Weltbox der Grundpose: Box3.setFromObject zählt bei Morph-Modellen alle
   Morph-Ziele mit (viel zu groß) → nur die Basis-Vertices auswerten */
export function basePoseBox(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3(), v = new THREE.Vector3();
  root.traverse(o => {
    if (!o.isMesh) return;
    const pa = o.geometry.attributes.position;
    const step = Math.max(1, Math.floor(pa.count / 600));
    for (let i = 0; i < pa.count; i += step) box.expandByPoint(v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld));
  });
  return box;
}
/* Modell mit den Füßen auf y=0 stellen (bzw. in Flughöhe) – relativ zum Elternteil */
export function groundModel(ms, fly = 0) {
  const p = ms.parent; let py = 0;
  if (p) { p.updateMatrixWorld(true); py = new THREE.Vector3().setFromMatrixPosition(p.matrixWorld).y; }
  const bb = basePoseBox(ms);
  ms.position.y += fly - (bb.min.y - py);
}

/* Clip nach Name wählen ('Idle', 'Gallop', …) – Fallback erster Clip.
   Die alten three.js-Beispieltiere haben nur einen unbenannten Clip. */
export function pickClip(clips, ...names) {
  for (const n of names) {
    const c = clips.find(c => c.name && c.name.toLowerCase() === n.toLowerCase());
    if (c) return c;
  }
  return clips[0] || null;
}

export function loadModelOnce(key, url, opts = {}) {
  if (MODELS[key]) return Promise.resolve(MODELS[key]);
  if (pending[key]) return pending[key];
  pending[key] = new Promise(res => {
    try {
      new GLTFLoader().load(url, g => {
        prepModel(g.scene, opts);
        MODELS[key] = { scene: g.scene, clips: g.animations || [] };
        delete pending[key];
        res(MODELS[key]);
      }, undefined, () => { delete pending[key]; res(null); });
    } catch (e) { delete pending[key]; res(null); }
  });
  return pending[key];
}

export function loadModels() {
  /* nur Gegner-Tiere vorladen; Lager/Begleiter laden ihr Modell bei Bedarf */
  ENEMY_ANIMALS.forEach(a => loadModelOnce(a.key, a.url, { toon: a.toon }));
  /* Prototyp A: verwunschene Wächter brauchen ihr Modell schon beim Spawn */
  BOSSES.forEach(b => { if (b.model && CURSED_KEYS[b.model.key]) loadModelOnce(b.model.key, b.model.url, { toon: true, recolor: b.model.recolor }); });
}
