/** What the truck drives on and into, and the flat geometry behind it. Nothing here knows about any one game. */

/** A lamppost, cone or cactus. `down` once it has been flattened; `wobble` is the speed of the last gentle knock, for drawing. */
/** soft: it goes over at a touch and hardly slows the truck, like a cone. */
export interface Post { x: number; z: number; r: number; dx: number; dz: number; down: boolean; wobble: number; soft?: boolean }
/** A solid edge: a capsule from (x0, z0) to (x1, z1) with radius r. Buildings and other vehicles are made of these. */
export interface Wall { x0: number; z0: number; x1: number; z1: number; r: number }
/** What a wheel is on: grip scales the tyre force, drag scales rolling resistance (1 on tarmac). */
export interface Surface { grip: number; drag: number }
export interface Ground {
  surfaceAt(x: number, z: number): Surface
  heightAt(x: number, z: number): number
  postsNear(x: number, z: number): Post[]
  wallsNear(x: number, z: number): Wall[]
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
/** An angle, the short way round. */
export const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Closest points between 2D segments p1-p2 and q1-q2 (x, z pairs): [on p, on q]. */
export function closestOnSegments(p1x: number, p1z: number, p2x: number, p2z: number, q1x: number, q1z: number, q2x: number, q2z: number) {
  const d1x = p2x - p1x, d1z = p2z - p1z, d2x = q2x - q1x, d2z = q2z - q1z, rx = p1x - q1x, rz = p1z - q1z
  const a = d1x * d1x + d1z * d1z, e = d2x * d2x + d2z * d2z, b = d1x * d2x + d1z * d2z, c = d1x * rx + d1z * rz, f = d2x * rx + d2z * rz
  const denom = a * e - b * b
  // A round thing is a segment with no length: the nearest point to it can be anywhere along the other one.
  let s = denom > 1e-9 ? clamp((b * f - c * e) / denom, 0, 1) : e < 1e-9 && a > 1e-9 ? clamp(-c / a, 0, 1) : 0, t = e > 1e-9 ? (b * s + f) / e : 0
  if (t < 0) { t = 0; s = a > 1e-9 ? clamp(-c / a, 0, 1) : 0 } else if (t > 1) { t = 1; s = a > 1e-9 ? clamp((b - c) / a, 0, 1) : 0 }
  return [[p1x + d1x * s, p1z + d1z * s], [q1x + d2x * t, q1z + d2z * t]] as const
}
/** Room between the line a-b and the surface of a wall (m); negative if they overlap. */
export function apart(ax: number, az: number, bx: number, bz: number, w: Wall) {
  const [p, q] = closestOnSegments(ax, az, bx, bz, w.x0, w.z0, w.x1, w.z1)
  return Math.hypot(p[0] - q[0], p[1] - q[1]) - w.r
}
