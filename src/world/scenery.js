/* =====================================================================
   KULISSE (AAA Welle 3, 2.5 + 2.6)
   Wahrzeichen: je Gebiet eine Silhouette am Horizont, genau in Richtung
   des Wächters (Ziel des Gebiets) – das Kind sieht, wohin die Reise
   geht. Hängt wie der Himmel an der Kamera (keine Parallaxe = weit weg),
   Farbe = Dunst, leicht abgedunkelt (Luftperspektive).
   Leben: Vogelzüge über den Himmel, Schmetterlinge am Pfad (Tag-Biome),
   Irrlicht-Biome bleiben ohne. Nur ab MITTEL (extras).
   ===================================================================== */
import * as THREE from 'three';
import { scene } from '../engine/renderer.js';
import { camPos } from '../engine/camera.js';
import { QUALITY, qTier } from '../engine/quality.js';
import { glowSprite } from '../engine/textures.js';

let mark = null, markDir = new THREE.Vector3(0, 0, -1), lights = [];
const silMat = new THREE.MeshBasicMaterial({ color: 0x6a7a88, fog: false });
const DIST = 128;

function box(w, h, d, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), silMat); m.position.set(x, y, z); return m; }
function cyl(r0, r1, h, x, y, z, seg = 8) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), silMat); m.position.set(x, y, z); return m; }
function cone(r, h, x, y, z, seg = 8) { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), silMat); m.position.set(x, y, z); return m; }
function ball(r, x, y, z) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), silMat); m.position.set(x, y, z); return m; }
function glow(c, s, x, y, z) { const g = glowSprite(c, s); g.position.set(x, y, z); g.material.fog = false; lights.push(g); return g; }

/* Silhouetten in Bildebene breit (Kamera sieht frontal drauf) */
const BUILD = [
  /* 1 Wächterlichtung: der Uralte Baum */
  g => { g.add(cyl(2.2, 3.6, 16, 0, 8, 0)); g.add(cyl(1.0, 1.6, 9, -3.5, 15, 0)); g.add(cyl(1.0, 1.6, 9, 3.5, 15, 0));
    [[0, 22, 9], [-7, 19, 6.5], [7, 19, 6.5], [-3.5, 25, 6], [3.5, 25, 6]].forEach(([x, y, r]) => g.add(ball(r, x, y, 0))); },
  /* 2 Birkenhain: verfallener Steinbogen */
  g => { g.add(box(3.4, 15, 3, -6, 7.5, 0)); g.add(box(3.4, 11, 3, 6, 5.5, 0));
    const arc = new THREE.Mesh(new THREE.TorusGeometry(6, 1.6, 6, 14, Math.PI * .78), silMat); arc.position.set(0, 13, 0); arc.rotation.z = .12; g.add(arc);
    g.add(box(2.2, 2.2, 2, 9.5, 1.1, 0)); g.add(box(1.6, 1.4, 1.5, -10, .7, 0)); },
  /* 3 Herbstwald: Turmruine auf dem Hügel */
  g => { g.add(ball(14, 0, -8, 0)); g.add(cyl(3, 3.4, 16, 0, 12, 0)); g.add(box(1.6, 3, 1.6, -2.2, 21, 0)); g.add(box(1.6, 2, 1.6, 1.4, 20.5, 0));
    g.add(glow(0xffc070, 3, 0, 15, 2)); },
  /* 4 Nebelmoor: Laternen auf Pfählen im Dunst */
  g => { [[-9, 7], [-3, 10], [3, 8], [9, 11]].forEach(([x, h]) => { g.add(cyl(.35, .45, h, x, h / 2, 0, 5)); g.add(box(1.4, 1.6, 1.4, x, h + .8, 0)); g.add(glow(0xb8ffd0, 4.5, x, h + .8, 1)); });
    g.add(ball(10, -16, -6, -2)); g.add(ball(9, 15, -6, -2)); },
  /* 5 Schratwald: Kristallspitze */
  g => { g.add(cone(4, 26, 0, 13, 0, 5)); g.add(cone(2.4, 14, -4.5, 7, 0, 5)); g.add(cone(2, 11, 4.2, 5.5, 0, 5)); g.add(ball(9, 0, -5, 0));
    g.add(glow(0x9fe6ff, 9, 0, 22, 2)); },
  /* 6 Schattenreich: die Burg des Königs */
  g => { g.add(box(26, 9, 4, 0, 4.5, 0)); g.add(box(8, 18, 5, 0, 9, 0)); g.add(cone(4.6, 9, 0, 22.5, 0, 4));
    [-13, -6.5, 6.5, 13].forEach((x, i) => { const h = i % 3 === 0 ? 14 : 11; g.add(box(3.4, h, 3.4, x, h / 2, 0)); g.add(cone(2.6, 5, x, h + 2.5, 0, 4)); });
    g.add(glow(0xc9a0ff, 5, 0, 13, 3)); g.add(glow(0xffd06a, 2.4, -6.5, 8, 2)); g.add(glow(0xffd06a, 2.4, 6.5, 8, 2)); }
];

