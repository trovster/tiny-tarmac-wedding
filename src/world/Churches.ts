/**
 * Five churches, each filling three tiles by two with three of forecourt in front, and each a different shape from above.
 * Local metres: x east, z south (towards the camera), with the building inside 14.4 either side and 9.4 front and back.
 */
import { CHURCHES, TILE } from './Parish'
import type { ChurchId } from './Parish'
import { shade } from './Shapes'
import type { Batch, Colour } from './Shapes'
import { tree } from './Town'
import type { Town } from './Town'

const GRASS = 0x7d9050, STONE = 0xd5c9ae, PALE = 0xece4d0, SAND = 0xd9b98a, SLATE = 0x56607a, LEAD = 0x8d939c, COPPER = 0x5fa895, TERRA = 0xb5604a, GOLD = 0xffbe3d, DOOR = 0x7a3a2c, GLASSES = [0x7a6ac0, 0xc0566a, 0x4a86c8, 0xd9a441]
interface Kit { b: Batch; g: Batch; town: Town; x: number; z: number }

const cross = (b: Batch, x: number, y: number, z: number, s = 1) => b.box(GOLD, 0.25 * s, 1.6 * s, 0.25 * s, { x, y, z }).box(GOLD, 1 * s, 0.25 * s, 0.25 * s, { x, y: y + 0.9 * s, z })
const graves = ({ b, town }: Kit, spots: [number, number][]) => { for (const [x, z] of spots) { const c = shade(0xb9b4a6, 0.85 + town.rand() * 0.25); b.box(c, 0.8, 0.9, 0.22, { x, z, ry: (town.rand() - 0.5) * 0.3, rx: (town.rand() - 0.5) * 0.25 }).blob(c, 0.4, { x, y: 0.9, z, sz: 0.28 }, 1) } }
const windows = (g: Batch, n: number, from: number, step: number, y: number, z: number, h = 2.4) => { for (let i = 0; i < n; i++) g.box(GLASSES[i % 4], 0.8, h, 0.14, { x: from + i * step, y, z }).cylinder(GLASSES[i % 4], 0.4, 0.14, { x: from + i * step, y: y + h, z: z - 0.07, rx: Math.PI / 2 }, 10) }
/** A round-topped door in the south face. */
const door = (b: Batch, x: number, z: number, w = 2.2, h = 2.6) => b.box(shade(STONE, 0.7), w + 0.5, h + 0.1, 0.2, { x, z: z - 0.05 }).box(DOOR, w, h, 0.25, { x, z }).cylinder(DOOR, w / 2, 0.25, { x, y: h, z: z - 0.12, rx: Math.PI / 2 }, 14).box(GOLD, 0.08, h, 0.28, { x, z })

