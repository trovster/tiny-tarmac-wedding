import { bayOf, CHURCHES, parkingOf, PLOTS, ringOf, spotOn } from '../world/Parish'
import type { ChurchId, Site } from '../world/Parish'
import { angle, apart } from '../world/Ground'
import { Traffic } from '../world/Traffic'
import { exits, headingOf, PATCHES, tileAt, World } from '../world/World'
import type { Point, Thing } from '../world/World'
import { Bride, Cake } from './Cargo'
import { Convoy } from './Convoy'
import type { Guest } from './Convoy'
import { Vehicle } from './Vehicle'
import type { DriveInput } from './Vehicle'

export type Pickup = { kind: 'cake' | 'bride'; at: Site } | { kind: 'guests'; at: Site; n: number }
/** One wedding: what has to be collected, and the church it all goes to. */
export interface Stage { church: ChurchId; pickups: Pickup[] }
export type ShiftId = 'cake' | 'bride' | 'convoy' | 'day' | 'christmas'
export interface ShiftDef { id: ShiftId; name: string; stages: Stage[]; traffic: number; par: number }

const cake: Pickup = { kind: 'cake', at: 'bakery' }
const bride = (at: Site): Pickup => ({ kind: 'bride', at })
const guests = (at: Site, n: number): Pickup => ({ kind: 'guests', at, n })

/** par: the bot's time (s), with a little to spare, and checked by the tests. It is also when the vicar expects you. */
export const SHIFTS: ShiftDef[] = [
  { id: 'cake', name: 'Cake Run', traffic: 2, par: 120, stages: [{ church: 'dome', pickups: [cake] }, { church: 'round', pickups: [cake] }] },
  { id: 'bride', name: 'The Bride', traffic: 3, par: 150, stages: [{ church: 'cathedral', pickups: [bride('nan')] }, { church: 'abbey', pickups: [bride('cottage')] }] },
  { id: 'convoy', name: 'Follow Me', traffic: 3, par: 180, stages: [{ church: 'round', pickups: [guests('pub', 3)] }, { church: 'abbey', pickups: [guests('scouts', 2), guests('tearoom', 2)] }] },
  { id: 'day', name: 'Big Day', traffic: 4, par: 240, stages: [{ church: 'abbey', pickups: [cake, guests('pub', 2)] }, { church: 'dome', pickups: [bride('flat'), guests('club', 3)] }] },
  { id: 'christmas', name: 'Christmas', traffic: 4, par: 270, stages: [{ church: 'cathedral', pickups: [cake, bride('nan'), guests('tearoom', 2), guests('pub', 3)] }, { church: 'dome', pickups: [cake] }] },
]

/** How near the middle of the ring the truck stops (m), and how long it takes to load or hand over (s). */
export const RING = 3.8, HOLD = 1
export const BILLS = {
  cone: { cost: 5, why: 'A cone' }, kerb: { cost: 5, why: 'A kerb' }, verge: { cost: 10, why: 'Churned grass' }, bed: { cost: 15, why: 'A flowerbed' },
  gnome: { cost: 25, why: 'A gnome' }, bumper: { cost: 40, why: 'A guest’s bumper' }, lamp: { cost: 250, why: 'A lamppost' },
} as const
export type Bill = keyof typeof BILLS

export interface ShiftEvent {
  type: 'stage' | 'cake' | 'bride' | 'guests' | 'arrived' | 'tier' | 'mood' | 'lost' | 'found' | 'parked' | 'early' | 'missing' | 'bill' | 'bump' | 'honk' | 'fail' | 'done'
  at: Point; power?: number; bill?: Bill; text?: string
}
export interface Job { def: Pickup; bay: Point; done: boolean; guests: Guest[] }
export interface Goal extends Point { kind: 'pickup' | 'church' | 'lost'; name: string; job?: Job; guest?: Guest }
export type Controls = DriveInput

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

