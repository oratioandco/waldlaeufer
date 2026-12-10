/* =====================================================================
   DAS LAGER – sichtbarer Fortschritt (Roadmap 2)
   Entsteht nach dem Boss-Sieg direkt in der Lichtung: Lagerfeuer in
   der Dämmerung, die befreiten Wächter und Tierarten versammeln sich.
   Antippen = der Wächter spricht seine Befreiungszeile (Audio-First).
   ===================================================================== */
import * as THREE from 'three';
import { scene } from '../engine/renderer.js';
import { rigPos, rigFocus } from '../engine/camera.js';
import { addAnim, easeOut } from '../engine/anims.js';
import { glowSprite } from '../engine/textures.js';
import { G } from '../state.js';
import { ANIMALS, BOSSES } from '../creatures/data.js';
import { loadModelOnce, pickClip, groundModel } from '../creatures/models.js';
import { BOSS_DEFEAT, COMPANION_CHEER } from '../story/content.js';
import { CAMP_SWAP, CAMP_REST } from '../learning/speech-lines.js';
import { renderHearts } from '../ui/hud.js';
import { sayStory } from '../audio/tts.js';
import { sndTap } from '../audio/sfx.js';
import { toonMat } from '../engine/materials.js';
import { saveActive } from '../meta/save.js';
import { buildKing, setKingFreed } from '../creatures/king.js';
import { blobShadow } from '../engine/textures.js';

let campGrp = null;
/* Lager-Koordinaten relativ zur Kamera: x = rechts, z = zur Kamera hin
   (der Spieler kommt aus Pfad-Richtung, nicht immer von +z) */
const R = new THREE.Vector3(1, 0, 0), B = new THREE.Vector3(0, 0, 1);
function at(c, x, z, y = 0) { return new THREE.Vector3(c.x, y, c.z).addScaledVector(R, x).addScaledVector(B, z); }
export let campTargets = [];
let companionMark = null; /* Markierung unter dem aktuellen Begleiter */

