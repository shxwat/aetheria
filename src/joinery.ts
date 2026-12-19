import * as T from 'three';

/** Radius and height in metres along a turned piece. */
type Profile = [number, number][];
export function turned(profile: Profile, sides = 16) {
  return new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r, y)),
    sides,
  );
}

export function spindle(height: number, radius: number) {
  const profile: Profile = [
    [0.78, 0],
    [0.78, 0.11],
    [0.94, 0.12],
    [0.94, 0.15],
    [0.62, 0.17],
    [0.49, 0.23],
    [0.8, 0.27],
    [0.88, 0.31],
    [0.74, 0.36],
    [0.38, 0.41],
    [0.32, 0.54],
    [0.45, 0.68],
    [0.8, 0.75],
    [0.83, 0.79],
    [0.56, 0.82],
    [0.56, 0.85],
    [0.95, 0.86],
    [0.95, 0.89],
    [0.76, 0.9],
    [0.76, 1],
  ];
  return turned(
    profile.map(([r, t]) => [r * radius, t * height]),
    12,
  );
}

/** The flutes fade into the mouldings at both ends of the shaft. */
export function flutedColumn() {
  const g = new T.CylinderGeometry(0.184, 0.235, 3.6, 72, 8, true);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const depth = 0.075 * (1 - T.MathUtils.smoothstep(Math.abs(y), 1.31, 1.8));
    const scale = 1 - depth * Math.sin(6 * Math.atan2(x, z)) ** 2;
    p.setXYZ(i, x * scale, y, z * scale);
  }
  g.computeVertexNormals();
  return g;
}

export function scroll(points: [number, number][], thickness: number) {
  const path = new T.CatmullRomCurve3(points.map(([x, y]) => new T.Vector3(x, y, 0)));
  return new T.TubeGeometry(path, Math.max(16, points.length * 4), thickness, 7, false);
}

/** Curved arms, drip trays and stepped foot of a three-light candelabrum. */
export function candelabrum(add: (geometry: T.BufferGeometry, x: number, y: number) => void) {
  add(
    turned(
      [
        [0.23, 0],
        [0.23, 0.036],
        [0.2, 0.052],
        [0.197, 0.079],
        [0.14, 0.081],
        [0.094, 0.155],
        [0.116, 0.18],
        [0.111, 0.21],
        [0.066, 0.23],
        [0.046, 0.37],
        [0.052, 0.78],
        [0.088, 0.83],
        [0.095, 0.89],
        [0.058, 0.95],
        [0.047, 1.11],
        [0.085, 1.18],
        [0.06, 1.24],
      ],
      24,
    ),
    0,
    0,
  );
  for (const side of [-1, 1]) {
    add(
      scroll(
        [
          [0, 0.94],
          [side * 0.11, 1.01],
          [side * 0.23, 1.01],
          [side * 0.3, 1.07],
          [side * 0.29, 1.21],
        ],
        0.024,
      ),
      0,
      0,
    );
    add(
      scroll(
        [
          [side * 0.24, 1.02],
          [side * 0.18, 1.12],
          [side * 0.1, 1.12],
          [side * 0.09, 1.07],
          [side * 0.135, 1.065],
        ],
        0.012,
      ),
      0,
      0,
    );
  }
  for (const dx of [-0.29, 0, 0.29])
    add(
      turned(
        [
          [0.036, 0],
          [0.11, 0.037],
          [0.11, 0.05],
          [0.067, 0.046],
          [0.063, 0.12],
          [0.05, 0.122],
        ],
        18,
      ),
      dx,
      1.18,
    );
}
