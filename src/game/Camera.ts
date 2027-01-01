import { PerspectiveCamera, Vector3 } from 'three'
import type { Vehicle } from './Vehicle'

const TILT = 15 * Math.PI / 180, FOV = 40, LOW = 40, HIGH = 53, SIGHT = 64, TOP_SPEED = 14.5
const VIEW = 2 * Math.tan(FOV / 2 * Math.PI / 180) // metres seen from top to bottom, per metre of height
const NARROWEST = 25 // always show at least this many metres across, so portrait pulls back

/** A free spot for a marker at the edge of a picture this wide: along from any that are there already, always the same way, so that it can't go back and forth for ever. */
export function vacant(taken: { x: number; y: number }[], x: number, y: number, wide: number) {
  const up = Math.abs(x - wide / 2) > wide / 2 - 40, along = x > wide / 2 ? -46 : 46
  while (taken.some(t => Math.abs(t.x - x) < 44 && Math.abs(t.y - y) < 56)) if (up) y -= 58; else x += along
  return { x, y }
}

/** Looks down on the truck, north up. Rises with speed and looks ahead. */
export class Overhead {
  readonly camera = new PerspectiveCamera(FOV, 1, 8, 260)
  readonly focus = new Vector3()
  /** How far away the edge of the picture is (m), for fitting shadows. */
  reach = 30
  private height = LOW
  private lead = new Vector3()
  private pull = new Vector3()
  private jolt = 0
  private aspect = 1
  resize(width: number, height: number) { this.aspect = width / height; this.camera.aspect = this.aspect; this.camera.updateProjectionMatrix() }
  shake(amount: number) { this.jolt = Math.min(1.1, Math.max(this.jolt, amount)) }
  /** group: others worth keeping in the picture, such as the cars following.
   * sight: something to look up at, such as a church, and how much (0 to 1).
   * aside: share of the picture's width to shift the truck to the right, for the title screen. Next to nothing, on a tall screen, moves it up between the logo and the shifts. */
  update(v: Vehicle, at: Vector3, dt: number, aside = 0, snap = false, group: { x: number; z: number }[] = [], sight?: { x: number; z: number; much: number }) {
    const k = snap ? 1 : 1 - Math.exp(-1.6 * dt), speed = Math.min(1, v.speed / TOP_SPEED)
    // Rise to take in the convoy, and lean back towards it.
    let cx = 0, cz = 0, spread = 0
    for (const p of group) { const dx = p.x - at.x, dz = p.z - at.z, d = Math.hypot(dx, dz) || 1, near = Math.min(1, 45 / d); cx += dx * near / group.length; cz += dz * near / group.length; spread = Math.max(spread, Math.min(48, d)) }
    let height = Math.max(LOW + (HIGH - LOW) * speed, Math.min(64, 30 + spread * 0.85), NARROWEST / (VIEW * this.aspect))
    const pull = new Vector3(cx * 0.55, 0, cz * 0.55)
    if (sight) { height += Math.max(0, SIGHT - height) * sight.much; pull.lerp(new Vector3((sight.x - at.x) * 0.5, 0, (sight.z - at.z) * 0.6), sight.much) }
    this.pull.lerp(pull, k)
    this.height += (height - this.height) * k
    this.lead.lerp(new Vector3(v.velocity.x, 0, v.velocity.z).multiplyScalar(0.62), k)
    const deep = this.height * VIEW, wide = deep * this.aspect
    this.reach = Math.hypot(deep, wide) / 2 + 4
    // On a narrow screen don't look so far to the side that the truck leaves the picture.
    const lx = Math.max(-wide * 0.3, Math.min(wide * 0.3, this.lead.x + this.pull.x)), lz = Math.max(-deep * 0.28, Math.min(deep * 0.28, this.lead.z + this.pull.z))
    this.focus.set(at.x + (aside ? lx * 0.3 : lx) - wide * aside, 0, at.z + (aside ? aside < 0.01 ? deep * 0.09 : 0 : lz))
    this.jolt *= Math.exp(-5 * dt)
    const t = performance.now() / 1000, sx = Math.sin(t * 61) * this.jolt * 0.5, sz = Math.cos(t * 47) * this.jolt * 0.5
    this.camera.position.set(this.focus.x + sx, this.focus.y + Math.cos(TILT) * this.height, this.focus.z + Math.sin(TILT) * this.height + sz)
    this.camera.lookAt(this.focus.x + sx, this.focus.y, this.focus.z + sz)
  }
}
