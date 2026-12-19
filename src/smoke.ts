import * as T from 'three';

/** Soft billowing wood smoke: GPU-animated camera-facing puffs that grow, drift downwind and dissolve. */
function puffTexture() {
  const n = 128,
    c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!,
    img = g.createImageData(n, n);
  let s = 17;
  const r = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const grid = Array.from({ length: 4 }, (_, o) => {
    const k = 4 << o;
    return { k, v: Array.from({ length: (k + 1) * (k + 1) }, r) };
  });
  const val = (x: number, y: number) => {
    let sum = 0,
      amp = 0.5,
      norm = 0;
    for (const { k, v } of grid) {
      const fx = x * k,
        fy = y * k,
        ix = Math.floor(fx),
        iy = Math.floor(fy),
        tx = fx - ix,
        ty = fy - iy,
        sx = tx * tx * (3 - 2 * tx),
        sy = ty * ty * (3 - 2 * ty),
        at = (a: number, b: number) => v[b * (k + 1) + a];
      sum +=
        amp *
        ((at(ix, iy) * (1 - sx) + at(ix + 1, iy) * sx) * (1 - sy) +
          (at(ix, iy + 1) * (1 - sx) + at(ix + 1, iy + 1) * sx) * sy);
      norm += amp;
      amp *= 0.5;
    }
    return sum / norm;
  };
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = x / n,
        v = y / n,
        d = Math.hypot(u - 0.5, v - 0.5) * 2,
        fall = Math.max(0, 1 - d);
      const a = Math.max(0, fall * fall * (0.35 + 1.1 * val(u, v)) - 0.12);
      const i = (y * n + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.min(255, a * 255);
    }
  g.putImageData(img, 0, 0);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.NoColorSpace;
  return t;
}

export function chimneySmoke(scene: T.Scene, chimneys: T.Vector3[]) {
  const perStack = 32,
    count = chimneys.length * perStack;
  const geo = new T.InstancedBufferGeometry();
  const quad = new T.PlaneGeometry(1, 1);
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  geo.setAttribute('uv', quad.getAttribute('uv'));
  const origin = new Float32Array(count * 3),
    seed = new Float32Array(count);
  chimneys.forEach((c, j) => {
    for (let k = 0; k < perStack; k++) {
      const i = j * perStack + k;
      origin.set([c.x, c.y, c.z], i * 3);
      seed[i] = k / perStack + j * 0.137;
    }
  });
  geo.setAttribute('origin', new T.InstancedBufferAttribute(origin, 3));
  geo.setAttribute('seed', new T.InstancedBufferAttribute(seed, 1));
  geo.instanceCount = count;
  const uniforms = {
    time: { value: 0 },
    map: { value: puffTexture() },
    wind: { value: new T.Vector2(0.85, -0.35) },
    ...T.UniformsLib.fog,
  };
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    fog: true,
    vertexShader: `attribute vec3 origin;attribute float seed;uniform float time;uniform vec2 wind;
    varying vec2 vUv;varying float vAlpha,vLife;
    #include <fog_pars_vertex>
    void main(){
      float life=fract(time*.085+seed);
      float h=fract(seed*91.7);
      vec3 p=origin;
      p.y+=life*4.2+life*life*1.5;
      p.xz+=wind*(life*life*5.+life*.6)+vec2(sin(h*40.+life*3.),cos(h*23.+life*2.4))*.35*life;
      float size=mix(.28,3.2,pow(life,.7))*(.8+.4*h);
      float ang=h*6.28+life*(h-.5)*2.2;mat2 rot=mat2(cos(ang),-sin(ang),sin(ang),cos(ang));
      vec4 mvPosition=viewMatrix*vec4(p,1.);
      mvPosition.xy+=rot*position.xy*size;
      gl_Position=projectionMatrix*mvPosition;
      vUv=uv;vLife=life;
      vAlpha=smoothstep(0.,.06,life)*(1.-smoothstep(.25,1.,life))*.17;
      #include <fog_vertex>
    }`,
    fragmentShader: `uniform sampler2D map;varying vec2 vUv;varying float vAlpha,vLife;
    #include <fog_pars_fragment>
    void main(){
      float a=texture2D(map,vUv).a*vAlpha;if(a<.003)discard;
      // Fresh smoke is greyer; it warms and lightens as it thins in the evening light.
      vec3 col=mix(vec3(.50,.49,.50),vec3(.93,.86,.82),smoothstep(0.,.6,vLife))*mix(.85,1.08,vUv.y);
      gl_FragColor=vec4(col,a);
      #include <fog_fragment>
    }`,
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.name = 'Chimney smoke';
  mesh.userData.detail = true;
  scene.add(mesh);
  return (t: number) => {
    uniforms.time.value = t;
  };
}

/** Chimney cap in model space for each cottage type (from art/architecture.py). */
export function chimneyTop(model: string) {
  const w = model === 'mill' ? 7 : 6,
    d = model === 'mill' ? 6 : 5,
    h = model === 'cottage2' ? 4.2 : model === 'cottage3' ? 3.85 : 3.65;
  return new T.Vector3(-w * 0.26, h + 2.78, -d * 0.21);
}
