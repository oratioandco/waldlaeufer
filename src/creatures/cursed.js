/* =====================================================================
   VERWUNSCHENE TIERE (Prototyp „A", 2026-12)
   Der Gegner ist der FLUCH auf einem echten Tier: das Modell steckt unter
   einer lebendigen Schattenhaut (fließende Schwaden, violetter Rand).
   Jedes richtig gelesene Wort brennt ein Stück Schatten weg – mit
   goldener Glutkante –, bis die echten Farben durchscheinen. Getroffen
   wird nur der Schatten, nie das Tier (Licht wäscht den Fluch ab).
   Wächter tragen zusätzlich die Dornenrüstung des Königs; sie bricht
   phasenweise ab.
   Uniform-Namen (uFlash/uTint/uAmp/uTime) wie beim Blob → die
   vorhandenen Treffer-/Wut-/Manga-Effekte funktionieren unverändert.
   ===================================================================== */
import * as THREE from 'three';
import { scene } from '../engine/renderer.js';
import { glowTex } from '../engine/textures.js';
import { burst } from '../engine/effects.js';
import { toonMat } from '../engine/materials.js';

/* Welche Tiere schon verwunschen statt als Blob erscheinen (Prototyp) */
export const CURSED_KEYS = { horse: true, deer: true, fox: true, g_wolf: true, g_fox: true, g_stag: true, g_bear: true, g_eagle: true };

export const GLSL_CURSE_NOISE = `
  float ch(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
  float cn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
    return mix(mix(mix(ch(i),ch(i+vec3(1,0,0)),f.x),mix(ch(i+vec3(0,1,0)),ch(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(ch(i+vec3(0,0,1)),ch(i+vec3(1,0,1)),f.x),mix(ch(i+vec3(0,1,1)),ch(i+vec3(1,1,1)),f.x),f.y),f.z);}
  float cf(vec3 p){return cn(p)*0.55+cn(p*2.1+3.1)*0.3+cn(p*4.3+7.7)*0.15;}`;

/* Ein Uniform-Satz pro Fluch, von allen Materialien des Modells geteilt */
export function makeCurseUniforms(noiseScale, minY, height) {
  return {
    uCurse: { value: 1.08 },     /* 1.08 = ganz verschattet … -0.08 = frei */
    uTime: { value: 0 },
    uFlash: { value: 0 },
    uTint: { value: 0 },
    uAmp: { value: 1 },          /* Schwaden-Bewegung (Manga-Hieb friert sie ein) */
    uNS: { value: noiseScale },
    uMinY: { value: minY },
    uH: { value: height }
  };
}

