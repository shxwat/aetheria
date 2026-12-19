import { sill, sluices, westFace } from './spillway';
import { createRandom } from './random';
import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

interface RiverTerrain {
  riverX: (z: number) => number;
  groundHeight: (x: number, z: number) => number;
  island: { x: number; y: number; z: number; r: number };
}
const level = -1.35;
const point = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const noise = `
float hash21(vec2 p) {
  vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yzx+33.33); return fract((h.x+h.y)*h.z);
}
float noise2(vec2 p) {
  vec2 a=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash21(a),hash21(a+vec2(1,0)),f.x),
    mix(hash21(a+vec2(0,1)),hash21(a+vec2(1,1)),f.x),f.y);
}`;

// A tileable capillary-wave normal field. Integer frequencies avoid a seam when
// two different scales of this map are advected down the river.
function surfaceNormals() {
  const size = 256,
    data = new Uint8Array(size * size * 4),
    samples: { u: number; v: number; amplitude: number; phase: number }[] = [];
  const rand = createRandom(7301);
  for (let k = 0; k < 27; k++) {
    const scale = 2 + Math.floor(k * 0.6);
    samples.push({
      u: Math.round((rand() - 0.5) * scale * 1.4),
      v: Math.round(scale * (0.6 + rand() * 0.6)),
      amplitude: (0.14 + rand() * 0.19) / (1 + k * 0.075),
      phase: rand() * Math.PI * 2,
    });
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let a = 0,
        b = 0;
      for (const wave of samples) {
        const phase = ((x * wave.u + y * wave.v) * Math.PI * 2) / size + wave.phase;
        const slope = Math.cos(phase + 0.26 * Math.sin(phase * 2));
        const magnitude = wave.amplitude / Math.hypot(wave.u, wave.v);
        a += slope * wave.u * magnitude;
        b += slope * wave.v * magnitude;
      }
      const n = point(a * 0.57, 1, b * 0.43).normalize(),
        i = (y * size + x) * 4;
      data[i] = Math.round((n.x * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((n.z * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((n.y * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  const texture = new T.DataTexture(data, size, size, T.RGBAFormat);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function river(
  scene: T.Scene,
  terrain: RiverTerrain,
  clock: T.IUniform<number>,
  night: T.IUniform<number>,
) {
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const spans: T.Sphere[] = [];
  for (let k = 0; k <= 220; k++) {
    const z = k - 110,
      c = terrain.riverX(z);
    if (k % 12 === 6) spans.push(new T.Sphere(point(c, level, z), 8.5));
    for (let j = 0; j <= 8; j++) {
      const x = c + (j / 8 - 0.5) * 9.3;
      positions.push(x, -z, 0);
      uv.push(j / 8, 0);
      const i = k * 9 + j;
      if (k && j) indices.push(i - 10, i - 1, i, i - 10, i, i - 9);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const uniforms = {
    ...T.UniformsLib.lights,
    ...T.UniformsLib.fog,
    tDiffuse: { value: null },
    textureMatrix: { value: new T.Matrix4() },
    color: { value: new T.Color() },
    rippleMap: { value: null as T.Texture | null },
    clock: { value: 0 },
    night: { value: 1 },
    lightDir: { value: point(72, 49, 19).normalize() },
  };
  const water = new Reflector(geo, {
    color: 0xffffff,
    textureWidth: 896,
    textureHeight: 560,
    multisample: 0,
    clipBias: 0.0015,
    shader: {
      name: 'Kingfisher River',
      uniforms,
      vertexShader: `
      uniform mat4 textureMatrix;
      varying vec4 reflectionUV; varying vec3 P; varying float bank;
      #include <common>
      #include <shadowmap_pars_vertex>
      #include <fog_pars_vertex>
      void main(){
        reflectionUV=textureMatrix*vec4(position,1.);
        vec4 worldPosition=modelMatrix*vec4(position,1.);
        P=worldPosition.xyz;bank=abs(uv.x*2.-1.);
        vec4 mvPosition=viewMatrix*worldPosition;
        gl_Position=projectionMatrix*mvPosition;
        #include <beginnormal_vertex>
        #include <defaultnormal_vertex>
        #include <shadowmap_vertex>
        #include <fog_vertex>
      }`,
      fragmentShader: `uniform sampler2D tDiffuse,rippleMap;uniform float clock, night;uniform vec3 lightDir;
      varying vec4 reflectionUV;varying vec3 P;varying float bank;
      #include <common>
      #include <packing>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      #include <fog_pars_fragment>
      ${noise}
      void main(){
        vec2 p=P.xz;
        float t=clock;
        float d=distance(cameraPosition,P);
        // The terrain crosses the river plane 3.87 m from the channel centre.
        float shore=bank*4.65;
        float shallows=smoothstep(2.35,3.87,shore);
        vec2 flow=vec2(.15*sin(p.y*.23+p.x*.17+t*.15),-.52*t+.3*shallows*sin(t*.61));
        vec2 a=texture2D(rippleMap,(p+flow)*.135).rg*2.-1.;
        vec2 b=texture2D(rippleMap,mat2(.80,-.60,.60,.80)*(p+flow*.62)*.34).rg*2.-1.;
        vec2 wave=(a*.17+b*.085)*(1.-.33*shallows);
        // Short radial waves spread from the mill spillway.
        vec2 delta=p-vec2(5.12,14.72);
        float r=length(delta);
        float wake=sin(16.*r-t*6.+a.x)*exp(-.85*r);
        wave+=delta/max(.01,r)*wake*.22;
        vec3 N=normalize(vec3(wave.x,1.,wave.y));
        vec3 V=normalize(cameraPosition-P);
        float facing=clamp(dot(N,V),0.,1.);
        float fresnel=.045+.91*pow(1.-facing,4.);
        vec2 uv=reflectionUV.xy/reflectionUV.w;
        vec2 offset=wave*(.026+.24/(d+2.));
        vec3 reflection=texture2D(tDiffuse,clamp(uv+offset,.002,.998)).rgb;
        float shadow=mix(.38,1.,getShadowMask());
        vec2 bed=p+wave*.55;
        float gravel=noise2(bed*4.)*.64+noise2(bed*19.)*.36;
        float caustic=pow(max(0.,1.-abs(a.x+b.y)*2.),5.);
        vec3 deep=mix(vec3(.006,.068,.078),vec3(.016,.136,.145),noise2(p*.32));
        vec3 stones=mix(vec3(.04,.095,.083),vec3(.21,.32,.23),gravel);
        vec3 bottom=mix(deep,stones,shallows)+vec3(.032,.08,.063)*caustic;
        bottom*=mix(vec3(1.),vec3(.24,.33,.55),night)*shadow;
        vec3 surface=mix(bottom,reflection,.16+.82*fresnel);
        float streak=max(dot(reflect(-lightDir,N),V),0.);
        vec3 light=mix(vec3(1.,.76,.48),vec3(.38,.55,1.),night);
        // Broken foam streaks moving downstream, strongest beside the wheel.
        vec2 stream=p+flow;
        float froth=noise2(stream*vec2(4.,1.9))*.65+noise2(stream*vec2(19.,8.))*.35;
        surface+=light*smoothstep(.68,.86,froth)*(.032+.19*exp(-.5*r));
        surface+=light*(pow(streak,310.)*2.3+pow(streak,65.)*.21)*shadow;
        float bubbles=noise2(p*vec2(9.,4.)+vec2(.1*t,-.52*t));
        float foam=smoothstep(3.53,3.87,shore+.14*a.x)*smoothstep(.47,.79,bubbles);
        foam+=smoothstep(.55,.93,bubbles)*exp(-1.3*r);
        gl_FragColor=vec4(mix(surface,light*.56,clamp(foam*.56,0.,1.)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    },
  });
  water.rotation.x = -Math.PI / 2;
  water.position.y = level;
  water.receiveShadow = true;
  water.name = 'Kingfisher River • planar reflection';
  const mat = water.material as T.ShaderMaterial;
  mat.lights = true;
  mat.fog = true;
  mat.side = T.DoubleSide;
  mat.uniforms.rippleMap.value = surfaceNormals();
  mat.uniforms.clock = clock;
  mat.uniforms.night = night;
  const sun = scene.children.find((n) => n instanceof T.DirectionalLight);
  if (sun) mat.uniforms.lightDir.value.copy(sun.position).normalize();

  const renderReflection = water.onBeforeRender,
    frustum = new T.Frustum(),
    clip = new T.Matrix4();
  const lastEye = point(Infinity, Infinity, Infinity),
    lastLook = new T.Quaternion();
  // Frame-paced refresh: every 2nd frame while the eye moves, every 5th when still, so cost is even.
  let tick = 0;
  water.onBeforeRender = function (renderer, world, camera, geometry, material, group) {
    const moved =
        lastEye.distanceToSquared(camera.position) > 1e-6 ||
        lastLook.angleTo(camera.quaternion) > 1e-4,
      bigChange =
        lastEye.distanceToSquared(camera.position) > 1.5 ||
        lastLook.angleTo(camera.quaternion) > 0.12;
    tick++;
    if (!world.userData.capture && !bigChange && tick % (moved ? 2 : 5) !== 0) return;
    frustum.setFromProjectionMatrix(
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    if (!spans.some((s) => frustum.intersectsSphere(s))) return;
    lastEye.copy(camera.position);
    lastLook.copy(camera.quaternion);
    // Small detail (grass, flowers, smoke, wildlife) lives on layer 1 and is skipped in the reflection pass.
    (water as unknown as { getReflectionCamera: (c: T.Camera) => T.Camera })
      .getReflectionCamera(camera)
      .layers.set(0);
    renderReflection.call(this, renderer, world, camera, geometry, material, group);
  };
  water.userData.detail = true; // reflectors never render each other
  scene.add(water);
}

interface Cascade {
  spillway?: boolean;
  lip: T.Vector3;
  foot: T.Vector3;
  width: number;
}
function cascades(
  scene: T.Scene,
  terrain: RiverTerrain,
  clock: T.IUniform<number>,
  night: T.IUniform<number>,
) {
  const falls: Cascade[] = sluices.map(({ z, width }) => ({
    spillway: true,
    lip: point(westFace + 0.39, sill, z),
    foot: point(Math.min(2.7, terrain.riverX(z) + 0.92), level + 0.035, z),
    width,
  }));
  const { x, y, z, r } = terrain.island;
  const islandFoot = point(x - 1.8, terrain.groundHeight(x, z) + 0.11, z + r - 0.75);
  falls.push({ lip: point(x + 0.4, y + 0.04, z + r - 0.95), foot: islandFoot, width: 3.8 });
  falls.push({ lip: point(6.4, 0.04, 14.62), foot: point(5.12, level + 0.04, 14.72), width: 1.12 });
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [],
    foamPos: number[] = [],
    foamUV: number[] = [],
    foamIdx: number[] = [];
  const spritePos: number[] = [],
    velSeeds: number[] = [];
  const rand = createRandom(741);
  for (const { lip, foot, width, spillway } of falls) {
    const dir = foot.clone().sub(lip).setY(0).normalize(),
      across = point(-dir.z, 0, dir.x);
    const n = pos.length / 3;
    const columns = 24,
      rows = 48,
      stride = columns + 1;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= columns; i++) {
        const t = j / rows,
          u = i / columns,
          h = lip.y - foot.y;
        // Hold the stream level inside the channel, then accelerate over the stone lip.

        const fall = spillway ? Math.max(0, (t - 0.2) / 0.8) : t;
        const center = lip.clone().lerp(foot, 1 - (1 - fall) ** 2.2);
        if (spillway) center.x -= 1.38 * Math.min(1, t / 0.2) * (1 - fall);
        center.y = lip.y - h * fall * fall;
        const edgeBreathe =
          fall * (0.12 * Math.sin(t * 7.1 + lip.x * 0.31) + 0.085 * Math.sin(t * 15.7 + u * 8.4));
        center.addScaledVector(
          across,
          (u - 0.5) * width * (1 - 0.1 * Math.sin(t * 2.8) + t * 0.13 + edgeBreathe),
        );
        center.addScaledVector(
          dir,
          Math.sin(u * 9.5 + t * 7.2 + lip.x) * 0.085 + Math.sin(u * 24 - t * 8) * 0.025,
        );
        pos.push(center.x, center.y, center.z);
        uv.push(u, t);
        const k = n + j * stride + i;
        if (i && j) idx.push(k - stride - 1, k - 1, k, k - stride - 1, k, k - stride);
      }
    const q = foamPos.length / 3;
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const p = foot
        .clone()
        .addScaledVector(across, u * width * 0.9)
        .addScaledVector(dir, (v + 0.22) * width * 0.61);
      foamPos.push(p.x, foot.y + 0.005, p.z);
      foamUV.push(u, v);
    }
    foamIdx.push(q, q + 1, q + 2, q, q + 2, q + 3);
    for (let k = 0; k < 150; k++) {
      const p = foot
        .clone()
        .addScaledVector(across, (rand() - 0.5) * width * 0.92)
        .addScaledVector(dir, (rand() - 0.23) * width * 0.45);
      spritePos.push(p.x, p.y, p.z);
      velSeeds.push(rand(), rand(), rand(), rand());
    }
  }
  function surface(positions: number[], coords: number[], indices: number[]) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(coords, 2));
    g.setIndex(indices);
    return g;
  }
  const poolPos = [islandFoot.x, islandFoot.y + 0.045, islandFoot.z],
    poolUv = [0.5, 0.5],
    poolIdx: number[] = [];
  const poolSegments = 64,
    poolRx = 4.55,
    poolRz = 3.35;
  for (let i = 0; i <= poolSegments; i++) {
    const a = (i / poolSegments) * Math.PI * 2,
      irregular = 1 + 0.085 * Math.sin(a * 4 + 0.8) + 0.04 * Math.sin(a * 9 - 1.1);
    const px = Math.cos(a) * poolRx * irregular,
      pz = Math.sin(a) * poolRz * irregular;
    poolPos.push(islandFoot.x + px, islandFoot.y + 0.045, islandFoot.z + pz);
    poolUv.push(0.5 + px / (poolRx * 2.2), 0.5 + pz / (poolRz * 2.2));
    if (i) poolIdx.push(0, i, i + 1);
  }
  const poolMat = new T.ShaderMaterial({
    uniforms: { clock, night },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `uniform float clock, night;varying vec2 q;void main(){q=uv;vec3 p=position;
      p.y+=.018*sin(uv.x*18.+uv.y*11.-clock*2.2)+.012*sin(uv.y*25.-clock*2.9);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform float clock, night;varying vec2 q;${noise}
      void main(){vec2 p=(q-.5)*2.;float r=length(p);
      float broad=noise2(p*vec2(5.2,3.4)+vec2(clock*.13,-clock*.19));
      float fine=noise2(p*vec2(20.,13.)+vec2(-clock*.24,clock*.16));
      float rings=1.-abs(sin(r*22.-clock*3.1+broad*2.2));
      float caustic=smoothstep(.68,.92,broad*.57+fine*.43);
      float foam=smoothstep(.62,.82,broad*.6+fine*.4)*(1.-smoothstep(.42,.94,r));
      vec3 water=mix(vec3(.008,.052,.071),vec3(.025,.13,.16),broad);
      water+=vec3(.25,.39,.37)*(rings*.07+caustic*.07)+vec3(.72,.84,.79)*foam*.42;
      float edge=1.-smoothstep(.82,1.02,r);
      gl_FragColor=vec4(water,edge*.86);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const plungePool = new T.Mesh(surface(poolPos, poolUv, poolIdx), poolMat);
  plungePool.name = 'Island waterfall plunge pool';
  scene.add(plungePool);
  const fallMat = new T.ShaderMaterial({
    uniforms: { clock, night },
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `uniform float clock, night;varying vec2 U;void main(){U=uv;vec3 p=position;
      p.x+=.052*sin(U.x*18.+U.y*8.-clock*2.8)*U.y;
      p.z+=.044*sin(U.x*27.-U.y*11.+clock*3.2)*U.y;
      p.y+=.014*sin(U.x*17.+U.y*5.-clock*4.2)*U.y;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform float clock, night;varying vec2 U;${noise}
      void main(){float u=U.x,t=U.y;
      float time=clock*1.47;
      // Carry fine ripples over the lip and break up the sheet as it accelerates.
      float advected=t-time*.34;
      float eddy=noise2(vec2(u*32.,advected*41.));
      float chop=noise2(vec2(u*81.+eddy*3.,advected*94.));
      float lane=(eddy-.5)*(.028+.029*t)+.009*(chop-.5)+u+.022*sin(t*8.-time*1.7)+.010*sin(u*15.+t*12.)+.024*t*(noise2(vec2(u*18.,t*14.-time*5.))-.5);
      float broad=noise2(vec2(lane*8.5,t*4.8-time*1.45));
      float streak=noise2(vec2(lane*25.+.55*sin(t*5.-time),t*10.5-time*3.4));
      float fine=noise2(vec2(lane*66.+.8*sin(t*8.+u*4.),t*22.-time*7.2));
      float edgeNoise=noise2(vec2(u*18.,t*4.5-time*.95));
      float edge=min(u,1.-u),coverage=smoothstep(.008,.075,edge-(edgeNoise-.5)*.085);
      float ribbons=noise2(vec2(lane*17.+.6*sin(t*4.4-time),t*5.2-time*2.2));
      float ribbonDetail=noise2(vec2(lane*43.+.45*sin(t*7.1+u*5.),t*12.-time*4.1));
      float threads=smoothstep(.52,.81,ribbons*.68+ribbonDetail*.32)*smoothstep(.31,.67,streak*.64+fine*.36);
      float brokenFlow=smoothstep(.24,.54,noise2(vec2(lane*34.,t*13.-time*4.8)));
      float crest=exp(-pow(abs(t-.22)*15.,2.))*smoothstep(.29,.76,streak);
      float bubbles=smoothstep(.44,.79,.42*eddy+.33*chop+.25*streak);
      float foam=smoothstep(.52,.97,t)*smoothstep(.34,.72,streak*.58+fine*.42)+.41*crest+.63*bubbles;
      float detail=clamp(broad*.24+streak*.42+fine*.34,0.,1.);
      vec3 deep=mix(vec3(.036,.09,.106),vec3(.14,.26,.28),broad);
      vec3 col=mix(deep,vec3(.72,.84,.84),clamp(threads*.34+foam*.44+detail*.10,0.,.84));
      float gaps=smoothstep(.08,.46,detail+.12*(1.-t)+.19*(chop-.5));
      float alpha=coverage*(.55+.29*brokenFlow+.14*foam)*gaps;
      float spray=smoothstep(.22,.85,t)*smoothstep(.37,.69,detail);
      col+=vec3(.45,.55,.59)*spray;
      col*=mix(vec3(1.),vec3(.36,.47,.66),night);
      gl_FragColor=vec4(col,alpha*(.73+.27*brokenFlow)+coverage*spray*.19);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const sheet = new T.Mesh(surface(pos, uv, idx), fallMat);
  sheet.name = 'Waterfall flow sheets';
  scene.add(sheet);
  const foamMat = new T.ShaderMaterial({
    uniforms: { clock, night },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 q;uniform float clock, night;${noise}
      void main(){float r=length(vec2(q.x*1.15,q.y*.72));
      float broad=noise2(q*4.8+vec2(clock*.17,-clock*.25));
      float detail=noise2(q*18.+vec2(-clock*.44,clock*.2));
      float froth=smoothstep(.39,.72,broad*.58+detail*.42);
      float envelope=1.-smoothstep(.08,1.12,r);
      float broken=smoothstep(.11,.38,detail);
      vec3 color=mix(vec3(.3,.57,.57),vec3(.92,.98,.96),froth);
      float wave=pow(max(0.,cos(r*33.-clock*5.+broad*3.)),5.);
      color*=mix(vec3(1.),vec3(.36,.47,.67),night);
      gl_FragColor=vec4(color,envelope*(.72+.28*wave)*(.12+.58*froth)*broken);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const impactFoam = new T.Mesh(surface(foamPos, foamUV, foamIdx), foamMat);
  impactFoam.name = 'Waterfall impact foam';
  scene.add(impactFoam);
  const drops = new T.BufferGeometry();
  drops.setAttribute('position', new T.Float32BufferAttribute(spritePos, 3));
  drops.setAttribute('seed', new T.Float32BufferAttribute(velSeeds, 4));
  const mist = new T.Points(
    drops,
    new T.ShaderMaterial({
      uniforms: { clock, night },
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute vec4 seed;uniform float clock, night;varying float fade;void main(){
      float life=fract(clock*(.57+seed.y*.77)+seed.x);
      vec3 p=position; p.xz+=vec2(seed.z-.53,seed.w-.5)*life*2.15;
      p.y+=life*(1.-life)*(1.1+2.8*seed.w)+life*.32;vec4 eye=modelViewMatrix*vec4(p,1.);
      fade=sin(life*3.14159)*(.17+.36*seed.x);
      gl_Position=projectionMatrix*eye;gl_PointSize=clamp((15.+life*52.)/max(.1,-eye.z),1.,22.);
    }`,
      fragmentShader: `varying float fade;void main(){float a=max(0.,1.-length(gl_PointCoord-.5)*2.);
      gl_FragColor=vec4(.86,.96,.93,a*a*fade);
      #include <colorspace_fragment>
    }`,
    }),
  );
  scene.add(mist);
}
export function buildWater(scene: T.Scene, terrain: RiverTerrain) {
  const clock = { value: 0 };
  const night = { value: 1 };
  river(scene, terrain, clock, night);
  cascades(scene, terrain, clock, night);
  return (elapsed: number, phase: number) => {
    night.value = phase;
    clock.value = elapsed;
  };
}
