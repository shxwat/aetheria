import { createRandom } from './random';
import * as T from 'three';

/** Moon position over the eastern range. */
export const moonDirection = new T.Vector3(0.56, 0.245, -0.81).normalize();
/** Key light azimuth matches the panorama. */
export const sunLight = new T.Vector3(66, 46, -30);
export const hazeColor = new T.Color('#efc6b4');

const glsl = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<6;i++){s+=a*vnoise(p);p=m*p;a*=.5;}return s;}
`;

export function goldenSky(scene: T.Scene) {
  const uniforms = {
    panorama: { value: scene.environment },
    yaw: { value: scene.environmentRotation.y },
    night: { value: 0 },
    time: { value: 0 },
    sun: { value: moonDirection.clone() },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `varying vec3 dir;void main(){dir=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,
    fragmentShader: `uniform sampler2D panorama; uniform float yaw, night, time;uniform vec3 sun;varying vec3 dir;${glsl}
    void main(){
      vec3 d=normalize(dir);float h=d.y, y=max(h,0.);
      vec2 uv=vec2((atan(d.z,d.x)+yaw)*.15915494+.5,asin(clamp(h,0.,1.))*.31830989+.5);
      vec3 sky=texture2D(panorama,uv).rgb;
      vec3 col=sky*vec3(1.25,1.08,.95);
      col=mix(vec3(.82,.76,.65),col,smoothstep(-.025,.09,h));
      if(night > .001){
        vec3 dusk=mix(vec3(.32,.07,.19),vec3(.023,.031,.126),smoothstep(.01,.32,y));
        dusk=mix(dusk,vec3(.003,.006,.04),smoothstep(.28,.8,y));
        // Project onto a plane below the sphere to avoid a seam through the stars.
        vec2 cell=d.xz/(1.+y)*320.;
        float seed=h21(floor(cell));
        float spark=1.-smoothstep(.0,.13,length(fract(cell)-.5));
        dusk+=vec3(.8,.9,1.)*spark*step(.966,seed)*(.9+.55*sin(seed*425.+time*1.8));
        // Two folded curtains with fine vertical rays and a luminous lower edge.
        float a=atan(d.x,-d.z);
        for(int i=0;i<2;i++){
          float u=a+float(i)*1.7;
          float fold=sin(4.*u+time*.13)+.42*sin(11.*u-time*.16);
          float edge=.27+.095*fold+.08*float(i)+.022*sin(23.*u+fold);
          float v=h-edge;
          float ray=vnoise(vec2(140.*u+fold*4.,time*.26));
          float veil=smoothstep(-.025,.015,v)*exp(-max(v,0.)*12.)*(.4+.6*ray);
          dusk+=mix(vec3(.012,.55,.42),vec3(.28,.055,.56),smoothstep(.0,.16,v))*veil;
        }
        dusk=mix(dusk,vec3(.11,.10,.19),smoothstep(.33,1.7,sky.g)*.35);
        float r=length(d-sun);
        dusk+=vec3(.19,.32,.72)*exp(-r*14.);
        float maria=fbm((d.xy-sun.xy)*85.);
        dusk+=vec3(.79,.99,1.28)*(.15+1.45*maria)*(1.-smoothstep(.048,.049,r));
        col=mix(col,dusk,night);
      }
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const dome = new T.Mesh(new T.SphereGeometry(480, 48, 32), material);
  dome.frustumCulled = false;
  dome.renderOrder = -1000;
  scene.add(dome);
  scene.background = new T.Color('#f2c2a8');
  scene.fog = new T.FogExp2(hazeColor, 0.0019);
  return (t: number, night: number) => {
    uniforms.night.value = night;
    uniforms.time.value = t;
  };
}

/** Soft billboard cloud puffs: mist that wraps the castle crag and the mountain feet. */
export function mistBanks(scene: T.Scene, spots: [number, number, number, number][]) {
  const rand = createRandom(91);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 14; i++) {
    const x = 40 + rand() * 48,
      y = 52 + rand() * 26,
      r = 12 + rand() * 14;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,248,242,.55)');
    gr.addColorStop(1, 'rgba(255,248,242,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  const material = new T.SpriteMaterial({
    map,
    color: '#fff1ea',
    transparent: true,
    depthWrite: false,
    opacity: 0.135,
    fog: true,
  });
  const group = new T.Group();
  scene.add(group);
  for (const [x, y, z, size] of spots)
    for (let i = 0; i < 3; i++) {
      const s = new T.Sprite(material);
      s.position.set(
        x + (rand() - 0.5) * size * 0.8,
        y + (rand() - 0.5) * size * 0.15,
        z + (rand() - 0.5) * size * 0.5,
      );
      s.scale.set(size * (1 + rand() * 0.6), size * 0.42 * (1 + rand() * 0.4), 1);
      s.userData.origin = s.position.x;
      s.userData.drift = rand() * 6;
      group.add(s);
    }
  return (t: number) =>
    group.children.forEach((s) => {
      s.position.x = s.userData.origin + Math.sin(t * 0.05 + s.userData.drift) * 2;
    });
}

export function createSky(scene: T.Scene) {
  const skyClock = goldenSky(scene);
  const hemi = new T.HemisphereLight('#e0ecff', '#96936e', 1.55);
  scene.add(hemi);
  const sun = new T.DirectionalLight('#ffdcab', 3.1);
  sun.position.copy(sunLight);
  sun.castShadow = true;
  sun.shadow.mapSize.set(3072, 3072);
  Object.assign(sun.shadow.camera, {
    left: -66,
    right: 66,
    top: 66,
    bottom: -66,
    near: 0.1,
    far: 230,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.035;
  sun.shadow.bias = 0.00025;
  sun.shadow.radius = 1.6;
  scene.add(sun);
  // Soft rose bounce from the viewer's side keeps street-facing walls painted, never black.
  const fill = new T.DirectionalLight('#ffede0', 0.75);
  fill.position.set(-40, 30, 70);
  scene.add(fill);
  let night = false,
    phase = 0;
  const lights = [hemi, sun, fill];
  const daylight = lights.map((light) => light.color.clone());
  const moonlight = ['#a5baff', '#98ccff', '#b4c5ea'].map((c) => new T.Color(c));
  const haze = new T.Color('#495681');
  const fog = scene.fog as T.FogExp2;
  const dayFog = fog.color.clone();
  const ground = hemi.groundColor.clone(),
    moonGround = new T.Color('#493779');
  return {
    toggleNight: () => (night = !night),
    update(t: number, dt: number) {
      phase = T.MathUtils.damp(phase, Number(night), 2.6, dt);
      lights.forEach((light, i) => light.color.lerpColors(daylight[i], moonlight[i], phase));
      hemi.groundColor.lerpColors(ground, moonGround, phase);
      hemi.intensity = 0.76 - 0.06 * phase;
      sun.intensity = 3.1 - 1.95 * phase;
      fill.intensity = 0.24 - 0.04 * phase;
      scene.environmentIntensity = 0.68 - 0.53 * phase;
      fog.color.lerpColors(dayFog, haze, phase);
      fog.density = 0.0019 + 0.0017 * phase;
      skyClock(t, phase);
      return phase;
    },
  };
}
