/* =====================================================================
   KREATUREN
   Der sichtbare Gegner ist IMMER der Schattengeist (Shader-Blob) –
   auf das Tier selbst wird nie geschossen (Invariante: Tiere werden
   befreit, nicht getötet). Das GLTF-Tier erscheint erst im
   Befreiungsmoment und fliegt/galoppiert davon.
   Blobs sind zudem billiger als skelett-animierte GLTFs → alte iPads.
   M bündelt alle veränderlichen Visual-Referenzen des aktiven Gegners.
   ===================================================================== */
import * as THREE from 'three';
import { scene } from '../engine/renderer.js';
import { rigPos } from '../engine/camera.js';
import { addAnim, easeOut, easeInOut } from '../engine/anims.js';
import { glowSprite, blobShadow, disposeTree } from '../engine/textures.js';
import { GLSL_NOISE } from '../world/terrain.js';
import { G } from '../state.js';
import { ENEMY_ANIMALS, BOSSES } from './data.js';
import { basePoseBox, groundModel, MODELS, loadModelOnce, pickClip } from './models.js';
import { sndGrowl } from '../audio/sfx.js';
import { announce } from '../ui/feedback.js';
import { toonMat } from '../engine/materials.js';
import { burst } from '../engine/effects.js';
import { buildKing, setKingFreed, disposeKing, KING_HEIGHT } from './king.js';
import { CURSED_KEYS, applyCurse, removeCurse, makeWisps, buildThorns, breakThorns, disposeThorns, addCurseEyes, removeEyes } from './cursed.js';

/* Größe der verwunschenen Tiere relativ zur Befreiungs-Skala */
const CURSED_SIZE = 1.7, CURSED_BOSS_SIZE = 2.6;
/* Dreiviertel-Ansicht: frontal schrumpft ein Vierbeiner auf Beine + Kopf
   (Foreshortening, vgl. Boss-Silhouetten-Regel) → seitlich gedreht */
const CURSED_YAW = .78;

/* ---------- Distinkte Wächter-Silhouetten (verdorbene Schatten-Gestalten) ----------
   Jeder Boss kriegt eigene Form-Merkmale aus dunklen Toon-Meshes, an die
   lookAt-gedrehte Gruppe gehängt (Ohren/Schnauze nach +z = zur Kamera,
   Geweih/Krone nach +y = oben). So fühlt sich jeder Wächter eigen an. */
function bossFeatures(form, group, R, color) {
  const mat = toonMat({ color: new THREE.Color(color).multiplyScalar(0.6), side: THREE.DoubleSide });
  const cone = (r, h) => new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mat);
  const ball = (r) => new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
  const cyl = (r1, r2, h) => new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 6), mat);
  const put = (m, x, y, z, rx = 0, ry = 0, rz = 0) => { m.position.set(x, y, z); m.rotation.set(rx, ry, rz); group.add(m); return m; };
  if (form === 'wolf' || form === 'fuchs') {
    const big = form === 'fuchs' ? 1.3 : 1;          /* Fuchs = größere, spitzere Ohren */
    [-1, 1].forEach(s => put(cone(R * .32 * big, R * .85 * big), s * R * .5, R * .95, R * .15, 0, 0, s * -.32));
    put(cone(R * .42, R * .85), 0, R * .02, R * 1.0, Math.PI / 2, 0, 0); /* Schnauze nach vorn */
  } else if (form === 'baerin') {
    [-1, 1].forEach(s => put(ball(R * .33), s * R * .55, R * .9, R * .12)); /* runde Ohren */
    put(ball(R * .55), 0, -R * .12, R * .98);                               /* breite Schnauze */
  } else if (form === 'adler') {
    [-1, 1].forEach(s => { const w = cone(R * .62, R * 2.5); w.scale.set(1, 1, .2); put(w, s * R * 1.15, R * .25, -R * .25, 0, 0, s * (Math.PI / 2.1)); });
    put(cone(R * .3, R * .8), 0, 0, R * 1.05, Math.PI / 2, 0, 0);           /* Schnabel */
  } else if (form === 'hirsch') {
    [-1, 1].forEach(s => {
      put(cyl(R * .07, R * .1, R * 1.4), s * R * .4, R * 1.35, 0, 0, 0, s * .28);  /* Geweih-Stange */
      put(cyl(R * .04, R * .06, R * .65), s * R * .72, R * 1.7, 0, 0, 0, s * 1.0); /* Spross 1 */
      put(cyl(R * .04, R * .06, R * .55), s * R * .28, R * 2.0, 0, 0, 0, s * -.35);/* Spross 2 */
    });
  } else if (form === 'koenig') {
    for (let i = 0; i < 7; i++) {                                            /* Dornen-Krone */
      const a = (i / 7) * Math.PI * 2;
      put(cone(R * .14, R * .62), Math.cos(a) * R * .6, R * 1.05, Math.sin(a) * R * .6 + R * .15);
    }
  }
}

