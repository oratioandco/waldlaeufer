/* =====================================================================
   WALDLÄUFER – Bootstrap & Hauptschleife
   1:1-Port der Referenz-Implementierung (waldlaeufer-final.html)
   auf Vite + ES-Module. Therapie-Invarianten siehe CLAUDE.md.
   ===================================================================== */
import './ui/style.css';
import * as THREE from 'three';
import { initRenderer, renderFrame, raycaster, pointer, camera, renderer, scene } from './engine/renderer.js';
import { autoGovern } from './engine/quality.js';
import { initTextures } from './engine/textures.js';
import { updateAnims, clearAnims } from './engine/anims.js';
import { buildWand, updateWand, setWandVisible } from './engine/wand.js';
import { setPortraitFrame } from './engine/camera.js';
import { updateScenery, setLandmark } from './world/scenery.js';
import { installHudIcons } from './ui/icons.js';
import { initCameraInput, updateCamera, rigPos, rigFocus, camPos, camFocus } from './engine/camera.js';
import { updateShards } from './engine/effects.js';
import { buildGround } from './world/terrain.js';
import { buildSky, updateSky } from './world/sky.js';
import { updateAtmosphere } from './world/atmosphere.js';
import { buildGrass, updateGrass } from './world/grass.js';
import { buildPollen, updatePollen, loadNature } from './world/vegetation.js';
import { planFloor, advance, clearWorldGroups, resetPath, updateWater } from './world/stations.js';
import { biomeFor } from './world/biomes.js';
import { loadModels } from './creatures/models.js';
import { updateMob } from './creatures/mob.js';
import { playIntroFilm } from './story/intro-film.js';
import { updateCompanion } from './creatures/companion.js';
import { cards, updateCards } from './challenges/cards.js';
import { tapCard, speakSpell } from './challenges/spell.js';
import { tapBefehl, befehlTargets } from './challenges/befehl.js';
import { campTargets, tapCamp, enterCamp } from './world/camp.js';
import { fishTargets, tapFish } from './challenges/fishing.js';
import { fireflyTargets, tapFirefly } from './challenges/fireflies.js';
import { tapHop } from './challenges/hopper.js';
import { treasureTargets, tapLandmark } from './challenges/treasure.js';
import { G } from './state.js';
import { renderHearts, renderHUD } from './ui/hud.js';
import { announce } from './ui/feedback.js';
import { wireOverlays } from './ui/overlays.js';
import { ac, sndBird, loadSfx } from './audio/sfx.js';
import { startAmbience } from './audio/ambience.js';
import { loadVoiceManifest } from './audio/tts.js';
import { playTitleMusic, playLevelMusic } from './audio/music.js';
import { listProfiles, createProfile, selectProfile, saveActive } from './meta/save.js';
import { rankFor, masteredFromSave } from './learning/engine.js';
import { initScenes } from './story/scenes.js';
import { UI_LINES } from './story/content.js';
import { sayStory } from './audio/tts.js';

let birdT = 4;
let gameStarted = false;