export function enterCamp() {
  const st = G.stations[G.stations.length - 1]; /* Boss-Lichtung */
  const center = st.pos.clone();
  B.set(rigPos.x - center.x, 0, rigPos.z - center.z);
  if (B.lengthSq() < .01) B.set(0, 0, 1);
  B.normalize(); R.set(B.z, 0, -B.x);
  campGrp = new THREE.Group();
  campTargets = [];
  companionMark = null;
  G.state = 'camp'; G.mode = 'camp'; G.busy = false;
  /* Am Lagerfeuer erholt sich der Waldläufer: Herzen sichtbar auffüllen
     (erklärt, WARUM Herzen zurückkommen – Playtest-Frage). */
  if (G.hearts < 5) {
    G.hearts = 5; renderHearts();
    const hearts = document.getElementById('hearts');
    if (hearts) { hearts.classList.remove('rest'); void hearts.offsetWidth; hearts.classList.add('rest'); }
    setTimeout(() => sayStory('narrator', CAMP_REST), 700);
  }

  /* Lagerfeuer: Holz, Glut-Glühen, steigende Funken, warmes Licht */
  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 1.5, 6),
      toonMat({ color: 0x5e4528 }));
    log.rotation.z = Math.PI / 2; log.rotation.y = (i / 4) * Math.PI;
    log.position.copy(center); log.position.y = .15;
    campGrp.add(log);
  }
  const glow = glowSprite(0xff9a3c, 4); glow.position.copy(center); glow.position.y = .8;
  campGrp.add(glow);
  const fire = new THREE.PointLight(0xff8c3c, 2.2 * Math.PI, 26, 1.6);
  fire.position.copy(center); fire.position.y = 1.4;
  campGrp.add(fire);
  let ft = 0;
  addAnim({ update(dt) {
    if (!campGrp) return true;
    ft += dt;
    fire.intensity = (2.0 + Math.sin(ft * 9) * .35 + Math.sin(ft * 23) * .2) * Math.PI * .7;
    glow.scale.setScalar(3.6 + Math.sin(ft * 7) * .5);
    return false;
  } });
  /* Funken */
  addAnim({ s: 0, update(dt) {
    if (!campGrp) return true;
    this.s += dt;
    if (this.s > .22) {
      this.s = 0;
      const sp = glowSprite(0xffc06a, .25 + Math.random() * .3);
      sp.position.copy(center).add(new THREE.Vector3((Math.random() - .5) * .8, .7, (Math.random() - .5) * .8));
      campGrp.add(sp);
      let life = 0;
      addAnim({ update(d2) {
        life += d2;
        sp.position.y += d2 * (1.2 + Math.random() * .6);
        sp.material.opacity = Math.max(0, 1 - life / 1.4);
        if (life > 1.4 || !campGrp) { campGrp && campGrp.remove(sp); return true; }
        return false;
      } });
    }
    return false;
  } });

  /* Befreite Wächter im Halbkreis hinter dem Feuer – wo es ein echtes
     Modell gibt, sitzt das Tier leibhaftig am Feuer (Idle-Animation),
     sonst Emoji-Sprite auf Podest */
  const campMixers = [];
  buildClearing(center);
  /* ALLE SECHS Wächter-Plätze im Halbkreis: befreite Wächter sitzen
     leibhaftig am Feuer, noch verzauberte lassen einen leeren Sockel
     mit schwachem Licht (Langzeitziel sichtbar, AAA 5.1). */
  BOSSES.forEach((b, i) => {
    const a = Math.PI * (.12 + .76 * (i / (BOSSES.length - 1)));
    const p = at(center, Math.cos(a) * 7, -Math.sin(a) * 7);
    const faceFire = Math.atan2(center.x - p.x, center.z - p.z);
    if (!G.trophies.includes(b.trophy)) { plinth(p, faceFire, false); return; }
    const say = { voice: 'boss', text: BOSS_DEFEAT[i] };
    if (b.form === 'koenig') {
      /* der Gute König (prozedurale Figur, voll erlöst) */
      const king = buildKing(); setKingFreed(king, 1);
      king.userData.U.uCurse.value = -.08; /* Schatten ganz weggebrannt: blaue Robe */
      if (king.userData.wisps) king.userData.wisps.visible = false;
      king.scale.setScalar(.62);
      king.position.set(p.x, 0, p.z); king.rotation.y = faceFire;
      king.userData.campSay = say; king.userData.grounded = true;
      campGrp.add(king); campTargets.push(king);
      return;
    }
    plinth(p, faceFire, true);
    if (!b.model) return;
    loadModelOnce(b.model.key, b.model.url, { toon: true, recolor: b.model.recolor }).then(model => {
      if (!model || !campGrp) return;
      const holder = new THREE.Group();
      const ms = model.scene;
      ms.position.set(0, 0, 0); ms.rotation.set(0, 0, 0);
      ms.scale.setScalar(b.model.scale);
      holder.add(ms);
      holder.position.set(p.x, .32, p.z); /* steht auf dem Sockel */
      groundModel(ms, b.model.fly ? .9 : 0); /* Morph-Modelle: Ursprung in der Mitte */
      holder.rotation.y = faceFire;
      holder.userData.campSay = say;
      holder.userData.grounded = true;
      campGrp.add(holder);
      campTargets.push(holder);
      if (model.clips.length) {
        const mix = new THREE.AnimationMixer(ms);
        mix.clipAction(pickClip(model.clips, 'Idle', 'Idle_2', 'Eating')).play();
        if (b.model.speed) mix.timeScale = b.model.speed * .6;
        campMixers.push(mix);
      }
    });
  });
  /* Wächter-Animationen treiben, solange das Lager steht */
  addAnim({ update(dt) {
    if (!campGrp) return true;
    campMixers.forEach(m => m.update(dt));
    return false;
  } });

  /* Befreite Tierarten näher am Feuer – antippen macht sie zum BEGLEITER
     (kosmetisch, Audio-First). Eine Markierung zeigt den aktuellen. */
  const species = ANIMALS.filter(a => (G.freedSpecies[a.key] || 0) > 0);
  species.forEach((an, i) => {
    /* links und rechts ums Feuer verteilt, nie zwischen Kamera und Feuer */
    const side = i % 2 ? 1 : -1, row = Math.floor(i / 2);
    const a = side < 0 ? Math.PI * (.92 - row * .2) : Math.PI * (.08 + row * .2);
    const p = at(center, Math.cos(a) * 4.2, -Math.sin(a) * 4.2 + 1.2);
    const holder = new THREE.Group();
    holder.position.set(p.x, 0, p.z);
    holder.rotation.y = Math.atan2(center.x - p.x, center.z - p.z) + (an.grounded ? 0 : Math.PI);
    holder.userData.campSay = { voice: 'companion', text: COMPANION_CHEER[i % COMPANION_CHEER.length] };
    holder.userData.swap = { key: an.key, name: an.name, icon: an.icon };
    holder.userData.grounded = true;
    /* Trefferfläche, solange das Modell lädt (und für kleine Vögel) */
    const hit = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 1; holder.add(hit);
    campGrp.add(holder);
    campTargets.push(holder);
    if (!an.grounded) {
      /* Vögel sitzen auf einer Sitzstange */
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.06, .08, 1.6, 6), toonMat({ color: 0x6b4a2a }));
      post.position.y = .8; holder.add(post);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .9, 6), toonMat({ color: 0x6b4a2a }));
      bar.rotation.z = Math.PI / 2; bar.position.y = 1.6; holder.add(bar);
    }
    holder.add(blobShadow(1.6));
    loadModelOnce(an.key, an.url, { toon: an.toon }).then(model => {
      if (!model || !campGrp) return;
      const ms = model.scene;
      ms.position.set(0, 0, 0); ms.rotation.set(0, 0, 0);
      ms.scale.setScalar(an.grounded ? an.scale * .85 : an.scale * .2);
      holder.add(ms);
      if (an.grounded) groundModel(ms); else ms.position.y = 1.75;
      if (model.clips.length) {
        const mix = new THREE.AnimationMixer(ms);
        mix.clipAction(pickClip(model.clips, 'Idle', 'Eating', 'Idle_2') || model.clips[0]).play();
        if (!an.grounded) mix.timeScale = .35;
        campMixers.push(mix);
      }
    });
    if (G.companion && G.companion.key === an.key) markCompanion(holder);
  });
  /* sanftes Schweben der Figuren */
  addAnim({ t: 0, update(dt) {
    if (!campGrp) return true;
    this.t += dt;
    campTargets.forEach(s => {
      if (s.userData.grounded) return; /* echte Tiere stehen fest am Boden */
      const b = s.userData.bob || 0;
      s.position.y = (s.userData.baseY ?? (s.userData.baseY = s.position.y)) + Math.sin(this.t * 1.4 + b) * .1;
    });
    return false;
  } });

  scene.add(campGrp);
  /* Kamera leicht zurück und aufs Feuer */
  rigFocus.set(center.x, 1.4, center.z);
  rigPos.set(rigPos.x, 3.2, rigPos.z);
  document.getElementById('campBar').classList.add('on');
}

