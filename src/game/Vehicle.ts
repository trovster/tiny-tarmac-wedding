import { Quaternion, Vector3 } from 'three'
import { clamp, closestOnSegments, lerp } from '../world/Ground'
import type { Ground, Post, Surface, Wall } from '../world/Ground'

/**
 * The truck: a six degree-of-freedom rigid body on four sprung wheels, from Backcountry Run's buggy.
 * World axes: +x east, +z south, +y up. The truck's own axes: +z forward, +x to the driver's left.
 */
export const TUNING = {
  gravity: 9.81, restLength: 0.64, travel: 0.4, wheelRadius: 0.43, wheelX: 1.25, rearAxle: -2.2, frontAxle: 2.3,
  engineForce: 8000, brakeForce: 16000, drag: 32, rollingDrag: 0.013,
  lateralStiffness: 7.5, steerAngle: 0.9, grip: 1.08, turnScrub: 0.3, turnScrubMax: 1.8,
  skidSlip: 2.2, // sideways tyre speed (m/s) where cornering starts to mark the road
  // Footprint half sizes (m), restitution, share of the off-centre spin kept and its cap (rad/s), sliding friction.
  halfWidth: 1.5, halfLength: 4, hitBounce: 0.25, hitSpin: 0.5, hitSpinMax: 5, hitFriction: 0.12,
  /** Lampposts give way above this speed (m/s); below it they wobble and stop the truck. */
  breakSpeed: 4,
}
interface Load { mass: number; pitch: number; yaw: number; roll: number; spring: number; damping: number; rollCenter: number; height: number; sway: number }
// height: how far up the leaning load reaches (m). sway: the body is drawn, and hits lampposts, leaning this many times
// further than the suspension really rolls. Settings in between are blended by how much is on board.
const EMPTY: Load = { mass: 1500, pitch: 7000, yaw: 8200, roll: 1500, spring: 17000, damping: 1300, rollCenter: 0.8, height: 2, sway: 2 }
const FULL: Load = { mass: 2750, pitch: 11500, yaw: 13500, roll: 3100, spring: 24000, damping: 1700, rollCenter: 1, height: 2.4, sway: 2.4 }

export interface DriveInput { steer: number; throttle: number; brake: number; handbrake: number }
export interface Wheel { surface: Surface; mount: Vector3; length: number; compression: number; grounded: boolean; point: Vector3; load: number; skid: number }
/** What happened in the last step. wall and post: closing speed (m/s). hit: the wall that was hit hardest. felled: lampposts knocked down. */
export interface VehicleEvents { wall: number; hit?: Wall; post: number; bump: number; felled: Post[] }

const cross = (a: Vector3, b: Vector3) => new Vector3().crossVectors(a, b)
const UP = new Vector3(0, 1, 0), FORWARD = new Vector3(0, 0, 1), LEFT = new Vector3(1, 0, 0)
/** Chassis and load corners that hold a toppling truck off the ground. */
const BODY_POINTS = [-0.3, 2.2].flatMap(y => [-1.4, 1.4].flatMap(x => [-3.4, 3.4].map(z => new Vector3(x, y, z))))

export class Vehicle {
  position = new Vector3(0, 0.92, 0)
  rotation = new Quaternion()
  velocity = new Vector3()
  angularVelocity = new Vector3()
  previousPosition = this.position.clone()
  previousRotation = this.rotation.clone()
  wheels: Wheel[] = [TUNING.rearAxle, TUNING.frontAxle].flatMap(z => [-1, 1].map(x => ({
    surface: { grip: 1, drag: 1 }, mount: new Vector3(x * TUNING.wheelX, -0.04, z), length: TUNING.restLength, compression: 0, grounded: false,
    point: new Vector3(), load: 0, skid: 0,
  })))
  events: VehicleEvents = { wall: 0, post: 0, bump: 0, felled: [] }
  grounded = 0
  /** Front wheel angle (rad), positive to the driver's right. */
  steerAngle = 0
  braking = false
  reversing = false
  load: Load = { ...EMPTY }
  private reverseTime = 0
  private force = new Vector3()
  private torque = new Vector3()