/* Debug-Zugriff für Test-Sessions (nur im Dev-Server) */
if (import.meta.env.DEV) {
  window.__dbg = {
    G, cards: () => cards, camera: () => camera, scene: () => scene,
    mem: () => ({ geo: renderer.info.memory.geometries, tex: renderer.info.memory.textures, calls: renderer.info.render.calls }),
    /* Biome-Sichtung: direkt in ein Gebiet springen */
    jumpFloor(n) {
      G.floor = n;
      document.getElementById('floorTag').textContent = 'GEBIET ' + n + ' · ' + biomeFor(n).name;
      clearAnims(); /* laufende Reise-Anims würden sonst die Kamera kapern */
      clearWorldGroups(); /* Alt-Biom-Dekor restlos entfernen */
      planFloor();
      /* Kamera an den Gebietsanfang teleportieren (kurze Anreise) */
      const from = G.stations[0].from;
      rigPos.set(from.x, 3.7, from.z); camPos.copy(rigPos);
      setTimeout(advance, 400);
    },
    /* direkt zu Station i des aktuellen Gebiets (0-basiert) */
    jumpStation(i) {
      clearAnims();
      G.stIdx = i - 1;
      const from = G.stations[Math.max(0, i - 1)].pos;
      rigPos.set(from.x, 3.7, from.z); camPos.copy(rigPos);
      advance();
    },
    /* Tiermodell-Sichtung: __dbg.reveal('horse'|'wolf'|'fox'|'stag') */
    async reveal(key) {
      const { revealFreedAnimal } = await import('./creatures/mob.js');
      const { ANIMALS, BOSSES } = await import('./creatures/data.js');
      const { loadModelOnce } = await import('./creatures/models.js');
      let a = ANIMALS.find(x => x.key === key);
      if (!a) {
        const b = BOSSES.find(x => x.model && x.model.key === 'g_' + key);
        if (!b) return 'unbekannt: ' + key;
        await loadModelOnce(b.model.key, b.model.url, { toon: true, recolor: b.model.recolor });
        a = { key: b.model.key, scale: b.model.scale, grounded: true, y: 0 };
      } else await loadModelOnce(a.key, a.url, { toon: a.toon });
      revealFreedAnimal(a, rigFocus.clone());
      return 'ok';
    },
    /* ---------- SANDBOX: ruhige Lichtung zum Testen von Lager &
       Minispielen, OHNE dass die Encounter-Statemaschine dazwischenfunkt.
       (Guards in advance/startWordChallenge/mobTurn/startChest/startBefehl
       greifen auf G.sandbox.) ---------- */
    async _sandbox(pos = [0, 3.7, 12], focus = [0, 2.2, -2]) {
      const [{ clearAnims }, mob, cards, tts] = await Promise.all([
        import('./engine/anims.js'), import('./creatures/mob.js'),
        import('./challenges/cards.js'), import('./audio/tts.js')
      ]);
      G.sandbox = true;
      tts.stopSpeech(); clearAnims();
      if (mob.M.group) mob.despawnMobVisual();
      cards.clearCards();
      G.mob = null; G.word = null; G.mode = null; G.busy = false; G.state = 'idle';
      G.stations = []; G.stIdx = 0;
      ['mobBar', 'parry', 'fishBar', 'archBar', 'ffBar', 'hopBar', 'treaBar', 'campBar'].forEach(id =>
        document.getElementById(id)?.classList.remove('on'));
      document.getElementById('spellWord').innerHTML = '';
      document.getElementById('archReticle').style.display = 'none';
      rigPos.set(pos[0], pos[1], pos[2]); rigFocus.set(focus[0], focus[1], focus[2]);
      camPos.copy(rigPos); camFocus.copy(rigFocus);
      return 'sandbox bereit';
    },
    /* Normalbetrieb wiederherstellen (Sandbox verlassen) */
    unsandbox() { G.sandbox = false; return 'sandbox aus'; },
    /* Minispiele isoliert starten (Modul wird unter __dbg.mod abgelegt,
       damit Tests dieselbe Instanz wie der Start ansprechen) */
    async fish() { await this._sandbox(); const m = await import('./challenges/fishing.js'); this.mod = m; m.startFishing(); return 'fish'; },
    async arch() { await this._sandbox(); const m = await import('./challenges/archery.js'); this.mod = m; m.startArchery(); return 'arch'; },
    async fireflies() { await this._sandbox(); const m = await import('./challenges/fireflies.js'); this.mod = m; m.startFireflies(); return 'fireflies'; },
    async hopper() { await this._sandbox(); const m = await import('./challenges/hopper.js'); this.mod = m; m.startHopper(); return 'hopper'; },
    async treasure() { await this._sandbox(); const m = await import('./challenges/treasure.js'); this.mod = m; m.startTreasure(); return 'treasure'; },
    /* Boss-Sichtung: __dbg.boss(1..6) zeigt die verdorbene Gestalt */
    async boss(floor = 1) {
      await this._sandbox([0, 3.7, 12], [0, 2.4, -2]);
      G.floor = floor;
      const { spawnMob } = await import('./creatures/mob.js');
      const fwd = rigFocus.clone().sub(rigPos).setY(0).normalize();
      const pos = rigPos.clone().addScaledVector(fwd, 9); pos.y = 0;
      spawnMob({ pos, dir: fwd }, true);
      return 'boss ' + floor;
    },
    /* Prototyp A: verwunschenes Tier/Wächter in der Sandbox.
       __dbg.cursed('horse') | __dbg.cursed('boss'); __dbg.hit(0.25) zieht 25 % HP ab,
       __dbg.free() befreit */
    async cursed(which = 'horse') {
      await this._sandbox([0, 3.7, 12], [0, 1.6, -2]);
      G.floor = 1;
      const { spawnMob } = await import('./creatures/mob.js');
      const { ANIMALS } = await import('./creatures/data.js');
      const { loadModelOnce } = await import('./creatures/models.js');
      if (which === 'king') { G.floor = 6; this._spawn(spawnMob, true); return 'cursed king'; }
      const bm = /^boss(\d)$/.exec(which);
      if (bm) {
        G.floor = +bm[1];
        const { BOSSES } = await import('./creatures/data.js');
        const md = BOSSES[G.floor - 1].model; await loadModelOnce(md.key, md.url, { toon: true, recolor: md.recolor });
        this._spawn(spawnMob, true); return which;
      }
      const isBoss = which === 'boss';
      if (!isBoss) {
        const a = ANIMALS.find(x => x.key === which); await loadModelOnce(a.key, a.url, { toon: a.toon });
        const { ENEMY_ANIMALS } = await import('./creatures/data.js');
        const orig = Math.random; Math.random = () => ENEMY_ANIMALS.indexOf(a) / ENEMY_ANIMALS.length + .001;
        try { this._spawn(spawnMob, false); } finally { Math.random = orig; }
      } else {
        await loadModelOnce('g_wolf', '/assets/models/animals/Wolf.glb', { toon: true });
        this._spawn(spawnMob, true);
      }
      return 'cursed ' + which;
    },
    _spawn(spawnMob, boss) {
      const fwd = rigFocus.clone().sub(rigPos).setY(0).normalize();
      const pos = rigPos.clone().addScaledVector(fwd, 9); pos.y = 0;
      this._st = { pos, dir: fwd, type: boss ? 'BOSS' : 'MOB', objs: {} };
      spawnMob(this._st, boss);
    },
    /* Intro-Film erneut abspielen (ohne Spielstart danach) */
    async intro() { const f = await import('./story/intro-film.js'); clearAnims(); f.playIntroFilm(() => {}); return 'intro'; },
    hit(frac = .25) { if (G.mob) G.mob.hp = Math.max(1, G.mob.hp - G.mob.max * frac); return G.mob && G.mob.hp; },
    async free() { const mob = await import('./creatures/mob.js'); mob.freeMobVisual(); setTimeout(() => mob.releaseFreedAnimal(), 2600); return 'free'; },
    /* echte Wort-Aufgabe gegen den aktuellen Gegner (Karten-Overlay prüfen) */
    async word() { G.sandbox = false; G.stations = [this._st]; G.stIdx = 0; const sp = await import('./challenges/spell.js'); sp.startWordChallenge('spell'); return 'word'; },
    /* Schatten-Hieb isoliert testen (Manga-Einschlag): __dbg.strike() */
    async strike() {
      G.hearts = 5;
      const mob = await import('./creatures/mob.js');
      const { shadowStrike } = await import('./challenges/blitz.js');
      shadowStrike();
      return 'strike M.group=' + (!!mob.M.group);
    },
    /* Statischer Einschlag-Rahmen für Screenshots: erstarrt + Overlay hält */
    async freeze() {
      const mob = await import('./creatures/mob.js');
      mob.solidify(1); mob.tintRage(1); mob.flashModel(.18);
      const mi = document.getElementById('mangaImpact');
      mi.classList.remove('on'); void mi.offsetWidth; mi.classList.add('on');
      mi.style.animationPlayState = 'paused';
      return 'freeze';
    },
    async unfreeze() {
      const mob = await import('./creatures/mob.js');
      mob.solidify(0); mob.tintRage(0); mob.flashModel(0);
      const mi = document.getElementById('mangaImpact');
      mi.style.animationPlayState = ''; mi.classList.remove('on');
      return 'unfreeze';
    },
    /* Lager-Sichtung mit allen Wächtern (ruhige Sandbox-Lichtung) */
    async camp(n = 6, species) {
      await this._sandbox([0, 3.7, 12], [0, 1.4, 0]);
      const dummy = rigPos.clone(); dummy.set(0, 0, 0);
      G.stations = [{ pos: dummy }]; /* Dummy-Boss-Lichtung als Lager-Zentrum */
      G.trophies = ['🐺', '🐻', '🦊', '🦅', '🦌', '👑'].slice(0, n);
      G.freedSpecies = species || { parrot: 1, flamingo: 1, stork: 1, horse: 1 };
      const { enterCamp } = await import('./world/camp.js');
      enterCamp();
      return 'ok';
    }
  };
}

