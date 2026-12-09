/* =====================================================================
   TERRAIN + SICHTKORRIDOR
   Noise-Hügel, die rund um Pfad-Segmente und Stationslichtungen
   flach maskiert werden, damit nichts die Kamera verdeckt.
   ===================================================================== */
import * as THREE from 'three';
import { scene } from '../engine/renderer.js';
import { toonMat } from '../engine/materials.js';

export function hash3(x, y, z) { let h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); }
function vnoise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash3(ix, 0, iz), b = hash3(ix + 1, 0, iz), c = hash3(ix, 0, iz + 1), d = hash3(ix + 1, 0, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
export function fbm2(x, z) {
  let v = 0, a = .5, fx = x, fz = z;
  for (let k = 0; k < 4; k++) { v += a * vnoise2(fx, fz); fx *= 2.1; fz *= 2.1; a *= .5; }
  return v;
}
export const GLSL_NOISE = `
  float hash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
  float vnoise(vec3 p){
    vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),
                   mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),
                   mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
  }
  float fbm(vec3 p){
    float v=0.0,a=0.5;
    for(int k=0;k<4;k++){v+=a*vnoise(p);p*=2.1;a*=0.5;}
    return v;
  }`;

let ground = null;
export const groundCenter = new THREE.Vector3();
export let clearSegs = [];   // freizuhaltende Pfad-Segmente (inkl. letztem des Vorgebiets)
export let stationsPos = []; // Lichtungs-Zentren freihalten

export function setClearArea(segs, stations) {
  clearSegs = segs;
  stationsPos = stations;
}
export function distToClear(x, z) {
  let m = 1e9;
  const p = new THREE.Vector3(x, 0, z);
  for (const s of clearSegs) {
    const ab = s.b.clone().sub(s.a);
    const t = Math.max(0, Math.min(1, p.clone().sub(s.a).dot(ab) / ab.lengthSq()));
    m = Math.min(m, p.distanceTo(s.a.clone().addScaledVector(ab, t)));
  }
  for (const sp of stationsPos) m = Math.min(m, p.distanceTo(sp));
  return m;
}
export function hillH(x, z) {
  const mask = Math.min(1, Math.max(0, (distToClear(x, z) - 8) / 12));
  return (fbm2(x * .045, z * .045) - .45) * 4.0 * mask;
}

const DEFAULT_GROUND = ['#5c9c44', '#549441', '#6cae50', '#7fbe5d', '#8d9a4c'];

/* BODEN (AAA-Pass 2026-12): echter Waldboden statt Farbrauschen.
   - Detail: CC0-Foto-Textur (Poly Haven „forrest_ground_01") – nur ihre
     HELLIGKEIT wird genutzt, die Farbe kommt aus der Biom-Palette → ein
     Asset für alle sechs Gebiete.
   - Makro-Flecken (Welt-Noise): Moos-/Trocken-Inseln brechen die
     „flache Platte" auf. Alles in einem Toon-Material, keine Zusatz-Pässe.
   Fallback: bis die Textur geladen ist (oder falls sie fehlt) rendert
   der Shader mit neutralem Detail (Grau) – nie schwarz. */
let groundUniforms = null;
function neutralTex() {
  const t = new THREE.DataTexture(new Uint8Array([110, 110, 110, 255]), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true; return t;
}
function hexVec(h) { return new THREE.Color(h); }
export function buildGround() {
  const geo = new THREE.PlaneGeometry(320, 320, 90, 90);
  geo.rotateX(-Math.PI / 2);
  const mat = toonMat({ color: 0xffffff });
  groundUniforms = {
    uDetail: { value: neutralTex() },
    uColA: { value: hexVec(DEFAULT_GROUND[1]) },
    uColB: { value: hexVec(DEFAULT_GROUND[3]) },
    uColC: { value: hexVec(DEFAULT_GROUND[4]) }
  };
  new THREE.TextureLoader().load('/assets/textures/ground-detail.jpg', tx => {
    tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
    tx.anisotropy = 8;
    groundUniforms.uDetail.value = tx;
  });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, groundUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGW=(modelMatrix*vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vGW;
        uniform sampler2D uDetail;uniform vec3 uColA;uniform vec3 uColB;uniform vec3 uColC;
        /* Mittelwert der Textur-Helligkeit 0.523; tiefe Mips streuen nur ±0.01–0.016 → stark spreizen */
        float macro(vec2 uv,float bias,float k){return clamp((dot(texture2D(uDetail,uv,bias).rgb,vec3(0.3,0.59,0.11))-0.523)*k+0.5,0.0,1.0);}`)
      .replace('#include <map_fragment>', `
        vec2 wp=vGW.xz;
        /* Makro-Flecken aus tiefen Mip-Stufen der Detail-Textur: kostet
           zwei Texture-Reads statt sechs Noise-Auswertungen (alte iPads) */
        float m1=macro(wp*0.0071+vec2(0.31,0.57),6.0,15.0);
        float m2=macro(wp*0.023+vec2(0.71,0.13),5.0,16.0);
        vec3 base=mix(uColA,uColB,smoothstep(0.32,0.72,m1));
        base=mix(base,uColC,smoothstep(0.55,0.82,m2)*0.6);
        /* ein Detail-Read; die Makro-Flecken brechen die Kachelung auf */
        float dl=dot(texture2D(uDetail,wp*0.19).rgb,vec3(0.3,0.59,0.11))/0.523;
        /* Detail-Kontrast in der Ferne abflachen (Moiré/Flimmern) */
        float far=smoothstep(18.0,70.0,length(vGW-cameraPosition));
        dl=mix(dl,1.0,far*0.65);
        diffuseColor.rgb*=base*clamp(0.35+dl*0.72,0.3,1.45)*mix(0.88,1.04,m1);`);
  };
  ground = new THREE.Mesh(geo, mat);
  ground.receiveShadow = true;
  scene.add(ground);
}
/* Weg/Lichtungs-Scheiben bekommen dieselbe Foto-Körnung in Weltkoordinaten
   → Weg und Boden lesen sich als EINE Oberfläche (statt heller Decal-Fläche).
   dark < 1 dunkelt die (sonst fast weiße) Canvas-Basis ab. */
export function applyGroundDetail(mat, dark = .72) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uDetail = groundUniforms.uDetail;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGW=(modelMatrix*vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGW;uniform sampler2D uDetail;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float pd=dot(texture2D(uDetail,vGW.xz*0.31).rgb,vec3(0.3,0.59,0.11))/0.523;
        diffuseColor.rgb*=${dark.toFixed(3)}*clamp(0.55+pd*0.5,0.45,1.3);`);
  };
  mat.customProgramCacheKey = () => 'groundDetail' + dark;
  return mat;
}
export function setGroundPalette(palette) {
  if (!groundUniforms) return;
  groundUniforms.uColA.value.set(palette[1]);
  groundUniforms.uColB.value.set(palette[3]);
  groundUniforms.uColC.value.set(palette[4]);
}
export function reshapeGround() {
  const geo = ground.geometry;
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) + groundCenter.x, wz = pos.getZ(i) + groundCenter.z;
    pos.setY(i, hillH(wx, wz));
    uv.setXY(i, wx * .07, wz * .07);
  }
  pos.needsUpdate = true; uv.needsUpdate = true;
  geo.computeVertexNormals();
  ground.position.set(groundCenter.x, 0, groundCenter.z);
}