export const M = { group: null, mat: null, shadow: null, cursed: null };

function blobMaterial(colorHex, amp) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAmp: { value: amp },
      uColor: { value: new THREE.Color(colorHex) }, uFlash: { value: 0 }, uTint: { value: 0 } },
    vertexShader: `
      uniform float uTime;uniform float uAmp;
      varying vec3 vN;varying vec3 vPos;
      ${GLSL_NOISE}
      void main(){
        vN=normalMatrix*normal;
        vec3 p=position;
        float n=fbm(position*1.4+vec3(0.0,uTime*0.7,uTime*0.25));
        p+=normal*(n-0.5)*uAmp;
        vec4 mv=modelViewMatrix*vec4(p,1.0);
        vPos=mv.xyz;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor;uniform float uFlash;uniform float uTint;
      varying vec3 vN;varying vec3 vPos;
      void main(){
        vec3 n=normalize(vN);
        float diff=max(dot(n,normalize(vec3(0.45,0.8,0.4))),0.0);
        vec3 V=normalize(-vPos);
        float rim=pow(1.0-max(dot(n,V),0.0),2.6);
        vec3 col=uColor*(0.45+0.62*diff);
        col+=vec3(0.75,0.86,1.0)*rim*0.35;
        col=mix(col,vec3(1.0,0.15,0.2),uTint*0.5);
        col=mix(col,vec3(1.0),uFlash);
        gl_FragColor=vec4(col,1.0);
      }`,
    fog: false
  });
  m.userData.baseAmp = amp; /* für Solidify (Manga-Hieb): uAmp → 0 friert das Wabern ein */
  return m;
}
export function flashModel(amt) {
  if (M.mat) M.mat.uniforms.uFlash.value = amt;
}
export function tintRage(amt) {
  if (M.mat) M.mat.uniforms.uTint.value = amt;
}
/* Solidify (0..1): blendet das Noise-Wabern aus → der Geist erstarrt zur
   harten Kugel-Silhouette (Manga-Einschlag beim Schatten-Hieb). */
export function solidify(amt) {
  if (M.mat) M.mat.uniforms.uAmp.value = (M.mat.userData.baseAmp || 0) * (1 - amt);
}

