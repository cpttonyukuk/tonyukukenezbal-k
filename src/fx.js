import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
const GRADE = { uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){vec3 c=texture2D(tDiffuse,vUv).rgb; float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.13); c=mix(c,c*c*(3.-2.*c),.22); c*=mix(vec3(.985,.995,1.02),vec3(1.025,1.,.965),l); vec2 d=vUv-.5; c*=1.-dot(d,d)*.34; gl_FragColor=vec4(c,1.);}' };
export function createFx(renderer, scene, camera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2()), rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  const comp = new EffectComposer(renderer, rt), W = innerWidth, H = innerHeight, noAO = [];
  comp.addPass(new RenderPass(scene, camera));
  const ao = new GTAOPass(scene, camera, W, H); ao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 1.2, scale: 1.15, samples: 12, screenSpaceRadius: false }); ao.blendIntensity = 0.9;
  const ov = ao.overrideVisibility.bind(ao), rs = ao.restoreVisibility.bind(ao); ao.overrideVisibility = () => { ov(); noAO.forEach((o) => { o.userData.vis = o.visible; o.visible = false; }); }; ao.restoreVisibility = () => { rs(); noAO.forEach((o) => { o.visible = o.userData.vis; }); };
  comp.addPass(ao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.14, 0.5, 1.0); comp.addPass(bloom);
  comp.addPass(new OutputPass()); comp.addPass(new ShaderPass(GRADE));
  return { comp, ao, bloom, noAO, render: () => comp.render(), resize() { comp.setPixelRatio(renderer.getPixelRatio()); comp.setSize(innerWidth, innerHeight); } };
}
