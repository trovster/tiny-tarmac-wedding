import type { Batch, Place } from './world/Shapes'

const ICING = 0xfffaf2, CREAM = 0xf7e8d0, PINK = 0xf49ac1, ROSE = 0xe05a86, LEAF = 0x6d9a57, WHITE = 0xffffff, DARK = 0x26272d, GLASS = 0x2c3f4d, STEEL = 0x9aa0a8, GOLD = 0xffbe3d
/** The cake's tiers, from the bottom: how wide across the middle, and how high (m). */
export const TIERS = [[1.45, 0.8], [0.98, 0.85], [0.52, 0.8]] as const

const rose = (b: Batch, x: number, y: number, z: number, s = 1) => b.blob(ROSE, 0.17 * s, { x, y, z }, 1).blob(PINK, 0.11 * s, { x, y: y + 0.09 * s, z }, 1).box(LEAF, 0.34 * s, 0.04, 0.12 * s, { x, y: y - 0.04, z, ry: x * 5 })
/** One tier, with icing piped round the top and the bottom. Tiers slide on their own, so each is a model by itself. */
export function tier(b: Batch, i: number, { x = 0, y = 0, z = 0 }: Place = {}) {
  const [r, h] = TIERS[i], n = Math.round(r * 17), [icing, piping] = i % 2 ? [ICING, PINK] : [PINK, WHITE]
  b.cylinder(CREAM, r, h, { x, y, z }, 28).cylinder(icing, r * 1.015, h * 0.45, { x, y: y + h * 0.58, z }, 28)
  for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r; b.blob(piping, 0.085, { x: x + c * 0.96, y: y + h * 1.03, z: z + s * 0.96 }, 1).blob(piping, 0.08, { x: x + c, y: y + 0.06, z: z + s }, 1) }
  if (i < 2) for (let k = 0; k < 3; k++) { const a = k * 2.094 + i * 0.9 + 0.5, d = (r + TIERS[i + 1][0]) / 2; rose(b, x + Math.cos(a) * d, y + h * 1.03 + 0.08, z + Math.sin(a) * d, 0.95) }
  return b
}
/** The two of them, in sugar, under a heart. */
export function topper(b: Batch, { x = 0, y = 0, z = 0 }: Place = {}, s = 1) {
  b.taper(DARK, 0.26 * s, 0.5 * s, 0.2 * s, 0.22 * s, 0.18 * s, { x: x - 0.2 * s, y, z }).blob(0xd9a47c, 0.13 * s, { x: x - 0.2 * s, y: y + 0.62 * s, z }, 1).cylinder(DARK, 0.1 * s, 0.14 * s, { x: x - 0.2 * s, y: y + 0.71 * s, z }, 8)
  b.cylinder(WHITE, 0.26 * s, 0.5 * s, { x: x + 0.18 * s, y, z }, 10, 0.1 * s).blob(0x8a5a3c, 0.13 * s, { x: x + 0.18 * s, y: y + 0.62 * s, z }, 1).cone(WHITE, 0.19 * s, 0.42 * s, { x: x + 0.18 * s, y: y + 0.38 * s, z: z - 0.1 * s }, 8)
  for (const u of [-1, 1]) b.blob(0xdf3b30, 0.15 * s, { x: x + u * 0.11 * s, y: y + 1.08 * s, z }, 1)
  return b.cone(0xdf3b30, 0.23 * s, 0.32 * s, { x, y: y + 1.04 * s, z, rx: Math.PI }, 8)
}
export function cake(b: Batch, { x = 0, y = 0, z = 0 }: Place = {}, lean = 0) {
  let up = y
  b.cylinder(GOLD, 1.5, 0.07, { x, y: up - 0.06, z }, 24)
  TIERS.forEach(([, h], i) => { tier(b, i, { x: x + lean * i, y: up, z }); up += h })
  return topper(b, { x: x + lean * 2, y: up, z }, 1.15)
}
/** White ribbon from the corners of the windscreen to the front of a bonnet, tied in a bow. `w` and `z` are the car's half width and nose. */
export function ribbon(b: Batch, w: number, y: number, back: number, front: number) {
  const l = Math.hypot(w, front - back), a = Math.atan2(w, front - back)
  for (const s of [-1, 1]) b.box(WHITE, 0.16, 0.05, l, { x: s * w / 2, y, z: (front + back) / 2, ry: -s * a }).blob(PINK, 0.2, { x: s * 0.22, y: y + 0.05, z: front - 0.05, sx: 1.35, sy: 0.6 }, 1)
  return b.blob(ROSE, 0.12, { y: y + 0.1, z: front - 0.03 }, 1)
}
/** A guest's car, 4 m long, with a hat on the parcel shelf and tins on strings. It faces +z. */
export function guest(b: Batch, colour: number, { x = 0, y = 0, z = 0, ry = 0 }: Place = {}, tins = false) {
  const was = b.offset; b.offset = { x, y, z, ry }
  b.taper(colour, 2.1, 0.75, 4.1, 1.98, 3.9, { y: 0.4 }).taper(GLASS, 1.86, 0.55, 2.3, 1.45, 1.45, { y: 1.15, z: -0.3 }).taper(colour, 1.5, 0.14, 1.5, 1.25, 1.2, { y: 1.69, z: -0.3 }).box(STEEL, 2, 0.2, 0.16, { y: 0.45, z: 2.05 }).box(STEEL, 2, 0.2, 0.16, { y: 0.45, z: -2.05 })
  for (const s of [-1, 1]) { for (const k of [-1.3, 1.3]) b.cylinder(DARK, 0.4, 0.3, { x: s * 0.95 - 0.15, y: 0.4, z: k, rz: -Math.PI / 2 }, 10); b.box(0xfff2cf, 0.4, 0.2, 0.06, { x: s * 0.7, y: 0.75, z: 2.03 }).box(0x7a1d1a, 0.4, 0.2, 0.06, { x: s * 0.7, y: 0.75, z: -2.03 }) }
  ribbon(b, 0.9, 1.17, 0.75, 1.95)
  if (tins) for (let i = 0; i < 4; i++) { const u = -0.6 + i * 0.4, far = 2.7 + (i * 7 % 3) * 0.45; b.box(WHITE, 0.03, 0.03, far - 2, { x: u, y: 0.3, z: -(far + 2) / 2 }).cylinder([STEEL, 0xdf3b30, 0x4fb0c9, GOLD][i], 0.15, 0.34, { x: u, y: 0.17, z: -far, rx: Math.PI / 2, ry: i }, 8) }
  b.offset = was
  return b
}