/* Leuchtring unter dem aktuellen Begleiter (wandert beim Tausch mit) */
function markCompanion(sp) {
  if (!campGrp) return;
  if (companionMark) campGrp.remove(companionMark);
  companionMark = glowSprite(0x9fe8ff, 1.8);
  companionMark.material.opacity = .7;
  companionMark.position.set(sp.position.x, .35, sp.position.z);
  campGrp.add(companionMark);
}

export function tapCamp(obj) {
  let o = obj;
  while (o && !o.userData.campSay && !o.userData.swap) o = o.parent;
  if (!o) return;
  sndTap();
  /* befreites Tier antippen, das noch nicht Begleiter ist → Tausch */
  const sw = o.userData.swap;
  if (sw && (!G.companion || G.companion.key !== sw.key)) {
    G.companion = { key: sw.key, icon: sw.icon, name: sw.name };
    markCompanion(o);
    sayStory('companion', CAMP_SWAP);
    saveActive();
  } else if (o.userData.campSay) {
    const s = o.userData.campSay;
    sayStory(s.voice, s.text);
  }
  /* kleiner Freuden-Hüpfer */
  let t = 0; const base = o.position.y;
  addAnim({ update(dt) {
    t += dt * 4;
    o.position.y = base + Math.sin(Math.min(Math.PI, t)) * .5;
    if (t >= Math.PI) { o.position.y = base; return true; }
    return false;
  } });
}

export function leaveCamp(onLeft) {
  document.getElementById('campBar').classList.remove('on');
  const g = campGrp; campGrp = null;
  campTargets = [];
  G.mode = null; G.busy = true;
  if (g) {
    let t = 0;
    addAnim({ update(dt) {
      t += dt * 1.6;
      g.scale.setScalar(Math.max(.001, 1 - easeOut(Math.min(1, t))));
      if (t >= 1) { scene.remove(g); return true; }
      return false;
    } });
  }
  if (onLeft) onLeft();
}

