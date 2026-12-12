import {
  Box3,
  CatmullRomCurve3,
  Euler,
  MathUtils,
  Object3D,
  PerspectiveCamera,
  Quaternion,
  Ray,
  Sphere,
  Spherical,
  Vector2,
  Vector3,
} from 'three';
import { Capsule } from 'three/addons/math/Capsule.js';
import { Octree } from 'three/addons/math/Octree.js';

export type Mode = 'walk' | 'aerial' | 'tour';
export interface ExplorerState {
  mode: Mode;
  paused: boolean;
  prompt: string;
  shot: string;
}
export interface TourPoint {
  position: Vector3;
  target?: Vector3;
  label: string;
}
export interface Interaction {
  position: Vector3;
  radius: number;
  label: string;
  activate: () => void | Vector3;
  enabled?: () => boolean;
}
export interface ExplorerConfig {
  collider: Object3D;
  dynamicColliders?: () => Box3[];
  spawn: Vector3;
  spawnTarget?: Vector3;
  overview: { position: Vector3; target: Vector3 };
  tour: TourPoint[];
  interactions: Interaction[];
  onState?: (state: ExplorerState) => void;
  onTourShot?: (label: string, index: number) => void;
  safeLanding?: (position: Vector3) => Vector3;
}
const EYE = 1.62;
const RADIUS = 0.31;
const HEIGHT = 1.79;
const SLOPE = Math.cos(MathUtils.degToRad(48));
const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);
const WALK_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);
const ownedKeys = new Set([
  ...WALK_KEYS,
  'KeyV',
  'KeyF',
  'KeyE',
  'KeyR',
  'Space',
  'ShiftLeft',
  'ShiftRight',
  'Escape',
]);
const damp = (dt: number, speed: number) => 1 - Math.exp(-dt * speed);