let lastAnimalKey = null;
export function spawnMob(st, isBoss) {
  if (M.group) despawnMobVisual();
  M.group = new THREE.Group();
  /* nie zweimal hintereinander dasselbe Tier */
  let animal = ENEMY_ANIMALS[Math.floor(Math.random() * ENEMY_ANIMALS.length)];
  if (animal.key === lastAnimalKey && ENEMY_ANIMALS.length > 1) animal = ENEMY_ANIMALS[(ENEMY_ANIMALS.indexOf(animal) + 1) % ENEMY_ANIMALS.length];
  lastAnimalKey = animal.key;
  const def = isBoss ? BOSSES[Math.min(G.floor - 1, BOSSES.length - 1)] : animal;
  /* Wächter-Modell schon beim Boss-Spawn vorladen → Befreiung ist sofort da */
  if (isBoss && def.model) loadModelOnce(def.model.key, def.model.url, { toon: true, recolor: def.model.recolor });

  /* Prototyp A: verwunschenes Tier statt Blob, wenn Modell bereit */
  const cKey = isBoss ? (def.model && def.model.key) : animal.key;
  const cModel = cKey && CURSED_KEYS[cKey] ? MODELS[cKey] : null;
  const cScale = cModel ? (isBoss ? def.model.scale * CURSED_BOSS_SIZE : animal.scale * CURSED_SIZE) : 0;
  /* Endgegner: der Schwarze König als Figur (wie im Intro-Film) */
  const isKing = isBoss && def.form === 'koenig';
  if (isKing) {
    const king = buildKing();
    king.scale.setScalar(1.05);
    M.group.add(king);
    const U = king.userData.U;
    M.mat = { uniforms: U, userData: { baseAmp: 1 } };
    M.cursed = { key: 'king', king, ms: king, mixer: null, U, scale: 1.05, thorns: [], phase2: false, lastT: 0, t: 0,
      wisps: king.userData.wisps };
  }
  if (cModel) {
    const ms = cModel.scene;
    ms.position.set(0, 0, 0); ms.rotation.set(0, CURSED_YAW, 0); ms.scale.setScalar(cScale);
    M.group.add(ms);
    const U = applyCurse(ms);
    M.mat = { uniforms: U, userData: { baseAmp: 1 } };
    let mixer = null;
    if (cModel.clips.length) {
      mixer = new THREE.AnimationMixer(ms);
      mixer.clipAction(pickClip(cModel.clips, 'Idle', 'Idle_2', 'Eating')).play();
      if (isBoss && def.model.speed) mixer.timeScale = def.model.speed; /* Bärin: schweres Pirschen statt Rennen */
    }
    /* Füße auf den Boden (Morph-Modelle haben den Ursprung in der Mitte),
       Flieger schweben in fly-Höhe */
    const fly = isBoss && def.model.fly ? def.model.fly : 0;
    const bb = basePoseBox(ms);
    if (Math.abs(bb.min.y) > .05 || fly) { ms.position.y = fly - bb.min.y; bb.translate(new THREE.Vector3(0, ms.position.y, 0)); }
    const sz = bb.getSize(new THREE.Vector3());
    M.cursed = { key: cKey, ms, mixer, U, scale: cScale, thorns: [], phase2: false, lastT: 0, fly,
      wisps: makeWisps(M.group, Math.max(sz.x, sz.z) * .5, sz.y, isBoss ? 30 : 20) };
  }
  /* Schattengeist-Blob (Augen zur Kamera via lookAt unten) */
  const fb = animal.fb;
  if (!cModel && !isKing) {
  const baseR = isBoss ? (def.form === 'koenig' ? 2.7 : 2.35) : 1.9;
  M.mat = blobMaterial(isBoss ? def.dark : fb.color, isBoss ? .8 : fb.amp);
  const body = new THREE.Mesh(new THREE.SphereGeometry(baseR, 48, 36), M.mat);
  body.scale.y = isBoss ? 1.15 : fb.squash;
  M.group.add(body);
  [-1, 1].forEach(sx => {
    const r = isBoss ? .3 : .25;
    const e = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10),
      new THREE.MeshBasicMaterial({ color: isBoss ? 0xff2e4d : fb.eye }));
    e.position.set(sx * baseR * .38, baseR * .28, baseR * .86);
    M.group.add(e);
    /* Kawaii-Glanzpunkt im Auge */
    const glint = new THREE.Mesh(new THREE.SphereGeometry(r * .35, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff }));
    glint.position.set(sx * baseR * .38 - sx * .08, baseR * .28 + r * .35, baseR * .86 + r * .55);
    M.group.add(glint);
  });
  }
  const hoverY = cModel || isKing ? 0 : 2.5;

  if (isBoss && !cModel && !isKing) {
    const aura = glowSprite(def.aura, 10); aura.material.opacity = .5;
    aura.position.y = 0;
    M.group.add(aura);
    /* eigene verdorbene Gestalt je Wächter (Ohren/Geweih/Flügel/Krone …) */
    bossFeatures(def.form, M.group, baseR, def.dark);
  }
  /* Schatten STANDALONE auf dem Boden – NICHT als Kind der Gruppe, sonst
     erbt der flache Schatten deren lookAt-Rotation + Spawn-Skalierung und
     kippt/flackert (Playtest-Bug). Liegt fest flach unter dem Gegner. */
  M.shadow = blobShadow(5);
  M.shadow.position.set(st.pos.x, .06, st.pos.z);
  scene.add(M.shadow);

  M.group.userData.hoverY = hoverY;
  M.group.position.copy(st.pos); M.group.position.y = hoverY;
  M.group.lookAt(rigPos.x, hoverY, rigPos.z);
  scene.add(M.group);
  /* Dornenrüstung bei voller Größe bauen (attach() übernimmt Weltlage),
     erst danach für die Einblend-Anim schrumpfen */
  if (M.cursed && !M.cursed.king) {
    if (M.cursed.mixer) M.cursed.mixer.update(.01);
    if (isBoss) M.cursed.thorns = buildThorns(M.cursed.ms);
    M.cursed.eyes = addCurseEyes(M.cursed.ms, isBoss ? 0xff5fa8 : 0xc79bff);
  }
  M.group.scale.setScalar(.001);

  /* Runde 2+ (nach dem erlösten König): Schatten-Echos werden zäher.
     Schwierigkeit wächst primär über Mechanik-Tempo (Blitz-Timer,
     Angriffsfrequenz), HP nur moderat – NIE über schwerere Wörter. */
  const round = Math.floor((G.floor - 1) / 6);
  const hp = Math.round(((isBoss ? def.hp : animal.hp) + (G.floor >= 4 ? 20 : 0)) * (1 + round * .2));
  G.mob = { def, animal, name: isBoss ? def.name : animal.name, hp, max: hp, boss: isBoss, st,
    color: isBoss ? 0x9b59c9 : animal.fb.color };
  const grp = M.group;
  addAnim({ t: 0, update(dt) {
    this.t += dt * 2.4;
    const k = Math.min(1, this.t); grp.scale.setScalar(.2 + .8 * easeOut(k));
    if (k >= 1) { grp.scale.setScalar(1); return true; } return false;
  } });
  setTimeout(() => { if (M.group && M.group.scale.x < .9) M.group.scale.setScalar(1); }, 900);
  sndGrowl();
  document.getElementById('mobName').innerHTML =
    isBoss ? `<span class="boss">${def.sym} ${G.mob.name}</span>` : 'Befreie: ' + G.mob.name;
  setMobHp();
  document.getElementById('mobBar').classList.add('on');
  if (isBoss) announce('BOSS!', 1100);
}
/* Verwunschenes Tier sauber lösen: Modell-Instanz wird WIEDERVERWENDET →
   nie mit disposeTree zerstören, nur Fluch-Materialien/Dornen freigeben */
