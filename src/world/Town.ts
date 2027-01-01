import { at, COLS, DIRS, PLOTS, ROWS, TILE } from './Parish'
import { shade } from './Shapes'
import type { Batch, Colour, Grid } from './Shapes'
import { centre, exits, open } from './World'
import type { Point, Tile } from './World'

// Tiny Tarmac's town, from Where's the Fire?. Everything stands at least 0.6 m inside its own tile, clear of the truck's corners.
const TARMAC = 0x4b4c57, PAVING = 0xa39a90, KERBSTONE = 0xc4bbae, PAINT = 0xd8d2c4, GRASS = 0x87964f, HEDGE = 0x5f7440, LEAF = 0xa3b45a
const ROOFS = [0x8a6d60, 0x7a6158, 0x6d6670, 0x5d6472, 0x8f7c68, 0x9a5f4c], WALLS = [0xe6d9c0, 0xd8c3a0, 0xcdbfb2, 0xb9886a, 0xdccfc4, 0xb8725a]
const FELT = [0x6b6d75, 0x7b766f, 0x8c8478, 0x5f6670], AWNINGS = [0x3f8f86, 0x4b6fa5, 0xc98a3c, 0x7a6aa8, 0x5b8f52, 0xb8483c], OFFICES = [0x8fa5b0, 0xb8a58c, 0x9a8fa8, 0xa8644e, 0xd2ccc0]
const DOORS = [0x4f6f7a, 0x8a5f7a, 0x5d7d56, 0xc6a353]
const KERB = 3.5 // half the width of a carriageway (m); the rest of the tile is pavement
const FLOOR = 0.014 // pavements are flat, so nothing sinks into them
export interface Town { ground: Grid; solid: Grid; glass: Grid; rand: () => number; pick: <T>(list: readonly T[]) => T }

