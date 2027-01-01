/**
 * The guests. They don't find their own way: they drive along the trail the truck has really left, so every kerb it clips,
 * they clip. A car that falls too far behind loses sight of the one in front, pulls in and waits to be fetched.
 * Guests are never solid to the truck. It shoves them aside, so they can't box it in.
 */
import { angle, clamp, closestOnSegments } from '../world/Ground'
import type { Wall } from '../world/Ground'
import { green } from '../world/Traffic'
import { patchesAt, room, tileAt } from '../world/World'
import type { Point } from '../world/World'

/** Metres along the trail from the truck to the first car, and from car to car. */
export const LEAD = 8.5, GAP = 6.5
/** A car this far along the trail behind the one in front has lost it. */
export const SIGHT = 46
/** This much further back than it should be, and it is falling behind. */
export const BEHIND = 11
/** How near the truck has to come to a lost car to be seen (m). */
export const FETCH = 11
const CRUISE = 9.4, HURRY = 11, LENGTH = 4.1, WIDTH = 2.1, PULL = 2.1
export const COLOURS = [0x4fb0c9, 0xf2c94c, 0x8456b8, 0x6fbf73, 0xf49ac1, 0x4b6fa5, 0xf08a3c, 0xeee7da]

export interface Mark { s: number; patch: number }
export class Trail {
  pts: { x: number; z: number; s: number }[] = []
  /** Where along the trail the truck's wheels spoiled something. */
  marks: Mark[] = []
  /** Starts with a stretch behind the truck, so that there is somewhere to be behind it. */
  constructor(x: number, z: number, yaw: number) {
    for (let i = 0; i <= 20; i++) this.pts.push({ x: x - Math.sin(yaw) * (20 - i), z: z - Math.cos(yaw) * (20 - i), s: i })
  }
  get head() { return this.pts[this.pts.length - 1].s }
  get start() { return this.pts[0].s }
  private index(s: number) {
    let lo = 0, hi = this.pts.length - 1
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.pts[mid].s <= s) lo = mid; else hi = mid - 1 }
    return lo
  }
  at(s: number): Point {
    const i = this.index(s), p = this.pts[i], q = this.pts[i + 1] ?? p, t = clamp((s - p.s) / (q.s - p.s || 1), 0, 1)
    return { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t }
  }
  /** Which way it was going there. */
  yaw(s: number) { const a = this.at(s - 1.4), b = this.at(s + 1.4); return Math.atan2(b.x - a.x, b.z - a.z) }
  /** Adds where the truck is. Backing up along its own trail winds it in again. */
  record(x: number, z: number, reversing: boolean) {
    if (reversing) {
      let best = -1, near = 2.5
      for (let i = this.pts.length - 1; i >= 0 && this.head - this.pts[i].s < 30; i--) { const d = Math.hypot(this.pts[i].x - x, this.pts[i].z - z); if (d < near) { near = d; best = i } }
      if (best >= 0 && best < this.pts.length - 1) { this.pts.length = best + 1; this.marks = this.marks.filter(m => m.s <= this.head) }
    }
    const last = this.pts[this.pts.length - 1], d = Math.hypot(x - last.x, z - last.z)
    if (d >= 0.5) this.pts.push({ x, z, s: last.s + d })
  }
  /** How far along the trail is the spot nearest to p, looking back no further than `back`. */
  nearest(p: Point, back = 60) {
    let best = this.head, near = Infinity
    for (let i = this.pts.length - 1; i >= 0 && this.head - this.pts[i].s <= back; i--) { const d = Math.hypot(this.pts[i].x - p.x, this.pts[i].z - p.z); if (d < near - 0.4) { near = d; best = this.pts[i].s } }
    return best
  }
  prune(before: number) {
    const i = this.index(before)
    if (i > 100) { this.pts.splice(0, i); this.marks = this.marks.filter(m => m.s >= before) }
  }
}