function detachCursed(c) {
  if (!c) return;
  if (c.king) { disposeKing(c.king); return; } /* prozedural, nicht wiederverwendet */
  if (c.mixer) c.mixer.stopAllAction();
  disposeThorns(c.thorns);
  removeEyes(c.eyes || []);
  removeCurse(c.ms);
  if (c.ms.parent) c.ms.parent.remove(c.ms);
}
export function despawnMobVisual() {
  if (M.cursed) { detachCursed(M.cursed); M.cursed = null; }
  scene.remove(M.group); disposeTree(M.group);
  if (M.shadow) { scene.remove(M.shadow); disposeTree(M.shadow); }
  M.group = null; M.shadow = null; M.mat = null;
}
export function setMobHp() {
  document.getElementById('mobHpFill').style.width = Math.max(0, (G.mob.hp / G.mob.max * 100)) + '%';
}

/* Befreiung: Der Schattengeist löst sich auf – und das befreite Tier
   erscheint und entkommt (Blickrichtung = Bewegungsrichtung). */
export function freeMobVisual() {
  const grp = M.group;
  const shadow = M.shadow;
  const boss = G.mob && G.mob.boss ? G.mob.def : null;
  const animal = G.mob && !G.mob.boss ? G.mob.animal : null;
  const c = M.cursed;
  M.group = null; M.shadow = null; M.mat = null; M.cursed = null;
  if (c) { freeCursed(c, grp, shadow, boss, animal); return; }
  let t = 0;
  addAnim({ update(dt) {
    t += dt * 4;
    grp.scale.setScalar(Math.max(.001, 1 - t));
    grp.rotation.y += dt * 9;
    if (shadow) shadow.material.opacity = Math.max(0, 1 - t); /* Schatten mit auflösen */
    if (t >= 1) { scene.remove(grp); disposeTree(grp); if (shadow) { scene.remove(shadow); disposeTree(shadow); } return true; }
    return false;
  } });
  if (animal) revealFreedAnimal(animal, grp.position.clone());
  /* Wächter mit echtem Modell: erscheint befreit, schaut den Spieler an,
     kehrt dann in seinen Wald zurück (gleicher Flow wie die Tiere) */
  else if (boss && boss.model) revealFreedAnimal(
    { key: boss.model.key, scale: boss.model.scale, grounded: true, y: 0 },
    grp.position.clone());
}

/* Befreiung des verwunschenen Tiers: der letzte Schatten brennt golden
   weg, Dornen zerspringen, dann wird DASSELBE Modell zum befreiten Tier */
