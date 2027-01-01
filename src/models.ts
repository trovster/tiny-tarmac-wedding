import { Group, Mesh, MeshBasicMaterial } from 'three'
import type { Object3D } from 'three'
import { guest, tier, TIERS, topper } from './cargo'
import { TUNING } from './game/Vehicle'
import type { Vehicle } from './game/Vehicle'
import { Batch } from './world/Shapes'
import { CREAM, DARK, GLASS, lamps, paint, solid, STEEL, wheel } from './world/Vehicles'

const RED = 0xdf3b30, WHITE = 0xfffaf2
/** How far the bed and cab stand above the chassis (m), and the underside of the bed in the body's own frame. */
const RAISE = 0.4, UNDER = 0.85, WHEEL = 0.52
/** The top of the bed, and where the cake and the bride ride, forward of the truck's middle. */
const FLOOR = 1.07, CAKE_Z = -1.9, BRIDE_Z = 0.55

/** A guest's car: tins and all. */
export function guestCar(colour: number, tins: boolean) { return solid(guest(new Batch(), colour, {}, tins)) }

/** The bride, standing (or `sitting`): a white dress, a veil and a bunch of flowers. About 2 m tall, larger than life. */
export function bride(sitting = false) {
  const b = new Batch(), skin = 0x8a5a3c, hair = 0x2a1d16, up = sitting ? -0.35 : 0
  b.cone(WHITE, sitting ? 0.85 : 0.75, sitting ? 0.95 : 1.35, {}, 14)
  b.cylinder(WHITE, 0.34, 0.6, { y: 1 + up }, 10, 0.27).blob(skin, 0.34, { y: 1.95 + up, z: 0.04 }, 2).blob(hair, 0.36, { y: 2.06 + up, z: -0.08, sy: 0.8 }, 1)
  b.cone(0xffffff, 0.62, 1.15, { y: 1.35 + up, z: -0.42, rx: -0.14 }, 10).blob(0xffd9e6, 0.12, { y: 2.38 + up, z: -0.05 }, 1)
  for (const s of [-1, 1]) b.box(skin, 0.15, 0.12, 0.6, { x: s * 0.3, y: 1.35 + up, z: 0.25, ry: -s * 0.5 }).blob(DARK, 0.05, { x: s * 0.12, y: 2.02 + up, z: 0.35 })
  for (const [x, y, z, c] of [[0, 0, 0, 0xe05a86], [-0.18, -0.03, 0.02, 0xffbe3d], [0.18, -0.03, 0.02, 0x8456b8], [0, -0.04, 0.2, 0xf49ac1]] as const) b.blob(c, 0.16, { x, y: 1.35 + up + y, z: 0.55 + z }, 1)
  b.blob(0x6d9a57, 0.2, { y: 1.22 + up, z: 0.55 }, 1)
  return solid(b)
}
/** The cake, a tier to a mesh, so that each can go its own way. The sugar couple ride on whichever is on top. */
export function cakeModel() {
  const root = new Group(), top = solid(topper(new Batch(), {}, 1.15))
  const tiers = TIERS.map((_, i) => solid(tier(new Batch(), i)))
  const board = solid(new Batch().cylinder(0xffbe3d, 1.5, 0.07, {}, 24))
  root.add(board, ...tiers, top)
  /** `n` tiers, leaning (u, v) to the left and forwards, slid by (x, z). */
  const set = (n: number, u = 0, v = 0, x = 0, z = 0) => {
    let y = 0.07
    tiers.forEach((m, i) => {
      m.visible = i < n
      const k = i + 0.35
      m.position.set(x + u * k * 0.75, y, z + v * k * 0.75); m.rotation.set(v * k * 0.35, 0, -u * k * 0.35)
      if (i < n) y += TIERS[i][1]
    })
    top.visible = n === TIERS.length
    top.position.set(x + u * 2.6, y, z + v * 2.6); top.rotation.set(v * 0.9, 0, -u * 0.9)
  }
  set(3)
  return { root, set }
}

