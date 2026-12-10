/* =====================================================================
   DER SCHWARZE KÖNIG – prozedurale Figur (Intro-Film + Endgegner Gebiet 6)
   Hohe Kapuzenrobe (Lathe) im Fluch-Material, leere Kapuze mit Glutaugen,
   Dornenkrone, Stab mit violettem Licht. Darunter steckt der GUTE KÖNIG:
   die Robe ist königsblau (zeigt sich, wenn uCurse fällt), freeKing()
   färbt Krone/Stab golden und zeigt ein freundliches Gesicht mit Bart.
   ===================================================================== */
import * as THREE from 'three';
import { glowSprite } from '../engine/textures.js';
import { makeCurseUniforms, shadowMaterial, makeWisps } from './cursed.js';

export const KING_HEIGHT = 4.5;

export function buildKing() {
  const g = new THREE.Group();
  const U = makeCurseUniforms(.55, 0, 4.4);
  const mat = shadowMaterial(U, 0x2f4fb0); /* königsblau unter dem Schatten */
  const prof = [[1.7, 0], [1.45, .35], [1.1, 1.3], [.85, 2.3], [.68, 3.0], [.78, 3.35], [.74, 3.75], [.52, 4.15], [.22, 4.42], [0, 4.5]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const robe = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), mat);
  robe.castShadow = true;
  g.add(robe);
  /* Kapuzen-Öffnung: tiefschwarz, wird beim Befreien zum Gesicht */
  const faceMat = new THREE.MeshBasicMaterial({ color: 0x050208 });
  const hole = new THREE.Mesh(new THREE.CircleGeometry(.48, 20), faceMat);
  hole.position.set(0, 3.72, .62); hole.rotation.x = -.15; hole.scale.y = 1.25;
  g.add(hole);
  const eyes = [-1, 1].map(s => {
    const e = glowSprite(0xff4d7a, .3); e.position.set(s * .17, 3.78, .72); e.material.depthTest = true; g.add(e); return e;
  });
  /* Gesicht des guten Königs (versteckt bis zur Befreiung) */
  const face = new THREE.Group(); face.visible = false;
  const dotMat = new THREE.MeshBasicMaterial({ color: 0x2a1a10 });
  [-1, 1].forEach(s => { const d = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), dotMat); d.position.set(s * .15, 3.86, .78); face.add(d); });
  const white = new THREE.MeshBasicMaterial({ color: 0xf4f1ea });
  /* Bart: runde Wolke unter dem Gesicht + Schnurrbart */
  const beard = new THREE.Mesh(new THREE.SphereGeometry(.3, 14, 10), white);
  beard.scale.set(1, 1.25, .45); beard.position.set(0, 3.42, .74); face.add(beard);
  [-1, 1].forEach(s => { const m = new THREE.Mesh(new THREE.SphereGeometry(.11, 10, 8), white); m.scale.set(1.3, .55, .5); m.position.set(s * .1, 3.68, .82); face.add(m); });
  const nose = new THREE.Mesh(new THREE.SphereGeometry(.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0xd9967a }));
  nose.position.set(0, 3.76, .84); face.add(nose);
  g.add(face);
  /* Dornenkrone */
  const crownMat = new THREE.MeshToonMaterial({ color: 0x140b1c, emissive: 0x5a1f8a, emissiveIntensity: .7 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const h = i % 2 ? .45 : .7;
    const c = new THREE.Mesh(new THREE.ConeGeometry(.07, h, 5), crownMat);
    c.position.set(Math.cos(a) * .46, 4.32 + h / 2, Math.sin(a) * .46);
    c.rotation.set(Math.sin(a) * .35, 0, -Math.cos(a) * .35);
    g.add(c);
  }
  /* Saum + Gürtel: dunkel im Fluch, golden beim guten König */
  const hem = new THREE.Mesh(new THREE.TorusGeometry(1.6, .07, 6, 40), crownMat);
  hem.rotation.x = Math.PI / 2; hem.position.y = .12; g.add(hem);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(.9, .06, 6, 32), crownMat);
  belt.rotation.x = Math.PI / 2; belt.position.y = 2.1; g.add(belt);
  /* Stab mit Licht */
  const staff = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .07, 4.8, 6), crownMat);
  pole.position.y = 2.4; staff.add(pole);
  const orb = glowSprite(0xa66bff, 1.4); orb.position.y = 4.9; staff.add(orb);
  staff.position.set(1.15, 0, .35);
  g.add(staff);
  const wisps = makeWisps(g, 1.3, 3.8, 26);
  g.userData = { U, eyes, staff, orb, wisps, crownMat, faceMat, face };
  return g;
}

/* k 0..1: Übergang Schatten-König → guter König (Krone/Stab golden, Gesicht) */
const GOLD = new THREE.Color(0xffc94a), GOLD_E = new THREE.Color(0xb8860b);
const DARK = new THREE.Color(0x140b1c), DARK_E = new THREE.Color(0x5a1f8a);
const SKIN = new THREE.Color(0xd9a27e), VOID = new THREE.Color(0x050208);
const ORB_GOLD = new THREE.Color(0xfff0b0), ORB_DARK = new THREE.Color(0xa66bff);
export function setKingFreed(king, k) {
  const d = king.userData;
  d.crownMat.color.copy(DARK).lerp(GOLD, k);
  d.crownMat.emissive.copy(DARK_E).lerp(GOLD_E, k);
  d.faceMat.color.copy(VOID).lerp(SKIN, k);
  d.orb.material.color.copy(ORB_DARK).lerp(ORB_GOLD, k);
  d.eyes.forEach(e => { e.material.opacity = 1 - k; });
  d.face.visible = k > .5;
}

export function disposeKing(king) {
  king.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material && o.material.dispose) o.material.dispose();
  });
  if (king.parent) king.parent.remove(king);
}