/** waiting: to be collected. pulling: letting those in front go by. parking: into a space at the church. */
export type GuestState = 'waiting' | 'pulling' | 'following' | 'lost' | 'parking' | 'parked'
export class Guest {
  x: number; z: number; yaw: number; v = 0
  state: GuestState = 'waiting'
  s = 0
  /** Where it is from the trail, easing back to nothing as it pulls out of a space. */
  ox = 0; oz = 0
  /** How far it has tucked in to the left (0 to 1). */
  over = 0
  /** Marks up to here have been driven over. */
  passed = 0
  readonly spoiled = new Set<number>()
  blocked = 0
  /** Seconds left of squeezing past traffic, having waited long enough. */
  squeeze = 0
  /** A little jump, over a kerb or a flowerbed (seconds). */
  hop = 0
  dented = 0
  spot?: Point
  readonly wall: Wall = { x0: 0, z0: 0, x1: 0, z1: 0, r: WIDTH / 2 }
  readonly id: number
  readonly colour: number
  readonly from: string
  constructor(id: number, x: number, z: number, yaw: number, from: string) { this.id = id; this.x = x; this.z = z; this.yaw = yaw; this.from = from; this.colour = COLOURS[id % COLOURS.length]; this.place() }
  get tins() { return this.id % 3 === 0 }
  place() {
    const fx = Math.sin(this.yaw) * (LENGTH - WIDTH) / 2, fz = Math.cos(this.yaw) * (LENGTH - WIDTH) / 2
    Object.assign(this.wall, { x0: this.x - fx, z0: this.z - fz, x1: this.x + fx, z1: this.z + fz })
  }
}

export interface ConvoyEvent { type: 'lost' | 'found' | 'bumper' | 'spoil' | 'parked'; guest: Guest; patch?: number }
export interface Truck { x: number; z: number; yaw: number; speed: number; signed: number }

const toSegment = (p: Point, w: Wall) => {
  const dx = w.x1 - w.x0, dz = w.z1 - w.z0, t = clamp(((p.x - w.x0) * dx + (p.z - w.z0) * dz) / (dx * dx + dz * dz || 1), 0, 1)
  return Math.hypot(p.x - w.x0 - dx * t, p.z - w.z0 - dz * t)
}

export class Convoy {
  /** Everybody, wherever they are. */
  readonly guests: Guest[] = []
  /** Behind the truck, in order. */
  chain: Guest[] = []
  readonly trail: Trail
  events: ConvoyEvent[] = []
  /** Patches the truck is on now, so each is only marked as it is driven on to. */
  private under = new Set<number>()
  /** Patches the truck has already spoiled: they only cost once. */
  readonly truckSpoiled = new Set<number>()

  constructor(x: number, z: number, yaw: number) { this.trail = new Trail(x, z, yaw) }
  get lost() { return this.guests.filter(g => g.state === 'lost') }

  add(x: number, z: number, yaw: number, from: string) { const g = new Guest(this.guests.length, x, z, yaw, from); this.guests.push(g); return g }
  /** The truck has pulled up for them: out they come, one after another. */
  collect(list: Guest[]) {
    for (const g of list) {
      const last = this.chain.at(-1), s = Math.max(this.trail.start, last ? last.s - GAP : this.trail.head - LEAD), p = this.trail.at(s)
      g.state = 'following'; g.s = g.passed = s; g.ox = g.x - p.x; g.oz = g.z - p.z; g.v = 0
      this.chain.push(g)
    }
  }
  /** How much further back than it should be: 0 or less is fine. */
  excess(g: Guest) {
    const i = this.chain.indexOf(g)
    return i < 0 ? 0 : (i ? this.chain[i - 1].s : this.trail.head) - g.s - (i ? GAP : LEAD)
  }
  status(g: Guest): 'waiting' | 'ok' | 'behind' | 'lost' | 'parked' {
    return g.state === 'lost' || g.state === 'waiting' ? g.state : g.state === 'parked' || g.state === 'parking' ? 'parked' : g.state === 'following' && this.excess(g) > BEHIND ? 'behind' : 'ok'
  }

  /** The middle of each side of the truck (its back wheels run inside a bend, which is nobody's fault): marks what they go on to. Returns the patches spoiled for the first time. */
  private wheels(t: Truck) {
    const fx = Math.sin(t.yaw), fz = Math.cos(t.yaw), now = new Set<number>(), fresh: number[] = []
    for (const side of [-1.05, 1.05]) for (const p of patchesAt(t.x + fz * side, t.z - fx * side)) now.add(p.id)
    for (const id of now) {
      if (!this.under.has(id)) this.trail.marks.push({ s: this.trail.head, patch: id })
      if (!this.truckSpoiled.has(id)) { this.truckSpoiled.add(id); fresh.push(id) }
    }
    this.under = now
    return fresh
  }