/** The big red truck, with a flatbed for the cake and a seat for the bride. */
export class Truck {
  readonly root = new Group()
  private body = new Group()
  private wheels: Object3D[] = []
  private head: Mesh
  private tail: Mesh
  readonly cake = cakeModel()
  readonly bride = bride(true)
  private spin = 0
  constructor() {
    const base = new Batch(), b = new Batch(), head = new Batch(), tail = new Batch(), lift = -0.92
    // Chassis: stays with the wheels while the body sways above it.
    base.box(DARK, 0.3, 0.16, 0.7, { y: 0.45, z: -3.8 }).box(DARK, 1.5, 0.3, 7, { y: 0.45 }).box(DARK, 2.7, 0.34, 0.3, { y: 0.4, z: 3.55 }).box(STEEL, 0.5, 0.45, 1.2, { x: 1.1, y: 0.35, z: 0.2 }).box(STEEL, 0.5, 0.45, 1.2, { x: -1.1, y: 0.35, z: 0.2 })
    // The bed: pale boards, low white sides and a ribbon along each.
    b.box(0x9b3029, 2.9, 0.22, 5.3, { y: 0.85, z: -1.1 }).box(0xe8d2ae, 2.7, 0.04, 5.1, { y: FLOOR - 0.03, z: -1.1 })
    for (let i = 1; i < 6; i++) b.box(0xcdb48e, 0.04, 0.02, 5.1, { x: -1.35 + i * 0.45, y: FLOOR + 0.005, z: -1.1 })
    for (const s of [-1, 1]) {
      b.box(RED, 0.14, 0.4, 5.3, { x: s * 1.43, y: 1, z: -1.1 }).box(CREAM, 0.18, 0.08, 5.34, { x: s * 1.43, y: 1.4, z: -1.1 })
      for (let i = 0; i < 4; i++) b.blob(0xf49ac1, 0.14, { x: s * 1.53, y: 1.25, z: -3.1 + i * 1.3, sz: 1.8 }, 1)
    }
    b.box(RED, 2.9, 0.4, 0.14, { y: 1, z: -3.72 }).box(CREAM, 2.96, 0.08, 0.18, { y: 1.4, z: -3.72 })
    b.box(RED, 2.9, 1.25, 0.2, { y: 1, z: 1.55 }).box(CREAM, 2.96, 0.1, 0.24, { y: 2.25, z: 1.55 }).box(0x8456b8, 2.2, 0.3, 0.6, { y: FLOOR, z: BRIDE_Z + 0.35 })
    // Cab: a fat, round-shouldered box with a big windscreen.
    b.taper(RED, 2.94, 1.15, 2.1, 2.94, 2.1, { y: 0.7, z: 2.68 }).taper(GLASS, 2.84, 0.78, 2.1, 2.5, 1.0, { y: 1.85, z: 2.58 })
    b.taper(0x7fa3b0, 2.3, 0.64, 2.14, 2.06, 1.16, { y: 1.93, z: 2.62 }) // sky in the windscreen
    b.taper(RED, 2.58, 0.24, 1.24, 2.4, 1.02, { y: 2.6, z: 2.42 }).box(CREAM, 2.96, 0.16, 2.12, { y: 1.5, z: 2.68 })
    for (const s of [-1, 1]) {
      b.box(RED, 0.12, 0.85, 0.12, { x: s * 1.32, y: 1.84, z: 3.52, rx: -0.6 }).box(RED, 0.12, 0.85, 0.12, { x: s * 1.3, y: 1.84, z: 1.75 })
      b.box(DARK, 0.4, 0.07, 0.07, { x: s * 1.62, y: 2.1, z: 3.3 }).box(DARK, 0.1, 0.5, 0.34, { x: s * 1.78, y: 1.8, z: 3.3 })
      b.box(WHITE, 0.14, 0.05, 2.1, { x: s * 0.55, y: 1.87, z: 3.15, ry: s * 0.45, rx: 0.02 }) // ribbons on the bonnet
      head.box(0xffffff, 0.5, 0.3, 0.1, { x: s * 1.02, y: 0.98, z: 3.72 })
      tail.box(0xffffff, 0.42, 0.18, 0.08, { x: s * 1.15, y: 0.88, z: -3.78 })
    }
    b.blob(0xe05a86, 0.22, { y: 1.92, z: 3.65 }, 1)
    b.box(DARK, 1.3, 0.42, 0.08, { y: 0.88, z: 3.73 }).box(DARK, 2, RAISE, 6.6, { y: UNDER - RAISE, z: -0.2 }) // the frame, never taller than the bed's floor
    this.head = head.mesh(lamps.head.clone(), false); this.tail = tail.mesh(lamps.tail.clone(), false)
    this.cake.root.position.set(0, FLOOR + 0.02, CAKE_Z)
    this.bride.position.set(0, FLOOR, BRIDE_Z); this.bride.scale.setScalar(1.1)
    this.cake.root.visible = this.bride.visible = false
    this.body.add(solid(b), this.head, this.tail, this.cake.root, this.bride)
    const chassis = solid(base), g = wheel(WHEEL, 0.44, CREAM)
    this.wheels = [[-1, TUNING.rearAxle], [1, TUNING.rearAxle], [-1, TUNING.frontAxle], [1, TUNING.frontAxle]].map(([s, z]) => {
      const pivot = new Group(), m = new Mesh(g, paint)
      m.castShadow = true; pivot.add(m); pivot.position.set(s * TUNING.wheelX, 0, z); return pivot
    })
    chassis.position.y = lift; this.body.position.y = lift + RAISE
    this.root.add(chassis, this.body, ...this.wheels)
  }
  /** Headlamps on or off. */
  lights(on: boolean) { (this.head.material as MeshBasicMaterial).color.set(on ? 0xfff2cf : 0x8f8b80) }
  /**
   * The highest a wheel's middle can be drawn: just under the bed as it leans. A hard sway would carry the wheels up through
   * the planks, so past this they sink into the road instead, which can't be seen from above.
   */
  private ceiling(x: number) {
    const a = this.body.rotation.z, low = x - Math.sign(a) * 0.25 // the edge of the tyre that the bed comes down on
    return this.body.position.y + UNDER * Math.cos(a) + (low + UNDER * Math.sin(a)) * Math.tan(a) - WHEEL - 0.02
  }
  update(v: Vehicle, alpha: number, dt: number) {
    const { position, rotation } = v.interpolated(alpha)
    this.root.position.copy(position); this.root.quaternion.copy(rotation)
    this.body.rotation.z = v.roll - v.lean
    this.spin += v.signedSpeed * dt / WHEEL
    this.wheels.forEach((w, i) => {
      w.position.y = Math.min(v.wheels[i].mount.y - v.wheels[i].length + 0.09, this.ceiling(w.position.x))
      w.rotation.set(0, i > 1 ? -v.steerAngle : 0, 0); w.children[0].rotation.x = this.spin
    })
    ;(this.tail.material as MeshBasicMaterial).color.set(v.reversing ? 0xffffff : v.braking ? 0xff4a3a : 0x7a1d1a)
  }
}
