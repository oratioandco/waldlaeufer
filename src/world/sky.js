/* ---------- Himmel: gemalte Kuppel (AAA Welle 3, 2.4) ----------
   Ein Shader statt Ikosaeder-Wolken: Verlauf mit schmalem Horizont-
   band, Wolkenfeld aus Wert-Noise (zieht langsam), Sonnenscheibe mit
   Hof, Sterne in der Dämmerung. Farben steuert atmosphere.js. */
import * as THREE from 'three';
import { scene, setSunWorld } from '../engine/renderer.js';
import { glowTex } from '../engine/textures.js';
import { camPos } from '../engine/camera.js';

let parts = [];
export let skyMat = null, sunSprite = null;

export function buildSky() {
  skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(0.33, 0.62, 0.94) },
      uHor: { value: new THREE.Color(0.90, 0.96, 1.0) },
      uSunDir: { value: new THREE.Vector3(.6, .7, .3).normalize() },
      uSunCol: { value: new THREE.Color(1, .95, .85) },
      uNight: { value: 0 },
      uT: { value: 0 }
    },
    vertexShader: `varying vec3 vP;
      void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader: `varying vec3 vP;uniform vec3 uTop;uniform vec3 uHor;uniform vec3 uSunDir;uniform vec3 uSunCol;
      uniform float uNight;uniform float uT;
      float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
      float fbm(vec2 p){float a=0.5,s=0.0;for(int i=0;i<4;i++){s+=vn(p)*a;p=p*2.03+vec2(1.7,9.2);a*=0.5;}return s;}
      void main(){
        vec3 d=normalize(vP);
        float y=d.y;
        /* schmales Horizontband, darüber rasch Himmelsblau */
        vec3 col=mix(uHor,uTop,smoothstep(-0.02,0.32,y));
        col=mix(col,uTop*0.82,smoothstep(0.45,1.0,y));
        float sd=max(dot(d,uSunDir),0.0);
        /* Hof um die Sonne färbt den Himmel warm */
        col+=uSunCol*(pow(sd,8.0)*0.25+pow(sd,64.0)*0.35);
        /* Wolken: Ebene über dem Kopf, zieht langsam */
        if(y>0.0){
          vec2 uv=d.xz/(y+0.18)*1.35+vec2(uT*0.012,uT*0.004);
          float n=fbm(uv);
          float m=smoothstep(0.5,0.72,n)*smoothstep(0.0,0.22,y);
          float shade=smoothstep(0.5,0.85,fbm(uv+vec2(0.06,0.04)));
          vec3 lit=mix(vec3(1.0),uSunCol,0.35)*(1.0-uNight*0.75);
          vec3 cc=mix(lit,mix(uHor,uTop,0.4)*0.85,shade*0.55);
          cc+=uSunCol*pow(sd,6.0)*0.4*(1.0-shade);
          col=mix(col,cc,m*0.92);
          /* Sterne in der Dämmerung, hinter den Wolken */
          if(uNight>0.01){
            vec2 g=floor(d.xz/(y+0.3)*90.0);
            float st=step(0.996,h21(g))*(0.6+0.4*sin(uT*2.0+h21(g+3.1)*40.0));
            col+=vec3(st)*uNight*(1.0-m)*smoothstep(0.08,0.3,y);
          }
        }
        /* Sonnenscheibe */
        col=mix(col,uSunCol*1.15+0.15,smoothstep(0.9993,0.9997,sd)*(1.0-uNight*0.6));
        gl_FragColor=vec4(col,1.0);
      }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 20), skyMat);
  sky.userData.followCam = true;
  sky.renderOrder = -10;
  scene.add(sky); parts.push(sky);
  sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xfff6d8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .55 }));
  sunSprite.scale.set(55, 55, 1);
  sunSprite.userData.followCamOffset = new THREE.Vector3(70, 80, 35);
  scene.add(sunSprite); parts.push(sunSprite);
}
const _d = new THREE.Vector3();
export function updateSky(dt) {
  if (skyMat) skyMat.uniforms.uT.value += dt;
  parts.forEach(c => {
    if (c.userData.followCam) { c.position.copy(camPos); return; }
    if (c.userData.followCamOffset) {
      c.position.copy(camPos).add(c.userData.followCamOffset); setSunWorld(c.position);
      if (skyMat) { skyMat.uniforms.uSunDir.value.copy(_d.copy(c.userData.followCamOffset).normalize()); skyMat.uniforms.uSunCol.value.copy(c.material.color); }
    }
  });
}
