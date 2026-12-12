import * as T from 'three';

/** Direction of the visible sun disc: low over the eastern range, right of the castle. */
export const sunDisc = new T.Vector3(0.56, 0.17, -0.81).normalize();
/** Direction the key light arrives from: higher than the disc so streets stay lit. */
export const sunLight = new T.Vector3(66, 46, -30);
export const hazeColor = new T.Color('#efc6b4');

const glsl = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<6;i++){s+=a*vnoise(p);p=m*p;a*=.5;}return s;}
`;

export function goldenSky(scene: T.Scene) {
  const uniforms = { time: { value: 0 }, sun: { value: sunDisc.clone() } };
  const material = new T.ShaderMaterial({
    uniforms,
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `varying vec3 dir;void main(){dir=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}`,
    fragmentShader: `uniform float time;uniform vec3 sun;varying vec3 dir;${glsl}
    void main(){
      vec3 d=normalize(dir);float h=d.y,mu=dot(d,sun);
      float sunSide=.5+.5*dot(normalize(d.xz),normalize(sun.xz));
      // Painted golden-hour gradient: honey horizon, rose band, lilac and a soft blue crown.
      vec3 horizon=mix(vec3(1.,.66,.50),vec3(1.,.76,.40),sunSide);
      vec3 rose=vec3(.98,.56,.62),lilac=vec3(.56,.58,.90),crown=vec3(.26,.42,.86);
      float y=max(h,0.);
      vec3 col=mix(horizon,rose,smoothstep(.0,.16,y));
      col=mix(col,lilac,smoothstep(.10,.26,y));
      col=mix(col,crown,smoothstep(.34,.85,y));
      col=mix(col,vec3(1.,.83,.62),(1.-smoothstep(-.05,.05,h))*.6);
      // Sun glow and disc.
      float glow=pow(max(mu,0.),6.)*.55+pow(max(mu,0.),48.)*1.1;
      col+=vec3(1.,.66,.34)*glow;
      col+=vec3(14.,10.5,6.)*smoothstep(.9991,.9996,mu);
      // Billowing clouds on a curved plane, lit from the sun side.
      vec2 uv=d.xz/(h+.14)*1.6;uv+=vec2(time*.004,time*.0015);
      vec2 warp=vec2(fbm(uv*1.3+3.1),fbm(uv*1.3-7.4));
      float n=fbm(uv*1.7+warp*1.6);
      float band=smoothstep(.02,.12,h)*(1.-smoothstep(.55,.95,h));
      float cover=smoothstep(.40,.60,n)*band;
      float thick=smoothstep(.5,.75,n);
      float lit=clamp(.45+.55*(fbm(uv*1.7+warp*1.6+sun.xz*.12)-n)*6.+.35*sunSide,0.,1.);
      vec3 shade=mix(vec3(.80,.52,.68),vec3(.98,.58,.66),sunSide);
      vec3 bright=mix(vec3(1.,.80,.76),vec3(1.,.80,.52),sunSide)*1.15;
      vec3 cloud=mix(shade,bright,lit);
      cloud+=vec3(1.,.72,.4)*pow(max(mu,0.),10.)*(1.-thick)*1.4;
      col=mix(col,cloud,cover*(.75+.25*thick));
      // Low haze bank that the mountains melt into.
      col=mix(col,vec3(1.,.82,.72),(1.-smoothstep(0.,.07,abs(h)))*.45);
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
  return (t: number) => {
    uniforms.time.value = t;
  };
}

/** Soft billboard cloud puffs: mist that wraps the castle crag and the mountain feet. */
export function mistBanks(scene: T.Scene, spots: [number, number, number, number][]) {
  let seed = 91;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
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
    opacity: 0.82,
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
      s.userData.drift = rand() * 6;
      group.add(s);
    }
  return (t: number) =>
    group.children.forEach((s) => {
      s.position.x += Math.sin(t * 0.05 + s.userData.drift) * 0.003;
    });
}