/* ---------- Loop ---------- */
let lastT = 0;
function frame(t) {
  requestAnimationFrame(frame);
  loop(t);
}
/* Dev-Server: Wenn rAF pausiert (Fenster verdeckt/Tab im Hintergrund),
   treibt ein Timer den Loop weiter – wichtig für automatisierte Tests.
   In Produktion pausiert das Spiel wie gewohnt (Akku!). */
if (import.meta.env.DEV) {
  setInterval(() => { if (performance.now() - lastT > 200) loop(performance.now()); }, 100);
}
function loop(t) {
  const dt = Math.min(.05, (t - lastT) / 1000); lastT = t;
  const time = t / 1000;
  autoGovern(dt);

  /* Startbildschirm: die Welt treibt sanft hinter der Startkarte */
  if (!gameStarted) {
    /* Titel-Flug (AAA 6.1): langsames Gleiten über die Lichtung, der Blick
       schwenkt zur Burg am Horizont und zurück */
    const sw = Math.sin(time * .045);
    rigPos.set(sw * 6, 4.4 + Math.sin(time * .09) * .5, 16 - (Math.sin(time * .03) * .5 + .5) * 7);
    rigFocus.set(sw * 2.5, 3.2 + Math.sin(time * .06) * .4, -12);
  }

  /* Zeitlupe für den Manga-Einschlag: die UMGEBUNG (Mob-Schweben, Partikel,
     Begleiter, Atmosphäre) kriecht, während die choreografierte Angriffs-
     Animation (updateAnims) in Echtzeit weiterläuft → der erstarrte Geist
     wirkt eingefroren, die Welt drumherum in Slow-Motion. */
  const sdt = dt * (G.timeScale ?? 1);
  updateGrass(time);
  updateWater(time);
  updateMob(time, sdt);
  if (gameStarted) updateCompanion(sdt, time);
  updateSky(dt);
  updateScenery(sdt, time, camera, scene.fog.color);
  updateAtmosphere(sdt, time);
  updateCards(dt);
  updatePollen(time, sdt);
  updateShards(sdt);
  /* Snapshot-Iteration: neu gestartete Animationen gehen nie verloren */
  updateAnims(dt);

  birdT -= dt;
  if (birdT < 0) { birdT = 6 + Math.random() * 9; sndBird(); }

  setWandVisible(gameStarted && (G.state === 'travel' || G.state === 'encounter') && !!document.getElementById('hud')?.classList.contains('on'));
  updateWand(dt, G.state === 'travel');
  setPortraitFrame(gameStarted && (G.state === 'travel' || G.state === 'encounter'));
  updateCamera(dt);
  renderFrame();
}