function freeCursed(c, grp, shadow, boss, animal) {
  if (c.king) { freeKing(c, grp, shadow); return; }
  breakThorns(c.thorns, 1);
  removeEyes(c.eyes || []);
  let t = 0, burstT = 0;
  const start = c.U.uCurse.value;
  const center = grp.position.clone().add(new THREE.Vector3(0, 1.2, 0));
  addAnim({ update(dt) {
    t += dt; burstT += dt;
    if (c.mixer) c.mixer.update(dt);
    const k = Math.min(1, t / 1.3);
    c.U.uCurse.value = start + (-.1 - start) * easeInOut(k);
    c.U.uTime.value += dt;
    c.wisps.update(dt, 1 - k);
    grp.scale.setScalar(1);
    if (burstT > .18 && k < 1) { burstT = 0; burst(center.clone().add(new THREE.Vector3((Math.random() - .5) * 2, Math.random() * 1.4, (Math.random() - .5) * 2)), 6, [0xffd36a, 0xfff2c0, 0x8a5cff]); }
    if (shadow) shadow.material.opacity = 1 - k;
    if (k >= 1) {
      c.wisps.list.forEach(w => { grp.remove(w); w.material.dispose(); });
      removeCurse(c.ms);
      c.ms.rotation.y = 0; /* befreit: dem Kind zugewandt */
      if (shadow) { scene.remove(shadow); disposeTree(shadow); }
      const a = animal || { key: c.key, scale: c.scale, grounded: !c.fly, y: 0 };
      revealFreedAnimal(a, grp.position.clone(), { g: grp, mix: c.mixer, scale: c.scale });
      return true;
    }
    return false;
  } });
}

/* Erlösung des Königs: der Schatten brennt golden weg, darunter steht der
   gute König (blaue Robe, goldene Krone, Gesicht) – er bleibt, solange
   gesprochen wird, und verneigt sich dann in einem Lichtregen */
function freeKing(c, grp, shadow) {
  const king = c.king;
  let t = 0, burstT = 0, released = false, out = 0;
  const start = c.U.uCurse.value;
  const center = grp.position.clone().add(new THREE.Vector3(0, 2.6, 0));
  releaseAnimalFn = () => { released = true; };
  addAnim({ update(dt) {
    t += dt; burstT += dt;
    const k = Math.min(1, t / 1.8);
    c.U.uCurse.value = start + (-.1 - start) * easeInOut(k);
    c.U.uTime.value += dt;
    c.wisps.update(dt, 1 - k);
    setKingFreed(king, easeInOut(k));
    if (burstT > .16 && k < 1) { burstT = 0; burst(center.clone().add(new THREE.Vector3((Math.random() - .5) * 2.6, (Math.random() - .5) * 3, (Math.random() - .5) * 1.5)), 6, [0xffd36a, 0xfff2c0, 0x8a5cff]); }
    if (shadow) shadow.material.opacity = 1 - k;
    if (k < 1) return false;
    if (!released && t < 14) return false;
    /* Abschied: Verneigung, dann in Licht auflösen */
    out += dt;
    king.rotation.x = Math.min(.35, out * .7);
    grp.scale.setScalar(Math.max(.001, 1 - Math.max(0, out - .6) * 1.4));
    if (out > .6 && Math.random() < .5) burst(center.clone(), 3, [0xffd36a, 0xfff2c0]);
    if (out > 1.4) {
      scene.remove(grp); disposeKing(king); disposeTree(grp);
      if (shadow) { scene.remove(shadow); disposeTree(shadow); }
      return true;
    }
    return false;
  } });
}

let releaseAnimalFn = null;
/* Vom Kampf-Flow gerufen, wenn Belohnung + Dialog fertig sind:
   erst DANN dreht sich das Tier um und entkommt */
export function releaseFreedAnimal() {
  if (releaseAnimalFn) { releaseAnimalFn(); releaseAnimalFn = null; }
}

