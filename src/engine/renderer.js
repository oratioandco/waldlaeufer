/* =====================================================================
   RENDERER + POST (Bloom/ACES)
   Portiert von Three.js r128: ColorManagement aus + lineare Ausgabe +
   Lichtintensitäten ×π stellen den r128-Look unter aktuellem Three wieder
   her (seit r155 physikalisches Lichtmodell, seit r152 Color Management).
   ===================================================================== */
import * as THREE from 'three';
import { QUALITY, qTier, effectivePR } from './quality.js';

THREE.ColorManagement.enabled = false;

export let scene = null, camera = null, renderer = null, sun = null, sunTarget = null, hemi = null, torch = null;
export let raycaster = null, pointer = null;

let rtScene = null, rtA = null, rtB = null, postCam = null, postScene = null, postQuad = null;
let brightMat = null, blurMat = null, compMat = null;

export function initRenderer() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fd4f5);
  scene.fog = new THREE.Fog(0xcfe9fb, 36, 100);

  camera = new THREE.PerspectiveCamera(56, innerWidth / innerHeight, .1, 180);

  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance',
    /* nur DEV: hält den Zeichenpuffer fürs Screenshot-Greifen (canvas.toDataURL) */
    preserveDrawingBuffer: !!import.meta.env.DEV });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(effectivePR());
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);

  hemi = new THREE.HemisphereLight(0xcfe6ff, 0x77995a, .85 * Math.PI);
  scene.add(hemi);
  sun = new THREE.DirectionalLight(0xfff1cf, 1.35 * Math.PI);
  sun.position.set(24, 36, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -26; sun.shadow.camera.right = 26;
  sun.shadow.camera.top = 26; sun.shadow.camera.bottom = -26;
  sun.shadow.camera.near = 2; sun.shadow.camera.far = 110;
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  sunTarget = new THREE.Object3D(); scene.add(sunTarget);
  sun.target = sunTarget;

  /* „Unsichtbare Fackel": warmes Licht am Spieler, das den Pfad & befreite
     Tiere in dunklen Gebieten erhellt. Position folgt rigPos im Loop;
     Intensität wird je nach Tageszeit/Biom-Dunkelheit hochgeregelt. */
  torch = new THREE.PointLight(0xffd39a, 0, 24, 1.6);
  torch.castShadow = false;
  scene.add(torch);

  raycaster = new THREE.Raycaster(); pointer = new THREE.Vector2();
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    setupRT();
  });

  setupPost();
}

