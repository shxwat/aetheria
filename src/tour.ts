import { CatmullRomCurve3, MathUtils, type Vector3 } from 'three';
export interface TourPoint {
  position: Vector3;
  target?: Vector3;
  label: string;
}

/** Time each segment by its arc length and height above the nearest walkable floor. */
export class TourPath {
  readonly duration: number;
  private readonly curve: CatmullRomCurve3;
  private readonly gaze: CatmullRomCurve3;
  private readonly knotTimes = [0];
  constructor(
    private readonly points: TourPoint[],
    floorHeight: (p: Vector3) => number | undefined,
  ) {
    if (points.length < 2) throw new Error('A cinematic path requires at least two points.');
    this.curve = new CatmullRomCurve3(points.map((p) => p.position));
    const targets = points.map(
      (p, i, a) =>
        p.target ??
        p.position.clone().add(
          a[Math.min(a.length - 1, i + 1)].position
            .clone()
            .sub(a[Math.max(i - 1, 0)].position)
            .normalize()
            .multiplyScalar(6),
        ),
    );
    this.gaze = new CatmullRomCurve3(targets);
    for (let i = 1; i < points.length; ++i) {
      let length = 0;
      let previous = points[i - 1].position;
      for (let j = 1; j <= 20; j++) {
        const current = this.curve.getPoint((i - 1 + j / 20) / (points.length - 1));
        length += current.distanceTo(previous);
        previous = current;
      }
      const floor = floorHeight(points[i].position);
      const altitude = floor !== undefined ? points[i].position.y - floor : 10;
      const speed = MathUtils.lerp(2.9, 12, MathUtils.smoothstep(altitude, 2, 22));
      this.knotTimes.push(this.knotTimes[i - 1] + Math.max(1.35, length / speed));
    }
    this.duration = this.knotTimes.at(-1)!;
  }
  sample(progress: number) {
    const time = MathUtils.clamp(progress, 0, 1) * this.duration;
    let i = 0;
    while (i < this.knotTimes.length - 2 && this.knotTimes[i + 1] <= time) i++;
    const frac = (time - this.knotTimes[i]) / (this.knotTimes[i + 1] - this.knotTimes[i]);
    const t = MathUtils.clamp((i + frac) / (this.knotTimes.length - 1), 0, 1);
    const index = frac >= 0.999999 ? i + 1 : i;
    return {
      position: this.curve.getPoint(t),
      target: this.gaze.getPoint(t),
      label: this.points[index].label,
      index,
    };
  }
}