export function setLandmark(floor, dir) {
  if (mark) { scene.remove(mark); mark.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isSprite) o.material.dispose(); }); }
  lights = [];
  mark = new THREE.Group();
  BUILD[(floor - 1) % BUILD.length](mark);
  mark.scale.setScalar(1.15);
  markDir.copy(dir).setY(0).normalize();
  scene.add(mark);
}

/* ---------- Vögel & Schmetterlinge ---------- */
let birds = null, birdT = 4, flies = [];
function wingGeo(span, depth) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, span, 0, -depth * .3, 0, 0, -depth, 0, 0, 0, -span, 0, -depth * .3, 0, 0, -depth], 3));
  return g;
}
function buildBirds() {
  birds = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x2a2a34, side: THREE.DoubleSide, fog: false });
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Group();
    const l = new THREE.Mesh(wingGeo(.9, .5), mat);
    b.add(l); b.userData.w = l;
    const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
    b.position.set(side * row * 1.4, -row * .3, row * 1.6);
    b.userData.ph = i * .7;
    birds.add(b);
  }
  birds.visible = false;
  scene.add(birds);
}
const FLY_COLS = [0xffd34a, 0xff8fc8, 0x8fd0ff, 0xffffff, 0xffa64a];
function buildFlies() {
  for (let i = 0; i < 7; i++) {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: FLY_COLS[i % FLY_COLS.length], side: THREE.DoubleSide });
    const wg = new THREE.CircleGeometry(.12, 6); wg.translate(.11, 0, 0);
    const l = new THREE.Mesh(wg, mat), r = new THREE.Mesh(wg, mat);
    r.rotation.y = Math.PI;
    g.add(l, r); g.userData = { l, r, ph: Math.random() * 10, ox: (Math.random() - .5) * 14, oz: -4 - Math.random() * 12, oy: .6 + Math.random() * 1.4 };
    scene.add(g); flies.push(g);
  }
}
let flyOn = false;
export function setButterflies(on) { flyOn = on; }

const _p = new THREE.Vector3(), _fwd = new THREE.Vector3();
export function updateScenery(dt, time, camera, fogColor) {
  const extras = QUALITY[qTier].extras;
  if (mark) {
    mark.position.copy(camPos).addScaledVector(markDir, DIST); mark.position.y = -2;
    mark.lookAt(camPos.x, -2, camPos.z);
    /* Dunst-Silhouette: etwas dunkler und kühler als der Nebel */
    silMat.color.copy(fogColor).multiplyScalar(.6);
    silMat.color.b = Math.min(1, silMat.color.b * 1.08);
  }
  if (!birds) { buildBirds(); buildFlies(); }
  /* Vogelzug alle ~20–35 s quer über den Himmel */
  birdT -= dt;
  if (birdT < 0 && extras && !birds.visible) {
    birdT = 20 + Math.random() * 15;
    camera.getWorldDirection(_fwd); _fwd.y = 0; _fwd.normalize();
    const side = new THREE.Vector3(-_fwd.z, 0, _fwd.x), s = Math.random() < .5 ? 1 : -1;
    birds.userData = { t: 0, from: camPos.clone().addScaledVector(_fwd, 55).addScaledVector(side, -70 * s).setY(30 + Math.random() * 10), v: side.clone().multiplyScalar(9 * s) };
    birds.position.copy(birds.userData.from);
    birds.lookAt(_p.copy(birds.position).add(birds.userData.v));
    birds.visible = true;
  }
  if (birds.visible) {
    const u = birds.userData; u.t += dt;
    birds.position.addScaledVector(u.v, dt);
    birds.children.forEach(b => {
      /* Flügelschlag: Spitzen-Vertices auf und ab */
      const f = Math.sin(time * 9 + b.userData.ph) * .45, arr = b.userData.w.geometry.attributes.position.array;
      arr[4] = f; arr[13] = f; b.userData.w.geometry.attributes.position.needsUpdate = true;
    });
    if (u.t > 16) birds.visible = false;
  }
  /* Schmetterlinge tanzen vor der Kamera über dem Pfad */
  camera.getWorldDirection(_fwd); _fwd.y = 0; _fwd.normalize();
  const side = _p.set(-_fwd.z, 0, _fwd.x).clone();
  flies.forEach(g => {
    g.visible = flyOn && extras;
    if (!g.visible) return;
    const u = g.userData; u.ph += dt;
    const x = u.ox + Math.sin(u.ph * .5) * 2.2, z = u.oz + Math.cos(u.ph * .37) * 2;
    g.position.copy(camPos).addScaledVector(side, x).addScaledVector(_fwd, -z + 4);
    g.position.y = u.oy + Math.sin(u.ph * 1.7) * .35;
    g.rotation.y = Math.atan2(_fwd.x, _fwd.z) + Math.sin(u.ph * .8) * 1.2;
    const f = Math.sin(u.ph * 22) * 1.1;
    u.l.rotation.y = f * .5 - .2; u.r.rotation.y = Math.PI - f * .5 + .2;
  });
}