/* ---------- Post ---------- */
function setupPost() {
  postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  postScene = new THREE.Scene();
  brightMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 vUv;uniform sampler2D tDiffuse;
      void main(){
        vec3 c=min(texture2D(tDiffuse,vUv).rgb,vec3(1.6));
        float l=dot(c,vec3(0.299,0.587,0.114));
        gl_FragColor=vec4(c*smoothstep(0.85,1.3,l)*0.8,1.0);
      }`});
  blurMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2(1, 0) }, uRes: { value: new THREE.Vector2(1, 1) } },
    vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 vUv;uniform sampler2D tDiffuse;uniform vec2 uDir;uniform vec2 uRes;
      void main(){
        vec2 px=uDir/uRes;
        vec3 c=texture2D(tDiffuse,vUv).rgb*0.227;
        c+=texture2D(tDiffuse,vUv+px*1.384).rgb*0.316;
        c+=texture2D(tDiffuse,vUv-px*1.384).rgb*0.316;
        c+=texture2D(tDiffuse,vUv+px*3.230).rgb*0.070;
        c+=texture2D(tDiffuse,vUv-px*3.230).rgb*0.070;
        gl_FragColor=vec4(c,1.0);
      }`});
  /* FARB-GRADE (AAA-Pass 2026-12): Die Welt ist in Anzeige-Werten
     gestaltet (ColorManagement aus). Früher lief ACES direkt auf diesen
     Werten → Schatten wurden angehoben (0.2 → 0.32) = „milchiges" Bild.
     Jetzt: linearisieren → Belichtung → Filmkurve → zurück nach sRGB.
     Ergebnis: satte Schatten, weich abrollende Lichter, mehr Tiefe.
     uGrade (Lift/Gamma/Gain-Tönung) + uSat kommen pro Biom/Tageszeit
     aus atmosphere.js. Kostet nichts extra (ein Pass, wie vorher). */
  compMat = new THREE.ShaderMaterial({
    uniforms: { tScene: { value: null }, tBloom: { value: null }, uBloom: { value: 1 },
      uExposure: { value: 0.74 }, uSat: { value: 1.04 },
      uLift: { value: new THREE.Color(0, 0, 0) }, uGain: { value: new THREE.Color(1, 1, 1) },
      uSun: { value: new THREE.Vector2(.5, 1.2) }, uRays: { value: 0 }, uRayCol: { value: new THREE.Color(1, .9, .7) } },
    vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 vUv;uniform sampler2D tScene;uniform sampler2D tBloom;uniform float uBloom;
      uniform float uExposure;uniform float uSat;uniform vec3 uLift;uniform vec3 uGain;
      uniform vec2 uSun;uniform float uRays;uniform vec3 uRayCol;
      vec3 aces(vec3 x){
        return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0);
      }
      void main(){
        vec3 c=texture2D(tScene,vUv).rgb;
        /* Gamma 2.0 statt 2.2: Quadrat/Wurzel statt pow() – billiger auf
           alten iPad-GPUs, optisch praktisch gleich */
        c=max(c,0.0);
        vec3 b=texture2D(tBloom,vUv).rgb;
        vec3 lin=c*c+b*b*0.9*uBloom;
        /* Gottesstrahlen (AAA 1.6): radialer Blur der hellen Bloom-Maske
           Richtung Sonne – Bäume schneiden Schatten-Speichen hinein.
           10 Taps auf dem Viertel-Puffer, nur HOCH/ULTRA. */
        if(uRays>0.001){
          vec2 dlt=(uSun-vUv)*0.085; vec2 q=vUv; float acc=0.0; float wgt=1.0;
          for(int i=0;i<10;i++){ q+=dlt; vec3 s=texture2D(tBloom,q).rgb; acc+=dot(s,vec3(0.33))*wgt; wgt*=0.86; }
          float fall=1.0-smoothstep(0.0,0.95,distance(vUv,uSun));
          lin+=uRayCol*acc*0.11*uRays*fall;
        }
        lin*=uGain;
        lin=aces(lin*uExposure*1.55);
        c=sqrt(lin);
        c=c+uLift*(1.0-c);
        float l=dot(c,vec3(0.2126,0.7152,0.0722));
        c=clamp(mix(vec3(l),c,uSat),0.0,1.0);
        float d=distance(vUv,vec2(0.5));
        c*=1.0-smoothstep(0.5,0.95,d)*0.38;
        gl_FragColor=vec4(c,1.0);
      }`});
  postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), compMat);
  postScene.add(postQuad);
  setupRT();
}
/* Sonne für die Strahlen: Weltposition (sky.js) + Stärke (atmosphere.js) */
const _sv = new THREE.Vector3(); let raysK = 0;
export function setSunWorld(p) { _sv.copy(p); }
export function setRays(k, col) { raysK = k; if (col && compMat) compMat.uniforms.uRayCol.value.copy(col); }
/* Farb-Grade pro Biom/Tageszeit (von atmosphere.js) */
export function setGrade(exposure, sat, lift) {
  if (!compMat) return;
  compMat.uniforms.uExposure.value = exposure;
  compMat.uniforms.uSat.value = sat;
  if (lift) compMat.uniforms.uLift.value.copy(lift);
}
export function setupRT() {
  if (!renderer || !blurMat) return;
  const pr = effectivePR();
  const w = Math.max(2, Math.floor(innerWidth * pr)), h = Math.max(2, Math.floor(innerHeight * pr));
  if (rtScene) rtScene.dispose(); if (rtA) rtA.dispose(); if (rtB) rtB.dispose();
  /* HDR-Szenenpuffer: Werte > 1 (Sonne ×π auf hellem Boden) überleben bis
     zur Filmkurve statt im 8-Bit-Puffer hart wegzuclippen. Nur HOCH/ULTRA
     (Bandbreite!), darunter 8 Bit – LIGHT_GAIN hält das Clipping dort klein. */
  const hdr = QUALITY[qTier].bloom && renderer.capabilities.isWebGL2 && (renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float'));
  /* MSAA (AAA 1.5): die Szene läuft in ein Render-Target, das Canvas-
     Antialiasing greift dort nicht. Ab MITTEL 4× MSAA (auf Kachel-GPUs
     der iPads günstig), darunter ohne. */
  const samples = renderer.capabilities.isWebGL2 && qTier >= 2 ? 4 : 0;
  rtScene = new THREE.WebGLRenderTarget(w, h, { type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, samples });
  rtA = new THREE.WebGLRenderTarget(w >> 2, h >> 2);
  rtB = new THREE.WebGLRenderTarget(w >> 2, h >> 2);
  blurMat.uniforms.uRes.value.set(w >> 2, h >> 2);
}
export function renderFrame() {
  const useBloom = QUALITY[qTier].bloom;
  if (useBloom) {
    renderer.setRenderTarget(rtScene); renderer.render(scene, camera);
    postQuad.material = brightMat; brightMat.uniforms.tDiffuse.value = rtScene.texture;
    renderer.setRenderTarget(rtA); renderer.render(postScene, postCam);
    postQuad.material = blurMat; blurMat.uniforms.tDiffuse.value = rtA.texture;
    blurMat.uniforms.uDir.value.set(1, 0);
    renderer.setRenderTarget(rtB); renderer.render(postScene, postCam);
    blurMat.uniforms.tDiffuse.value = rtB.texture;
    blurMat.uniforms.uDir.value.set(0, 1);
    renderer.setRenderTarget(rtA); renderer.render(postScene, postCam);
    postQuad.material = compMat;
    compMat.uniforms.tScene.value = rtScene.texture;
    compMat.uniforms.tBloom.value = rtA.texture;
    compMat.uniforms.uBloom.value = 1;
    {
      const v = _sv.clone().project(camera);
      const on = v.z < 1 && Math.abs(v.x) < 1.8 && v.y > -1.2;
      compMat.uniforms.uSun.value.set(v.x * .5 + .5, v.y * .5 + .5);
      compMat.uniforms.uRays.value = on ? raysK : 0;
    }
    renderer.setRenderTarget(null); renderer.render(postScene, postCam);
  } else {
    renderer.setRenderTarget(rtScene); renderer.render(scene, camera);
    postQuad.material = compMat;
    compMat.uniforms.tScene.value = rtScene.texture;
    compMat.uniforms.tBloom.value = rtScene.texture;
    compMat.uniforms.uBloom.value = 0;
    compMat.uniforms.uRays.value = 0;
    renderer.setRenderTarget(null); renderer.render(postScene, postCam);
  }
}
