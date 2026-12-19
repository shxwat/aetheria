import * as T from 'three';
import { outerRidge } from './geology';
const smooth = (a: number, b: number, x: number) => T.MathUtils.smoothstep(x, a, b);
export const riverX = (z: number) => 2.25 * Math.sin(z * 0.077) + 0.9 * Math.sin(z * 0.145 + 0.5);
export const island = { x: -43, z: -21, y: 27, r: 8 };
export function groundHeight(x: number, z: number) {
  const river = Math.abs(x - riverX(z));
  const hill =
    13 *
    smooth(4.7, 8 - 1.45 * smooth(32, 35, -z) * (1 - smooth(57, 61, -z)), x) *
    (1 - smooth(50, 73, x)) *
    smooth(12, 34, -z) *
    (1 - smooth(61, 80, -z));
  const meadow =
    smooth(56, 87, Math.max(Math.abs(x), Math.abs(z))) *
    (1.5 +
      0.8 * Math.sin(x * 0.14) +
      1.4 * Math.cos(z * 0.08) +
      0.7 * Math.sin(x * 0.11 + z * 0.15));
  const ridge = outerRidge(x, z);
  return ridge + hill + meadow - 3 * (1 - smooth(2.8, 4.8, river));
}
