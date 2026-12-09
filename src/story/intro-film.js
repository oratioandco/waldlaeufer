/* =====================================================================
   INTRO-FILM (~35 s, einmal pro Profil)
   Statt eines stehenden Schatten-Blobs mit Emoji-Krone ein kurzer Film:
     1 FRIEDEN  – Kameraflug, Tiere grasen auf dem Pfad (Morgen)
     2 KÖNIG    – Licht kippt, der Schwarze König steigt aus dem Schatten
     3 FLUCH    – er hebt den Stab, eine Fluchwelle läuft über den Boden,
                  die Tiere werden nacheinander zu Schatten und fliehen
                  (das Kind SIEHT, was „verzaubert" heißt)
     4 HOFFNUNG – der König zerfällt zu Rauch, das Licht kehrt zurück
     5 PFAD     – Kamera senkt sich auf den Spielerblick, Übergang ins Spiel
   Vorgelesen (Audio-First), Untertitel nur wenn „Text zeigen" aktiv.
   Letterbox, HUD aus, jederzeit überspringbar.
   ===================================================================== */
import * as THREE from 'three';
import { scene } from '../engine/renderer.js';
import { rigPos, rigFocus, camPos, camFocus, screenShake } from '../engine/camera.js';
import { addAnim, easeInOut, easeOut } from '../engine/anims.js';
import { glowSprite } from '../engine/textures.js';
import { burst } from '../engine/effects.js';
import { MODELS, loadModelOnce, pickClip } from '../creatures/models.js';
import { ENEMY_ANIMALS } from '../creatures/data.js';
import { applyCurse, removeCurse, makeWisps, makeCurseUniforms, shadowMaterial } from '../creatures/cursed.js';
import { setBattleRage, setAtmosphere } from '../world/atmosphere.js';
import { hillH } from '../world/terrain.js';
import { sayStory, stopSpeech } from '../audio/tts.js';
import { sndGrowl, sndBoom, sndBird, tone } from '../audio/sfx.js';
import { INTRO } from './content.js';

const PLAYER_POS = new THREE.Vector3(0, 3.7, 14), PLAYER_FOCUS = new THREE.Vector3(0, 2.2, 0);
const KING_POS = new THREE.Vector3(0, 0, -7);
/* Tiere auf/neben dem Pfad: [key, x, z, yaw] – Front +z */
const HERD = [['horse', -3.2, 1.5, .9], ['deer', 3.4, -.5, -1.1], ['fox', .6, 4.2, 2.6]];

let cancelled = false, wakers = [];
const sleep = ms => new Promise(r => { const t = setTimeout(r, ms); wakers.push(() => { clearTimeout(t); r(); }); });

function say(step) {
  return new Promise(res => {
    let done = false;
    const fin = () => { if (!done) { done = true; res(); } };
    wakers.push(fin);
    caption(step.text);
    sayStory(step.voice, step.text, true, false, fin);
    setTimeout(fin, Math.max(3200, step.text.length * 95) + 2500); /* Sicherheitsnetz */
  });
}
let textOn = false;
function caption(t) {
  const c = document.getElementById('filmCaption');
  if (!c) return;
  c.textContent = t; c.classList.toggle('on', textOn && !!t);
}

/* Kamera-Fahrt: rigPos/rigFocus (camera.js glättet + Parallaxe) */
function camTo(pos, focus, dur) {
  const p0 = rigPos.clone(), f0 = rigFocus.clone();
  return new Promise(res => {
    let t = 0;
    wakers.push(res);
    addAnim({ update(dt) {
      if (cancelled) { res(); return true; }
      t += dt / dur;
      const k = easeInOut(Math.min(1, t));
      rigPos.lerpVectors(p0, pos, k); rigFocus.lerpVectors(f0, focus, k);
      if (t >= 1) { res(); return true; }
      return false;
    } });
  });
}

/* ---------- Der Schwarze König (prozedural, Fluch-Material) ----------
   Hohe Kapuzen-Robe (Lathe), leere Kapuze mit Glutaugen, Dornenkrone,
   Stab mit violettem Licht. Gleiches Schatten-Material wie die
   verfluchten Tiere → eine Bildsprache: Schatten = sein Fluch. */
function buildKing() {
  const g = new THREE.Group();
  const U = makeCurseUniforms(.55, 0, 4.4);
  const mat = shadowMaterial(U);
  const prof = [[1.7, 0], [1.45, .35], [1.1, 1.3], [.85, 2.3], [.68, 3.0], [.78, 3.35], [.74, 3.75], [.52, 4.15], [.22, 4.42], [0, 4.5]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const robe = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), mat);
  robe.castShadow = true;
  g.add(robe);
  /* Kapuzen-Öffnung: tiefschwarze Scheibe nach vorn */
  const hole = new THREE.Mesh(new THREE.CircleGeometry(.48, 20), new THREE.MeshBasicMaterial({ color: 0x050208 }));
  hole.position.set(0, 3.72, .62); hole.rotation.x = -.15; hole.scale.y = 1.25;
  g.add(hole);
  const eyes = [-1, 1].map(s => {
    const e = glowSprite(0xff4d7a, .3); e.position.set(s * .17, 3.78, .72); e.material.depthTest = true; g.add(e); return e;
  });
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
  /* Stab mit Licht */
  const staff = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .07, 4.8, 6), crownMat);
  pole.position.y = 2.4; staff.add(pole);
  const orb = glowSprite(0xa66bff, 1.4); orb.position.y = 4.9; staff.add(orb);
  staff.position.set(1.15, 0, .35);
  g.add(staff);
  const wisps = makeWisps(g, 1.3, 3.8, 26);
  g.userData = { U, eyes, staff, orb, wisps, crownMat };
  return g;
}