  /**
   * One step. `movers` is the traffic, `walls` what never moves near a spot, `time` the clock of the lights.
   * `church`: parking spaces, when the truck has pulled up at one with everything collected. Returns the truck's fresh patches.
   */
  step(dt: number, truck: Truck, movers: Wall[], walls: (x: number, z: number) => Wall[], time: number, church?: Point[]) {
    const { trail } = this
    trail.record(truck.x, truck.z, truck.signed < -0.3)
    const fresh = this.wheels(truck)
    if (church) this.park(church)
    for (const g of this.lost) if (Math.hypot(g.x - truck.x, g.z - truck.z) < FETCH) {
      g.state = 'pulling'; g.s = g.passed = trail.nearest(g, 40); this.chain.push(g); this.events.push({ type: 'found', guest: g })
    }
    for (let i = 0; i < this.chain.length; i++) {
      const g = this.chain[i], ahead = i ? this.chain[i - 1] : undefined, need = i ? GAP : LEAD
      g.s = clamp(g.s, trail.start, trail.head)
      const front = ahead ? ahead.s : trail.head, excess = front - g.s - need
      if (g.state === 'pulling') { // its turn to go, once there is room behind the one in front
        if (excess < 0) continue
        const p = trail.at(g.s)
        g.state = 'following'; g.ox = g.x - p.x; g.oz = g.z - p.z
        g.over = 0
      }
      this.follow(g, dt, front, ahead ? ahead.v : Math.max(0, truck.signed), excess, movers, time, truck)
      const there = ahead ?? truck
      if (front - g.s > SIGHT && Math.hypot(g.x - there.x, g.z - there.z) > 22) {
        g.state = 'lost'; g.v = 0; this.chain.splice(i--, 1); this.events.push({ type: 'lost', guest: g })
      }
    }
    for (const g of this.guests) {
      g.hop = Math.max(0, g.hop - dt); g.dented -= dt
      if (g.state === 'lost') g.over = Math.min(1, g.over + dt * 0.8)
      if (g.state === 'parking') this.into(g, dt)
      if (g.state !== 'waiting') this.shove(g, truck, walls)
      g.place()
    }
    const back = this.chain.reduce((a, g) => Math.min(a, g.s), trail.head - 60)
    trail.prune(back - 10)
    return fresh
  }

