import { DIRS, LIGHTS, TILE } from './Parish'
import { clamp } from './Ground'
import type { Wall } from './Ground'
import { lane, LANE } from './World'
import type { Point, Tile } from './World'

export type Kind = 'float' | 'car' | 'van' | 'lorry'
export const KINDS: Record<Kind, { length: number; width: number; axle: number; cruise: number; load: number }> = {
  float: { length: 4.8, width: 2.1, axle: 1.4, cruise: 3.6, load: 0.8 },
  car: { length: 3.9, width: 2.1, axle: 1.1, cruise: 7.5, load: 0.9 },
  van: { length: 5.6, width: 2.3, axle: 1.5, cruise: 6, load: 1.6 },
  lorry: { length: 7.4, width: 2.5, axle: 2, cruise: 6, load: 1.4 },
}
/** Round trips through the town, as their corner tiles in driving order, and who drives them. */
export interface Loop { kind: Kind; colour: number; corners: Tile[] }
export const LOOPS: Loop[] = [
  { kind: 'car', colour: 0xe9b43a, corners: [[5, 6], [13, 6], [13, 14], [5, 14]] },
  { kind: 'van', colour: 0x5b86c4, corners: [[25, 10], [17, 10], [17, 2], [25, 2]] },
  { kind: 'float', colour: 0xf3ead6, corners: [[9, 10], [21, 10], [21, 18], [9, 18]] },
  { kind: 'car', colour: 0x8a6fae, corners: [[1, 2], [9, 2], [9, 10], [1, 10]] },
  { kind: 'lorry', colour: 0x2f7d6b, corners: [[1, 14], [9, 14], [9, 18], [1, 18]] },
]
const FAR = 38 // metres from the truck where a vehicle is off screen

/** Each set of lights goes round in this many seconds, half each way, and they don't all change together. */
export const CYCLE = 16
const lit = new Map(LIGHTS.map(([c, r], i) => [r * 100 + c, i * 5]))
/** True if the lights at this tile are green for traffic going in direction `d`, or there are none. */
export function green(col: number, row: number, d: number, time: number) {
  const offset = lit.get(row * 100 + col)
  return offset === undefined || ((time + offset) % CYCLE < CYCLE / 2) === (d % 2 === 0)
}

/** Tiles where loops turn or cross: only one vehicle at a time. Meeting head on, each in its own lane, is fine. */
const crossings = new Set<string>()
{
  const seen = new Map<string, number>() // the axis a tile has been driven along
  for (const { corners } of LOOPS) for (const [t, d] of steps(corners)) {
    const key = t.join(), was = seen.get(key), corner = corners.some(c => c.join() === key)
    if (was !== undefined && (corner || was !== d % 2)) crossings.add(key)
    seen.set(key, corner ? 2 : d % 2)
  }
  for (const t of LIGHTS) crossings.add(t.join())
}
/** Every tile of a loop, with the direction it is entered. */
function steps(corners: Tile[]): [Tile, number][] {
  return corners.flatMap((a, i) => {
    const b = corners[(i + 1) % corners.length], n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))
    const d = DIRS.findIndex(([x, z]) => x === Math.sign(b[0] - a[0]) && z === Math.sign(b[1] - a[1]))
    return Array.from({ length: n }, (_, k): [Tile, number] => [[a[0] + DIRS[d][0] * (k + 1), a[1] + DIRS[d][1] * (k + 1)], d])
  })
}

class Path {
  points: Point[]
  length = 0
  junctions: { from: number; to: number; key: number; tile: Tile; dir: number }[] = []
  private along: number[] = []
  constructor(corners: Tile[]) {
    const list = steps(corners)
    this.points = lane(list, LANE, true)
    this.points.forEach((p, i) => {
      this.along.push(this.length)
      const q = this.points[(i + 1) % this.points.length]
      this.length += Math.hypot(q.x - p.x, q.z - p.z)
    })
    list.forEach(([t, dir], i) => {
      if (crossings.has(t.join())) this.junctions.push({ from: this.along[i * 6], to: this.along[(i + 1) * 6] ?? this.length, key: t[1] * 100 + t[0], tile: t, dir })
    })
  }
  wrap(s: number) { return ((s % this.length) + this.length) % this.length }
  at(s: number): Point {
    s = this.wrap(s)
    let lo = 0, hi = this.along.length - 1
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.along[mid] <= s) lo = mid; else hi = mid - 1 }
    const p = this.points[lo], q = this.points[(lo + 1) % this.points.length], t = (s - this.along[lo]) / (Math.hypot(q.x - p.x, q.z - p.z) || 1)
    return { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t }
  }
}