/* ---------- Tiere ---------- */
function placeHerd() {
  const herd = [];
  HERD.forEach(([key, x, z, yaw]) => {
    const def = ENEMY_ANIMALS.find(a => a.key === key);
    const m = def && MODELS[key];
    if (!m) return;
    const g = new THREE.Group();
    const ms = m.scene;
    ms.position.set(0, 0, 0); ms.rotation.set(0, 0, 0); ms.scale.setScalar(def.scale * 1.15);
    g.add(ms);
    g.position.set(x, hillH(x, z), z); g.rotation.y = yaw;
    scene.add(g);
    let mixer = null, idle = null;
    if (m.clips.length) {
      mixer = new THREE.AnimationMixer(ms);
      idle = mixer.clipAction(pickClip(m.clips, 'Eating', 'Idle', 'Idle_2'));
      idle.play();
    }
    herd.push({ key, def, g, ms, mixer, idle, clips: m.clips, U: null, flee: 0 });
  });
  return herd;
}
function curseAnimal(a) {
  a.U = applyCurse(a.ms);
  a.U.uCurse.value = -.1;
  a.cursing = 0;
  burst(a.g.position.clone().add(new THREE.Vector3(0, 1, 0)), 10, [0x8a5cff, 0x2a1640, 0xc79bff]);
  tone(220, .35, 'sawtooth', .06, 0, -90);
}
function startFlee(a) {
  if (!a.mixer) return;
  const run = pickClip(a.clips, 'Gallop', 'Walk');
  if (run) { a.idle && a.idle.fadeOut(.25); a.mixer.clipAction(run).reset().fadeIn(.25).play(); }
  a.flee = 1;
}