/** One shift: the whole game without any drawing. */
export class Shift {
  readonly def: ShiftDef
  readonly world: World
  readonly vehicle = new Vehicle()
  readonly traffic: Traffic
  readonly convoy: Convoy
  events: ShiftEvent[] = []
  time = 0
  running = false
  done = false
  failed = ''
  stage = 0
  jobs: Job[] = []
  /** On the truck now. */
  cake?: Cake
  bride?: Bride
  /** This stage's cake and bride have got to the church. */
  handed = { cake: false, bride: false }
  /** How long the truck has been stopped in a ring, out of HOLD. */
  held = 0
  /** Totals for the results. */
  tiersSent = 0
  tiersArrived = 0
  /** Brides delivered, and the lowest any of them felt. */
  brides = 0
  calmest = 100
  /** Times a guest was lost, and guests seen to their spaces. */
  strayed = 0
  delivered = 0
  readonly hits: Record<Bill, number> = { cone: 0, kerb: 0, verge: 0, bed: 0, gnome: 0, bumper: 0, lamp: 0 }
  /** The way the truck is accelerating, forwards and to its left, smoothed. */
  push = { forward: 0, left: 0 }
  private was = { x: 0, z: 0 }
  private toppled = 0
  private told = 0
  private mood = 'happy'

  constructor(def: ShiftDef) {
    this.def = def
    this.world = new World(def.id === 'christmas')
    const start = { x: 20, z: 100 } // the High Street, facing east
    this.vehicle.reset(start.x, start.z - 1.6, Math.PI / 2)
    this.vehicle.setLoad(0.25)
    this.convoy = new Convoy(start.x, start.z - 1.6, Math.PI / 2)
    this.traffic = new Traffic(def.traffic, start.x, start.z)
    this.begin()
  }
  get index() { return SHIFTS.indexOf(this.def) }
  get church() { return CHURCHES[this.def.stages[Math.min(this.stage, this.def.stages.length - 1)].church] }
  get owed() { return (Object.keys(BILLS) as Bill[]).reduce((sum, b) => sum + this.hits[b] * BILLS[b].cost, 0) }
  /** Nothing broken, every tier, nobody lost and no bride in a state: the third star. */
  get unspoilt() { return !this.owed && !this.strayed && this.tiersArrived === this.tiersSent && this.calmest >= 50 }
  /** The jobs of this stage still to be picked up. */
  get waiting() { return this.jobs.filter(j => !j.done) }
  get party() { return this.jobs.flatMap(j => j.guests) }
  /** Where to go next. Undefined only when the shift is over. */
  get goal(): Goal | undefined {
    if (this.done) return
    const p = this.vehicle.position, nearest = <T extends Point>(list: T[]) => list.reduce<T | undefined>((a, b) => !a || far(b, p) < far(a, p) ? b : a, undefined)
    const lost = nearest(this.convoy.lost)
    if (lost) return { x: lost.x, z: lost.z, kind: 'lost', name: 'Lost guest', guest: lost }
    const job = this.waiting[0]
    if (job) return { ...job.bay, kind: 'pickup', name: PLOTS[job.def.at].name, job }
    return { ...ringOf(this.church), kind: 'church', name: this.church.name }
  }
  private emit(type: ShiftEvent['type'], more: Partial<ShiftEvent> = {}) { this.events.push({ type, at: { x: this.vehicle.position.x, z: this.vehicle.position.z }, ...more }) }

  /** Sets out the next wedding: its pickups, with the guests' cars waiting in their yards. */
  private begin() {
    this.handed = { cake: false, bride: false }
    this.jobs = this.def.stages[this.stage].pickups.map(def => {
      const plot = PLOTS[def.at]
      const cars = def.kind !== 'guests' ? [] : Array.from({ length: def.n }, (_, i) => {
        const p = spotOn(plot, 1.6, (i - (def.n - 1) / 2) * 2.9)
        return this.convoy.add(p.x, p.z, headingOf(plot.face), plot.name)
      })
      return { def, bay: bayOf(plot), done: false, guests: cars }
    })
  }