/** Patched tarmac, kerbs, pavements and road markings for one tile. */
export function street({ ground, rand }: Town, t: Tile) {
  const c = centre(t), b = ground.at(c.x, c.z), h = TILE / 2, side = h - KERB, o = KERB + side / 2, y = FLOOR
  const ways = exits(t), roads = ways.filter(d => at(t[0] + DIRS[d][0], t[1] + DIRS[d][1]) !== 'm')
  const straight = roads.length === 2 && (roads[0] + roads[1]) % 2 === 0, eastWest = straight && roads[0] === 0
  b.quad(shade(TARMAC, 0.97 + rand() * 0.06), TILE, TILE, 0, 0)
  for (let i = 0; i < 9; i++) { // repairs, laid along the road
    const l = 1.2 + rand() * 4.5, w = 0.5 + rand() * 1.8, along = straight ? eastWest : rand() < 0.5
    b.quad(shade(TARMAC, 0.82 + rand() * 0.34), along ? l : w, along ? w : l, (rand() - 0.5) * (TILE - (along ? l : w)), (rand() - 0.5) * (TILE - (along ? w : l)), 0.003 + i * 0.0008)
  }
  if (straight) for (const lane of [-2.55, -1, 1, 2.55]) for (let i = 0; i < 2; i++) { // old tyre streaks
    const l = 2 + rand() * 6, a = (rand() - 0.5) * (TILE - l), at = lane + (rand() - 0.5) * 0.3
    b.quad(shade(TARMAC, 0.72), eastWest ? l : 0.14, eastWest ? 0.14 : l, eastWest ? a : at, eastWest ? at : a, 0.011)
  }
  if (rand() < 0.35) { const x = (rand() - 0.5) * 4, z = (rand() - 0.5) * 4; b.disc(shade(TARMAC, 0.6), 0.48, x, z, 0.0115).disc(shade(TARMAC, 1.25), 0.38, x, z, 0.012).disc(shade(TARMAC, 0.75), 0.3, x, z, 0.0125) }

  // Pavement along each closed side, then each corner.
  DIRS.forEach(([dx, dz], d) => {
    if (ways.includes(d)) return
    const across = dx !== 0
    b.quad(shade(PAVING, 0.97 + rand() * 0.06), across ? side : 2 * KERB, across ? 2 * KERB : side, dx * o, dz * o, y)
    b.quad(KERBSTONE, across ? 0.22 : 2 * KERB, across ? 2 * KERB : 0.22, dx * (KERB + 0.11), dz * (KERB + 0.11), y + 0.004)
    for (let i = -3; i <= 3; i++) b.quad(shade(PAVING, 0.84), across ? side - 0.3 : 0.05, across ? 0.05 : side - 0.3, dx * (o + 0.13) + (across ? 0 : i), dz * (o + 0.13) + (across ? i : 0), y + 0.003)
    if (rand() < 0.4) b.quad(shade(TARMAC, 0.5), across ? 0.35 : 0.8, across ? 0.8 : 0.35, dx * (KERB - 0.22), dz * (KERB - 0.22), 0.013) // drain
  })
  const arc = (cx: number, cz: number, r: number, from: number, to: number, n = 7): [number, number][] =>
    Array.from({ length: n + 1 }, (_, i) => { const a = from + (to - from) * i / n; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r] })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const ex = open(t[0] + sx, t[1]), ez = open(t[0], t[1] + sz)
    if (ex && ez) {
      if (open(t[0] + sx, t[1] + sz)) continue
      const a = Math.atan2(-sz, -sx), edge = arc(sx * h, sz * h, side, a - Math.PI / 4, a + Math.PI / 4), inner = arc(sx * h, sz * h, side - 0.22, a + Math.PI / 4, a - Math.PI / 4)
      b.poly(KERBSTONE, [...edge, [sx * h, sz * h]], { y }).poly(PAVING, [...inner, [sx * h, sz * h]], { y: y + 0.004 })
      continue
    }
    b.quad(PAVING, side, side, sx * o, sz * o, y)
    if (ex || ez) b.quad(KERBSTONE, ex ? side : 0.22, ex ? 0.22 : side, ex ? sx * o : sx * (KERB + 0.11), ex ? sz * (KERB + 0.11) : sz * o, y + 0.004)
    else { // outside of a bend: round it off
      const r = 2.6, k = KERB - r, a = Math.atan2(sz, sx), edge = arc(sx * k, sz * k, r, a - Math.PI / 4, a + Math.PI / 4), outer = arc(sx * k, sz * k, r + 0.22, a + Math.PI / 4, a - Math.PI / 4)
      const far = KERB + 0.24, ends: [number, number][] = [[sx * k, sz * far], [sx * far, sz * far], [sx * far, sz * k]] // wide enough to cover the straight kerbs
      b.poly(PAVING, [...edge, ...(sx === sz ? ends : ends.reverse())], { y: y + 0.006 }).poly(KERBSTONE, [...edge, ...outer], { y: y + 0.008 })
    }
  }

  const dash = (x: number, z: number, l: number, w: number, ew: boolean) => b.quad(shade(PAINT, 0.88 + rand() * 0.16), ew ? l : w, ew ? w : l, x, z, 0.016)
  /** In line with the clock in the market square. */
  const market = ways.some(d => { let [c, r] = t; do { c += DIRS[d][0]; r += DIRS[d][1] } while (at(c, r) === 'm'); return at(c, r) === '*' })
  if (straight && market) for (let i = -3; i <= 3; i++) dash(eastWest ? 0 : i, eastWest ? i : 0, 3, 0.5, eastWest) // zebra crossing
  else if (straight) for (const at of [-2.5, 2.5]) dash(eastWest ? at : 0, eastWest ? 0 : at, 2.4, 0.16, eastWest)
  else if (roads.length === 2) { // a bend: dashes round the inside corner
    const [[ax, az], [bx, bz]] = roads.map(d => DIRS[d]), kx = (ax + bx) * h, kz = (az + bz) * h, from = Math.atan2(-bz, -bx), to = Math.atan2(-az, -ax) - from
    for (const u of [0.18, 0.5, 0.82]) { const a = from + Math.atan2(Math.sin(to), Math.cos(to)) * u; b.poly(PAINT, [[-0.08, -0.7], [0.08, -0.7], [0.08, 0.7], [-0.08, 0.7]], { x: kx + Math.cos(a) * h, y: 0.016, z: kz + Math.sin(a) * h, ry: -a }) }
  } else for (const d of roads) { // a junction: give way from the side road, or from north and south at a crossroads
    if (roads.length === 3 ? roads.includes((d + 2) % 4) : d % 2 === 0) continue
    const [dx, dz] = DIRS[d]
    for (const row of [0, 0.32]) for (let i = 0; i < 4; i++) { const at = 0.55 + i * 0.85; dash(dx * (h - 0.8 + row) + dz * -at, dz * (h - 0.8 + row) + dx * at, 0.5, 0.14, dz !== 0) }
  }
}
export function square({ ground, rand }: Town, t: Tile) {
  const c = centre(t), b = ground.at(c.x, c.z)
  b.quad(0x9c8b78, TILE, TILE, 0, 0)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) b.quad(shade((i + j) % 2 ? 0xc0ab90 : 0xad9880, 0.94 + rand() * 0.1), 2.4, 2.4, -3.75 + i * 2.5, -3.75 + j * 2.5, 0.004)
}
/** What stands in the market square. World.ts makes them solid. */
export function stall({ solid, rand }: Town, p: Point) {
  const b = solid.put(p), pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)], stripe = pick(AWNINGS)
  b.offset = { ...p, sx: 0.95, sz: 0.95 }
  b.box(0x8a6a4a, 2.4, 0.9, 1.6)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0x5b4636, 0.1, 2.3, 0.1, { x: sx * 1.35, z: sz * 1.35 })
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) b.box(i % 2 ? 0xf1e8d6 : stripe, 0.52, 0.08, 1.62, { x: -1.3 + i * 0.52, y: 2.45, z: s * 0.76, rx: s * 0.32 })
  for (let i = 0; i < 7; i++) b.blob(pick([0xd0a04a, 0x8fa24d, 0xc77f45, 0xa65c7a]), 0.2, { x: -1 + i * 0.33, y: 1, z: -0.7 })
}
export function clock({ solid, glass }: Town, p: Point) {
  const b = solid.put(p), g = glass.put(p)
  b.cylinder(0x8d8478, 1.7, 0.35, {}, 8).cylinder(0x9d9384, 1.35, 0.35, { y: 0.35 }, 8).box(0xd8c9ab, 1.4, 5.2, 1.4, { y: 0.6 }).box(0x8f7d66, 1.7, 0.25, 1.7, { y: 5.8 })
  b.taper(0x5d6b74, 1.7, 1.7, 1.7, 0.1, 0.1, { y: 6.05 })
  for (let i = 0; i < 4; i++) g.box(0xf4ecd8, 1, 1, 0.08, { x: Math.sin(i * Math.PI / 2) * 0.72, y: 4.4, z: Math.cos(i * Math.PI / 2) * 0.72, ry: i * Math.PI / 2 })
}

