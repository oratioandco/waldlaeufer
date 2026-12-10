/* =====================================================================
   WORTKARTEN (3D-Silbenkarten)
   depthTest:false + renderOrder:10 → Karten werden NIE verdeckt.
   Erhöhter Buchstabenabstand (Hair-Spaces) = Crowding-Reduktion.
   ===================================================================== */
import * as THREE from 'three';
import { scene } from '../engine/renderer.js';
import { camPos } from '../engine/camera.js';
import { cardFrame } from '../meta/cosmetics.js';
import { disposeTree } from '../engine/textures.js';

export let cards = [];

/* Knuddel-Look: doppelte Auflösung (Retina-scharf), runde Ecken,
   warmer Holzrand mit Creme-Highlight, weicher Schatten.
   Verdana + Hair-Spaces bleiben (Therapie: Crowding-Reduktion). */
function cardTexture(text) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 384;
  const ctx = cv.getContext('2d');
  const rr = (x0, y0, x1, y1, r) => {
    ctx.beginPath();
    ctx.moveTo(x0 + r, y0);
    ctx.arcTo(x1, y0, x1, y1, r); ctx.arcTo(x1, y1, x0, y1, r);
    ctx.arcTo(x0, y1, x0, y0, r); ctx.arcTo(x0, y0, x1, y0, r);
    ctx.closePath();
  };
  /* Holztafel (AAA Welle 2): geschnitzter Rahmen mit Maserung und
     Rune-Nieten, die LESEFLÄCHE bleibt hell und kontrastreich
     (Therapie-Invariante 1). Rahmenfarbe vom Tauschplatz. */
  ctx.save();
  ctx.shadowColor = 'rgba(30,18,6,.5)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 9;
  rr(18, 16, 494, 360, 60); ctx.fillStyle = cardFrame(); ctx.fill();
  ctx.restore();
  rr(18, 16, 494, 360, 60); ctx.save(); ctx.clip();
  const wood = ctx.createLinearGradient(0, 16, 0, 360);
  wood.addColorStop(0, 'rgba(255,230,190,.28)'); wood.addColorStop(.5, 'rgba(0,0,0,0)'); wood.addColorStop(1, 'rgba(40,20,5,.35)');
  ctx.fillStyle = wood; ctx.fillRect(0, 0, 512, 384);
  /* Maserung: feine, leicht gewellte dunkle Linien */
  ctx.strokeStyle = 'rgba(50,25,8,.22)'; ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    const y0 = 22 + i * 22 + (i % 3) * 3;
    ctx.beginPath(); ctx.moveTo(10, y0);
    for (let x = 10; x <= 504; x += 24) ctx.lineTo(x, y0 + Math.sin(x * .021 + i * 1.7) * 4);
    ctx.stroke();
  }
  ctx.restore();
  /* Kante: helle Oberkante, dunkle Unterkante = geschnitzte Tiefe */
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,235,200,.45)'; rr(20, 18, 492, 358, 58); ctx.stroke();
  /* Lesefläche: eingelassene helle Tafel */
  ctx.save();
  ctx.shadowColor = 'rgba(30,15,0,.55)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = -3;
  const grd = ctx.createLinearGradient(0, 46, 0, 330);
  grd.addColorStop(0, '#fffdf4'); grd.addColorStop(.75, '#fbf3df'); grd.addColorStop(1, '#f2e5c4');
  rr(46, 44, 466, 332, 40); ctx.fillStyle = grd; ctx.fill();
  ctx.restore();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(70,40,12,.55)'; rr(46, 44, 466, 332, 40); ctx.stroke();
  /* Rune-Nieten in den Ecken (Gold) */
  [[34, 32], [478, 32], [34, 344], [478, 344]].forEach(([x, y]) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#e8c35a'; ctx.fillRect(-6, -6, 12, 12);
    ctx.fillStyle = 'rgba(120,70,10,.7)'; ctx.fillRect(-2, -2, 4, 4);
    ctx.restore();
  });
  /* Silbe: Verdana, dunkelbraun, erhöhter Buchstabenabstand */
  ctx.fillStyle = '#3a2410';
  let size = text.length <= 3 ? 168 : (text.length <= 5 ? 126 : (text.length <= 7 ? 94 : 74));
  ctx.font = `bold ${size}px Verdana,sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text.split('').join('\u200a\u200a') /* Hair-Spaces */, 256, 192);
  const tx = new THREE.CanvasTexture(cv);
  tx.anisotropy = 4;
  return tx;
}
/* Rückseite der Holztafel: dunkler, leicht versetzt → sichtbare Dicke */
let slabTex = null;
function slabTexture() {
  if (slabTex) return slabTex;
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 192;
  const c = cv.getContext('2d');
  c.beginPath(); c.roundRect ? c.roundRect(9, 8, 238, 172, 30) : c.rect(9, 8, 238, 172);
  c.fillStyle = '#3b2412'; c.fill();
  slabTex = new THREE.CanvasTexture(cv); return slabTex;
}
function addSlab(m) {
  const b = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.42),
    new THREE.MeshBasicMaterial({ map: slabTexture(), transparent: true, depthTest: false }));
  b.position.set(.03, -.05, -.04); b.renderOrder = 9;
  b.raycast = () => {}; /* Tippen trifft immer die Vorderseite */
  b.userData.shared = true;
  m.add(b);
}
export function makeCard(text, correctIndex) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.42),
    new THREE.MeshBasicMaterial({ map: cardTexture(text), transparent: true, side: THREE.DoubleSide, depthTest: false }));
  m.renderOrder = 10; /* Karten IMMER über der Welt – nie verdeckt */
  addSlab(m);
  m.userData = { syl: text, correctIndex, baseY: 0, phase: Math.random() * 6.28, dead: false };
  scene.add(m); cards.push(m); return m;
}
/* Freistehende Karte (z.B. Silben-Angeln): NICHT im globalen cards-Pool,
   der Aufrufer verwaltet Position, Animation und Entsorgung selbst. */
export function makeFloatingCard(text) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.42),
    new THREE.MeshBasicMaterial({ map: cardTexture(text), transparent: true, side: THREE.DoubleSide, depthTest: false }));
  m.renderOrder = 10;
  m.userData = { syl: text };
  return m;
}
export function clearCards() { cards.forEach(r => { scene.remove(r); disposeTree(r); }); cards = []; }
export function removeCard(r) { scene.remove(r); disposeTree(r); }

/* Übrige Karten (Distraktoren) sanft ausblenden statt instant zu
   entfernen – schlagartiges Verschwinden wirkt wie ein Glitch */
export function dismissCards(addAnim) {
  cards.forEach(r => {
    if (r.userData.dead) return;
    r.userData.dead = true;
    let t = 0;
    const sy = r.position.y;
    addAnim({ update(dt) {
      t += dt * 2.2;
      r.scale.setScalar(Math.max(.001, 1 - t));
      r.position.y = sy - t * .8;
      if (t >= 1) { scene.remove(r); disposeTree(r); return true; }
      return false;
    } });
  });
  cards = [];
}

export function updateCards(dt) {
  cards.forEach(r => {
    if (r.userData.dead) return;
    r.userData.phase += dt * 1.7;
    r.position.y = r.userData.baseY + Math.sin(r.userData.phase) * .08;
    r.lookAt(camPos.x, r.position.y + .6, camPos.z);
  });
}