/* ---------- Tap-Routing ---------- */
function onTap(e) {
  ac();
  if (G.mode === 'archery') return; /* Bogenschießen hat eigene Pointer-Logik */
  if (G.busy) return;
  pointer.x = (e.clientX / innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  if (G.mode === 'fish') {
    const hits = raycaster.intersectObjects(fishTargets, true);
    if (hits.length) {
      let o = hits[0].object;
      while (o && !o.userData.syl) o = o.parent;
      if (o) tapFish(o);
    }
    return;
  }
  if (G.mode === 'fireflies') {
    const hits = raycaster.intersectObjects(fireflyTargets, false);
    if (hits.length) tapFirefly(hits[0].object);
    return;
  }
  if (G.mode === 'hopper') { tapHop(); return; } /* ein Tipp = Sprung */
  if (G.mode === 'treasure') {
    const hits = raycaster.intersectObjects(treasureTargets, false);
    if (hits.length) tapLandmark(hits[0].object);
    return;
  }
  if (G.mode === 'camp') {
    const hits = raycaster.intersectObjects(campTargets, true);
    if (hits.length) tapCamp(hits[0].object);
    return;
  }
  if (G.mode === 'befehl') {
    const hits = raycaster.intersectObjects(befehlTargets, true);
    if (hits.length) {
      let o = hits[0].object;
      while (o && !o.userData.color) o = o.parent;
      if (o) tapBefehl(o);
    }
    return;
  }
  if (!G.word) return;
  const hits = raycaster.intersectObjects(cards.filter(r => !r.userData.dead));
  if (hits.length) tapCard(hits[0].object);
}

/* ---------- Start ---------- */
let threeReady = false;
function initThree() {
  if (threeReady) return;
  threeReady = true;
  initRenderer();
  initTextures();
  buildSky();
  buildWand();
  buildGround();
  buildGrass();
  buildPollen();
  loadModels();
  initCameraInput();
  document.querySelector('canvas').addEventListener('pointerdown', onTap);
  requestAnimationFrame(frame);
}

wireOverlays();
initScenes();
loadVoiceManifest();
loadSfx();
/* Lebendiger Startbildschirm: Welt sofort aufbauen, Kamera treibt.
   Natur-Assets zuerst laden, damit schon die Kulisse echt aussieht. */
installHudIcons();
initThree();
/* Lade-Splash (AAA 6.4): Fortschritt der Natur-Modelle, dann weich
   ausblenden – der Titel erscheint erst, wenn die Kulisse steht. */
const splashBar = document.getElementById('splashBar');
loadNature(k => { if (splashBar) splashBar.style.width = Math.round(15 + k * 80) + '%'; }).then(() => {
  planFloor();
  /* Titel: die Burg des Königs steht am Horizont, dorthin geht die Reise */
  if (!gameStarted) setLandmark(6, new THREE.Vector3(0, 0, -1));
  if (splashBar) splashBar.style.width = '100%';
  setTimeout(() => document.getElementById('splash')?.classList.add('done'), 350);
});
/* Titelsong + gesprochene Begrüßung ab der ersten Berührung des
   Startbildschirms (vorher blockiert der Browser Autoplay).
   Audio-First: niemand muss den Startbildschirm LESEN können. */
document.addEventListener('pointerdown', e => {
  if (!document.getElementById('startOv').classList.contains('on')) return;
  playTitleMusic();
  /* nicht über die Begrüßung quatschen, wenn der erste Tap schon startet */
  if (e.target.closest('.profileBtn') || e.target.closest('#startBtn')) return;
  sayStory('narrator', listProfiles().length ? UI_LINES.welcomeBack : UI_LINES.welcomeNew);
}, { once: true });
document.getElementById('hornBtn').addEventListener('click', speakSpell);
addEventListener('pagehide', saveActive);

/* Das aktuelle Gebiet vom Anfang spielen (auch nach Lager-Hub-Verlassen) */
function beginCurrentFloor() {
  const from = G.stations[0] ? G.stations[0].from : null;
  if (from) { rigPos.set(from.x, 3.7, from.z); rigFocus.copy(G.stations[0].pos); rigFocus.y = 2.2; }
  else { rigPos.set(0, 3.7, 14); rigFocus.set(0, 2.2, 0); }
  camPos.copy(rigPos); camFocus.copy(rigFocus);
  G.stIdx = -1;
  announce('GEBIET ' + G.floor, 1200);
  if (innerHeight > innerWidth) setTimeout(() => {
    announce('🔄 Quer halten!', 1600);
    sayStory('narrator', UI_LINES.rotate);
  }, 1600);
  setTimeout(advance, 1400);
}

function startGame(toCamp) {
  /* Doppel-Tap auf Start (pointerdown) startete das Spiel zweimal →
     zwei Intro-Könige, einer blieb für immer stehen */
  if (gameStarted) return;
  ac();
  gameStarted = true;
  playLevelMusic(G.floor);
  startAmbience();
  document.getElementById('startOv').classList.remove('on');
  document.getElementById('hud').classList.add('on');
  initThree();
  /* Schnell-Test: ?gebiet=3 springt direkt in ein Biom */
  const wanted = +(new URLSearchParams(location.search).get('gebiet') || 0);
  if (wanted > 0) G.floor = wanted;
  renderHearts(); renderHUD();
  document.getElementById('floorTag').textContent = 'GEBIET ' + G.floor + ' · ' + biomeFor(G.floor).name;
  rigPos.set(0, 3.7, 14); rigFocus.set(0, 2.2, 0);
  camPos.copy(rigPos); camFocus.copy(rigFocus);
  resetPath(); /* Titel-Kulisse hat den Pfad verschoben */
  planFloor();
  /* Wiedereinstieg direkt INS LAGER (Hub): Minispiele/Tauschplatz/Begleiter.
     „Weiter in den Wald" spielt dann das aktuelle Gebiet vom Anfang. */
  if (toCamp && G.stations.length) {
    const last = G.stations[G.stations.length - 1];
    rigPos.set(last.pos.x, 3.7, last.pos.z + 6); camPos.copy(rigPos);
    G.campReturn = beginCurrentFloor;
    enterCamp();
    return;
  }
  const begin = () => {
    announce('GEBIET ' + G.floor, 1200);
    if (innerHeight > innerWidth) setTimeout(() => {
      announce('🔄 Quer halten!', 1600);
      sayStory('narrator', UI_LINES.rotate);
    }, 1600);
    setTimeout(advance, 2000);
  };
  /* Rahmenhandlung beim allerersten Start dieses Profils: kurzer
     Intro-Film (König, Fluchwelle, Hoffnung) – siehe story/intro-film.js */
  if (!G.seenIntro) {
    playIntroFilm(() => { G.seenIntro = true; saveActive(); begin(); });
  } else begin();
}

/* ---------- Frische Version (nur Produktion) ----------
   Der Server schickt kein Cache-Control → Safari zeigt evtl. eine alte
   index.html. Auf dem Startbildschirm (nie mitten im Spiel) prüfen wir,
   ob es einen neueren Build gibt, und laden dann einmal neu. */
if (import.meta.env.PROD) {
  const checkFresh = async () => {
    if (gameStarted) return;
    try {
      const html = await (await fetch(location.pathname + '?v=' + Date.now(), { cache: 'no-store' })).text();
      const live = (html.match(/assets\/index-[\w-]+\.js/) || [])[0];
      const mine = new URL(import.meta.url).pathname.replace(/^\//, '');
      if (live && live !== mine && sessionStorage.getItem('wl-reloaded') !== live) {
        sessionStorage.setItem('wl-reloaded', live);
        location.reload();
      }
    } catch (e) { /* offline: einfach weiterspielen */ }
  };
  checkFresh();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkFresh(); });
}

