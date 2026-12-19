import * as T from 'three';

/** One instanced mesh for the festival. Each lantern follows its own looping updraft. */
export function createLanterns(scene: T.Scene) {
  const count = 86;
  const profile = [
    [0, -0.46],
    [0.27, -0.46],
    [0.27, -0.41],
    [0.36, -0.29],
    [0.39, 0.27],
    [0.31, 0.44],
    [0.31, 0.47],
    [0, 0.47],
  ].map(([radius, height]) => new T.Vector2(radius, height));
  const paper = new T.LatheGeometry(profile, 10);
  const colors = [];
  const vertex = new T.Vector3();
  for (let i = 0; i < paper.attributes.position.count; i++) {
    vertex.fromBufferAttribute(paper.attributes.position, i);
    const y = vertex.y;
    const light = 1 + Math.cos(Math.atan2(vertex.x, vertex.z) * 5) * 0.14;
    if (Math.abs(y) > 0.42) colors.push(0.15, 0.042, 0.008);
    else colors.push(4 * light, (1.02 - y * 1.9) * light, 0.12 - y * 0.28);
  }
  paper.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const fleet = new T.InstancedMesh(paper, new T.MeshBasicMaterial({ vertexColors: true }), count);
  fleet.name = 'Festival paper lanterns';
  fleet.frustumCulled = false;
  fleet.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(fleet);
  const pose = new T.Object3D();
  const random = T.MathUtils.seededRandom;
  random(5321);
  const flights = Array.from({ length: count }, () => ({
    x: (random() - 0.5) * 112,
    z: 31 - random() * 96,
    offset: random(),
    size: 0.42 + random() * 0.54,
    speed: 0.006 + random() * 0.007,
  }));
  return (time: number, night: number) => {
    fleet.visible = night > 0.01;
    if (!fleet.visible) return;
    fleet.material.color.setScalar(0.18 + 0.82 * night);
    flights.forEach(({ x, z, offset, size, speed }, index) => {
      const progress = (offset + time * speed) % 1;
      const wind = time * 0.41 + index;
      pose.position.set(
        x + 3 * Math.sin(wind * 0.37),
        10 + progress * 40 + (z < -30 ? 12 : 0),
        z + Math.cos(wind * 0.6),
      );
      pose.rotation.set(0.12 * Math.cos(wind), wind * 0.2, 0.14 * Math.sin(wind));
      pose.scale.setScalar(
        size * night * T.MathUtils.smoothstep(Math.min(progress, 1 - progress), 0, 0.09),
      );
      pose.updateMatrix();
      fleet.setMatrixAt(index, pose.matrix);
    });
    fleet.instanceMatrix.needsUpdate = true;
  };
}