  get forward() { return FORWARD.clone().applyQuaternion(this.rotation) }
  get up() { return UP.clone().applyQuaternion(this.rotation) }
  /** Heading on the map: atan2(x, z) of the forward direction. */
  get yaw() { const f = this.forward; return Math.atan2(f.x, f.z) }
  get speed() { return Math.hypot(this.velocity.x, this.velocity.z) }
  get signedSpeed() { return this.velocity.dot(this.forward) }
  get skid() { return this.wheels.reduce((v, w) => Math.max(v, w.skid), 0) }
  /** Real suspension roll (rad), positive when leaning to the driver's left. */
  get roll() { return -Math.asin(clamp(LEFT.clone().applyQuaternion(this.rotation).y, -1, 1)) }
  /** The exaggerated lean that is drawn and that hits lampposts (rad). */
  get lean() { return this.roll * this.load.sway }
  /** How far the load hangs out over the side it leans to (m), positive to the left. */
  get overhang() { return this.load.height * Math.sin(this.lean) }

  /** How much is aboard, 0 to 1: heavier, and slower to stop. */
  setLoad(n: number) {
    for (const k of Object.keys(EMPTY) as (keyof Load)[]) this.load[k] = lerp(EMPTY[k], FULL[k], n)
  }
  reset(x: number, z: number, yaw: number) {
    this.position.set(x, 0.92, z)
    this.rotation.setFromAxisAngle(UP, yaw)
    this.velocity.setScalar(0); this.angularVelocity.setScalar(0)
    this.previousPosition.copy(this.position); this.previousRotation.copy(this.rotation)
    this.reverseTime = 0
    for (const w of this.wheels) { w.length = TUNING.restLength; w.compression = 0; w.grounded = false; w.skid = 0 }
  }
  interpolated(alpha: number) {
    return { position: this.previousPosition.clone().lerp(this.position, alpha), rotation: this.previousRotation.clone().slerp(this.rotation, alpha) }
  }

  private apply(force: Vector3, offset: Vector3) { this.force.add(force); this.torque.add(cross(offset, force)) }
  private pointVelocity(offset: Vector3) { return this.velocity.clone().add(cross(this.angularVelocity, offset)) }
  private inverseInertia(v: Vector3) {
    const local = v.clone().applyQuaternion(this.rotation.clone().invert())
    local.x /= this.load.pitch; local.y /= this.load.yaw; local.z /= this.load.roll
    return local.applyQuaternion(this.rotation)
  }