  step(dt: number, input: Controls) {
    const v = this.vehicle, { world, traffic, convoy } = this
    if (this.done) input = { steer: 0, throttle: 0, brake: 0, handbrake: 1 }
    else if (input.throttle || input.brake) this.running = true
    if (this.running && !this.done) this.time += dt
    world.movers = traffic.movers.map(m => m.wall)
    v.step(dt, input, world)
    traffic.step(dt, v, convoy.guests.filter(g => g.state === 'following' || g.state === 'parking').map(g => g.wall))
    for (const m of traffic.honks) this.emit('honk', { at: { x: m.x, z: m.z } })
    this.toppled = v.up.y < 0.4 ? this.toppled + dt : 0
    if (this.toppled > 1.5 || !Number.isFinite(v.position.x)) this.recover()

    // Guests: they go where the truck went, and into spaces once it has pulled up at the church.
    const ring = ringOf(this.church), atChurch = far(v.position, ring) < 13 && v.speed < 1.5 && !this.waiting.length
    const truck = { x: v.position.x, z: v.position.z, yaw: v.yaw, speed: v.speed, signed: v.signedSpeed }
    const near = (x: number, z: number) => world.walls.filter(w => x > Math.min(w.x0, w.x1) - 3 && x < Math.max(w.x0, w.x1) + 3 && z > Math.min(w.z0, w.z1) - 3 && z < Math.max(w.z0, w.z1) + 3)
    for (const id of convoy.step(dt, truck, world.movers, near, traffic.time, atChurch && !this.done ? parkingOf(this.church) : undefined)) this.charge(PATCHES[id].kind, PATCHES[id])
    for (const e of convoy.events.splice(0)) {
      const at = { x: e.guest.x, z: e.guest.z }
      if (e.type === 'spoil') this.charge(PATCHES[e.patch!].kind, at)
      else if (e.type === 'bumper') this.charge('bumper', at)
      else if (e.type === 'lost') { this.strayed++; this.emit('lost', { at }) }
      else if (e.type === 'parked') { this.delivered++; this.emit('parked', { at }) }
      else this.emit(e.type, { at })
    }
    if (this.done) return

    const { wall, bump, post } = v.events, felled = v.events.felled as Thing[]
    for (const p of felled) { this.hits[p.kind]++; this.emit('bill', { bill: p.kind, at: { x: p.x, z: p.z } }) }
    const bang = wall > 1 ? wall : !felled.length && post > 1 ? post : 0
    if (bang) {
      this.emit('bump', { power: bang }); this.cake?.knock(bang); this.bride?.jolt(bang * 5)
      if (wall > 1) for (const m of traffic.movers) if (far(m, v.position) < 8) m.leanSpeed += wall * 0.12
    } else if (bump > 0.8) this.emit('bump', { power: bump * 0.5 })

    this.ride(dt)
    this.serve(dt)
    this.advance()
  }

  private charge(bill: Bill, at: Point) { if (this.done) return; this.hits[bill]++; this.emit('bill', { bill, at: { x: at.x, z: at.z } }) }