  private follow(g: Guest, dt: number, front: number, frontSpeed: number, excess: number, movers: Wall[], time: number, truck: Truck) {
    const { trail } = this, here = trail.yaw(g.s), bend = Math.abs(angle(trail.yaw(g.s + 5) - here))
    const top = bend > 0.6 ? 6 : excess > BEHIND * 0.7 ? HURRY : CRUISE
    let want = clamp(frontSpeed + excess * 1.1, -4.5, top)
    // Anything in the way along the trail: traffic, or a light that is red.
    g.squeeze -= dt
    let held = false
    if (want > 0) {
      const p0 = trail.at(g.s), [c0, r0] = tileAt(p0.x, p0.z), reach = Math.min(front - g.s, 4 + g.v * g.v / 10)
      for (let d = 1; d <= reach; d += 1) {
        const p = trail.at(g.s + d), at = { x: p.x + g.ox, z: p.z + g.oz }
        const car = g.squeeze <= 0 && movers.some(w => toSegment(at, w) < WIDTH / 2 + w.r + 0.25)
        const [c, r] = tileAt(p.x, p.z), lights = (c !== c0 || r !== r0) && d > 2 && !green(c, r, Math.abs(c - c0) ? 0 : 1, time)
        if (car || lights) { want = Math.min(want, Math.sqrt(12 * Math.max(0, d - 3))); held = car; break }
      }
    }
    // It has waited for the traffic long enough.
    g.blocked = held && Math.abs(g.v) < 0.4 ? g.blocked + dt : 0
    if (g.blocked > 4) { g.squeeze = 3; g.blocked = 0 }
    // Meeting the truck coming the other way: tuck in to the left and go gently.
    const fx = Math.sin(g.yaw), fz = Math.cos(g.yaw), dx = truck.x - g.x, dz = truck.z - g.z
    const meeting = dx * dx + dz * dz < 196 && Math.sin(truck.yaw) * fx + Math.cos(truck.yaw) * fz < -0.4 && dx * fx + dz * fz > -3
    g.over = clamp(g.over + (meeting ? 2 : -1) * dt, 0, 1)
    if (meeting) want = Math.min(want, 3.5)
    g.v += clamp(want - g.v, -14 * dt, 5 * dt)
    let s = g.s + g.v * dt
    s = Math.min(s, front - 4.6 > g.s ? front - 4.6 : g.s)
    g.s = clamp(s, trail.start, trail.head)
    const ease = Math.exp(-1.5 * dt)
    g.ox *= ease; g.oz *= ease
    const p = trail.at(g.s), yaw = trail.yaw(g.s), nx = p.x + g.ox + Math.cos(yaw) * g.over * PULL, nz = p.z + g.oz - Math.sin(yaw) * g.over * PULL
    const moved = Math.hypot(nx - g.x, nz - g.z), drawn = Math.hypot(g.ox, g.oz) > 1.5 && moved > 0.01 ? Math.atan2(nx - g.x, nz - g.z) : yaw
    g.yaw += clamp(angle(drawn - g.yaw), -5 * dt, 5 * dt)
    g.x = nx; g.z = nz
    // What the truck went over, so does this one.
    if (g.s > g.passed) {
      for (const m of trail.marks) if (m.s > g.passed && m.s <= g.s && !g.spoiled.has(m.patch)) { g.spoiled.add(m.patch); g.hop = 0.35; this.events.push({ type: 'spoil', guest: g, patch: m.patch }) }
      g.passed = g.s
    }
  }
  /** At the church: anybody with a clear run takes the next space. */
  private park(spaces: Point[]) {
    const taken = new Set(this.guests.flatMap(g => g.spot ? [g.spot] : []))
    for (const g of [...this.chain]) {
      const spot = spaces.find(p => !taken.has(p))
      if (!spot || Math.hypot(g.x - spot.x, g.z - spot.z) > 30 || room(g, spot) < 0.7) continue
      taken.add(spot); g.spot = spot; g.state = 'parking'; g.over = 0
      this.chain.splice(this.chain.indexOf(g), 1)
    }
  }
  private into(g: Guest, dt: number) {
    const p = g.spot!, dx = p.x - g.x, dz = p.z - g.z, d = Math.hypot(dx, dz)
    if (d < 0.25) {
      g.v = 0; g.yaw += clamp(angle(Math.PI - g.yaw), -4 * dt, 4 * dt)
      if (Math.abs(angle(Math.PI - g.yaw)) < 0.05) { g.state = 'parked'; this.events.push({ type: 'parked', guest: g }) }
      return
    }
    g.v = Math.min(7, 1 + d * 1.2); g.yaw += clamp(angle(Math.atan2(dx, dz) - g.yaw), -7 * dt, 7 * dt)
    const step = Math.min(d, g.v * dt)
    g.x += dx / d * step; g.z += dz / d * step
  }
  /** The truck never gives way: the car does, without going through a wall. */
  private shove(g: Guest, t: Truck, walls: (x: number, z: number) => Wall[]) {
    const dx = g.x - t.x, dz = g.z - t.z
    if (dx * dx + dz * dz > 64) return
    const fx = Math.sin(t.yaw) * 2.5, fz = Math.cos(t.yaw) * 2.5
    g.place()
    const w = g.wall, [a, b] = closestOnSegments(t.x - fx, t.z - fz, t.x + fx, t.z + fz, w.x0, w.z0, w.x1, w.z1)
    let nx = b[0] - a[0], nz = b[1] - a[1]
    const d = Math.hypot(nx, nz), depth = 1.5 + w.r - d
    if (depth <= 0) return
    if (d > 0.01) { nx /= d; nz /= d } else { nx = Math.cos(t.yaw); nz = -Math.sin(t.yaw) }
    let x = g.x + nx * depth, z = g.z + nz * depth
    for (const wall of walls(x, z)) {
      const [p, q] = closestOnSegments(x, z, x, z, wall.x0, wall.z0, wall.x1, wall.z1), gap = Math.hypot(p[0] - q[0], p[1] - q[1]), into = w.r + wall.r - gap
      if (into > 0 && gap > 0.01) { x += (p[0] - q[0]) / gap * into; z += (p[1] - q[1]) / gap * into }
    }
    const mx = x - g.x, mz = z - g.z
    g.x = x; g.z = z
    if (g.state === 'following') { g.ox += mx; g.oz += mz }
    // Only a car that is run into pays: not one that is backing off as fast as the truck comes.
    const closing = t.signed * (Math.sin(t.yaw) * nx + Math.cos(t.yaw) * nz) - g.v * (Math.sin(g.yaw) * nx + Math.cos(g.yaw) * nz)
    if (closing > 3 && g.dented <= 0 && g.state !== 'parking') { g.dented = 5; this.events.push({ type: 'bumper', guest: g }) }
  }
}