const BUILD: Record<ChurchId, (k: Kit) => void> = {
  /** St Agatha's: a parish church, cross-shaped, with a needle of a spire at the west end. */
  spire(k) {
    const { b, g, town, x, z } = k
    b.box(STONE, 19, 5, 7, { x: 2.5, z: -1 }).gable(SLATE, STONE, 19.6, 4, 8, { x: 2.5, y: 5, z: -1 })
    b.box(STONE, 5.4, 5, 13, { x: 5, z: -1.5 }).gable(shade(SLATE, 1.1), STONE, 13.6, 3.6, 6.2, { x: 5, y: 5, z: -1.5, ry: Math.PI / 2 })
    b.box(shade(STONE, 1.06), 5.4, 11, 5.4, { x: -9.5, z: -1 }).box(shade(STONE, 0.8), 6, 0.5, 6, { x: -9.5, y: 11, z: -1 })
    b.cone(shade(SLATE, 0.9), 3.2, 13, { x: -9.5, y: 11.4, z: -1 }, 8)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cone(shade(SLATE, 1.2), 0.5, 2.4, { x: -9.5 + sx * 2.5, y: 11.4, z: -1 + sz * 2.5 }, 6)
    cross(b, -9.5, 24, -1, 1.2); cross(b, 12.3, 9, -1)
    g.cylinder(0xf4ecd8, 1.1, 0.15, { x: -9.5, y: 8.6, z: 1.72, rx: Math.PI / 2 }, 16)
    windows(g, 3, -5, 2.2, 1.3, 2.52); windows(g, 2, 9, 2.2, 1.3, 2.52)
    b.box(STONE, 3.4, 3, 2, { x: 0.5, z: 5.2 }).gable(SLATE, STONE, 2.6, 1.8, 4, { x: 0.5, y: 3, z: 5.2, ry: Math.PI / 2 }); door(b, 0.5, 6.25, 1.8, 2.2)
    graves(k, [[-12.5, 6], [-10.5, 7.8], [-8, 6.2], [-5.5, 7.6], [7, 7.4], [9.5, 6], [12, 7.8], [-12, -7.5], [-9, -7.8], [10, -7.6], [13, -6]])
    for (const [u, v] of [[-12.8, 3], [12.6, 3.4], [2, -7.6]]) tree(town, x + u, z + v, 1.5)
  },
  /** The Cathedral: twin towers either side of a rose window, and a great long nave behind. */
  cathedral({ b, g }) {
    b.box(PALE, 8.4, 8, 15, { z: -1.8 }).gable(LEAD, PALE, 15.4, 4.2, 9.4, { y: 8, z: -1.8, ry: Math.PI / 2 })
    b.box(PALE, 24, 6.5, 5.4, { z: -3.5 }).gable(shade(LEAD, 1.1), PALE, 24.6, 3, 6.4, { y: 6.5, z: -3.5 })
    for (const s of [-1, 1]) {
      const u = s * 7.2
      b.box(shade(PALE, 1.03), 5.6, 15, 5.6, { x: u, z: 5.4 }).box(shade(PALE, 0.8), 6.2, 0.6, 6.2, { x: u, y: 15, z: 5.4 }).box(shade(PALE, 0.78), 6, 0.35, 6, { x: u, y: 9, z: 5.4 })
      b.box(LEAD, 4.4, 0.2, 4.4, { x: u, y: 15.6, z: 5.4 })
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(PALE, 1, 2, 1, { x: u + sx * 2.5, y: 15.4, z: 5.4 + sz * 2.5 }).cone(LEAD, 0.75, 2.2, { x: u + sx * 2.5, y: 17.4, z: 5.4 + sz * 2.5 }, 4)
      cross(b, u, 15.6, 5.4, 1.4)
      for (const y of [4, 10.5]) for (const o of [-1, 1]) g.box(0x33384a, 1, 2.6, 0.14, { x: u + o, y, z: 8.25 })
      for (let i = 0; i < 4; i++) b.box(shade(PALE, 0.86), 1.4, 5, 0.9, { x: s * 5, z: -7.5 + i * 2.9 }) // buttresses
    }
    b.box(PALE, 8.8, 11, 2, { z: 6.2 }).gable(LEAD, PALE, 2.4, 3, 9.2, { y: 11, z: 6.2, ry: Math.PI / 2 })
    g.cylinder(0x4a86c8, 2.4, 0.2, { y: 8, z: 7.2, rx: Math.PI / 2 }, 20).cylinder(0xc0566a, 1.5, 0.24, { y: 8, z: 7.22, rx: Math.PI / 2 }, 12).cylinder(GOLD, 0.6, 0.28, { y: 8, z: 7.24, rx: Math.PI / 2 }, 8)
    door(b, 0, 7.3, 3, 3.2)
  },
  /** St Cuthbert's: a great green dome with a gold lantern, four little ones at the corners and columns out front. */
  dome({ b, g }) {
    b.box(PALE, 17, 6, 14, { z: -1.6 }).box(shade(PALE, 0.82), 18, 0.6, 15, { y: 6, z: -1.6 }).box(LEAD, 16, 0.2, 13, { y: 6.6, z: -1.6 })
    b.cylinder(PALE, 6.4, 3.2, { y: 6.6, z: -1.6 }, 24).cylinder(shade(PALE, 0.8), 6.8, 0.4, { y: 9.8, z: -1.6 }, 24)
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; g.box(0x33384a, 0.8, 1.8, 0.2, { x: Math.sin(a) * 6.4, y: 7.2, z: -1.6 + Math.cos(a) * 6.4, ry: a }) }
    // The dome, in rings, with ribs down it.
    const ring = (r: number, y: number, h: number, top: number, c: Colour) => b.cylinder(c, r, h, { y, z: -1.6 }, 24, top)
    ring(6.4, 10.2, 2, 5.6, COPPER); ring(5.6, 12.2, 1.7, 4, shade(COPPER, 1.06)); ring(4, 13.9, 1.2, 1.8, shade(COPPER, 1.12))
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; for (const [r, y, tilt] of [[6, 11.2, 0.38], [4.8, 13.1, 0.75], [2.9, 14.6, 1.05]]) b.box(PALE, 0.35, 2.4, 0.35, { x: Math.sin(a) * r, y: y - 1.1, z: -1.6 + Math.cos(a) * r, ry: a, rx: -tilt }) }
    b.cylinder(PALE, 1.5, 2, { y: 15, z: -1.6 }, 10).cone(GOLD, 1.8, 1.8, { y: 17, z: -1.6 }, 10); cross(b, 0, 18.6, -1.6)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cylinder(PALE, 1.6, 2, { x: sx * 10.6, y: 5, z: -1.6 + sz * 5.4 }, 10).blob(COPPER, 1.8, { x: sx * 10.6, y: 7, z: -1.6 + sz * 5.4, sy: 0.85 }, 2).box(PALE, 4.2, 5, 4.2, { x: sx * 10.6, z: -1.6 + sz * 5.4 })
    // The portico: a pediment on six columns.
    for (let i = 0; i < 6; i++) b.cylinder(0xfaf5e8, 0.42, 4.6, { x: -5 + i * 2, z: 8.2 }, 10)
    b.box(PALE, 12, 0.6, 3.4, { y: 4.6, z: 7 }).gable(TERRA, PALE, 3.4, 2, 12, { y: 5.2, z: 7, ry: Math.PI / 2 }).box(shade(PALE, 0.9), 13, 0.25, 4, { z: 7.2 })
    door(b, 0, 5.45, 2.6, 2.8)
  },
  /** The Round Church: a drum under a cone of red tiles, with a ring of chapels. */
  round(k) {
    const { b, g, town, x, z } = k, at = { z: -0.4 }
    b.cylinder(SAND, 8.6, 5, at, 20)
    for (let i = 0; i < 20; i++) b.box(shade(SAND, 0.85), 0.7, 4.4, 0.9, { x: Math.sin((i + 0.5) / 20 * Math.PI * 2) * 8.6, z: -0.4 + Math.cos((i + 0.5) / 20 * Math.PI * 2) * 8.6, ry: (i + 0.5) / 20 * Math.PI * 2 })
    for (let i = 2; i < 19; i++) { const a = i / 20 * Math.PI * 2; g.box(GLASSES[i % 4], 0.8, 2, 0.2, { x: Math.sin(a) * 8.55, y: 1.6, z: -0.4 + Math.cos(a) * 8.55, ry: a }) }
    b.cylinder(shade(SAND, 0.75), 9.2, 0.4, { y: 5, ...at }, 20)
    b.cone(TERRA, 9, 3.2, { y: 5.4, ...at }, 20)
    b.cylinder(SAND, 4.6, 3, { y: 6.4, ...at }, 16).cone(shade(TERRA, 1.1), 5.4, 4.6, { y: 9.4, ...at }, 16)
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.box(0x33384a, 0.9, 1.4, 0.2, { x: Math.sin(a) * 4.6, y: 7.4, z: -0.4 + Math.cos(a) * 4.6, ry: a }) }
    cross(b, 0, 13.6, -0.4, 1.3)
    b.box(SAND, 4.6, 3.6, 2.6, { z: 7.8 }).gable(TERRA, SAND, 3, 1.8, 5, { y: 3.6, z: 7.8, ry: Math.PI / 2 }); door(b, 0, 9.1, 2.2, 2.4)
    graves(k, [[-12.6, 6], [-10.8, 7.6], [11, 7.2], [12.8, 5.4], [-12.4, -6.8], [12, -7]])
    for (const [u, v] of [[-12, 0], [12.2, -0.6], [-10.4, -7.4], [10.6, 2.8]]) tree(town, x + u, z + v, 1.6)
  },
  /** Quilby Abbey: no roof, no glass, two rows of stumps and one great arch still up. */
  abbey({ b, town, x, z }) {
    const rand = town.rand, stone = () => shade(0xc9a97c, 0.85 + rand() * 0.3), ivy = (u: number, y: number, v: number) => b.blob(shade(0x55703c, 0.85 + rand() * 0.3), 0.5 + rand() * 0.4, { x: u, y, z: v }, 1)
    // The walls, a stretch at a time, each as tall as what is left of it.
    const wall = (u: number, v: number, along: boolean, h: number) => {
      b.box(stone(), along ? 2.3 : 1.2, h, along ? 1.2 : 2.9, { x: u, z: v }).box(shade(0xe3cda2, 0.9), along ? 2.3 : 1.3, 0.25, along ? 1.3 : 2.9, { x: u, y: h, z: v })
      if (rand() < 0.35) ivy(u, h + 0.2, v)
    }
    for (let i = 0; i < 10; i++) { wall(-10.4 + i * 2.3, -8, true, i % 2 ? 4.6 : 6.4 - rand() * 2); if (i < 3 || i > 6) wall(-10.4 + i * 2.3, 7.8, true, 1.2 + rand() * 2.6) }
    for (let i = 0; i < 5; i++) wall(-12, -6 + i * 3, false, i % 2 ? 2 : 4 - rand() * 1.6)
    for (let i = 0; i < 5; i++) for (const v of [-3.6, 3.4]) { const h = 1 + rand() * 3.6; b.cylinder(stone(), 0.75, h, { x: -8 + i * 3.4, z: v }, 10).cylinder(0xe3cda2, 0.95, 0.3, { x: -8 + i * 3.4, y: h, z: v }, 10) }
    // The east window: two piers, and a pointed arch between them with nothing in it.
    for (const v of [-4.4, 4.4]) b.box(0xc9a97c, 1.8, 11, 2.2, { x: 11.4, z: v }).cone(0xe3cda2, 1.3, 2.4, { x: 11.4, y: 11, z: v }, 4)
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.box(0xd5b88c, 1.6, 1, 1.5, { x: 11.4, y: 10.4 + i * 0.9 - (i > 2 ? 0.2 : 0), z: s * (3.2 - i * 0.95), rx: s * (0.3 + i * 0.18) })
    b.box(0xd5b88c, 1.5, 7.5, 0.35, { x: 11.4, z: 0 }).box(0xd5b88c, 1.5, 0.4, 6.8, { x: 11.4, y: 6.5 })
    for (let i = 0; i < 26; i++) b.blob(stone(), 0.25 + rand() * 0.45, { x: (rand() - 0.5) * 23, y: 0.15, z: (rand() - 0.5) * 14, ry: rand() * 6, sy: 0.6 })
    b.box(0xe3cda2, 2.6, 1.1, 1.4, { x: 8, z: 0 })
    for (const [u, v] of [[-13.2, 8], [13.4, -8], [13.6, 7.6]]) tree(town, x + u, z + v, 1.4)
  },
}

