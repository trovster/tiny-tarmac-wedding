import { Group, Mesh, MeshBasicMaterial } from 'three'
import { Batch, flat, shade } from './Shapes'
import { KINDS } from './Traffic'
import type { Kind } from './Traffic'

// The other vehicles, from Garbage Collection.
export const DARK = 0x26272d, STEEL = 0x8f949c, CREAM = 0xf3ead6, GLASS = 0x2c3f4d
export const paint = flat() // shared by everything that moves
/** Moving things are lifted and warmed at night, so the truck and its boxes still stand out. */
export const vehicleMood = (glow: number) => { paint.color.setRGB(1 + glow * 1.5, 1 + glow * 1.05, 1 + glow * 0.55) }
export const lamps = { head: new MeshBasicMaterial({ color: 0xfff2cf }), tail: new MeshBasicMaterial({ color: 0x7a1d1a }) }
export const solid = (b: Batch) => b.mesh(paint)

export function wheel(r: number, w: number, hub: number) {
  const b = new Batch()
  b.cylinder(DARK, r, w, { x: -w / 2, rz: -Math.PI / 2 }, 14).cylinder(hub, r * 0.55, w + 0.05, { x: -w / 2 - 0.025, rz: -Math.PI / 2 }, 8).box(STEEL, w + 0.08, r * 0.9, 0.12, { y: -r * 0.45 })
  return b.geometry()
}
type Build = (b: Batch, colour: number) => void
const BODIES: Record<Kind, Build> = {
  float(b, c) { // milk, in very quiet crates
    b.box(0x4f8fc4, 2, 0.35, 4.7, { y: 0.5 }).box(c, 2, 1.2, 1, { y: 0.8, z: 1.75 }).taper(GLASS, 1.9, 0.7, 0.9, 1.7, 0.6, { y: 1.9, z: 1.75 }).box(c, 2.1, 0.12, 4.6, { y: 2.6, z: 0.05 }).box(0x4f8fc4, 2.12, 0.1, 0.5, { y: 2.65, z: 0.9 }).box(0x4f8fc4, 2.12, 0.1, 0.5, { y: 2.65, z: -0.9 })
    for (const x of [-0.95, 0.95]) for (const z of [-2.1, -0.4]) b.box(c, 0.08, 1.8, 0.08, { x, y: 0.85, z })
    for (let i = 0; i < 6; i++) { const x = i % 2 ? 0.5 : -0.5, z = -1.9 + Math.floor(i / 2) * 1.05; b.box(0x3b82d6, 0.9, 0.35, 0.95, { x, y: 0.85, z }); for (const u of [-0.22, 0.22]) for (const w of [-0.25, 0.25]) b.cylinder(0xffffff, 0.12, 0.5, { x: x + u, y: 1, z: z + w }, 6) }
  },
  van(b, c) { // the post
    b.box(c, 2.2, 1, 5.5, { y: 0.4 }).box(c, 2.2, 1.3, 3.8, { y: 1.4, z: -0.85 }).taper(GLASS, 2.1, 0.8, 1.5, 1.8, 0.7, { y: 1.4, z: 1.75 }).box(shade(c, 1.15), 1.9, 0.12, 3.9, { y: 2.7, z: -0.8 }).box(0xf2b632, 2.22, 0.2, 5.52, { y: 0.95 }).box(0xf2b632, 1.2, 0.03, 0.7, { y: 2.82, z: -0.6 })
  },
  lorry(b, c) { // somebody is moving out, with a sofa on the back
    b.box(c, 2.4, 1.6, 1.8, { y: 0.5, z: 2.7 }).taper(GLASS, 2.3, 0.7, 1.6, 2, 1.1, { y: 2.1, z: 2.7 }).box(shade(c, 1.15), 2.1, 0.14, 1.1, { y: 2.8, z: 2.7 }).box(DARK, 2.2, 0.4, 7.2, { y: 0.5 }).box(0x9a7550, 2.5, 0.2, 5.1, { y: 0.9, z: -1.05 })
    for (const s of [-1, 1]) b.box(c, 0.1, 0.5, 5.1, { x: s * 1.2, y: 1, z: -1.05 })
    b.box(0x8456b8, 2, 0.5, 1, { y: 1.1, z: -2.6 }).box(0x8456b8, 2, 1, 0.35, { y: 1.1, z: -3.2 }).box(0xb98a57, 1.1, 1.5, 0.9, { x: -0.4, y: 1.1, z: 0.7 }).box(0xf3ead6, 1.7, 0.4, 1.9, { x: 0.1, y: 1.1, z: -1 }).cylinder(0x3b4048, 0.06, 1.4, { x: 0.7, y: 1.1, z: 0.6 }, 6).cone(0xffe3a6, 0.4, 0.5, { x: 0.7, y: 2.4, z: 0.6 }, 9)
  },
  car(b, c) { // late for work, with the coffee still on the roof
    b.taper(c, 2.1, 0.75, 3.9, 1.98, 3.7, { y: 0.35 }).taper(GLASS, 1.86, 0.55, 2.3, 1.45, 1.45, { y: 1.1, z: -0.25 }).taper(c, 1.5, 0.14, 1.5, 1.25, 1.2, { y: 1.64, z: -0.25 })
    b.box(STEEL, 2, 0.2, 0.16, { y: 0.4, z: 1.97 }).box(STEEL, 2, 0.2, 0.16, { y: 0.4, z: -1.97 }).cylinder(0xffffff, 0.2, 0.42, { x: 0.3, y: 1.78, z: 0 }, 9).cylinder(0x6b4028, 0.17, 0.02, { x: 0.3, y: 2.2, z: 0 }, 9).cylinder(0xb98a57, 0.215, 0.18, { x: 0.3, y: 1.88, z: 0 }, 9)
  },
}
/** The other vehicles: oversized, and they sway too. */
export class TrafficModel {
  readonly root = new Group()
  private body = new Group()
  private wheels: Mesh[] = []
  private brakes: Mesh
  private spin = 0
  constructor(m: { kind: Kind; colour: number }) {
    const { length, width, axle } = KINDS[m.kind], head = new Batch(), tail = new Batch(), small = m.kind === 'car' || m.kind === 'float', r = small ? 0.4 : 0.48, g = wheel(r, 0.34, STEEL)
    const add = (to: Group, x: number, z: number) => { const w = new Mesh(g, paint); w.position.set(x, r, z); w.castShadow = true; this.wheels.push(w); to.add(w) }
    const lights = (w: number, l: number) => { for (const s of [-1, 1]) { head.box(0xffffff, 0.42, 0.24, 0.08, { x: s * (w / 2 - 0.36), y: 0.72, z: l / 2 + 0.02 }); tail.box(0xffffff, 0.34, 0.2, 0.08, { x: s * (w / 2 - 0.3), y: 0.75, z: -l / 2 - 0.02 }) } }
    const b = new Batch()
    BODIES[m.kind](b, m.colour); lights(width, length)
    this.body.add(solid(b))
    for (const s of [-1, 1]) for (const z of [-axle, axle]) add(this.root, s * (width / 2 - 0.2), z)
    this.root.add(this.body)
    this.brakes = tail.mesh(lamps.tail.clone(), false)
    this.body.add(head.mesh(lamps.head, false), this.brakes)
  }
  update(m: { x: number; z: number; yaw: number; v: number; lean: number }, dt: number) {
    this.root.position.set(m.x, 0, m.z); this.root.rotation.y = m.yaw; this.body.rotation.z = -m.lean
    this.spin += m.v * dt / 0.48
    for (const w of this.wheels) w.rotation.x = this.spin
    ;(this.brakes.material as MeshBasicMaterial).color.set(m.v < 0.3 ? 0xff4a3a : 0x7a1d1a)
  }
}
