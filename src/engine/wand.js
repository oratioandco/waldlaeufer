/* =====================================================================
   ZAUBERSTAB-HAND (AAA Welle 2, 4.1)
   Ich-Perspektive: Ärmel, Hand und Stab unten rechts im Bild. Der Stab
   glüht bei jeder richtigen Silbe auf, die Karte fliegt in die Spitze,
   beim fertigen Wort schwingt die Hand und der Zauber startet an der
   Spitze. Hängt an der Kamera (camera ist dafür Teil der Szene).
   Sichtbar nur im Abenteuer (Reise/Begegnung), nie im Lager/Minispiel.
   ===================================================================== */
import * as THREE from 'three';
import { scene, camera } from './renderer.js';
import { toonMat } from './materials.js';
import { glowSprite } from './textures.js';
import { spellFx } from '../meta/cosmetics.js';

let rig = null, arm = null, tip = null, tipGlow = null, tipCore = null;
let glowK = 0, castT = -1, shown = 0, want = false, t = 0;

export function buildWand() {
  if (rig) return;
  if (!camera.parent) scene.add(camera);
  rig = new THREE.Group();
  arm = new THREE.Group();
  rig.add(arm);
  /* Ärmel (Waldläufer-Umhang) */
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(.075, .11, .46, 10, 1, true), toonMat({ color: 0x2e5a3c, side: THREE.DoubleSide }));
  sleeve.rotation.x = Math.PI / 2; sleeve.position.set(0, 0, .2);
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(.078, .018, 6, 14), toonMat({ color: 0xc89b4a }));
  cuff.position.set(0, 0, -.03);
  /* Hand: Faust um den Stab */
  const skin = toonMat({ color: 0xe9b991 });
  const hand = new THREE.Mesh(new THREE.SphereGeometry(.07, 12, 10), skin);
  hand.scale.set(.95, .85, 1.25); hand.position.set(0, .005, -.09);
  const thumb = new THREE.Mesh(new THREE.SphereGeometry(.028, 8, 6), skin);
  thumb.scale.set(1, .8, 1.6); thumb.position.set(-.05, .035, -.12);
  /* Stab: dunkles Holz, Goldring, Kristallspitze */
  const wand = new THREE.Group();
  wand.position.set(0, .02, -.12); wand.rotation.x = -Math.PI / 2 + .35;
  const wood = new THREE.Mesh(new THREE.CylinderGeometry(.007, .016, .46, 8), toonMat({ color: 0x5b3a1f }));
  wood.position.y = .2;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(.019, .019, .03, 10), toonMat({ color: 0xd8b04a }));
  band.position.y = .02;
  tip = new THREE.Object3D(); tip.position.y = .44;
  tipCore = new THREE.Mesh(new THREE.OctahedronGeometry(.022), new THREE.MeshBasicMaterial({ color: 0xfff6d0 }));
  tipCore.position.y = .44;
  tipGlow = glowSprite(spellFx().glow, .22);
  tipGlow.position.y = .44;
  wand.add(wood, band, tip, tipCore, tipGlow);
  arm.add(sleeve, cuff, hand, thumb, wand);
  /* Karten (depthTest aus, transparent) zeichnen IMMER über dem Stab –
     die Lesefläche wird nie verdeckt */
  rig.traverse(o => { if (o.isMesh || o.isSprite) o.frustumCulled = false; });
  rig.scale.setScalar(.58);
  camera.add(rig);
  layout();
  addEventListener('resize', layout);
  rig.visible = false;
}
function layout() {
  if (!rig) return;
  const portrait = innerHeight > innerWidth;
  /* rechts unten, aus FOV/Aspect: im Hochformat näher zur Mitte */
  const z = -.62, hh = Math.tan(camera.fov * Math.PI / 360) * -z, hw = hh * camera.aspect;
  rig.position.set(hw * (portrait ? .7 : .8), -hh * (portrait ? .86 : .8), z);
  rig.rotation.set(.12, .32, .18);
  rig.scale.setScalar(portrait ? .46 : .58);
}

export function setWandVisible(v) { want = v; }
/* Richtige Silbe → Spitze flammt auf */
export function wandGlow() { glowK = 1; if (tipGlow) tipGlow.material.color.set(spellFx().glow); }
/* Fertiges Wort → Schwung nach vorn */
export function wandCast() { castT = 0; glowK = 1.4; }
export function wandTipWorld(out = new THREE.Vector3()) {
  if (!tip || !rig.visible) return null;
  camera.updateMatrixWorld();
  return tip.getWorldPosition(out);
}

export function updateWand(dt, walking) {
  if (!rig) return;
  t += dt;
  shown += ((want ? 1 : 0) - shown) * Math.min(1, dt * 6);
  rig.visible = shown > .02;
  if (!rig.visible) return;
  /* Einblenden: von unten ins Bild */
  const bob = walking ? Math.sin(t * 7) * .012 : Math.sin(t * 1.6) * .006;
  arm.position.set(walking ? Math.cos(t * 3.5) * .008 : 0, (1 - shown) * -.35 + bob, 0);
  /* Schwung: ausholen (0–.12 s), zustoßen (–.3 s), zurück (–.6 s) */
  let rx = 0;
  if (castT >= 0) {
    castT += dt;
    const c = castT;
    rx = c < .12 ? c / .12 * .35 : c < .3 ? .35 - (c - .12) / .18 * 1.0 : c < .6 ? -.65 + (c - .3) / .3 * .65 : 0;
    if (c >= .6) castT = -1;
  }
  arm.rotation.x = rx;
  glowK = Math.max(0, glowK - dt * 2.2);
  const pulse = .22 + Math.sin(t * 3) * .03 + glowK * .5;
  tipGlow.scale.setScalar(pulse);
  tipCore.rotation.y += dt * 2;
  tipCore.scale.setScalar(1 + glowK * .8);
}
