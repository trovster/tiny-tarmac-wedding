import { at, churchAt, COLS, DIRS, isOpen, PLOTS, bayOf, ringOf, CHURCHES, ROWS, TILE } from './Parish'
import { apart, clamp } from './Ground'
import type { Ground, Post, Surface, Wall } from './Ground'

export const LANE = 1.6 // how far left of the middle of the road to drive (m)
export const KERB = 3.5 // half the width of a carriageway (m)
export type Tile = readonly [col: number, row: number]
export interface Point { x: number; z: number }
export const centre = ([col, row]: Tile): Point => ({ x: col * TILE, z: row * TILE })
export const tileAt = (x: number, z: number): Tile => [Math.round(x / TILE), Math.round(z / TILE)]
export const headingOf = (d: number) => Math.atan2(DIRS[d][0], DIRS[d][1])
/** Nearest compass direction to a heading (atan2(x, z)). */
export const dirOf = (yaw: number) => DIRS.reduce((best, [x, z], d) =>
  x * Math.sin(yaw) + z * Math.cos(yaw) > DIRS[best][0] * Math.sin(yaw) + DIRS[best][1] * Math.cos(yaw) ? d : best, 0)
export const open = (col: number, row: number) => isOpen(at(col, row))
export const tiles: Tile[] = Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c): Tile => [c, r])).flat().filter(t => open(...t))
/** Ways out of a tile. */
export const exits = ([c, r]: Tile) => [0, 1, 2, 3].filter(d => open(c + DIRS[d][0], r + DIRS[d][1]))
const bar = (x0: number, z0: number, x1: number, z1: number, r = 0.05): Wall => ({ x0, z0, x1, z1, r })
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

/**
 * Something on the ground that a wheel can spoil: a flowerbed, the painted kerb inside a corner, or a square of the green.
 * `r` is its radius, or half its side if it is square.
 */
export interface Patch { id: number; kind: 'bed' | 'kerb' | 'verge'; x: number; z: number; r: number; square: boolean }
/** Flowerbeds on the greens and along the front of each forecourt. */
const BEDS: [number, number][] = [
  // St Agatha's green, cut across from either corner.
  [103, 33], [117, 33], [110, 40], [103, 47], [117, 47],
  // The other green.
  [183, 113], [197, 113], [190, 120], [183, 127], [197, 127],
]
function patches(): Patch[] {
  const list: Patch[] = [], add = (kind: Patch['kind'], x: number, z: number, r: number, square = false) => list.push({ id: list.length, kind, x, z, r, square })
  for (const [x, z] of BEDS) add('bed', x, z, 1.6)
  for (const c of Object.values(CHURCHES)) for (const x of [-13, -8.5, 8.5, 13]) add('bed', (c.col + 1) * TILE + x, (c.row + 2) * TILE + 4.2, 1.1)
  for (const [c, r] of tiles) {
    const k = at(c, r)
    if (k === ',') add('verge', c * TILE, r * TILE, TILE / 2, true)
    if (k !== '.') continue
    // The inside of every corner: a planter where there's a church or a green to look nice for, otherwise a painted kerb.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      if (!open(c + sx, r) || !open(c, r + sz) || open(c + sx, r + sz)) continue
      const smart = at(c + sx, r + sz) === 'C' || at(c + sx, r + sz) === 'p'
      add(smart ? 'bed' : 'kerb', c * TILE + sx * 4.25, r * TILE + sz * 4.25, 0.75, true) // a truck in its own lane misses it
    }
  }
  return list
}
export const PATCHES = patches()
/** The patches a wheel at (x, z) is on. */
export function patchesAt(x: number, z: number) {
  return PATCHES.filter(p => p.square ? Math.abs(x - p.x) < p.r && Math.abs(z - p.z) < p.r : (x - p.x) ** 2 + (z - p.z) ** 2 < p.r * p.r)
}

