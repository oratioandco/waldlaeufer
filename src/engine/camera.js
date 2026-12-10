/* ---------- Kamera-Rig (Schwebe-Reise + Maus-Parallaxe + Shake) ---------- */
import * as THREE from 'three';
import { camera, sun, sunTarget } from './renderer.js';
import { currentSunHeight } from '../world/atmosphere.js';

export const rigPos = new THREE.Vector3(), rigFocus = new THREE.Vector3();
export const camPos = new THREE.Vector3(), camFocus = new THREE.Vector3();
export let mouseX = 0, mouseY = 0;
let shakeT = 0, punch = 0, baseFov = 0;
/* Treffer-Kick: kurzer FOV-Ruck nach innen (Gewicht beim Einschlag) */
export function camPunch(amt = 1) { punch = Math.max(punch, amt); }

export function initCameraInput() {
  addEventListener('pointermove', e => {
    mouseX = e.clientX / innerWidth - .5; mouseY = e.clientY / innerHeight - .5;
  });
}
/* Hochformat-Regel (AAA 6.3): Blick leicht gesenkt, damit der Gegner im
   oberen Drittel sitzt und die Karten im unteren. Nur im Abenteuer. */
let dropWant = 0, drop = 0;
export function setPortraitFrame(on) { dropWant = on && innerHeight > innerWidth ? 1 : 0; }
/* Befreiungs-Fahrt (AAA 3.3): Kamera schiebt sich sanft ans Tier heran und
   wieder zurück – als Versatz, rigPos/Stationslogik bleiben unberührt. */
const dollyTo = new THREE.Vector3(); let dollyT = -1, dollyDur = 0, dollyAmt = 0;
export function camDolly(target, amt = .3, dur = 3.2) { dollyTo.copy(target); dollyT = 0; dollyDur = dur; dollyAmt = amt; }
export function screenShake(amt = 1) { shakeT = Math.max(shakeT, .28 * amt); }

export function updateCamera(dt) {
  let sx = 0, sy = 0;
  if (shakeT > 0) { shakeT -= dt; sx = (Math.random() - .5) * shakeT * 2.4; sy = (Math.random() - .5) * shakeT * 2.4; }
  camPos.set(rigPos.x + mouseX * 1.4 + sx, rigPos.y - mouseY * 1 + sy, rigPos.z);
  if (dollyT >= 0) {
    dollyT += dt;
    const e = Math.min(1, dollyT / .8, Math.max(0, (dollyDur - dollyT) / .8));
    const k = e * e * (3 - 2 * e) * dollyAmt;
    camPos.lerp(dollyTo, k);
    if (dollyT >= dollyDur) dollyT = -1;
  }
  camFocus.lerp(rigFocus, .12);
  if (!baseFov) baseFov = camera.fov;
  if (punch > 0 || camera.fov !== baseFov) {
    punch = Math.max(0, punch - dt * 5);
    camera.fov = baseFov - punch * punch * 3.2; camera.updateProjectionMatrix();
  }
  camera.position.copy(camPos);
  drop += (dropWant - drop) * Math.min(1, dt * 3);
  if (drop > .001) camera.lookAt(camFocus.x, camFocus.y - drop * .2 * camPos.distanceTo(camFocus), camFocus.z);
  else camera.lookAt(camFocus);

  if (sun) {
    /* Sonnenhöhe folgt der Tageszeit: tief = lange Golden-Hour-Schatten */
    sun.position.set(camPos.x + 24, currentSunHeight(), camPos.z + 14);
    sunTarget.position.set(camPos.x, 0, camPos.z - 8);
  }
}