export class Mover {
  x = 0; z = 0; yaw = 0; v = 0
  /** Body roll (rad), positive to the driver's left. */
  lean = 0
  leanSpeed = 0
  /** Seconds spent standing still behind something. */
  blocked = 0
  honk = 0
  /** Seconds left of backing off, to let the truck through somewhere too narrow for both. */
  yielding = 0
  /** Told to wait. */
  hold = false
  wall: Wall
  path: Path
  /** Distance round the loop (m). */
  s: number
  readonly kind: Kind
  readonly colour: number
  readonly size
  constructor(kind: Kind, colour: number, corners: Tile[], s: number) {
    this.kind = kind; this.colour = colour; this.s = s
    this.path = new Path(corners); this.size = KINDS[kind]
    this.wall = { x0: 0, z0: 0, x1: 0, z1: 0, r: this.size.width / 2 }
    this.place(0)
  }
  /** Both axles follow the lane, so long vehicles cut their corners like real ones. */
  place(dt: number) {
    const { axle, length, width, load } = this.size, a = this.path.at(this.s - axle), b = this.path.at(this.s + axle), old = this.yaw
    this.x = (a.x + b.x) / 2; this.z = (a.z + b.z) / 2; this.yaw = Math.atan2(b.x - a.x, b.z - a.z)
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), h = (length - width) / 2
    Object.assign(this.wall, { x0: this.x - fx * h, z0: this.z - fz * h, x1: this.x + fx * h, z1: this.z + fz * h })
    if (!dt) return
    const turn = Math.atan2(Math.sin(this.yaw - old), Math.cos(this.yaw - old)) / dt // positive turning left
    this.leanSpeed += ((clamp(-turn * this.v * 0.045 * load, -0.22, 0.22) - this.lean) * 34 - this.leanSpeed * 2.2) * dt
    this.lean += this.leanSpeed * dt
  }
}

const toSegment = (p: Point, w: Wall) => {
  const dx = w.x1 - w.x0, dz = w.z1 - w.z0, t = clamp(((p.x - w.x0) * dx + (p.z - w.z0) * dz) / (dx * dx + dz * dz || 1), 0, 1)
  return Math.hypot(p.x - w.x0 - dx * t, p.z - w.z0 - dz * t)
}

/** Vehicles on fixed loops. They keep left, stop at red lights, take turns where loops cross, and stop and honk for anything in the way. */
export class Traffic {
  movers: Mover[]
  honks: Mover[] = []
  time = 0
  private claims = new Map<number, Mover>()
  private truck: Wall = { x0: 0, z0: 0, x1: 0, z1: 0, r: 1.5 }