  step(dt: number, input: DriveInput, world: Ground) {
    const { mass, spring, damping, rollCenter } = this.load
    this.previousPosition.copy(this.position); this.previousRotation.copy(this.rotation)
    this.events = { wall: 0, post: 0, bump: 0, felled: [] }
    this.force.set(0, -mass * TUNING.gravity, 0); this.torque.setScalar(0)
    const forward = this.forward, up = this.up, speed = this.velocity.dot(forward)
    this.steerAngle = input.steer * TUNING.steerAngle / (1 + Math.abs(speed) * 0.026)
    if (input.brake && speed < 0.65 && !input.throttle) this.reverseTime += dt
    else if (!input.brake || input.throttle) this.reverseTime = 0
    this.reversing = this.reverseTime > 0.25
    this.braking = !!input.brake && !this.reversing || !!input.handbrake
    this.grounded = 0
    for (const w of this.wheels) {
      const offset = w.mount.clone().applyQuaternion(this.rotation), mount = this.position.clone().add(offset)
      const ground = world.heightAt(mount.x, mount.z), separation = mount.y - ground
      w.length = clamp(separation - TUNING.wheelRadius, TUNING.restLength - TUNING.travel, TUNING.restLength + 0.13)
      w.compression = TUNING.restLength - w.length
      w.grounded = up.y > 0.15 && separation <= TUNING.restLength + TUNING.wheelRadius && separation > -0.2
      w.point.set(mount.x, ground, mount.z)
      w.load = w.skid = 0
      w.surface = world.surfaceAt(mount.x, mount.z)
      if (!w.grounded) continue
      this.grounded++
      const vn = this.pointVelocity(offset).y, stop = Math.max(0, w.compression - TUNING.travel * 0.8)
      w.load = Math.min(22000, Math.max(0, spring * Math.max(0, w.compression) - damping * vn) + stop * stop * 350000)
      if (stop > 0.02) this.events.bump = Math.max(this.events.bump, -vn)
    }
    this.wheels.forEach((w, i) => {
      if (!w.grounded) return
      const front = i > 1
      this.apply(UP.clone().multiplyScalar(w.load), w.mount.clone().applyQuaternion(this.rotation))
      const turn = front ? this.steerAngle : 0
      const tangent = forward.clone().multiplyScalar(Math.cos(turn)).addScaledVector(LEFT.clone().applyQuaternion(this.rotation), -Math.sin(turn))
      tangent.y = 0; tangent.normalize()
      const side = cross(UP, tangent), offset = w.point.clone().sub(this.position)
      const velocity = this.pointVelocity(offset), longitudinal = velocity.dot(tangent), lateral = velocity.dot(side)
      let drive = input.throttle * TUNING.engineForce / 4
      if (this.reversing) drive -= TUNING.engineForce * 0.55 * Math.max(0, 1 + Math.min(0, speed) / 6) / 4
      const braking = (this.reversing ? 0 : input.brake) // analogue: a gentle foot is gentle on the cake
         + (front ? 0 : input.handbrake * 1.5)
      drive -= Math.sign(longitudinal) * Math.min(Math.abs(longitudinal) * mass / (4 * dt), braking * TUNING.brakeForce / 4)
      drive -= longitudinal * TUNING.rollingDrag * w.surface.drag * mass * TUNING.gravity / 20
      let push = -lateral * mass / 4 * TUNING.lateralStiffness
      const grip = w.load * TUNING.grip * w.surface.grip * (!front && input.handbrake ? 0.32 : 1), wanted = Math.hypot(drive, push)
      const slipping = wanted > grip
      if (slipping) { drive *= grip / wanted; push *= grip / wanted }
      w.skid = Math.max(slipping ? clamp((Math.abs(lateral) - TUNING.skidSlip) / 2, 0, 1) : 0,
        slipping && braking > 0 && Math.abs(longitudinal) > 4 ? 1 : 0, !front && input.handbrake && Math.abs(longitudinal) > 2 ? 1 : 0)
      const arm = offset.clone()
      arm.y = Math.max(arm.y, -rollCenter)
      this.apply(tangent.multiplyScalar(drive).addScaledVector(side, push), arm)
    })
    this.force.addScaledVector(this.velocity, -TUNING.drag * this.velocity.length())
    if (this.grounded) { // a hard turn drags the tyres: shed speed in proportion to the turn
      const flat = this.velocity.clone(); flat.y = 0
      this.force.addScaledVector(flat, -TUNING.turnScrub * Math.min(Math.abs(this.angularVelocity.y), TUNING.turnScrubMax) * mass)
    }
    for (const point of BODY_POINTS) {
      const offset = point.clone().applyQuaternion(this.rotation), p = this.position.clone().add(offset)
      const depth = world.heightAt(p.x, p.z) + 0.055 - p.y
      if (depth > 0) this.apply(UP.clone().multiplyScalar(clamp(depth * 85000 - this.pointVelocity(offset).y * 4500, 0, 45000)), offset)
    }
    this.velocity.addScaledVector(this.force, dt / mass)
    this.angularVelocity.add(this.inverseInertia(this.torque).multiplyScalar(dt))
    this.angularVelocity.multiplyScalar(Math.exp(-(this.grounded ? 1.1 : 0.3) * dt))
    const spin = new Quaternion(this.angularVelocity.x, this.angularVelocity.y, this.angularVelocity.z, 0).multiply(this.rotation)
    this.rotation.set(this.rotation.x + spin.x * dt / 2, this.rotation.y + spin.y * dt / 2,
      this.rotation.z + spin.z * dt / 2, this.rotation.w + spin.w * dt / 2).normalize()
    this.position.addScaledVector(this.velocity, dt)
    this.collide(world)
  }