/** The church with its grounds: turf, forecourt, path and lychgate. */
export function church(town: Town, id: ChurchId) {
  const { ground, solid, glass, rand } = town, c = CHURCHES[id], x = (c.col + 1) * TILE, z = c.row * TILE + 5, front = z + 10
  const floor = ground.at(x, z)
  floor.quad(id === 'abbey' ? 0x8a9a58 : GRASS, 30, 20, 0, 0, 0.012)
  for (let i = 0; i < 7; i++) floor.quad(shade(id === 'abbey' ? 0x8a9a58 : GRASS, 1.07), 2, 20, -13 + i * 4.3, 0, 0.014)
  // The forecourt: gravel, with a space marked for each car.
  const yard = ground.at(x, front)
  yard.quad(0xc2b496, 30, TILE, 0, 5, 0.012)
  for (let i = 0; i < 160; i++) yard.disc(shade(0xc2b496, 0.8 + rand() * 0.35), 0.07 + rand() * 0.07, (rand() - 0.5) * 29, rand() * 9.6, 0.016, 5)
  for (const u of [-15, -12.2, -9, -5.8, 5.8, 9, 12.2, 15]) yard.quad(0xf1e9d6, 0.16, 5.2, u * 0.985, 5.2, 0.018)
  yard.quad(0xe6dac0, 2.6, 10, 0, 5, 0.02)
  const b = solid.put({ x, z }), g = glass.put({ x, z })
  BUILD[id]({ b, g, town, x, z })
  const w = solid.put({ x, z }) // the trees will have moved the batch on
  // A low wall round the back and sides of the churchyard.
  for (const s of [-1, 1]) w.box(0x9d9384, 0.45, 0.8, 18.8, { x: s * 14.6 }).box(0x9d9384, 12.5, 0.8, 0.45, { x: s * 8.4, z: 9.6 })
  w.box(0x9d9384, 29.6, 0.8, 0.45, { z: -9.6 })
  // The lychgate, in the front wall, where she goes in.
  for (const s of [-1, 1]) w.box(0x5b4636, 0.4, 2.6, 0.4, { x: s * 1.8, z: 9.6 })
  w.gable(0x7a4a3a, 0x5b4636, 4.6, 1.2, 1.9, { y: 2.6, z: 9.6 })
}