export function revealFreedAnimal(animal, pos, existing = null) {
  const model = MODELS[animal.key];
  if (!model) return; /* Modell (noch) nicht geladen → nur Auflösungs-Effekt */
  /* existing: verwunschenes Tier wird direkt zum befreiten (gleiche Instanz) */
  const g = existing ? existing.g : new THREE.Group();
  const ms = model.scene; /* Instanz wird wiederverwendet – nur 1 Befreiung gleichzeitig */
  if (!existing) {
    ms.position.set(0, 0, 0); ms.rotation.set(0, 0, 0);
    ms.scale.setScalar(animal.scale);
    g.add(ms);
    groundModel(ms);
  }
  let mix = existing ? existing.mix : null, fleeAct = null;
  if (model.clips.length) {
    if (!mix) mix = new THREE.AnimationMixer(ms);
    const idle = pickClip(model.clips, 'Idle', 'Idle_2');
    const act = mix.clipAction(idle);
    act.play();
    /* Quaternius-Tiere: beim Entkommen in den Galopp wechseln */
    const gallop = pickClip(model.clips, 'Gallop', 'Walk');
    if (gallop && gallop !== idle) fleeAct = () => {
      act.fadeOut(.25);
      mix.clipAction(gallop).reset().fadeIn(.25).play();
    };
  }
  /* Das Tier wendet sich dem Spieler zu und BLEIBT, solange gesprochen
     wird (Begleiter-Szene, Jubel) – Abflug erst nach releaseFreedAnimal()
     bzw. spätestens nach 12 s Sicherheitsnetz */
  const dir = pos.clone().sub(rigPos).setY(0).normalize();
  const grounded = animal.grounded;
  pos.y = grounded ? 0 : Math.max(pos.y, animal.y);
  const baseY = pos.y;
  /* Modell-Front ist +z → yawFace richtet sie zum Spieler */
  const yawFace = Math.atan2(rigPos.x - pos.x, rigPos.z - pos.z);
  g.position.copy(pos);
  g.rotation.set(0, yawFace, 0);
  g.scale.setScalar(existing ? 1 : .001);
  if (!existing) scene.add(g);
  let released = false;
  releaseAnimalFn = () => { released = true; };
  let phase = 0, pt = 0, total = 0;
  addAnim({ update(dt) {
    pt += dt; total += dt;
    if (mix) mix.update(dt);
    if (phase === 0) { /* erscheinen, dem Spieler zugewandt */
      if (!existing) g.scale.setScalar(easeOut(Math.min(1, pt / .4)));
      if (pt >= .4) { phase = 1; pt = 0; }
    } else if (phase === 1) { /* verweilen & anschauen, bis Sprache fertig */
      if (!grounded) g.position.y = baseY + Math.sin(total * 3) * .15;
      if (released || pt > 12) { phase = 2; pt = 0; }
    } else if (phase === 2) { /* umdrehen */
      g.rotation.y = yawFace + easeInOut(Math.min(1, pt / .5)) * Math.PI;
      if (pt >= .5) { phase = 3; pt = 0; if (mix) mix.timeScale = 1; if (fleeAct) fleeAct(); }
    } else { /* entkommen */
      g.position.addScaledVector(dir, dt * (grounded ? 7 : 4));
      if (!grounded) g.position.y += dt * 5;
      if (pt >= 2) { mix && mix.stopAllAction(); g.remove(ms); scene.remove(g); if (existing) disposeTree(g); return true; }
    }
    return false;
  } });
}

export function updateMob(time) {
  if (M.mat) M.mat.uniforms.uTime.value = time;
  const c = M.cursed;
  if (c && M.group && G.mob) {
    const dt = c.lastT ? Math.min(.1, time - c.lastT) : 0; c.lastT = time;
    if (c.mixer) c.mixer.update(dt);
    if (c.king) { /* sanftes Schweben von Robe und Stab-Licht */
      c.t += dt;
      c.king.position.y = Math.sin(c.t * 1.3) * .08;
      c.king.userData.orb.material.opacity = .7 + Math.sin(c.t * 5) * .25;
      c.king.userData.staff.rotation.z = Math.sin(c.t * .9) * .05;
    }
    /* Fluch folgt dem Fortschritt: jedes Wort brennt sichtbar Schatten weg;
       ein Rest bleibt bis zur Befreiung */
    const ratio = Math.max(0, G.mob.hp / G.mob.max);
    const tgt = .32 + ratio * .72; /* Noise-Spanne ~.25–.95: voll = ganz Schatten, 0 HP = Rest bleibt */
    c.U.uCurse.value += (tgt - c.U.uCurse.value) * Math.min(1, dt * 2.2);
    c.wisps.update(dt, .4 + ratio * .6);
    if (G.mob.boss && !c.phase2 && ratio < .5) {
      c.phase2 = true; breakThorns(c.thorns, .5);
      if (c.king) burst(M.group.position.clone().add(new THREE.Vector3(0, 4.6, 0)), 18, [0x8a5cff, 0xffd36a, 0x2a1640]);
    }
    return;
  }
  if (M.group && G.mob) {
    const bob = Math.sin(time * 1.6) * .18;
    M.group.position.y = M.group.userData.hoverY + bob;
    /* Schatten liegt fest am Boden; nur dezent kleiner, wenn der Geist
       höher schwebt (wirkt wie echter Wurfschatten) */
    if (M.shadow) M.shadow.scale.setScalar(1 - bob * .35);
  }
}