export function tree({ solid, rand }: Town, x: number, z: number, r = 1.6 + rand() * 0.9) {
  const b = solid.at(x, z), light = 0.74 + rand() * 0.16
  b.cylinder(0x6b5140, 0.18, r * 1.3, {}, 6).blob(shade(LEAF, light * 0.66), r, { y: r * 1.5, sy: 0.75, ry: rand() * 6 })
  for (let i = 0, a = rand() * 6; i < 5; i++, a += 1.26 + rand() * 0.3) { // clumps round the crown, lighter towards the top
    const q = r * (0.42 + rand() * 0.16), high = rand()
    b.blob(shade(LEAF, light * (0.8 + high * 0.24)), q, { x: Math.cos(a) * r * 0.62, y: r * (1.75 + high * 0.35), z: Math.sin(a) * r * 0.62, sy: 0.85, ry: rand() * 6, rx: rand() })
  }
  b.blob(shade(LEAF, light * 1.12), r * 0.5, { x: -r * 0.1, y: r * 2.2, z: -r * 0.1, sy: 0.8, ry: rand() * 6 })
}
function hedge({ solid, rand }: Town, x: number, z: number, w: number, d: number, h = 1) { solid.at(x, z).box(shade(HEDGE, 0.86 + rand() * 0.28), w, h * (0.9 + rand() * 0.2), d) }
/** Paths that cross at a bandstand, a pond with ducks, and trees, inside a hedge. `hw` and `hd` are half its width and depth (m). */
export function park(kit: Town, cx: number, cz: number, hw: number, hd: number) {
  const { ground, solid, rand, pick } = kit, b = ground.at(cx, cz), y = 0.014, ew = hw - 1.1, ed = hd - 1.1 // the middle of the hedge
  b.quad(GRASS, hw * 2, hd * 2, 0, 0, y)
  for (let i = 0; i < hw; i++) b.quad(shade(GRASS, 1.06), 1, hd * 2, -hw + 1 + i * 2, 0, y + 0.003) // mown stripes
  b.quad(0xbfa983, hw * 2, 1.7, 0, 0, y + 0.006).quad(0xbfa983, 1.7, hd * 2, 0, 0, y + 0.006).disc(0xbfa983, 4.4, 0, 0, y + 0.009, 18)
  const px = -hw * 0.55, pz = hd * 0.52, pond = (by: number): [number, number][] => [[-4.4, -1.6], [0.8, -2.8], [3.6, -0.6], [2.4, 2.4], [-2.6, 2.8], [-5, 0.8]].map(([x, z]) => [px + x * by, pz + z * by])
  b.poly(0xcbb893, pond(1), { y: y + 0.012 }).poly(0x6fa3a8, pond(0.86), { y: y + 0.015 })
  const s = solid.at(cx, cz)
  s.cylinder(0xe2d7c2, 2.7, 0.5, {}, 8).cone(0x5f7f86, 3.2, 1.5, { y: 3.3 }, 8).blob(0xe2d7c2, 0.25, { y: 4.9 })
  for (let i = 0; i < 8; i++) s.box(0xf0e8d8, 0.12, 2.9, 0.12, { x: Math.cos(i * Math.PI / 4) * 2.5, y: 0.4, z: Math.sin(i * Math.PI / 4) * 2.5 })
  for (const x of [-6.5, 6.5]) s.box(0x7d5d43, 1.7, 0.45, 0.5, { x, z: -1.6 }).box(0x7d5d43, 1.7, 0.45, 0.12, { x, y: 0.4, z: -1.85 })
  for (let i = 0; i < 5; i++) s.blob(0xf2eee2, 0.2, { x: px - 2.6 + i * 1.1, y: 0.2, z: pz - 0.7 + (i % 2) * 1.3, sx: 1.6 }) // ducks
  for (let x = -ew + 1; x < ew; x += 2) for (const z of [-ed, ed]) if (Math.abs(x) > 2) hedge(kit, cx + x, cz + z, 2, 0.8)
  for (let z = -ed + 1; z < ed; z += 2) for (const x of [-ew, ew]) if (Math.abs(z) > 2) hedge(kit, cx + x, cz + z, 0.8, 2)
  for (const [u, v] of [[-0.74, -0.7], [-0.42, -0.42], [-0.26, -0.74], [0.3, -0.7], [0.55, -0.36], [0.76, -0.72], [0.3, 0.42], [0.56, 0.7], [0.78, 0.36], [-0.2, 0.76]]) tree(kit, cx + u * (hw - 1), cz + v * (hd - 1), 1.4 + rand() * 0.6)
  for (let i = 0; i < 24; i++) b.disc(pick([0xe8d9a0, 0xd9a6b8, 0xf0ead6]), 0.16, 2 + rand() * (hw - 4.5), (rand() < 0.5 ? -1 : 1) * (2 + rand() * (hd - 4.5)), y + 0.018, 5)
}
/** Tiles with something of their own on them. */
const taken = new Set(Object.values(PLOTS).map(a => a.row * COLS + a.col))
const free = (c: number, r: number, used: Set<number>) => c < COLS && r < ROWS && at(c, r) === '#' && !taken.has(r * COLS + c) && !used.has(r * COLS + c)
/** Fills every built-up tile of the town that has nothing else on it: long lots become terraces, shops or offices, single ones mostly houses with gardens. */
export function lots(kit: Town) {
  const { rand } = kit, used = new Set<number>()
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (!free(c, r, used)) continue
    let w = 1, d = 1
    const limit = rand() < 0.3 ? 1 : rand() < 0.6 ? 2 : 3
    while (w < limit && free(c + w, r, used)) w++
    if (w === 1) while (d < limit && free(c, r + d, used)) d++
    for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) used.add((r + j) * COLS + c + i)
    const long = Math.max(w, d), at_ = { x: (c + (w - 1) / 2) * TILE, z: (r + (d - 1) / 2) * TILE }, turned = d > 1 || w === 1 && !open(c, r - 1) && !open(c, r + 1)
    const ry = turned ? Math.PI / 2 : 0, b = kit.solid.put(at_, ry), g = kit.glass.put(at_, ry), kind = rand(), length = long * TILE - 1.5
    if (long === 1 && kind < 0.55) cottage(kit, at_.x, at_.z)
    else if (kind < 0.55) terrace(b, g, kit, length)
    else if (kind < 0.8) shops(b, g, kit, length)
    else offices(b, g, kit, length)
  }
}
/** Lays something flat on one side of a pitched roof. `down` runs from 0 at the ridge to 1 at the gutter. */
const onRoof = (b: Batch, colour: Colour, w: number, l: number, x: number, down: number, side: number, y: number, h: number, d: number, thick = 0.05) =>
  b.box(colour, w, thick, l, { x, y: y + h * (1 - down), z: side * down * d / 2, rx: side * Math.atan2(h, d / 2) })