/** Something that gives way when it is hit. `facing`: the way a lamp's arm points. */
export interface Thing extends Post { kind: 'lamp' | 'cone' | 'gnome'; facing: number }
const thing = (kind: Thing['kind'], x: number, z: number, facing = 0): Thing => ({ kind, x, z, facing, r: kind === 'cone' ? 0.3 : kind === 'gnome' ? 0.45 : 0.12, dx: 0, dz: 0, down: false, wobble: 0, soft: kind !== 'lamp' })
/** Something solid standing in the open, `r` metres across the middle. */
export interface Prop extends Point { kind: 'clock' | 'stall'; r: number; yaw: number }
export const PROPS: Prop[] = [
  { kind: 'clock', x: 150, z: 80, r: 1.9, yaw: 0 },
  { kind: 'stall', x: 145, z: 75, r: 1.5, yaw: 0 }, { kind: 'stall', x: 155, z: 85, r: 1.5, yaw: 0 },
]
export const BAYS: Point[] = [...Object.values(PLOTS).map(bayOf), ...Object.values(CHURCHES).map(ringOf)]

/** Lamps, cones and gnomes. The same every time. */
function things(): Thing[] {
  const list: Thing[] = []
  const clear = (p: Point, r = 6) => BAYS.every(b => far(b, p) > r) && PROPS.every(o => far(o, p) > o.r + 1.5)
  tiles.forEach(([c, r], i) => {
    const x = c * TILE, z = r * TILE, sides = [0, 1, 2, 3].filter(d => !open(c + DIRS[d][0], r + DIRS[d][1]))
    const straight = sides.length === 2 && (sides[0] + sides[1]) % 2 === 0
    if (at(c, r) === '.' && (straight || sides.length === 1) && i % 2 === 0) {
      const d = sides[(i >> 1) % sides.length], [u, v] = DIRS[d], p = { x: x + u * (KERB + 0.9), z: z + v * (KERB + 0.9) }
      if (clear(p)) list.push(thing('lamp', p.x, p.z, Math.atan2(-u, -v)))
    }
    // A gnome on the pavement here and there.
    if (at(c, r) === '.' && straight && i % 13 === 3) { const [u, v] = DIRS[sides[0]], p = { x: x + u * 4.4, z: z + v * 4.4 }; if (clear(p)) list.push(thing('gnome', p.x, p.z, Math.atan2(-u, -v))) }
  })
  for (const [x, z] of [[73, 104.6], [173, 24.6], [147, 184.6]] as const) list.push(thing('cone', x, z))
  return list
}

/** Runs of closed tiles along each side of an open row (or column) become one long wall. */
function edges(): Wall[] {
  const walls: Wall[] = [], h = TILE / 2
  for (const [across, length, width] of [[false, COLS, ROWS], [true, ROWS, COLS]] as const) {
    const free = (i: number, j: number) => across ? open(j, i) : open(i, j)
    for (let j = 0; j < width; j++) for (const s of [-1, 1]) {
      let start = -1
      for (let i = 0; i <= length; i++) {
        const edge = i < length && free(i, j) && !free(i, j + s)
        if (edge && start < 0) start = i
        if (!edge && start >= 0) {
          const a = start * TILE - h, b = i * TILE - h, k = j * TILE + s * h
          walls.push(across ? bar(k, a, k, b) : bar(a, k, b, k))
          start = -1
        }
      }
    }
  }
  return walls
}
const WALLS = [...edges(), ...PROPS.map(p => bar(p.x, p.z, p.x, p.z, p.r))]
/** Room between a line and the nearest thing that never moves (m). */
export const room = (a: Point, b: Point) => WALLS.reduce((d, w) => Math.min(d, apart(a.x, a.z, b.x, b.z, w)), Infinity)

/** The town as the truck feels it. `movers` holds whatever is solid and moves. */
export class World implements Ground {
  readonly things: Thing[] = things()
  readonly walls = WALLS
  movers: Wall[] = []
  private paved: Surface
  private grass: Surface
  constructor(snow = false) {
    const grip = snow ? 0.75 : 1, drag = snow ? 1.15 : 1
    this.paved = { grip, drag }; this.grass = { grip: 0.75 * grip, drag: 6 * drag }
  }
  surfaceAt(x: number, z: number) { return at(...tileAt(x, z)) === ',' ? this.grass : this.paved }
  heightAt() { return 0 }
  postsNear(x: number, z: number) { return this.things.filter(p => !p.down && Math.abs(p.x - x) < 7 && Math.abs(p.z - z) < 7) }
  wallsNear(x: number, z: number, reach = 5) {
    const near = (w: Wall) => x > Math.min(w.x0, w.x1) - w.r - reach && x < Math.max(w.x0, w.x1) + w.r + reach && z > Math.min(w.z0, w.z1) - w.r - reach && z < Math.max(w.z0, w.z1) + w.r + reach
    return [...this.walls, ...this.movers].filter(near)
  }
  /** Middle of the closest roomy tile that is at least `min` metres away and passes the test: where the truck is put back. */
  clearNear(x: number, z: number, min = 0, ok: (p: Point) => boolean = () => true): Point {
    let best: Point = { x: 10, z: 20 }, distance = Infinity
    for (const t of tiles) {
      const p = centre(t), d = Math.hypot(p.x - x, p.z - z)
      if (d >= min && d < distance && room(p, p) > 3.4 && exits(t).length > 1 && ok(p)) { best = p; distance = d }
    }
    return best
  }
}
/** Which church's forecourt or building a spot is on, if either. */
export const churchNear = (p: Point) => churchAt(...tileAt(p.x, p.z))

