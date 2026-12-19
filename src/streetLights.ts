import * as T from 'three';

export interface Fixture {
  position: T.Vector3;
  intensity: number;
  nightOnly?: boolean;
}

/** Keep the shader's light count fixed as the player crosses the city.
 * Fade before reassigning a light so distant lamps never blink on camera. */
export function createStreetLights(scene: T.Scene, lamps: Fixture[]) {
  const lights = Array.from({ length: 3 }, () => {
    const light = new T.PointLight('#ffac55', 0, 6.5, 2);
    scene.add(light);
    return light;
  });
  return (eye: T.Vector3, dt: number, night: number) => {
    lamps.sort((a, b) => a.position.distanceToSquared(eye) - b.position.distanceToSquared(eye));
    const nearby = lamps.slice(0, lights.length);
    for (const light of lights) {
      let fixture = nearby.find((p) => p.position.equals(light.position));
      if (!fixture) {
        light.intensity = T.MathUtils.damp(light.intensity, 0, 10, dt);
        if (light.intensity > 0.1) continue;
        fixture = nearby.find((p) => !lights.some((l) => l.position.equals(p.position)));
        if (!fixture) continue;
        light.position.copy(fixture.position);
      }
      const fade = 1 - T.MathUtils.smoothstep(light.position.distanceTo(eye), 7, 15);
      const power = fixture.intensity * (fixture.nightOnly ? night : 1);
      light.intensity = T.MathUtils.damp(light.intensity, fade * power, 7, dt);
    }
  };
}