function terrace(b: Batch, glass: Batch, { rand, pick }: Town, length: number) {
  const n = Math.max(1, Math.round(length / 5.2)), w = length / n, d = 7, wall = pick(WALLS), tile = pick(ROOFS)
  for (let i = 0; i < n; i++) {
    const x = -length / 2 + w * (i + 0.5), top = 4.3 + (i % 2) * 0.18 + rand() * 0.15, h = 2.2, roof = shade(tile, 0.86 + rand() * 0.3), deep = d + 0.7
    b.box(rand() < 0.3 ? pick(WALLS) : shade(wall, 0.95 + rand() * 0.1), w, top, d, { x }).gable(roof, wall, w, h, deep, { x, y: top })
    for (const s of [-1, 1]) {
      for (const v of [0.24, 0.46, 0.68, 0.9]) onRoof(b, shade(roof, 0.8), w, 0.07, x, v, s, top, h, deep, 0.03)
      if (rand() < 0.45) { const v = 0.35 + rand() * 0.25, u = x + (rand() - 0.5) * w * 0.4; onRoof(b, 0xd9d4c8, 1.1, 1.4, u, v, s, top, h, deep, 0.09); onRoof(glass, 0x5f8a9c, 0.86, 1.16, u, v, s, top, h, deep, 0.13) }
      else if (rand() < 0.25) for (let k = 0; k < 3; k++) onRoof(b, 0x2f3c55, 0.95, 1.5, x - 1.05 + k * 1.05, 0.5, s, top, h, deep, 0.1) // solar panels
      b.box(pick(DOORS), 0.95, 2.1, 0.1, { x: x - w * 0.24, z: s * (d / 2 + 0.03) })
      for (const [u, v] of [[0.2, 0.9], [0.2, 2.7], [-0.24, 2.7]]) glass.box(0x54707f, 1.1, 1.1, 0.1, { x: x + w * u, y: v, z: s * (d / 2 + 0.02) })
      b.box(shade(HEDGE, 0.85 + rand() * 0.3), w * 0.5, 0.7, 0.45, { x: x + w * 0.2, z: s * (d / 2 + 0.45) })
      if (rand() < 0.5) b.box(pick([0x4d6b4f, 0x4a5a78, 0x5b5b5b]), 0.5, 0.95, 0.5, { x: x - w * 0.42, z: s * (d / 2 + 0.4) }) // wheelie bin
    }
    b.box(shade(roof, 0.7), w, 0.16, 0.3, { x, y: top + h - 0.06 })
    b.box(shade(wall, 0.72), 0.75, 1.5, 1.3, { x: x + w / 2 - 0.4, y: top + h - 0.75 }).box(shade(wall, 0.55), 0.9, 0.14, 1.45, { x: x + w / 2 - 0.4, y: top + h + 0.72 })
    for (const z of [-0.36, 0.05, 0.42]) b.cylinder(0xa86f50, 0.13, 0.42, { x: x + w / 2 - 0.4, y: top + h + 0.85, z }, 7)
    if (rand() < 0.4) b.cylinder(0xd5d2ca, 0.38, 0.08, { x: x - w * 0.3, y: top + h * 0.75, z: 1.2, rx: 1.1 }, 9) // satellite dish
  }
}
/** A flat roof with a low wall round it, patches, and one thing in each quarter. */
function flatRoof(b: Batch, glass: Batch, { rand, pick }: Town, x: number, w: number, d: number, top: number, wall: Colour, stripe: Colour) {
  const felt = pick(FELT)
  b.box(felt, w - 0.6, 0.05, d - 0.6, { x, y: top })
  for (const s of [-1, 1]) b.box(shade(wall, 0.88), w, 0.5, 0.3, { x, y: top, z: s * (d / 2 - 0.15) }).box(shade(wall, 0.88), 0.3, 0.5, d, { x: x + s * (w / 2 - 0.15), y: top })
  for (let k = 0; k < 4; k++) { const pw = 1 + rand() * 3, pd = 0.8 + rand() * 2.5; b.box(shade(felt, 0.84 + rand() * 0.3), pw, 0.02, pd, { x: x + (rand() - 0.5) * (w - 1.2 - pw), y: top + 0.05 + k * 0.004, z: (rand() - 0.5) * (d - 1.2 - pd) }) }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const u = x + sx * w * 0.24, v = sz * d * 0.23, y = top + 0.05, what = rand()
    if (what < 0.2) { b.box(0xb9bcbe, 1.5, 0.9, 1.5, { x: u, y, z: v }).cylinder(0x4a4d55, 0.55, 0.06, { x: u, y: y + 0.9, z: v }, 12); for (const a of [0, 1.57]) b.box(0x8d9196, 1, 0.03, 0.14, { x: u, y: y + 0.97, z: v, ry: a + 0.4 }) } // air conditioning
    else if (what < 0.4) { b.box(0xd9d4c8, 2.1, 0.3, 1.5, { x: u, y, z: v }); glass.box(0x6b97a6, 1.8, 0.1, 1.2, { x: u, y: y + 0.28, z: v }) } // skylight
    else if (what < 0.52) b.cylinder(0x8a6b4c, 0.95, 1.5, { x: u, y: y + 0.4, z: v }, 10).cone(0x5d6067, 1.1, 0.6, { x: u, y: y + 1.9, z: v }, 10) // water tank
    else if (what < 0.66) { // washing line
      for (const s of [-1, 1]) b.box(0xb7b2a6, 0.08, 1.6, 0.08, { x: u + s * 1.5, y, z: v })
      b.box(0xe9e6de, 3, 0.03, 0.03, { x: u, y: y + 1.5, z: v })
      for (let k = 0; k < 4; k++) b.box(pick([0xf1ede2, 0x7fa3b8, 0xd9b45f, 0xa9c08d, 0xe3b7c0]), 0.5, 0.9, 0.05, { x: u - 1.05 + k * 0.7, y: y + 0.6, z: v, rx: 0.5 })
    } else if (what < 0.78) { b.box(0x7b6048, 1.7, 0.35, 1.1, { x: u, y, z: v }); for (let k = 0; k < 6; k++) b.blob(k % 2 ? 0x7d9050 : 0x93a35c, 0.26, { x: u - 0.6 + (k % 3) * 0.6, y: y + 0.45, z: v - 0.25 + Math.floor(k / 3) * 0.5 }) } // planter
    else if (what < 0.86) b.cylinder(0x8d9196, 0.24, 0.8, { x: u, y, z: v }, 8).cylinder(0x6b6e75, 0.34, 0.12, { x: u, y: y + 0.8, z: v }, 8) // flue
    else if (what < 0.93) b.cylinder(0xf1e8d6, 1.05, 0.1, { x: u, y: y + 1.5, z: v }, 8).cylinder(stripe, 0.7, 0.1, { x: u, y: y + 1.56, z: v }, 8).box(0x5b4636, 0.08, 1.5, 0.08, { x: u, y, z: v }) // parasol
  }
}
function shops(b: Batch, glass: Batch, kit: Town, length: number) {
  const { rand, pick } = kit, n = Math.max(1, Math.round(length / 9)), w = length / n, d = 7
  for (let i = 0; i < n; i++) {
    const x = -length / 2 + w * (i + 0.5), top = 4.2 + rand() * 1.8, wall = pick(WALLS), stripe = pick(AWNINGS)
    b.box(wall, w - 0.1, top, d, { x })
    flatRoof(b, glass, kit, x, w - 0.1, d, top, wall, stripe)
    for (const s of [-1, 1]) {
      const z = s * d / 2, strips = Math.round((w - 1.2) / 0.55), a = (w - 1.2) / strips
      for (let k = 0; k < strips; k++) b.box(k % 2 ? 0xf1e8d6 : stripe, a, 0.07, 0.9, { x: x - (w - 1.2) / 2 + a * (k + 0.5), y: 2.6, z: z + s * 0.42, rx: s * 0.36 })
      b.box(shade(stripe, 0.7), w - 1, 0.65, 0.14, { x, y: 3, z: z + s * 0.02 })
      glass.box(0x7fa9b4, w - 1.6, 1.7, 0.08, { x, y: 0.6, z: z + s * 0.02 })
      if (rand() < 0.6) for (let k = 0; k < 3; k++) b.box(0x9a774f, 0.62, 0.5, 0.5, { x: x - 1.6 + k * 0.75, z: z + s * 0.34 }).blob(pick([0xc77f45, 0x8fa24d, 0xd0a04a]), 0.24, { x: x - 1.6 + k * 0.75, y: 0.55, z: z + s * 0.34 })
    }
  }
}
/** Three or four floors with bands of glass all the way round, and a door on the street. */
function offices(b: Batch, glass: Batch, kit: Town, length: number) {
  const { rand, pick } = kit, d = 7.8, wall = pick(OFFICES), floors = rand() < 0.5 ? 3 : 4, top = floors * 1.65 + 0.5, stripe = pick(AWNINGS)
  b.box(wall, length, top, d)
  for (let f = 0; f < floors; f++) glass.box(0x5f8494, length + 0.08, 0.85, d + 0.08, { y: 0.7 + f * 1.65 })
  for (const s of [-1, 1]) {
    for (let x = -length / 2 + 0.2; x <= length / 2; x += (length - 0.4) / Math.round(length / 1.7)) b.box(shade(wall, 1.08), 0.35, top, 0.16, { x, z: s * (d / 2 + 0.05) })
    for (let z = -d / 2 + 0.2; z <= d / 2; z += (d - 0.4) / 4) b.box(shade(wall, 1.08), 0.16, top, 0.35, { x: s * length / 2, z })
    b.box(shade(wall, 0.6), 2.2, 2.2, 0.22, { z: s * (d / 2 + 0.06) }).box(stripe, 2.8, 0.18, 0.5, { y: 2.2, z: s * (d / 2 + 0.2) })
  }
  flatRoof(b, glass, kit, 0, length, d, top, wall, stripe)
  if (length > 12) b.box(shade(wall, 0.92), 2.6, 1.5, 2.4, { y: top }).box(0x6b6e75, 2.9, 0.15, 2.7, { y: top + 1.5 }) // the top of the stairs
}
/** A house in its own garden. */
function cottage(kit: Town, x: number, z: number) {
  const { solid, glass, rand, pick } = kit, b = solid.at(x, z), g = glass.at(x, z), turn = Math.floor(rand() * 4) * Math.PI / 2
  b.offset = g.offset = { x, z, y: 0.012, ry: turn, sx: 0.88, sz: 0.88 }
  b.box(shade(GRASS, 0.92 + rand() * 0.14), 9.4, 0.04, 9.4)
  for (let i = 0; i < 4; i++) b.box(shade(GRASS, 1.06), 1.1, 0.045, 9.2, { x: -3.6 + i * 2.35 }) // mown stripes
  for (const [hx, hz, w, d] of [[0, -4.6, 9.6, 0.6], [-4.6, 0, 0.6, 9.6], [4.6, 0, 0.6, 9.6], [-3, 4.6, 3.6, 0.6], [3, 4.6, 3.6, 0.6]]) b.box(shade(HEDGE, 0.85 + rand() * 0.3), w, 1 + rand() * 0.2, d, { x: hx, z: hz })
  b.box(0xc9b795, 1.3, 0.06, 4, { z: 3 })
  const wall = pick(WALLS), roof = pick(ROOFS)
  b.box(wall, 5.2, 3.2, 4.6, { x: -0.8, z: -0.8 }).taper(roof, 6, 2.1, 5.4, 2.2, 0.25, { x: -0.8, y: 3.2, z: -0.8 }).box(shade(roof, 0.7), 2.3, 0.14, 0.34, { x: -0.8, y: 5.24, z: -0.8 })
  for (let i = 1; i < 4; i++) { const k = i / 4, w = 6 - 3.8 * k, d = 5.4 - 5.15 * k; for (const s of [-1, 1]) b.box(shade(roof, 0.78), w, 0.05, 0.08, { x: -0.8, y: 3.2 + 2.1 * k, z: -0.8 + s * d / 2 }).box(shade(roof, 0.78), 0.08, 0.05, d, { x: -0.8 + s * w / 2, y: 3.2 + 2.1 * k, z: -0.8 }) }
  b.box(shade(wall, 0.7), 0.8, 1.6, 0.8, { x: 0.9, y: 4.2, z: -1.5 }).cylinder(0xa86f50, 0.16, 0.4, { x: 0.9, y: 5.8, z: -1.5 }, 7)
  b.box(pick(DOORS), 1, 2.1, 0.1, { x: 0, z: 1.53 })
  for (const u of [-2.5, 1.2]) g.box(0x54707f, 1.1, 1.1, 0.1, { x: u, y: 1, z: 1.52 })
  const [cx, cz] = [2.8, 1.8], fun = rand()
  if (fun < 0.3) b.cylinder(0x4a78a8, 1.35, 0.5, { x: cx, z: cz }, 14).cylinder(0x25272d, 1.1, 0.04, { x: cx, y: 0.5, z: cz }, 14) // trampoline
  else if (fun < 0.55) b.cylinder(0xe3d6b8, 1.25, 0.4, { x: cx, z: cz }, 14).cylinder(0x7fc0cc, 1.05, 0.04, { x: cx, y: 0.38, z: cz }, 14) // paddling pool
  else if (fun < 0.8) b.box(0x8a6b4c, 1.9, 1.9, 1.5, { x: cx, z: cz }).gable(0x6b5a4c, 0x8a6b4c, 2.2, 0.8, 1.9, { x: cx, y: 1.9, z: cz }) // shed
  else for (let i = 0; i < 3; i++) b.box(0x6b4f3a, 2, 0.12, 0.55, { x: cx, z: cz - 0.8 + i * 0.85 }).box(0x8fa24d, 1.7, 0.35, 0.25, { x: cx, z: cz - 0.8 + i * 0.85 }) // vegetables
  tree(kit, x - 2.6 * Math.cos(turn) + 2.6 * Math.sin(turn), z + 2.6 * Math.sin(turn) + 2.6 * Math.cos(turn), 1.1 + rand() * 0.3)
}
/** Fields, hedges and copses past the last row of buildings. */
export function countryside(kit: Town, c: number, r: number) {
  const { ground, solid, rand, pick } = kit, { x, z } = centre([c, r]), b = ground.at(x, z)
  const f = ((Math.floor(c / 3) * 7 + Math.floor(r / 3) * 13) % 5 + 5) % 5, colour = [GRASS, 0xb7a05a, 0x99a35c, 0x8b7350, 0x7d8d4c][f]
  b.quad(shade(colour, 0.95 + rand() * 0.08), TILE, TILE, 0, 0, 0.01)
  if (f === 1 || f === 3) for (let i = 0; i < 5; i++) b.quad(shade(colour, 0.86), TILE, 0.7, 0, -4 + i * 2, 0.015)
  if (((c % 3) + 3) % 3 === 0) hedge(kit, x - 5, z, 1.1, TILE, 1.2)
  if (((r % 3) + 3) % 3 === 0) hedge(kit, x, z - 5, TILE, 1.1, 1.2)
  if (rand() < 0.3) tree(kit, x + (rand() - 0.5) * 8, z + (rand() - 0.5) * 8, 1.5 + rand() * 1.3)
  if (f === 0 && rand() < 0.5) for (let i = 0; i < 3; i++) { const u = (rand() - 0.5) * 8, v = (rand() - 0.5) * 8, a = rand() * 6; solid.at(x, z).blob(0xeee7d8, 0.55, { x: u, y: 0.75, z: v, sx: 1.5, ry: a }).blob(pick([0x3b3836, 0xdcd3c2]), 0.27, { x: u + Math.cos(a) * 0.85, y: 0.95, z: v - Math.sin(a) * 0.85 }) } // sheep
}