  /**
   * Lampposts are cylinders against the truck's box, which is wider on the side it leans to. Buildings and vehicles are
   * capsules against the truck's own capsule. Overlaps are pushed out along the contact normal, then an impulse removes
   * the closing speed and turns the truck when it is off-centre. A step moves about 0.12 m, so nothing tunnels through.
   */
  private collide(world: Ground) {
    const f = this.forward, len = Math.hypot(f.x, f.z)
    if (len < 0.2) return
    const fx = f.x / len, fz = f.z / len, lx = fz, lz = -fx, { halfWidth: hw, halfLength: hl } = TUNING, over = this.overhang
    for (const c of world.postsNear(this.position.x, this.position.z)) {
      if (c.down) continue
      const reach = c.soft ? 0 : over, left = hw + Math.max(0, reach), right = -hw + Math.min(0, reach) // only a lamppost is tall enough to meet the load
      const dx = c.x - this.position.x, dz = c.z - this.position.z, across = dx * lx + dz * lz, along = dx * fx + dz * fz
      let cx = clamp(across, right, left), cz = clamp(along, -hl, hl), nx = across - cx, nz = along - cz, depth: number
      const dist = Math.hypot(nx, nz)
      if (dist >= c.r) continue
      if (dist > 1e-5) { nx /= dist; nz /= dist; depth = c.r - dist }
      else { // the post is inside the box: leave by the nearest face
        const ex = Math.min(left - across, across - right), ez = hl - Math.abs(along)
        if (ex < ez) { nx = left - across < across - right ? 1 : -1; nz = 0; cx = nx > 0 ? left : right; depth = c.r + ex }
        else { nx = 0; nz = Math.sign(along) || 1; cz = nz * hl; depth = c.r + ez }
      }
      if (this.speed > (c.soft ? 0.5 : TUNING.breakSpeed)) { // it falls, and the truck carries on: slower after a square hit than after a clip
        c.down = true; c.dx = this.velocity.x / this.speed; c.dz = this.velocity.z / this.speed
        this.events.felled.push(c); this.events.post = Math.max(this.events.post, this.speed)
        const heavy = c.soft ? 0.12 : 1
        this.velocity.multiplyScalar(1 - (0.4 * Math.abs(nz) + 0.12 * Math.abs(nx)) * heavy)
        this.angularVelocity.y += clamp(cx * nz * 0.35, -0.6, 0.6) * heavy
        continue
      }
      const before = this.events.post
      this.impact(new Vector3(-(nx * lx + nz * fx), 0, -(nx * lz + nz * fz)), new Vector3(cx * lx + cz * fx, 0, cx * lz + cz * fz), depth, 'post')
      if (this.events.post > before) { c.wobble = this.events.post; c.dx = nx * lx + nz * fx; c.dz = nx * lz + nz * fz }
    }
    const reach = hl - hw // half the length of the truck's own capsule
    for (const w of world.wallsNear(this.position.x, this.position.z)) {
      const px = this.position.x, pz = this.position.z, ax = px - fx * reach, az = pz - fz * reach, bx = px + fx * reach, bz = pz + fz * reach
      const [ca, cw] = closestOnSegments(ax, az, bx, bz, w.x0, w.z0, w.x1, w.z1)
      let nx = ca[0] - cw[0], nz = ca[1] - cw[1], depth: number
      const dist = Math.hypot(nx, nz)
      if (dist >= hw + w.r) continue
      if (dist > 1e-5) { nx /= dist; nz /= dist; depth = hw + w.r - dist }
      else { // the centre line crosses the wall: leave by the side the truck's centre is on
        const dx = w.x1 - w.x0, dz = w.z1 - w.z0, l = Math.hypot(dx, dz) || 1, s = Math.sign((px - w.x0) * -dz + (pz - w.z0) * dx) || 1
        nx = -dz / l * s; nz = dx / l * s
        depth = hw + w.r - Math.min((ax - w.x0) * nx + (az - w.z0) * nz, (bx - w.x0) * nx + (bz - w.z0) * nz)
      }
      const before = this.events.wall
      this.impact(new Vector3(nx, 0, nz), new Vector3(ca[0] - nx * hw - px, 0, ca[1] - nz * hw - pz), depth, 'wall')
      if (this.events.wall > before) this.events.hit = w
    }
  }

  private impact(n: Vector3, offset: Vector3, depth: number, event: 'wall' | 'post') {
    this.position.addScaledVector(n, depth)
    const relative = this.pointVelocity(offset), vn = relative.dot(n)
    if (vn >= 0) return
    const arm = cross(offset, n), k = 1 / this.load.mass + cross(this.inverseInertia(arm), offset).dot(n)
    const j = -(1 + (vn < -2 ? TUNING.hitBounce : 0)) * vn / k
    const slide = relative.addScaledVector(n, -vn); slide.y = 0
    const sliding = slide.length(), impulse = n.clone().multiplyScalar(j)
    if (sliding > 1e-3) impulse.addScaledVector(slide, -Math.min(TUNING.hitFriction * j, sliding * this.load.mass * 0.5) / sliding)
    this.velocity.addScaledVector(impulse, 1 / this.load.mass)
    this.angularVelocity.add(this.inverseInertia(cross(offset, impulse)).multiplyScalar(TUNING.hitSpin))
    this.angularVelocity.y = clamp(this.angularVelocity.y, -TUNING.hitSpinMax, TUNING.hitSpinMax)
    this.events[event] = Math.max(this.events[event], -vn)
  }
}