const COST: Record<string, number> = { ',': 9, m: 1.4, y: 9 }
/** Best way from one tile to another without turning round. `dir` is the way the driver is facing. */
export function route(from: Tile, to: Tile, dir: number): [Tile, number][] | undefined {
  interface State { tile: Tile; dir: number; cost: number; last?: State }
  const key = (t: Tile, d: number) => (t[1] * COLS + t[0]) * 4 + d, best = new Map<number, number>([[key(from, dir), 0]]), heap: State[] = [{ tile: from, dir, cost: 0 }]
  const push = (s: State) => { let i = heap.push(s) - 1; while (i && heap[(i - 1) >> 1].cost > s.cost) { heap[i] = heap[(i - 1) >> 1]; i = (i - 1) >> 1 } heap[i] = s }
  const pop = () => {
    const top = heap[0], last = heap.pop()!
    for (let i = 0; heap.length;) { let k = i * 2 + 1; if (k + 1 < heap.length && heap[k + 1].cost < heap[k].cost) k++; if (k >= heap.length || heap[k].cost >= last.cost) { heap[i] = last; break } heap[i] = heap[k]; i = k }
    return top
  }
  while (heap.length) {
    const s = pop(), { tile: t, dir: d } = s
    if (s.cost > best.get(key(t, d))!) continue
    if (t[0] === to[0] && t[1] === to[1]) {
      const path: [Tile, number][] = []
      for (let q: State | undefined = s; q; q = q.last) path.unshift([q.tile, q.dir])
      return path
    }
    for (const n of exits(t)) {
      if (n === (d + 2) % 4) continue
      const next: Tile = [t[0] + DIRS[n][0], t[1] + DIRS[n][1]]
      const cost = s.cost + (COST[at(...next)] ?? 1) + (n === d ? 0 : 0.4)
      if (cost < (best.get(key(next, n)) ?? Infinity)) { best.set(key(next, n), cost); push({ tile: next, dir: n, cost, last: s }) }
    }
  }
}

/** A smooth line through a list of [tile, direction entered], `off` metres left of the middle of the road. */
export function lane(path: [Tile, number][], off: number, loop = false): Point[] {
  const points: Point[] = [], last = path.length - 1
  path.forEach(([tile, into], i) => {
    const out = i < last ? path[i + 1][1] : loop ? path[0][1] : into, c = centre(tile)
    const [ix, iz] = DIRS[into], [ox, oz] = DIRS[out], h = TILE / 2
    // Left of a direction (x, z) is (z, -x).
    const a = { x: c.x - ix * h + iz * off, z: c.z - iz * h - ix * off }, b = { x: c.x + ox * h + oz * off, z: c.z + oz * h - ox * off }
    const m = into === out ? { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 } : { x: c.x + (iz + oz) * off, z: c.z - (ix + ox) * off }
    for (let k = 0; k < 6; k++) {
      const t = k / 6, u = 1 - t
      points.push({ x: u * u * a.x + 2 * u * t * m.x + t * t * b.x, z: u * u * a.z + 2 * u * t * m.z + t * t * b.z })
    }
    if (i === last && !loop) points.push(b)
  })
  return points
}
/** How far it is by road between two places (m), setting off whichever way is shortest. */
export function byRoad(a: Point, b: Point) {
  const from = tileAt(a.x, a.z), to = tileAt(b.x, b.z)
  const lengths = exits(from).flatMap(d => { const p = route(from, to, d); return p ? [p.length - 1] : [] })
  return clamp(Math.min(...lengths, 999), 0, 999) * TILE
}