  /** What the cake and the bride feel. */
  private ride(dt: number) {
    const v = this.vehicle, ax = (v.velocity.x - this.was.x) / dt, az = (v.velocity.z - this.was.z) / dt, s = Math.sin(v.yaw), c = Math.cos(v.yaw)
    this.was = { x: v.velocity.x, z: v.velocity.z }
    const k = 1 - Math.exp(-dt / 0.12), limit = (a: number) => Math.max(-14, Math.min(14, a)), p = this.push
    p.forward += (limit(ax * s + az * c) - p.forward) * k; p.left += (limit(ax * c - az * s) - p.left) * k
    if (this.cake?.step(dt, p.forward, p.left)) {
      this.emit('tier', { power: this.cake.tiers })
      if (!this.cake.tiers) this.fail('That was the whole cake. All three floors of it.')
    }
    if (!this.bride) return
    const rough = v.speed > 1 && v.wheels.some(w => w.surface.drag > 2), mood = this.bride.step(dt, p.forward, p.left, rough)
    if (mood !== this.mood) {
      const worse = ['happy', 'fine', 'upset', 'crying'].indexOf(mood) > ['happy', 'fine', 'upset', 'crying'].indexOf(this.mood)
      this.mood = mood
      if (worse) this.emit('mood', { text: mood })
    }
    this.calmest = Math.min(this.calmest, this.bride.lowest)
    if (this.bride.calm <= 0) this.fail('She has got out, veil and all, and is waiting for the bus.')
  }

  /** Whatever happens where the truck has pulled up. */
  private serve(dt: number) {
    const v = this.vehicle, stopped = (p: Point) => far(v.position, p) < RING && v.speed < 0.8
    const job = this.waiting.find(j => stopped(j.bay)), church = stopped(ringOf(this.church))
    const due = !!this.cake && !this.handed.cake || !!this.bride && !this.handed.bride
    this.told -= dt
    if (church && this.waiting.length && (due || this.party.some(g => g.state !== 'waiting')) && this.told < 0) { this.told = 8; this.emit('early', { text: this.waiting[0].def.kind }) }
    if (job || church && !this.waiting.length && due) this.held += dt
    else this.held = 0
    if (this.held >= HOLD) {
      this.held = 0
      if (job) this.take(job)
      else {
        if (this.cake) { this.tiersArrived += this.cake.tiers; this.handed.cake = true; this.emit('arrived', { text: 'cake', power: this.cake.tiers }); this.cake = undefined }
        if (this.bride) { this.calmest = Math.min(this.calmest, this.bride.lowest); this.brides++; this.handed.bride = true; this.emit('arrived', { text: 'bride', power: this.bride.calm }); this.bride = undefined; this.mood = 'happy' }
        v.setLoad(0.25)
      }
    }
    if (church && !this.waiting.length && this.convoy.lost.length && this.told < 0) { this.told = 8; this.emit('missing', { power: this.convoy.lost.length }) }
  }
  private take(job: Job) {
    job.done = true
    if (job.def.kind === 'cake') { this.cake = new Cake(); this.tiersSent += 3; this.vehicle.setLoad(0.5) }
    else if (job.def.kind === 'bride') this.bride = new Bride()
    else this.convoy.collect(job.guests)
    this.emit(job.def.kind)
  }
  private advance() {
    if (this.done || this.waiting.length || this.cake || this.bride || this.party.some(g => g.state !== 'parked')) return
    if (++this.stage < this.def.stages.length) { this.begin(); this.emit('stage') }
    else { this.stage--; this.done = true; this.emit('done') }
  }
  private fail(why: string) { if (this.done) return; this.done = true; this.failed = why; this.emit('fail') }
  /** Puts the truck back in the middle of the nearest clear spot, facing a way it can go. */
  recover(yaw = this.vehicle.yaw || 0) {
    const v = this.vehicle, ok = Number.isFinite(v.position.x)
    const p = this.world.clearNear(ok ? v.position.x : 20, ok ? v.position.z : 100, 0, q => this.traffic.movers.every(m => apart(q.x, q.z, q.x, q.z, m.wall) > 4.2))
    const turn = (a: number) => Math.abs(angle(a - yaw)), ways = exits(tileAt(p.x, p.z)).map(headingOf)
    v.reset(p.x, p.z, ways.reduce((a, b) => turn(b) < turn(a) ? b : a, ways[0] ?? 0))
    this.was = { x: 0, z: 0 }; this.push = { forward: 0, left: 0 }; this.toppled = 0
  }
}