function curseMat(src, U) {
  const m = toonMat({ color: src.color ? src.color.getHex() : 0xaaaaaa, side: THREE.DoubleSide });
  m.vertexColors = !!src.vertexColors;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCP=position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vCP;
        uniform float uCurse;uniform float uTime;uniform float uFlash;uniform float uTint;
        uniform float uAmp;uniform float uNS;uniform float uMinY;uniform float uH;
        ${GLSL_CURSE_NOISE}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        vec3 cp=vCP*uNS;
        /* Fluch-Maske: Noise + leichtes Gefälle von unten nach oben →
           der Schatten weicht zuerst an den Hufen/Pfoten, zuletzt am Kopf */
        float hN=clamp((vCP.y-uMinY)/uH,0.0,1.0);
        float n=cf(cp*1.3)*0.78+(1.0-hN)*0.22;
        float freeM=smoothstep(uCurse-0.015,uCurse+0.015,n);
        /* lebendige Schattenhaut: dunkles Violett + aufsteigende Schwaden */
        float flow=cf(cp*2.4+vec3(0.0,-uTime*0.55*uAmp,uTime*0.18*uAmp));
        vec3 shadowC=mix(vec3(0.035,0.025,0.07),vec3(0.20,0.11,0.34),smoothstep(0.42,0.85,flow));
        vec3 Vv=normalize(vViewPosition);
        float fr=pow(1.0-abs(dot(normalize(normal),Vv)),2.2);
        shadowC+=vec3(0.55,0.32,1.0)*fr*0.75;
        /* leuchtende Zauber-Adern im Schatten (wandern langsam) */
        float vein=1.0-smoothstep(0.0,0.035,abs(cf(cp*1.7+vec3(uTime*0.12*uAmp,0.0,0.0))-0.5));
        shadowC+=vec3(0.62,0.30,1.0)*vein*0.9;
        shadowC=mix(shadowC,vec3(0.9,0.12,0.25),uTint*0.45);
        /* goldene Glutkante an der Fluchgrenze */
        float edge=1.0-smoothstep(0.0,0.05,abs(n-uCurse));
        vec3 col=mix(shadowC,gl_FragColor.rgb,freeM);
        col+=vec3(1.0,0.72,0.28)*edge*1.6*step(-0.05,uCurse)*step(uCurse,1.0);
        col=mix(col,vec3(1.0),uFlash);
        gl_FragColor.rgb=col;`);
  };
  m.customProgramCacheKey = () => 'curse';
  return m;
}

/* Reines Schatten-Material (König, Effekte): Fluch-Look ohne Tier darunter */
export function shadowMaterial(U, color = 0x222222) {
  return curseMat({ color: new THREE.Color(color) }, U);
}

/* Modell verfluchen: Materialien tauschen (Originale merken) */
export function applyCurse(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  /* nur Basis-Positionen: computeBoundingBox zählt Morph-Ziele mit (Bär/Adler) */
  root.traverse(o => { if (o.isMesh) box.union(new THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position)); });
  const size = box.getSize(new THREE.Vector3());
  const U = makeCurseUniforms(2.6 / Math.max(size.x, size.y, size.z, 1e-3), box.min.y, Math.max(size.y, 1e-3));
  root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    o.userData.origMat = o.material;
    o.material = Array.isArray(o.material) ? o.material.map(m => curseMat(m, U)) : curseMat(o.material, U);
  });
  return U;
}
export function removeCurse(root) {
  root.traverse(o => {
    if (!o.isMesh || !o.userData.origMat) return;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
    o.material = o.userData.origMat; delete o.userData.origMat;
  });
}

/* ---------- Glühende Augen am Kopf-Knochen ----------
   Zwei weiche Glimmpunkte sagen sofort „verzaubert" – traurig-violett,
   nicht bedrohlich-rot (es ist ein Tier, das Hilfe braucht). Sie hängen
   am Head-Bone und laufen mit der Animation mit; beim Befreien aus. */
export function addCurseEyes(root, color = 0xc79bff) {
  let head = null;
  root.traverse(o => { if (!head && o.isBone && /^head$/i.test(o.name)) head = o; });
  if (!head) return [];
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const h = box.max.y - box.min.y;
  const hp = head.getWorldPosition(new THREE.Vector3());
  /* Blickrichtung: Modell-Front +z (lokal) in Welt */
  const fwd = new THREE.Vector3(0, 0, 1).transformDirection(root.matrixWorld).setY(0).normalize();
  const side = new THREE.Vector3(-fwd.z, 0, fwd.x);
  const eyes = [];
  [-1, 1].forEach(s => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    const sc = h * .09; sp.scale.set(sc, sc, 1);
    sp.position.copy(hp).addScaledVector(fwd, h * .07).addScaledVector(side, s * h * .045).add(new THREE.Vector3(0, h * .03, 0));
    scene.add(sp); sp.updateMatrixWorld(true);
    head.attach(sp);
    eyes.push(sp);
  });
  return eyes;
}
export function removeEyes(eyes) {
  eyes.forEach(e => { e.parent && e.parent.remove(e); e.material.dispose(); });
  eyes.length = 0;
}

/* ---------- Schatten-Schwaden: dunkle Fetzen, die vom Körper aufsteigen ---------- */
export function makeWisps(group, radius, height, n = 22) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: i % 3 ? 0x1a1030 : 0x4a2a7a, transparent: true, opacity: 0, depthWrite: false }));
    sp.userData.seed = Math.random();
    sp.userData.life = Math.random();
    group.add(sp); list.push(sp);
  }
  return {
    list,
    update(dt, strength) {
      list.forEach(sp => {
        const u = sp.userData;
        u.life += dt * (.35 + u.seed * .3);
        if (u.life > 1) { u.life = 0; u.seed = Math.random();
          const a = Math.random() * Math.PI * 2, r = radius * (.3 + Math.random() * .7);
          u.x = Math.cos(a) * r; u.z = Math.sin(a) * r * .6; u.y = height * (.15 + Math.random() * .7); }
        const l = u.life;
        sp.position.set((u.x || 0) + Math.sin(l * 6 + u.seed * 9) * .15, (u.y || 0) + l * 1.6, u.z || 0);
        const s = (.5 + l * 1.3) * (.6 + u.seed * .6);
        sp.scale.set(s, s, 1);
        sp.material.opacity = Math.sin(l * Math.PI) * .55 * strength;
      });
    }
  };
}

/* ---------- Dornenrüstung des Königs (Wächter) ----------
   Dornen sitzen auf der OBERSEITE der aktuellen (gehäuteten) Pose und
   werden an den jeweils stärksten Knochen gehängt → sie laufen mit der
   Animation mit. Kosten: ~30 Kegel, ein geteiltes Material. */
const thornMat = () => new THREE.MeshToonMaterial({ color: 0x1b1226, emissive: 0x3a1460, emissiveIntensity: .6 });
export function buildThorns(root, count = 34) {
  const thorns = [];
  const meshes = [];
  root.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
  if (!meshes.length) return thorns;
  root.updateMatrixWorld(true);
  const mat = thornMat();
  const v = new THREE.Vector3(), nrm = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const box = new THREE.Box3().setFromObject(root);
  const h = box.max.y - box.min.y;
  const cand = [];
  meshes.forEach(mesh => {
    const pos = mesh.geometry.attributes.position, nor = mesh.geometry.attributes.normal;
    const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
    const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    for (let i = 0; i < pos.count; i += 3) {
      mesh.getVertexPosition(i, v); mesh.localToWorld(v);
      nrm.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      if (nrm.y < .45 || v.y < box.min.y + h * .45) continue;
      let best = 0, bi = 0;
      for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > best) { best = w; bi = si.getComponent(i, k); } }
      cand.push({ p: v.clone(), n: nrm.clone(), bone: mesh.skeleton.bones[bi] });
    }
  });
  /* gleichmäßig auswählen, Mindestabstand zwischen Dornen */
  const minD = h * .09;
  for (let tries = 0; tries < cand.length && thorns.length < count; tries++) {
    const c = cand[(Math.random() * cand.length) | 0];
    if (thorns.some(t => t.userData.wp.distanceTo(c.p) < minD)) continue;
    const len = h * (.12 + Math.random() * .14);
    const geo = new THREE.ConeGeometry(len * .22, len, 5);
    geo.translate(0, len / 2, 0);
    const cone = new THREE.Mesh(geo, mat);
    cone.position.copy(c.p);
    const dir = c.n.clone().lerp(up, .45).normalize();
    cone.quaternion.setFromUnitVectors(up, dir);
    cone.userData.wp = c.p;
    cone.castShadow = true;
    scene.add(cone); cone.updateMatrixWorld(true);
    (c.bone || root).attach(cone);
    thorns.push(cone);
  }
  return thorns;
}
/* Einen Teil der Dornen abbrechen (Phase 2 / Befreiung) */
export function breakThorns(thorns, frac) {
  const n = Math.ceil(thorns.length * frac);
  const gone = thorns.splice(0, n);
  const wp = new THREE.Vector3();
  gone.forEach(t => {
    t.getWorldPosition(wp);
    burst(wp, 4, [0x8a5cff, 0x2a1640, 0xffd36a]);
    t.parent && t.parent.remove(t);
    t.geometry.dispose();
  });
}
export function disposeThorns(thorns) {
  breakThorns(thorns, 1);
}
