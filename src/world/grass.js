/* ---------- Instanziertes Shader-Gras mit Wind-Sway ---------- */
import * as THREE from 'three';
import { scene } from '../engine/renderer.js';
import { QUALITY, qTier } from '../engine/quality.js';
import { hash3, hillH } from './terrain.js';

export let grassMesh = null;
let grassMat = null;
const grassMax = 13000;
let placed = 0;
export function grassPlaced() { return placed; }

export function buildGrass() {
  /* AAA-Pass 2026-12: kürzere, gebogene Halme statt hoher Dreieck-Spieße.
     - Klinge 0.62 m (vorher 0.95) mit 4 Segmenten → echte Biegung nach vorn
     - Farbe: Welt-Noise mischt Flecken (satter/trockener), Wurzel dunkel
       (Kontaktschatten/AO), Spitze heller, Gegenlicht schimmert durch
     - Rückseite etwas dunkler (gl_FrontFacing) → Volumen statt Papier */
  const blade = new THREE.PlaneGeometry(.085, .62, 1, 4);
  blade.translate(0, .31, 0);
  grassMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: false,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Vector3(.18, .40, .14) },
      uColB: { value: new THREE.Vector3(.49, .76, .30) },
      /* Licht & Nebel von der Atmosphäre – Gras leuchtet sonst
         konstant hell in der Dämmerung */
      uDim: { value: 1 },
      uSunDir: { value: new THREE.Vector3(.5, .7, .3) },
      uFogColor: { value: new THREE.Color(0xcfe9fb) },
      uFogNear: { value: 36 },
      uFogFar: { value: 100 }
    },
    vertexShader: `
      uniform float uTime;
      varying float vH;varying float vJ;varying float vDepth;varying float vPatch;varying vec3 vWP;
      float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
        return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
      void main(){
        vec3 p=position;
        float t=position.y/0.62;
        /* Spitze: Breite nimmt nach oben ab → Halm statt Band */
        p.x*=1.0-t*0.85;
        /* Biegung nach vorn (lokal +z), quadratisch → natürlicher Bogen */
        p.z+=t*t*0.16;
        vec4 wp=instanceMatrix*vec4(p,1.0);
        vec3 root=(instanceMatrix*vec4(0.0,0.0,0.0,1.0)).xyz;
        float j=fract(sin(dot(root.xz,vec2(12.98,78.23)))*43758.5);
        vJ=j;
        vPatch=n2(root.xz*0.11)*0.7+n2(root.xz*0.37+5.0)*0.3;
        /* Wind: großräumige Böen-Welle + feines Zittern */
        float gust=sin(uTime*0.9+root.x*0.08+root.z*0.05)*0.5+0.5;
        float sway=(sin(uTime*1.9+root.x*0.6+root.z*0.8+j*6.28)*0.07+gust*0.11)*t*t;
        wp.x+=sway;wp.z+=sway*0.6;
        vH=t;
        vWP=wp.xyz;
        vec4 mv=viewMatrix*modelMatrix*wp;
        vDepth=-mv.z;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      varying float vH;varying float vJ;varying float vDepth;varying float vPatch;varying vec3 vWP;
      uniform vec3 uColA;uniform vec3 uColB;uniform vec3 uSunDir;
      uniform float uDim;uniform vec3 uFogColor;
      uniform float uFogNear;uniform float uFogFar;
      void main(){
        /* Flecken: satte und trockene Inseln */
        vec3 lush=mix(uColA,uColB,0.55);
        vec3 dry=mix(uColB,vec3(dot(uColB,vec3(0.33)))*vec3(1.15,1.05,0.7),0.45);
        vec3 tipC=mix(lush,dry,smoothstep(0.45,0.75,vPatch));
        vec3 c=mix(mix(uColA,uColB,0.35)*0.85,tipC*1.08,smoothstep(0.0,0.8,vH));
        /* Gegenlicht: Spitzen schimmern, wenn man Richtung Sonne schaut */
        vec3 V=normalize(cameraPosition-vWP);
        float back=pow(max(dot(-V,normalize(uSunDir)),0.0),3.0)*vH*vH;
        c+=tipC*back*0.55;
        c*=(0.86+vJ*0.26)*(gl_FrontFacing?1.0:0.84)*uDim;
        float f=smoothstep(uFogNear,uFogFar,vDepth);
        c=mix(c,uFogColor,f);
        gl_FragColor=vec4(c,1.0);
      }`
  });
  grassMesh = new THREE.InstancedMesh(blade, grassMat, grassMax);
  grassMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  grassMesh.frustumCulled = false;
  scene.add(grassMesh);
}
export function scatterGrass(segs) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();
  let i = 0;
  /* round-robin über die Segmente: senkt der AUTO-Governor die
     Instanzzahl, dünnt das Gras ÜBERALL gleichmäßig aus, statt ganze
     Bereiche schlagartig zu leeren */
  const meta = segs.map(seg => {
    const dir = seg.b.clone().sub(seg.a), len = dir.length(); dir.normalize();
    return { seg, dir, len, lat: new THREE.Vector3(-dir.z, 0, dir.x) };
  });
  const per = Math.ceil(grassMax / segs.length);
  outer:
  for (let k = 0; k < per; k++) {
    for (const { seg, dir, len, lat } of meta) {
      if (i >= grassMax) break outer;
      const d = hash3(i, 1, 2) * len;
      const side = hash3(i, 3, 4) < .5 ? -1 : 1;
      const off = 1.2 + Math.pow(hash3(i, 5, 6), 0.85) * 15;
      const p = seg.a.clone().addScaledVector(dir, d).addScaledVector(lat, side * off);
      const y = hillH(p.x, p.z);
      e.set((hash3(i, 7, 8) - .5) * .3, hash3(i, 9, 10) * 6.28, (hash3(i, 11, 12) - .5) * .3);
      q.setFromEuler(e);
      const sc = .65 + hash3(i, 13, 14) * .75;
      s.set(sc, sc, sc);
      m.compose(new THREE.Vector3(p.x, y, p.z), q, s);
      grassMesh.setMatrixAt(i, m);
      i++;
    }
  }
  placed = i;
  grassMesh.count = Math.min(i, QUALITY[qTier].grass);
  grassMesh.instanceMatrix.needsUpdate = true;
}
export function updateGrass(time) {
  if (grassMat) grassMat.uniforms.uTime.value = time;
}
export function setGrassColors(a, b) {
  if (!grassMat) return;
  grassMat.uniforms.uColA.value.set(a[0], a[1], a[2]);
  grassMat.uniforms.uColB.value.set(b[0], b[1], b[2]);
}
/* von der Atmosphäre pro Frame: Lichtfaktor + aktueller Nebel */
export function setGrassEnv(dim, fogColor, fogNear, fogFar, sunPos) {
  if (!grassMat) return;
  if (sunPos) grassMat.uniforms.uSunDir.value.copy(sunPos).normalize();
  grassMat.uniforms.uDim.value = dim;
  grassMat.uniforms.uFogColor.value.copy(fogColor);
  grassMat.uniforms.uFogNear.value = fogNear;
  grassMat.uniforms.uFogFar.value = fogFar;
}