export class Explorer {
  mode: Mode = 'aerial';
  paused = false;
  grounded = false;
  tourProgress = 0;
  readonly tourDuration: number;
  state: ExplorerState = { mode: 'aerial', paused: false, prompt: '', shot: '' };
  private readonly tree = new Octree();
  private readonly body = new Capsule();
  private readonly velocity = new Vector3();
  private readonly keys = new Set<string>();
  private readonly orbitTarget = new Vector3();
  private readonly orbit = new Spherical();
  private readonly smoothOrbit = new Spherical();
  private readonly yawPitch = new Euler(0, 0, 0, 'YXZ');
  private readonly walkRotation = new Quaternion();
  private readonly ray = new Ray();
  private readonly viewBall = new Sphere(new Vector3(), 0.23);
  private readonly direction = new Vector3();
  private readonly stepDelta = new Vector3();
  private readonly viewGoal = new Vector3();
  private readonly curve: CatmullRomCurve3;
  private readonly gaze: CatmullRomCurve3;
  private readonly knotTimes = [0];
  private readonly disposeEvents = new AbortController();
  private readonly pointer = new Vector2();
  private drag = -1;
  private suppressPause = false;
  private lastShot = -1;
  private jumping = false;
  private eyeHeight = NaN;
  private pendingJump = false;
  private blend?: {
    from: Vector3;
    rotation: Quaternion;
    age: number;
    duration: number;
    lift: number;
  };
  constructor(
    readonly camera: PerspectiveCamera,
    readonly canvas: HTMLCanvasElement,
    readonly config: ExplorerConfig,
  ) {
    if (config.tour.length < 2) throw new Error('A cinematic path requires at least two points.');
    this.tree.maxLevel = 7;
    this.tree.trianglesPerLeaf = 20;
    this.tree.fromGraphNode(config.collider);
    this.curve = new CatmullRomCurve3(config.tour.map((p) => p.position));
    const targets = config.tour.map(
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
    for (let i = 1; i < config.tour.length; ++i) {
      let length = 0;
      let previous = config.tour[i - 1].position;
      for (let j = 1; j <= 20; j++) {
        const current = this.curve.getPoint((i - 1 + j / 20) / (config.tour.length - 1));
        length += current.distanceTo(previous);
        previous = current;
      }
      const floor = this.floorBelow(config.tour[i].position);
      const altitude = floor ? config.tour[i].position.y - floor.position.y : 10;
      const speed = MathUtils.lerp(2.9, 12, MathUtils.smoothstep(altitude, 2, 22));
      this.knotTimes.push(this.knotTimes[i - 1] + Math.max(1.35, length / speed));
    }
    this.tourDuration = this.knotTimes.at(-1)!;
    this.teleport(config.spawn);
    this.faceSpawn();
    this.orbitTarget.copy(config.overview.target);
    this.orbit.setFromVector3(config.overview.position.clone().sub(this.orbitTarget));
    this.smoothOrbit.copy(this.orbit);
    camera.position.copy(config.overview.position);
    camera.lookAt(this.orbitTarget);
    this.connect();
  }
  get feet() {
    return this.body.start.clone().addScaledVector(UP, -RADIUS);
  }
  private faceSpawn() {
    const delta = (
      this.config.spawnTarget ??
      this.config.spawn
        .clone()
        .add(DOWN)
        .add(new Vector3(0, 0, -1))
    )
      .clone()
      .sub(this.config.spawn);
    this.yawPitch.set(-0.025, Math.atan2(-delta.x, -delta.z), 0, 'YXZ');
    this.walkRotation.setFromEuler(this.yawPitch);
  }
  private floorBelow(position: Vector3) {
    this.ray.set(position, DOWN);
    return this.tree.rayIntersect(this.ray);
  }
  private normalizeCameraPosition(p: Vector3) {
    this.viewBall.center.copy(p);
    for (let i = 0; i < 3; i++) {
      const hit = this.tree.sphereIntersect(this.viewBall);
      if (!hit) break;
      this.viewBall.center.addScaledVector(hit.normal, hit.depth + 0.01);
    }
    p.copy(this.viewBall.center);
  }
  private connect() {
    const options = { signal: this.disposeEvents.signal };
    window.addEventListener(
      'blur',
      () => {
        this.keys.clear();
        if (this.mode === 'walk') this.pause();
      },
      options,
    );
    window.addEventListener(
      'keydown',
      (event) => {
        if (
          !ownedKeys.has(event.code) ||
          event.ctrlKey ||
          event.metaKey ||
          event.altKey ||
          (event.target instanceof HTMLElement &&
            event.target.matches('input,textarea,select,[contenteditable=true]'))
        )
          return;
        if (
          event.code === 'Space' &&
          event.target instanceof HTMLButtonElement &&
          this.mode !== 'walk'
        )
          return;
        event.preventDefault();
        if (event.repeat) return;
        if (event.code === 'Escape') {
          this.pause();
          return;
        }
        if (event.code === 'KeyV') {
          if (this.mode === 'walk') this.aerial();
          else this.walk();
          return;
        }
        if (this.paused) return;
        if (
          this.mode === 'tour' &&
          (WALK_KEYS.has(event.code) ||
            event.code === 'KeyF' ||
            event.code === 'Space' ||
            event.code === 'KeyE')
        )
          this.walk();
        if (this.mode === 'walk' && event.code === 'KeyR') {
          this.reset();
          return;
        }
        if (this.mode === 'walk' && event.code === 'KeyE') {
          this.interact();
          return;
        }
        if (this.mode === 'walk' && event.code === 'Space') this.pendingJump = true;
        this.keys.add(event.code);
      },
      options,
    );
    window.addEventListener('keyup', (event) => this.keys.delete(event.code), options);
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault(), options);
    this.canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (this.paused) return;
        if (this.mode === 'tour') {
          this.walk();
          return;
        }
        if (this.mode === 'walk') this.lock();
        this.drag = e.button;
        this.pointer.set(e.clientX, e.clientY);
        if (!document.pointerLockElement) this.canvas.setPointerCapture(e.pointerId);
      },
      options,
    );
    window.addEventListener('pointerup', () => (this.drag = -1), options);
    window.addEventListener(
      'mousemove',
      (e) => {
        if (this.paused || this.mode === 'tour') return;
        const locked = document.pointerLockElement === this.canvas;
        if (!locked && this.drag === -1) return;
        const dx = locked ? e.movementX : e.clientX - this.pointer.x;
        const dy = locked ? e.movementY : e.clientY - this.pointer.y;
        this.pointer.set(e.clientX, e.clientY);
        if (this.mode === 'walk') {
          this.yawPitch.y -= dx * 0.00225;
          this.yawPitch.x = MathUtils.clamp(this.yawPitch.x - dy * 0.00225, -1.45, 1.45);
        } else if (this.drag === 0) {
          this.orbit.theta -= dx * 0.0048;
          this.orbit.phi = MathUtils.clamp(this.orbit.phi - dy * 0.0048, 0.12, Math.PI * 0.486);
        } else {
          const gain = this.orbit.radius * 0.00145;
          this.direction.setFromMatrixColumn(this.camera.matrixWorld, 0);
          this.orbitTarget.addScaledVector(this.direction, -dx * gain);
          this.direction.setFromMatrixColumn(this.camera.matrixWorld, 1);
          this.orbitTarget.addScaledVector(this.direction, dy * gain);
        }
      },
      options,
    );
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.mode !== 'aerial' || this.paused) return;
        e.preventDefault();
        this.orbit.radius = MathUtils.clamp(
          this.orbit.radius * Math.exp(MathUtils.clamp(e.deltaY, -160, 160) * 0.0018),
          3,
          280,
        );
      },
      { ...options, passive: false },
    );
    document.addEventListener(
      'pointerlockchange',
      () => {
        if (!document.pointerLockElement && this.mode === 'walk' && !this.suppressPause)
          this.pause();
        this.suppressPause = false;
        this.drag = -1;
      },
      options,
    );
  }
  private lock() {
    if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
      try {
        const pending = this.canvas.requestPointerLock();
        pending?.catch(() => {});
      } catch {
        /* drag to look when pointer lock is unavailable */
      }
    }
  }
  private unlock() {
    if (document.pointerLockElement === this.canvas) {
      this.suppressPause = true;
      document.exitPointerLock();
    }
  }
  pause() {
    this.paused = true;
    this.keys.clear();
    this.pendingJump = false;
    this.unlock();
    this.emit();
  }
  resume() {
    this.paused = false;
    if (this.mode === 'walk') this.lock();
    this.emit();
  }
  teleport(feet: Vector3) {
    this.body.set(
      feet.clone().addScaledVector(UP, RADIUS),
      feet.clone().addScaledVector(UP, HEIGHT - RADIUS),
      RADIUS,
    );
    this.eyeHeight = feet.y + EYE;
    this.velocity.set(0, 0, 0);
    this.grounded = false;
    this.pendingJump = false;
    this.jumping = false;
  }
  reset() {
    this.teleport(this.config.spawn);
    this.faceSpawn();
    this.blend = undefined;
    if (this.mode === 'walk') this.walkView(1);
    this.emit();
  }
  private transition(distance: number) {
    this.blend = {
      from: this.camera.position.clone(),
      rotation: this.camera.quaternion.clone(),
      age: 0,
      duration: MathUtils.clamp(distance * 0.016, 0.3, 1.65),
      lift: Math.min(distance * 0.14, 14),
    };
  }
  private tourLanding() {
    const p = this.camera.position;
    if (this.config.safeLanding) return this.config.safeLanding(p);
    const nearestFloor = this.floorBelow(p);
    let landing = this.config.spawn,
      best = Infinity;
    for (const knot of this.config.tour) {
      const floor = this.floorBelow(knot.position);
      const distance = knot.position.distanceToSquared(p);
      if (
        floor &&
        floor.distance < 2.6 &&
        distance < best &&
        floor.triangle.getNormal(this.direction).y >= SLOPE
      ) {
        landing = floor.position;
        best = distance;
      }
    }
    if (
      nearestFloor &&
      nearestFloor.distance < 3 &&
      nearestFloor.triangle.getNormal(this.direction).y >= SLOPE &&
      nearestFloor.position.distanceToSquared(landing) < 49 &&
      Math.abs(nearestFloor.position.y - landing.y) < 1.8
    ) {
      return nearestFloor.position;
    }
    return landing;
  }
  walk() {
    const prior = this.mode;
    if (prior === 'tour') {
      this.teleport(this.tourLanding());
      this.yawPitch.setFromQuaternion(this.camera.quaternion, 'YXZ');
      this.yawPitch.z = 0;
      this.walkRotation.setFromEuler(this.yawPitch);
    }
    if (prior !== 'walk') this.transition(this.feet.distanceTo(this.camera.position));
    this.mode = 'walk';
    this.paused = false;
    this.keys.clear();
    this.lock();
    this.emit();
  }
  aerial() {
    if (this.mode !== 'aerial') {
      this.orbitTarget.copy(this.camera.position).addScaledVector(UP, -0.5);
      this.camera.getWorldDirection(this.direction);
      this.direction.y = 0;
      this.direction.normalize();
      this.orbitTarget.addScaledVector(this.direction, 11);
      this.orbit.set(29, 0.99, Math.atan2(-this.direction.x, -this.direction.z));
      this.smoothOrbit.copy(this.orbit);
      this.transition(24);
    }
    this.mode = 'aerial';
    this.paused = false;
    this.keys.clear();
    this.unlock();
    this.emit();
  }
  startTour() {
    this.transition(this.camera.position.distanceTo(this.config.tour[0].position));
    this.mode = 'tour';
    this.paused = false;
    this.keys.clear();
    this.unlock();
    this.tourProgress = 0;
    this.lastShot = -1;
    this.emit();
  }
  sampleTour(progress: number) {
    const time = MathUtils.clamp(progress, 0, 1) * this.tourDuration;
    let i = 0;
    while (i < this.knotTimes.length - 2 && this.knotTimes[i + 1] <= time) i++;
    const frac = (time - this.knotTimes[i]) / (this.knotTimes[i + 1] - this.knotTimes[i]);
    const t = MathUtils.clamp((i + frac) / (this.knotTimes.length - 1), 0, 1);
    const index = frac >= 0.999999 ? i + 1 : i;
    return {
      position: this.curve.getPoint(t),
      target: this.gaze.getPoint(t),
      label: this.config.tour[index].label,
      index,
    };
  }
  private nearest() {
    if (this.mode !== 'walk' || this.paused) return;
    let closest: Interaction | undefined,
      distance = Infinity;
    const feet = this.feet;
    for (const object of this.config.interactions) {
      const d = feet.distanceToSquared(object.position);
      if (
        d <= object.radius * object.radius &&
        d < distance &&
        (!object.enabled || object.enabled())
      ) {
        closest = object;
        distance = d;
      }
    }
    return closest;
  }
  interact() {
    const object = this.nearest();
    if (!object) return false;
    const dest = object.activate();
    if (dest instanceof Vector3) {
      this.teleport(dest);
      this.blend = undefined;
    }
    this.emit();
    return true;
  }
  private emit() {
    const next = {
      mode: this.mode,
      paused: this.paused,
      prompt: this.nearest()?.label ?? '',
      shot: this.mode === 'tour' ? this.config.tour[Math.max(this.lastShot, 0)].label : '',
    };
    if (
      Object.keys(next).some(
        (k) => next[k as keyof ExplorerState] !== this.state[k as keyof ExplorerState],
      )
    ) {
      this.state = next;
      this.config.onState?.(next);
    }
  }
  private axis(positive: string, negative: string, altPos = '', altNeg = '') {
    return (
      Number(this.keys.has(positive) || this.keys.has(altPos)) -
      Number(this.keys.has(negative) || this.keys.has(altNeg))
    );
  }
  private simulate(dt: number) {
    const strafe = this.axis('KeyD', 'KeyA', 'ArrowRight', 'ArrowLeft');
    const forward = this.axis('KeyW', 'KeyS', 'ArrowUp', 'ArrowDown');
    const speed = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 6.1 : 3.3;
    this.direction
      .set(strafe, 0, -forward)
      .normalize()
      .applyAxisAngle(UP, this.yawPitch.y)
      .multiplyScalar(speed);
    const damping = damp(dt, this.grounded ? 13 : 5);
    this.velocity.x = MathUtils.lerp(this.velocity.x, this.direction.x, damping);
    this.velocity.z = MathUtils.lerp(this.velocity.z, this.direction.z, damping);
    if (this.pendingJump && this.grounded) {
      this.velocity.y = 5.3;
      this.jumping = true;
      this.grounded = false;
    }
    this.pendingJump = false;
    this.velocity.y = Math.max(-26, this.velocity.y - 16 * dt);
    const wasGrounded = this.grounded;
    this.grounded = false;
    const before = this.body.start.clone();
    this.body.translate(this.stepDelta.copy(this.velocity).multiplyScalar(dt));
    for (let i = 0; i < 3; i++) {
      const contact = this.tree.capsuleIntersect(this.body);
      if (!contact || contact.depth < 1e-7) break;
      this.body.translate(this.stepDelta.copy(contact.normal).multiplyScalar(contact.depth + 1e-6));
      if (contact.normal.y >= SLOPE && this.velocity.y <= 0) {
        this.grounded = true;
        this.jumping = false;
        this.velocity.y = 0;
      } else if (contact.normal.y > 0 && contact.normal.y < SLOPE) {
        const wall = contact.normal.clone().setY(0).normalize();
        const into = this.velocity.dot(wall);
        if (into < 0) this.velocity.addScaledVector(wall, -into);
      } else {
        const into = this.velocity.dot(contact.normal);
        if (into < 0) this.velocity.addScaledVector(contact.normal, -into);
      }
    }
    if (!this.jumping && !this.grounded && this.velocity.y <= 0) {
      const centerFloor = this.floorBelow(this.body.start);
      if (
        centerFloor &&
        centerFloor.distance <= RADIUS + 0.018 &&
        centerFloor.triangle.getNormal(this.stepDelta).y >= SLOPE
      ) {
        this.grounded = true;
        this.velocity.y = 0;
      }
    }
    if ((wasGrounded || this.grounded) && !this.jumping && this.direction.lengthSq() > 0) {
      // The rounded toe meets a riser before the capsule axis reaches the tread.
      // Probe at the leading edge, but advance only one movement step.
      const desired = this.direction.clone().divideScalar(speed);
      const probe = before.clone().addScaledVector(desired, RADIUS + dt * speed + 0.035);
      probe.y += 0.39;
      const floor = this.floorBelow(probe);
      if (floor && floor.triangle.getNormal(this.stepDelta).y >= SLOPE) {
        const rise = floor.position.y - (before.y - RADIUS);
        const flatTread = floor.triangle.getNormal(this.stepDelta).y > 0.985;
        if (flatTread && rise > 0.055 && rise <= 0.36) {
          const bottom = before.clone().addScaledVector(desired, dt * speed);
          bottom.y = floor.position.y + RADIUS + 0.006;
          const candidate = new Capsule(
            bottom,
            bottom.clone().addScaledVector(UP, HEIGHT - 2 * RADIUS),
            RADIUS,
          );
          if (!this.tree.capsuleIntersect(candidate)) {
            this.body.copy(candidate);
            this.grounded = true;
            this.velocity.y = 0;
          }
        }
      }
    }
    for (const box of this.config.dynamicColliders?.() ?? []) {
      if (box.max.y <= this.body.start.y - RADIUS || box.min.y >= this.body.end.y + RADIUS)
        continue;
      const p = this.body.start;
      const dx = p.x - MathUtils.clamp(p.x, box.min.x, box.max.x),
        dz = p.z - MathUtils.clamp(p.z, box.min.z, box.max.z);
      const dist = Math.hypot(dx, dz);
      if (dist >= RADIUS) continue;
      if (dist > 1e-6)
        this.body.translate(this.stepDelta.set(dx, 0, dz).multiplyScalar((RADIUS - dist) / dist));
      else this.body.translate(this.stepDelta.copy(before).sub(p).setY(0));
    }
    if (this.body.start.y < this.config.spawn.y - 42) this.reset();
  }
  private walkView(dt: number) {
    const height = this.body.start.y + EYE - RADIUS;
    this.eyeHeight = this.grounded ? MathUtils.lerp(this.eyeHeight, height, damp(dt, 16)) : height;
    this.camera.position.set(this.body.start.x, this.eyeHeight, this.body.start.z);
    this.walkRotation.setFromEuler(this.yawPitch);
    this.camera.quaternion.slerp(this.walkRotation, damp(dt, 35));
  }
  private aerialView(dt: number) {
    const forward = this.axis('KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'),
      strafe = this.axis('KeyD', 'KeyA', 'ArrowRight', 'ArrowLeft');
    const theta = this.orbit.theta;
    this.direction.set(
      strafe * Math.cos(theta) - forward * Math.sin(theta),
      this.axis('KeyR', 'KeyF'),
      -strafe * Math.sin(theta) - forward * Math.cos(theta),
    );
    this.orbitTarget.addScaledVector(
      this.direction.normalize(),
      dt * MathUtils.clamp(this.orbit.radius * 0.55, 6, 46),
    );
    this.orbitTarget.x = MathUtils.clamp(this.orbitTarget.x, -160, 160);
    this.orbitTarget.z = MathUtils.clamp(this.orbitTarget.z, -160, 160);
    this.orbitTarget.y = MathUtils.clamp(this.orbitTarget.y, -3, 140);
    const a = damp(dt, 13);
    this.smoothOrbit.radius = MathUtils.lerp(this.smoothOrbit.radius, this.orbit.radius, a);
    this.smoothOrbit.theta = MathUtils.lerp(this.smoothOrbit.theta, this.orbit.theta, a);
    this.smoothOrbit.phi = MathUtils.lerp(this.smoothOrbit.phi, this.orbit.phi, a);
    this.viewGoal.setFromSpherical(this.smoothOrbit).add(this.orbitTarget);
    const support = this.floorBelow(this.viewGoal.clone().addScaledVector(UP, 180));
    if (support) this.viewGoal.y = Math.max(this.viewGoal.y, support.position.y + 0.65);
    this.normalizeCameraPosition(this.viewGoal);
    this.camera.position.copy(this.viewGoal);
    this.camera.lookAt(this.orbitTarget);
  }
  update(seconds: number) {
    if (this.paused || !Number.isFinite(seconds)) return;
    const dt = MathUtils.clamp(seconds, 0, 0.1);
    if (this.mode === 'walk') {
      let remaining = dt;
      while (remaining > 0.000001) {
        const step = Math.min(remaining, 1 / 90);
        this.simulate(step);
        remaining -= step;
      }
      this.walkView(dt);
    } else if (this.mode === 'aerial') this.aerialView(dt);
    else {
      this.tourProgress = Math.min(1, this.tourProgress + dt / this.tourDuration);
      const shot = this.sampleTour(this.tourProgress);
      if (shot.index !== this.lastShot) {
        this.lastShot = shot.index;
        this.config.onTourShot?.(shot.label, shot.index);
      }
      this.camera.position.copy(shot.position);
      this.normalizeCameraPosition(this.camera.position);
      if (shot.target.distanceToSquared(this.camera.position) > 0.001)
        this.camera.lookAt(shot.target);
      if (this.tourProgress >= 1) {
        this.mode = 'aerial';
        this.orbitTarget.copy(shot.target);
        this.orbit.setFromVector3(this.camera.position.clone().sub(this.orbitTarget));
        this.smoothOrbit.copy(this.orbit);
      }
    }
    if (this.blend) {
      const b = this.blend;
      b.age += dt;
      const t = MathUtils.smoothstep(b.age / b.duration, 0, 1);
      const desired = this.camera.quaternion.clone();
      this.camera.position.lerp(b.from, 1 - t);
      this.camera.position.y += b.lift * Math.sin(t * Math.PI);
      if (b.lift > 1 && t > 0.02 && t < 0.98) {
        const overhead = this.floorBelow(this.camera.position.clone().addScaledVector(UP, 160));
        if (overhead)
          this.camera.position.y = Math.max(this.camera.position.y, overhead.position.y + 0.35);
      }
      this.normalizeCameraPosition(this.camera.position);
      this.camera.quaternion.copy(b.rotation).slerp(desired, t);
      if (t >= 1) this.blend = undefined;
    }
    this.emit();
  }
  dispose() {
    this.disposeEvents.abort();
    this.unlock();
    this.tree.clear();
  }
}