  /** `count` vehicles from the list, started somewhere out of sight of (x, z). */
  constructor(count = 0, x = 0, z = 0) {
    this.movers = []
    for (const { kind, colour, corners } of LOOPS.slice(0, count)) {
      const m = new Mover(kind, colour, corners, 5)
      if (Math.hypot(m.x - x, m.z - z) < FAR || this.movers.some(o => Math.hypot(o.x - m.x, o.z - m.z) < 14)) this.relocate(m, x, z)
      this.movers.push(m)
    }
  }
  /** `others` are the guests' cars, which they wait for like anything else. */
  step(dt: number, truck: { position: Point; yaw: number; speed?: number }, others: Wall[] = []) {
    this.honks = []
    this.time += dt
    const { x, z } = truck.position, fx = Math.sin(truck.yaw) * 2.25, fz = Math.cos(truck.yaw) * 2.25
    Object.assign(this.truck, { x0: x - fx, z0: z - fz, x1: x + fx, z1: z + fz })
    for (const m of this.movers) {
      const front = m.size.length / 2, stuck = m.blocked > 8 // after a long wait, stop being polite to other traffic
      let gap = Infinity, truckAhead = false, red = false
      for (let d = 0.5; d < 5 + m.v * m.v / 8; d += 1) {
        const p = m.path.at(m.s + front + d)
        if (toSegment(p, this.truck) < m.size.width / 2 + this.truck.r + 0.2) { gap = d; truckAhead = true; break }
        if (!stuck && (this.movers.some(o => o !== m && toSegment(p, o.wall) < (m.size.width + o.size.width) / 2 + 0.3) || others.some(w => toSegment(p, w) < m.size.width / 2 + w.r + 0.2))) { gap = d; break }
      }
      for (const j of m.path.junctions) {
        const owner = this.claims.get(j.key), ahead = m.path.wrap(j.from - m.s - front), inside = m.path.wrap(m.s + front - j.from) < j.to - j.from + 2 * front
        if (inside) { if (!owner) this.claims.set(j.key, m) } else if (ahead < 9 && !green(j.tile[0], j.tile[1], j.dir, this.time)) {
          red = true; gap = Math.min(gap, ahead + 2.5)
          if (owner === m) this.claims.delete(j.key)
        } else if (ahead < 5) {
          // Give way to a truck that is about to come through.
          const c = m.path.at((j.from + j.to) / 2), on = ((c.x - x) * fx + (c.z - z) * fz) / 2.25
          if (!stuck && (truck.speed ?? 0) > 2 && on > 2 && on < 6 + truck.speed! * 1.8 && Math.abs((c.x - x) * fz - (c.z - z) * fx) / 2.25 < 4) gap = Math.min(gap, ahead + 1.5)
          if (!owner) this.claims.set(j.key, m)
          else if (owner !== m && !stuck) gap = Math.min(gap, ahead + 1.5)
        } else if (owner === m) this.claims.delete(j.key)
      }
      const a = m.path.at(m.s + 2), b = m.path.at(m.s + 5), c = m.path.at(m.s + 9)
      const bend = Math.abs(Math.sin(Math.atan2(b.x - a.x, b.z - a.z) - Math.atan2(c.x - b.x, c.z - b.z)))
      const want = m.hold ? 0 : Math.min(bend > 0.2 ? 4 : m.size.cruise, gap === Infinity ? 99 : Math.sqrt(10 * Math.max(0, gap - 2.5)))
      // Nose to nose with the truck: somebody has to go back, and it is never the one with the cake.
      if (truckAhead && m.blocked > 4 && fx * Math.sin(m.yaw) + fz * Math.cos(m.yaw) < 0) m.yielding = 6
      m.yielding -= dt
      const back = m.yielding > 0 && !this.movers.some(o => o !== m && toSegment(m.path.at(m.s - front - 2), o.wall) < 2.2)
      m.v = back ? Math.max(-4.5, m.v - (m.v > 0 ? 12 : 4) * dt) : Math.max(0, m.v + clamp(want - m.v, -9 * dt, 3 * dt))
      if (Math.abs(m.v) < 0.1 && want < 0.5 && !m.hold && !red) m.blocked += dt; else if (m.v > 0.5) m.blocked = 0
      m.honk -= dt
      if (truckAhead && m.blocked > 1 && m.honk <= 0) { m.honk = 2.8; this.honks.push(m) }
      m.s = m.path.wrap(m.s + m.v * dt)
      m.place(dt)
      if (m.blocked > 5 && Math.hypot(m.x - x, m.z - z) > FAR || m.blocked > 25) this.relocate(m, x, z)
    }
  }
  /** Moves a stuck vehicle to a clear spot further round its loop, out of sight. If it has been in the way for ages, it doesn't matter who sees it go. */
  private relocate(m: Mover, x: number, z: number) {
    for (let k = 1; k < m.path.length / TILE; k++) {
      const s = m.path.wrap(m.s + k * TILE), p = m.path.at(s)
      if (Math.hypot(p.x - x, p.z - z) < FAR || this.movers.some(o => o !== m && Math.hypot(o.x - p.x, o.z - p.z) < 14)) continue
      for (const [key, owner] of this.claims) if (owner === m) this.claims.delete(key)
      m.s = s; m.blocked = 0; m.place(0); return
    }
  }
}
