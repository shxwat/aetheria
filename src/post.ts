import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

/** Contact shading and highlight compression in linear light. */
const Grade = {
  uniforms: {
    tDiffuse: { value: null },
    depthMap: { value: null },
    clip: { value: new T.Vector2() },
    focal: { value: 1 },
    aspect: { value: 1 },
  },
  vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform sampler2D tDiffuse;uniform float aspect;varying vec2 vUv;
  uniform sampler2D depthMap;
  uniform vec2 clip;
  uniform float focal;
  float distanceAt(vec2 uv){
    float d=texture2D(depthMap,uv).r;
    return clip.x*clip.y/mix(clip.y,clip.x,d);
  }
  // Opposing samples cancel the slope of a flat surface. Ignore depth
  // discontinuities beyond the local radius to avoid halos around silhouettes.
  float horizon(vec2 uv,float z,float radius){
    float dz=z-distanceAt(uv);
    return clamp(dz/length(vec2(dz,radius)),-1.,1.)*(1.-smoothstep(.24,.85,abs(dz)));
  }
  float visibility(){
    float z=distanceAt(vUv);
    if(z>90.) return 1.;
    float sum=0.;
    vec2 axis=vec2(1.,0.);
    for(int i=0;i<8;i++){
      float radius=.025+.006*float(i*i);
      vec2 offset=axis*vec2(1./aspect,1.)*min(.05,radius*focal/z);
      sum+=max(0.,horizon(vUv+offset,z,radius)+horizon(vUv-offset,z,radius)-.07);
      axis=mat2(-.737,.676,-.676,-.737)*axis;
    }
    return 1.-min(.54,sum*.085)*(1.-smoothstep(36.,90.,z));
  }
  void main(){
    vec3 c=texture2D(tDiffuse,vUv).rgb;
    float l=dot(c,vec3(.2126,.7152,.0722));
    float mx=max(c.r,max(c.g,c.b));
    c=mix(vec3(l),c,.96)*mix(visibility(),1.,smoothstep(.55,1.5,l));
    // Gentle vignette.
    vec2 q=(vUv-.5)*vec2(aspect,1.);c*=1.-.28*smoothstep(.45,1.15,length(q));
    // Roll off the brightest highlights while retaining shadow detail.
    c/=1.+.44*max(0.,mx-.55);
    gl_FragColor=vec4(c,1.);
  }`,
};

export function createPost(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera) {
  const size = renderer.getDrawingBufferSize(new T.Vector2());
  const target = new T.WebGLRenderTarget(size.x, size.y, { type: T.HalfFloatType, samples: 4 });
  target.depthTexture = new T.DepthTexture(size.x, size.y, T.UnsignedIntType);
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new T.Vector2(size.x, size.y), 0.12, 0.32, 1.7);
  composer.addPass(bloom);
  const grade = new ShaderPass(Grade);
  grade.material.depthWrite = false;
  grade.material.depthTest = false;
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
  return {
    composer,
    resize,
    render: () => {
      grade.uniforms.depthMap.value = composer.readBuffer.depthTexture;
      grade.uniforms.clip.value.set(camera.near, camera.far);
      grade.uniforms.focal.value = camera.projectionMatrix.elements[5] * 0.5;
      composer.render();
    },
  };
}
