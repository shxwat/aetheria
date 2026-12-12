import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

/** Storybook grade: warm highlights, rose-lilac shadows, richer greens, soft vignette. */
const Grade = {
  uniforms: { tDiffuse: { value: null }, aspect: { value: 1 } },
  vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform sampler2D tDiffuse;uniform float aspect;varying vec2 vUv;
  void main(){
    vec3 c=texture2D(tDiffuse,vUv).rgb;
    float l=dot(c,vec3(.2126,.7152,.0722));
    // Vibrance: saturate muted colours more than already-vivid ones.
    float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b)),sat=(mx-mn)/(mx+1e-4);
    c=mix(vec3(l),c,1.+.42*(1.-sat));
    // Split toning in linear light.
    float hi=smoothstep(.25,1.4,l),lo=1.-smoothstep(.0,.35,l);
    c*=mix(vec3(1.),vec3(1.06,.99,.90),hi);
    c+=vec3(.012,.003,.020)*lo;
    // Gentle vignette.
    vec2 q=(vUv-.5)*vec2(aspect,1.);c*=1.-.28*smoothstep(.45,1.15,length(q));
    gl_FragColor=vec4(c,1.);
  }`,
};

export function createPost(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera) {
  const size = renderer.getDrawingBufferSize(new T.Vector2());
  const target = new T.WebGLRenderTarget(size.x, size.y, { type: T.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new T.Vector2(size.x, size.y), 0.4, 0.5, 1.35);
  composer.addPass(bloom);
  const grade = new ShaderPass(Grade);
  composer.addPass(grade);
  composer.addPass(new OutputPass());
  // Anti-alias after tone mapping so bright windows beside dark timber do not crawl as the camera moves.
  composer.addPass(new SMAAPass());
  const resize = () => {
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(innerWidth, innerHeight);
    grade.uniforms.aspect.value = innerWidth / innerHeight;
  };
  resize();
  return { composer, resize, render: () => composer.render() };
}