/* ---------- Profil-Auswahl (lokale Speicherstände, kein Account) ---------- */
let newPlayerMode = false;
function renderStartProfiles() {
  const list = document.getElementById('profileList');
  const row = document.getElementById('newPlayerRow');
  const btn = document.getElementById('startBtn');
  const profiles = listProfiles();
  list.innerHTML = '';
  profiles.forEach(p => {
    const wrap = document.createElement('div');
    wrap.className = 'profileRow';
    const b = document.createElement('button');
    b.className = 'profileBtn';
    const name = document.createElement('span');
    name.textContent = '▶ ' + p.name;
    const meta = document.createElement('small');
    /* Lese-Rang aus dem Spielstand (Motivation auf dem Startbildschirm) */
    const rank = p.data ? rankFor(masteredFromSave(p.data.learning)).name : '';
    meta.textContent = p.data ? `🏅 ${rank} · Gebiet ${p.data.floor} · 💎 ${p.data.gems}` : 'Neu';
    b.append(name, meta);
    b.addEventListener('pointerdown', () => { selectProfile(p.id); startGame(); });
    wrap.appendChild(b);
    /* Wer schon gespielt hat, darf direkt ins Lager (Minispiele, Tauschplatz,
       Begleiter) – „Weiter in den Wald" startet das aktuelle Gebiet vom Anfang. */
    if (p.data) {
      const camp = document.createElement('button');
      camp.className = 'profileCampBtn';
      camp.textContent = '🏕';
      camp.title = 'Ins Lager';
      camp.addEventListener('pointerdown', e => {
        e.stopPropagation();
        selectProfile(p.id); startGame(true);
      });
      wrap.appendChild(camp);
    }
    list.appendChild(wrap);
  });
  newPlayerMode = !profiles.length;
  row.style.display = newPlayerMode ? 'block' : 'none';
  btn.textContent = newPlayerMode ? "⚔  LOS GEHT'S" : '✨  NEUER WALDLÄUFER';
}
renderStartProfiles();

document.getElementById('startBtn').addEventListener('pointerdown', () => {
  const row = document.getElementById('newPlayerRow');
  const btn = document.getElementById('startBtn');
  if (!newPlayerMode) {
    /* erst Namensfeld einblenden, Start beim zweiten Tap */
    newPlayerMode = true;
    row.style.display = 'block';
    btn.textContent = "⚔  LOS GEHT'S";
    document.getElementById('newName').focus();
    return;
  }
  const name = (document.getElementById('newName').value.trim() || 'WALDLÄUFER')
    .toUpperCase().slice(0, 12);
  createProfile(name);
  startGame();
});
document.getElementById('newName').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('startBtn').dispatchEvent(new Event('pointerdown'));
});