/* ---------- Lichtung (AAA 5.2): Zelte, Sitzstämme, Laternen, Kessel ---------- */
function plinth(p, rotY, freed) {
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.95, 1.15, .32, 8), toonMat({ color: freed ? 0x9a948a : 0x6e6a78 }));
  base.position.set(p.x, .16, p.z); base.rotation.y = rotY;
  campGrp.add(base);
  if (!freed) {
    /* leerer Platz: schwaches Licht wartet auf seinen Wächter */
    const g = glowSprite(0xb9a6ff, 1.6); g.material.opacity = .35;
    g.position.set(p.x, 1, p.z); g.userData.waitGlow = true;
    campGrp.add(g);
  }
}
function buildClearing(c) {
  const wood = toonMat({ color: 0x6b4a2a }), cloth = [toonMat({ color: 0xc9a26a }), toonMat({ color: 0x5e8a6a })];
  /* zwei Zelte seitlich hinter dem Spieler-Blick */
  [[-6.2, 3.2, .5], [6.4, 2.6, -.6]].forEach(([x, z, r], i) => {
    const t = new THREE.Mesh(new THREE.ConeGeometry(1.7, 2.4, 4, 1, true), cloth[i]);
    t.material.side = THREE.DoubleSide;
    t.position.copy(at(c, x, z, 1.2)); t.rotation.y = r + Math.PI / 4;
    campGrp.add(t);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 2.9, 5), wood);
    pole.position.copy(at(c, x, z, 1.45)); campGrp.add(pole);
    const sh = blobShadow(4); sh.position.copy(at(c, x, z, .05)); campGrp.add(sh);
  });
  /* Sitzstämme ums Feuer */
  [0.5, 2.6, 4.2].forEach(a => {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(.26, .28, 1.9, 8), wood);
    log.rotation.z = Math.PI / 2; log.rotation.y = a + Math.PI / 2;
    log.position.copy(at(c, Math.cos(a) * 2.4, Math.sin(a) * 2.4, .26));
    campGrp.add(log);
  });
  /* Kessel auf Dreibein über dem Feuer */
  for (let k = 0; k < 3; k++) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 2.1, 4), wood);
    const a = k * Math.PI * 2 / 3;
    leg.position.copy(at(c, Math.cos(a) * .45, Math.sin(a) * .45, 1));
    leg.rotation.set(Math.sin(a) * .22, 0, -Math.cos(a) * .22);
    campGrp.add(leg);
  }
  const pot = new THREE.Mesh(new THREE.SphereGeometry(.32, 10, 8, 0, Math.PI * 2, 0, Math.PI * .62), toonMat({ color: 0x2c2c30 }));
  pot.rotation.x = Math.PI; pot.position.set(c.x, 1.05, c.z); campGrp.add(pot);
  /* Laternen auf Pfählen: warme Lichtpunkte im Kreis */
  const lanterns = [];
  [1.0, 2.1, 3.6, 5.2].forEach(a => {
    const q = at(c, Math.cos(a) * 9.5, Math.sin(a) * 9.5), x = q.x, z = q.z;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.05, .07, 2.2, 5), wood);
    post.position.set(x, 1.1, z); campGrp.add(post);
    const box = new THREE.Mesh(new THREE.BoxGeometry(.28, .36, .28), new THREE.MeshBasicMaterial({ color: 0xffd88a }));
    box.position.set(x, 2.35, z); campGrp.add(box);
    const g = glowSprite(0xffb050, 2.2); g.position.set(x, 2.35, z); campGrp.add(g); lanterns.push(g);
  });
  /* Rauch über dem Kessel, Wartelichter pulsieren, Laternen flackern */
  addAnim({ s: 0, t: 0, update(dt) {
    if (!campGrp) return true;
    this.t += dt; this.s += dt;
    lanterns.forEach((g, i) => g.scale.setScalar(2.1 + Math.sin(this.t * 5 + i * 2) * .15));
    campGrp.children.forEach(o => { if (o.userData.waitGlow) o.material.opacity = .25 + Math.sin(this.t * 1.5 + o.position.x) * .12; });
    if (this.s > .5) {
      this.s = 0;
      const sm = glowSprite(0x8a8a9a, .9); sm.material.blending = THREE.NormalBlending; sm.material.opacity = .28;
      sm.position.copy(at(c, (Math.random() - .5) * .3, (Math.random() - .5) * .3, 1.6));
      campGrp.add(sm);
      let life = 0;
      addAnim({ update(d2) {
        life += d2;
        sm.position.y += d2 * .9; sm.position.x += d2 * .25;
        sm.scale.setScalar(.9 + life * 1.1);
        sm.material.opacity = Math.max(0, .28 * (1 - life / 3.5));
        if (life > 3.5 || !campGrp) { campGrp && campGrp.remove(sm); return true; }
        return false;
      } });
    }
    return false;
  } });
}