export async function playIntroFilm(onDone) {
  cancelled = false; wakers = [];
  try { textOn = localStorage.getItem('waldlaeufer.sceneText') === '1'; } catch (e) { textOn = false; }
  const hud = document.getElementById('hud');
  const film = document.getElementById('filmOv');
  hud && hud.classList.remove('on');
  film.classList.add('on');
  const skipBtn = document.getElementById('filmSkip');
  let finished = false;
  let herd = [], king = null, ring = null, kingT = 0;
  const finish = () => {
    if (finished) return; finished = true;
    cancelled = true; wakers.forEach(w => w()); wakers = [];
    stopSpeech();
    cleanup();
    film.classList.remove('on'); caption('');
    hud && hud.classList.add('on');
    rigPos.copy(PLAYER_POS); rigFocus.copy(PLAYER_FOCUS);
    setBattleRage(false); setAtmosphere(0, 1);
    onDone && onDone();
  };
  skipBtn.onclick = e => { e.stopPropagation(); finish(); };

  /* Modelle abwarten (max. 5 s) – die Kamera fliegt schon */
  rigPos.set(-9, 10, 26); rigFocus.set(0, 1.5, 0);
  camPos.copy(rigPos); camFocus.copy(rigFocus);
  await Promise.race([
    Promise.all(HERD.map(([k]) => { const d = ENEMY_ANIMALS.find(a => a.key === k); return d ? loadModelOnce(d.key, d.url, { toon: d.toon }) : null; })),
    sleep(5000)
  ]);
  if (cancelled) return;

  herd = placeHerd();
  king = buildKing();
  king.position.copy(KING_POS); king.position.y = -5;
  king.visible = false;
  scene.add(king);

  /* Dauer-Animation: Tiere, König, Fluchwelle */
  addAnim({ update(dt) {
    if (finished) return true;
    kingT += dt;
    herd.forEach(a => {
      a.mixer && a.mixer.update(dt);
      if (a.U) {
        a.U.uTime.value += dt;
        a.U.uCurse.value = Math.min(1.08, a.U.uCurse.value + dt * .9); /* Schatten kriecht hoch */
      }
      if (a.flee) {
        const dir = new THREE.Vector3(Math.sign(a.g.position.x || 1), 0, -1).normalize();
        a.g.rotation.y += (Math.atan2(dir.x, dir.z) - a.g.rotation.y) * Math.min(1, dt * 4);
        a.g.position.addScaledVector(dir, dt * 7 * Math.min(1, a.flee));
        a.flee += dt;
        if (a.flee > 2.6) a.g.scale.setScalar(Math.max(.001, 1 - (a.flee - 2.6) * 2));
      }
    });
    if (king && king.visible) {
      const U = king.userData.U;
      U.uTime.value += dt; U.uCurse.value = 1.08;
      king.userData.wisps.update(dt, 1);
      king.userData.orb.material.opacity = .7 + Math.sin(kingT * 5) * .25;
    }
    if (ring) {
      ring.userData.t += dt;
      const r = ring.userData.t * 9;
      ring.scale.setScalar(Math.max(.01, r));
      ring.material.opacity = Math.max(0, .85 - ring.userData.t * .28);
      herd.forEach(a => {
        if (!a.U && a.g.position.distanceTo(KING_POS) < r) curseAnimal(a);
        if (a.U && !a.flee && a.U.uCurse.value > .95) startFlee(a);
      });
    }
    return false;
  } });

  /* 1 FRIEDEN */
  sndBird(); setTimeout(sndBird, 1400);
  const peace = camTo(new THREE.Vector3(-4, 4.2, 15), new THREE.Vector3(0, 1.3, 1), 6.5);
  await say(INTRO[0]);
  await peace;
  if (cancelled) return;

  /* 2 KÖNIG: Licht kippt in Dämmerung, er steigt aus dem Boden */
  setAtmosphere(1, 1); setBattleRage(true);
  sndGrowl();
  king.visible = true;
  const rise = new Promise(res => {
    let t = 0; wakers.push(res);
    addAnim({ update(dt) {
      if (cancelled) { res(); return true; }
      t += dt / 2.2;
      king.position.y = -5 + easeOut(Math.min(1, t)) * 5;
      if (Math.random() < .3) burst(KING_POS.clone().add(new THREE.Vector3((Math.random() - .5) * 3, .2, (Math.random() - .5) * 2)), 3, [0x2a1640, 0x8a5cff]);
      if (t >= 1) { res(); return true; }
      return false;
    } });
  });
  /* Unterbelichtete Untersicht auf den König */
  const kcam = camTo(new THREE.Vector3(-1.2, 2.0, 2.2), new THREE.Vector3(.3, 3.3, -7), 2.4);
  await Promise.all([rise, kcam]);
  if (cancelled) return;
  await say(INTRO[1]);
  if (cancelled) return;

  /* 3 FLUCH: Stab hoch, Welle läuft, Tiere werden Schatten */
  const st = king.userData.staff;
  await new Promise(res => {
    let t = 0; wakers.push(res);
    addAnim({ update(dt) {
      if (cancelled) { res(); return true; }
      t += dt / .5;
      st.position.y = easeOut(Math.min(1, t)) * .9;
      if (t >= 1) { res(); return true; }
      return false;
    } });
  });
  sndBoom(); screenShake(2.2);
  burst(king.userData.orb.getWorldPosition(new THREE.Vector3()), 22, [0xa66bff, 0x2a1640, 0xffffff]);
  ring = new THREE.Mesh(new THREE.RingGeometry(.72, 1, 72), new THREE.MeshBasicMaterial({
    color: 0x9a5cff, transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(KING_POS.x, .15, KING_POS.z);
  ring.userData.t = 0;
  scene.add(ring);
  camTo(new THREE.Vector3(0, 6.5, 13), new THREE.Vector3(0, .8, -1), 2.6);
  await sleep(3800);
  if (cancelled) return;

  /* 4 HOFFNUNG: König zerfällt zu Rauch, Licht kehrt zurück */
  burst(king.position.clone().add(new THREE.Vector3(0, 2.5, 0)), 34, [0x2a1640, 0x8a5cff, 0x140b1c]);
  await new Promise(res => {
    let t = 0; wakers.push(res);
    addAnim({ update(dt) {
      if (cancelled) { res(); return true; }
      t += dt / 1.1;
      king.scale.set(1 + t * .3, Math.max(.001, 1 - t), 1 + t * .3);
      if (t >= 1) { king.visible = false; res(); return true; }
      return false;
    } });
  });
  setBattleRage(false); setAtmosphere(0, 1);
  const hopeCam = camTo(PLAYER_POS.clone().add(new THREE.Vector3(0, 1.8, 3)), PLAYER_FOCUS.clone().add(new THREE.Vector3(0, .6, 0)), 4);
  await say(INTRO[2]);
  await hopeCam;
  if (cancelled) return;

  /* 5 PFAD: Kamera senkt sich auf den Spielerblick */
  const pathCam = camTo(PLAYER_POS, PLAYER_FOCUS, 2.5);
  await say(INTRO[3]);
  await pathCam;
  finish();

  function cleanup() {
    herd.forEach(a => {
      a.mixer && a.mixer.stopAllAction();
      if (a.U) removeCurse(a.ms);
      a.g.remove(a.ms); scene.remove(a.g);
    });
    herd.length = 0;
    if (ring) { scene.remove(ring); ring.geometry.dispose(); ring.material.dispose(); ring = null; }
    if (king) {
      king.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); });
      scene.remove(king); king = null;
    }
  }
}
