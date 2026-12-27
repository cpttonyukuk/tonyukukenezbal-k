import * as THREE from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { A } from './materials.js';
// Düzlem yansımalı deniz: iki ölçekli dalga, sığ su rengi, kıyı köpüğü.
export function createSea(scene, sunDir, size) {
  const w = new Water(new THREE.PlaneGeometry(50000, 50000), { textureWidth: size, textureHeight: size, waterNormals: A.waterN, sunDirection: sunDir.clone(), sunColor: 0xfff0d8, waterColor: 0x0a3440, distortionScale: 2.6, fog: true });
  const m = w.material, u = m.uniforms; u.mirrorSampler.value.type = THREE.HalfFloatType;
  Object.assign(u, { shore: { value: null }, box: { value: new THREE.Vector4(0, 0, 1, 1) }, skyCol: { value: new THREE.Color(0.42, 0.52, 0.66) }, mirror: { value: 1 } });
  m.fragmentShader = m.fragmentShader.replace('uniform vec3 waterColor;', 'uniform vec3 waterColor; uniform sampler2D shore; uniform vec4 box; uniform vec3 skyCol; uniform float mirror;')
    .replace(/void main\(\) \{[\s\S]*$/, `void main() {
      #include <logdepthbuf_fragment>
      vec3 toEye = eye - worldPosition.xyz; float dist = length(toEye); vec3 E = toEye / dist; vec2 p = worldPosition.xz;
      vec2 n1 = texture2D(normalSampler, p/11.+vec2(time*.021,time*.013)).xy-.5, n2 = texture2D(normalSampler, p.yx/4.3-vec2(time*.03,time*.017)).xy-.5, n3 = texture2D(normalSampler, p/47.+vec2(-time*.006,time*.008)).xy-.5, n4=texture2D(normalSampler,p/310.+time*.001).xy-.5;
      float fd = 1./(1.+dist*.012); vec2 s = n1*.62+n2*.4*fd+n3*.75+n4*.35; s *= mix(.34,.95,fd);
      vec3 N = normalize(vec3(s.x, 1., s.y));
      vec2 q = (p-box.xy)/(box.zw-box.xy); float sh = (q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.) ? texture2D(shore, q).r : 0.;
      vec2 dis = N.xz*(.012+1.1/max(dist,3.))*distortionScale*.6; dis.y = abs(dis.y);
      vec3 refl = mix(skyCol, texture2D(mirrorSampler, mirrorCoord.xy/mirrorCoord.w + vec2(dis.x,dis.y)).rgb, mirror);
      float th = max(dot(E,N),0.); float F = .02+.98*pow(1.-th,5.); F = min(F, .72);
      vec3 H = normalize(sunDirection+E); float sp = pow(max(dot(N,H),0.),mix(240.,900.,fd)); float shd = getShadowMask();
      vec3 deep = waterColor*(.55+.6*max(dot(sunDirection,N),0.)); vec3 shallow = vec3(.055,.21,.215);
      vec3 body = mix(deep, shallow, smoothstep(.05,.46,sh)*.85); body += vec3(.01,.05,.045)*max(0.,s.x+s.y+.12); body *= mix(.55,1.,shd);
      vec3 c = mix(body, refl, F) + sunColor*sp*1.6*shd;
      float wv = sin(sh*46.-time*1.1+texture2D(normalSampler,p/23.).x*7.); float fo = smoothstep(.33,.5,sh)*smoothstep(.25,.95,wv*.5+.5+texture2D(normalSampler,p/3.1+time*.01).y*.5-.25)*smoothstep(.42,.62,texture2D(normalSampler,p/1.7-time*.02).x-.01+.09*smoothstep(.45,.52,sh));
      c = mix(c, vec3(.82,.86,.87)*mix(.6,1.,shd), clamp(fo,0.,.62));
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`);
  w.rotation.x = -Math.PI / 2; w.receiveShadow = true; scene.add(w);
  const inner = w.onBeforeRender; let frame = -1; w.hideInMirror = [];
  w.tick = 0; w.useMirror = true;
  w.onBeforeRender = (r, s, c) => { u.eye.value.setFromMatrixPosition(c.matrixWorld); if (!w.useMirror || frame === w.tick || s.overrideMaterial) return; frame = w.tick; const v = w.hideInMirror.map((o) => o.visible); w.hideInMirror.forEach((o) => { o.visible = false; }); inner(r, s, c); w.hideInMirror.forEach((o, i) => { o.visible = v[i]; }); };
  w.setShore = ({ data, n, box }) => { if (u.shore.value) u.shore.value.dispose(); const t = new THREE.DataTexture(data, n, n, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; u.shore.value = t; u.box.value.set(...box); };
  w.setMirror = (on) => { w.useMirror = on; u.mirror.value = on ? 1 : 0; };
  return w;
}
