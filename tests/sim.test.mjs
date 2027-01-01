import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [P, W, S, { Bot }, V, C, Cargo, Store, { Traffic }, { vacant }] } = await modules(['world/Parish', 'world/World', 'game/Shift', 'game/Bot', 'game/Vehicle', 'game/Convoy', 'game/Cargo', 'game/Storage', 'world/Traffic', 'game/Camera'])
after(() => server.close())
const DT = 1 / 120, idle = { steer: 0, throttle: 0, brake: 0, handbrake: 0 }, hold = { ...idle, handbrake: 1 }
/** One wedding of these pickups, with nobody else about. */
const shift = (pickups, church = 'abbey', traffic = 0) => new S.Shift({ id: 'day', name: '', stages: [{ church, pickups }], traffic, par: 999 })
const party = (n = 3) => shift([{ kind: 'guests', at: 'pub', n }])
const wait = (s, seconds, input = hold) => { s.running = true; for (let t = 0; t < seconds; t += DT) s.step(DT, input) }
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const where = s => ({ x: s.vehicle.position.x, z: s.vehicle.position.z })

/** How deep the worst guest is into anything solid (m). */
function inside(s) {
  let worst = 0
  for (const g of s.convoy.guests) for (const w of s.world.walls) {
    const a = g.wall, d = Math.min(...[[a.x0, a.z0], [(a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2], [a.x1, a.z1]].map(([x, z]) => {
      const dx = w.x1 - w.x0, dz = w.z1 - w.z0, t = Math.max(0, Math.min(1, ((x - w.x0) * dx + (z - w.z0) * dz) / (dx * dx + dz * dz || 1)))
      return Math.hypot(x - w.x0 - dx * t, z - w.z0 - dz * t)
    }))
    worst = Math.max(worst, a.r + w.r - d)
  }
  return worst
}
/** Lets the bot drive until `until`, keeping an eye on the guests and the walls. */
function drive(s, bot, until, limit = 240) {
  let deep = 0
  for (let t = 0; t < limit && !until(s) && !s.done; t += DT) { s.step(DT, bot.input(DT)); deep = Math.max(deep, inside(s)) }
  return deep
}
/** The same for a hand on the controls. */
const steer = (s, seconds, input) => { let deep = 0; s.running = true; for (let t = 0; t < seconds; t += DT) { s.step(DT, input); deep = Math.max(deep, inside(s)) } return deep }
const together = s => s.convoy.chain.length === 3 && s.convoy.chain.every(g => g.state === 'following' && s.convoy.excess(g) < 4)
/** Collected from the pub and rolling along with three behind. */
function underWay() {
  const s = party(), bot = new Bot(s)
  drive(s, bot, s => together(s) && s.vehicle.speed > 6)
  assert(together(s)); s.events.length = 0
  return { s, bot }
}
/** Whatever has happened, everyone gets to church. */
function finishes(s, limit = 400) {
  const deep = drive(s, new Bot(s), s => s.done, limit)
  assert(s.done && !s.failed, `stuck: ${s.goal?.kind}, ${s.convoy.guests.map(g => g.state)}`)
  assert.equal(s.delivered, s.convoy.guests.length)
  assert(deep < 0.5, `a guest ${deep.toFixed(2)} m into a wall`)
}

test('map: every stop can be driven to, every house and church is used, and there are five churches of their own', () => {
  assert(P.MAP.every(r => r.length === P.COLS) && P.MAP.length === P.ROWS)
  for (const p of W.BAYS) {
    const to = W.tileAt(p.x, p.z)
    assert(W.open(...to), `${p.x},${p.z} isn't on a road`)
    assert(W.route([2, 10], to, 0), `no way to ${p.x},${p.z}`)
  }
  const stages = S.SHIFTS.flatMap(s => s.stages)
  assert.deepEqual([...new Set(stages.flatMap(s => s.pickups.map(p => p.at)))].sort(), Object.keys(P.PLOTS).sort())
  assert.deepEqual([...new Set(stages.map(s => s.church))].sort(), Object.keys(P.CHURCHES).sort())
  assert.equal(new Set(Object.values(P.CHURCHES).map(c => c.name)).size, 5)
})
test('map: every church has room for all its guests to park, clear of the walls', () => {
  const world = new W.World()
  for (const c of Object.values(P.CHURCHES)) {
    const spaces = P.parkingOf(c)
    for (const p of spaces) assert(world.walls.every(w => Math.hypot(Math.max(w.x0 - p.x, 0, p.x - w.x1), Math.max(Math.min(w.z0, w.z1) - p.z, 0, p.z - Math.max(w.z0, w.z1))) > 1), `${c.name}: ${p.x},${p.z}`)
  }
  assert(Math.max(...S.SHIFTS.flatMap(s => s.stages.map(g => g.pickups.reduce((n, p) => n + (p.n ?? 0), 0)))) <= 6)
})
test('shifts: five, short names, one new job at a time, then all three, Christmas last', () => {
  assert.equal(S.SHIFTS.length, 5)
  assert(S.SHIFTS.every(s => s.name.length <= 13))
  const kinds = S.SHIFTS.map(s => [...new Set(s.stages.flatMap(g => g.pickups.map(p => p.kind)))].sort().join())
  assert.deepEqual(kinds, ['cake', 'bride', 'guests', 'bride,cake,guests', 'bride,cake,guests'])
  assert.equal(S.SHIFTS.at(-1).id, 'christmas')
})
test('nothing stands in a traffic lane', () => {
  for (const t of W.tiles) for (const d of W.exits(t)) {
    if (P.at(...t) !== '.' || !W.exits(t).includes((d + 2) % 4)) continue
    const [dx, dz] = P.DIRS[d], world = new W.World()
    for (let u = -4; u <= 5; u++) { const p = { x: t[0] * 10 + dx * u + dz * 1.6, z: t[1] * 10 + dz * u - dx * 1.6 }; assert(W.room(p, p) >= 1.5, `${p.x},${p.z}`); assert(world.things.every(o => far(o, p) > 1.6)) }
  }
})

test('cake: gentle driving keeps three tiers, throwing it about loses them one at a time', () => {
  const gentle = new Cargo.Cake()
  for (let t = 0; t < 10; t += DT) assert(!gentle.step(DT, 1.5, 2))
  assert.equal(gentle.tiers, 3)
  const wild = new Cargo.Cake()
  let lost = 0
  for (let t = 0; t < 2; t += DT) if (wild.step(DT, 0, Math.sin(t * 5) > 0 ? 12 : -12)) lost++
  assert.equal(lost, 1); assert.equal(wild.tiers, 2)
})
test('cake: it is counted when it gets to church, and none at all is the end', () => {
  const s = shift([{ kind: 'cake', at: 'bakery' }])
  drive(s, new Bot(s), s => s.done)
  assert(s.done && !s.failed && s.tiersSent === 3 && s.tiersArrived === 3)
  const spilt = shift([{ kind: 'cake', at: 'bakery' }])
  drive(spilt, new Bot(spilt), s => s.cake)
  for (let i = 0; i < 3; i++) { spilt.cake.safe = 0; spilt.cake.u = 1; wait(spilt, DT * 2) }
  assert(spilt.done && spilt.failed)
})
test('bride: hard driving upsets her, calm driving brings her round, and a bang does neither any good', () => {
  const b = new Cargo.Bride()
  for (let t = 0; t < 3.5; t += DT) b.step(DT, 0, 10, false)
  assert(b.calm < 30 && ['upset', 'crying'].includes(Cargo.feeling(b.calm)))
  const low = b.calm
  for (let t = 0; t < 10; t += DT) b.step(DT, 0, 0, false)
  assert(b.calm > low && b.lowest <= low)
  b.jolt(100); assert.equal(b.calm, 0)
})
test('church: not without everything that has been collected for, and not without the guests', () => {
  const s = shift([{ kind: 'cake', at: 'bakery' }, { kind: 'guests', at: 'pub', n: 2 }])
  const bot = new Bot(s)
  drive(s, bot, s => s.cake)
  s.vehicle.reset(P.ringOf(s.church).x, P.ringOf(s.church).z, Math.PI / 2); wait(s, 3)
  assert(s.cake && s.events.some(e => e.type === 'early'))
})

test('guests: they drive where the truck really went', () => {
  const s = party(), bot = new Bot(s), road = []
  drive(s, bot, s => together(s))
  let off = 0
  for (let t = 0; t < 14; t += DT) {
    s.step(DT, bot.input(DT)); road.push(where(s))
    const last = s.convoy.chain.at(-1)
    if (t > 8) off = Math.max(off, Math.min(...road.filter((_, i) => i % 6 === 0).map(p => far(p, last))))
  }
  assert(off < 1.2, `${off.toFixed(2)} m from the truck’s route`)
})
test('guests: what the truck cuts across, every one of them cuts across, and each goes on the bill', () => {
  const s = party(), bot = new Bot(s)
  drive(s, bot, s => together(s))
  const was = s.hits.bed, bed = W.PATCHES.find(p => p.kind === 'bed' && p.x === 103 && p.z === 33)
  // Across St Agatha's green and back to the road, by hand: the trail is what counts.
  s.vehicle.reset(bed.x - 14, bed.z - 1.05, Math.PI / 2); s.convoy.trail = new C.Trail(bed.x - 14, bed.z - 1.05, Math.PI / 2)
  s.convoy.chain.forEach((g, i) => { g.s = g.passed = 20 - 8.5 - i * 6.5; const p = s.convoy.trail.at(g.s); Object.assign(g, { x: p.x, z: p.z, ox: 0, oz: 0, yaw: Math.PI / 2 }) })
  steer(s, 5.5, { ...idle, throttle: 0.5 })
  steer(s, 6, hold)
  assert(s.convoy.truckSpoiled.has(bed.id))
  const followed = s.convoy.guests.filter(g => g.spoiled.has(bed.id)).length
  assert.equal(followed, 3)
  assert(s.hits.bed - was >= 4, 'one for the truck and one for each car')
})
test('guests: one left behind stops, is where you must go next, and joins on again at the back', () => {
  const { s } = underWay()
  const first = s.convoy.chain[1]
  s.convoy.chain.splice(1, 1); first.state = 'lost'
  wait(s, 0.5)
  assert.equal(s.goal.kind, 'lost'); assert(far(s.goal, first) < 1); assert.equal(s.convoy.status(first), 'lost')
  drive(s, new Bot(s), s => first.state !== 'lost')
  assert.notEqual(first.state, 'lost'); assert.equal(s.convoy.chain.at(-1), first)
  finishes(s)
})
/** A straight road heading east, one guest, and something parked in its way behind the truck. */
function blocked() {
  const c = new C.Convoy(0, 0, Math.PI / 2), g = c.add(-8.5, 0, Math.PI / 2, 'x')
  c.collect([g])
  const block = { x0: -3, z0: -0.1, x1: -3, z1: 0.1, r: 1.2 }, truck = { x: 0, z: 0, yaw: Math.PI / 2, speed: 0, signed: 0 }
  const run = (seconds, speed, walls = [block]) => { for (let t = 0; t < seconds; t += DT) { truck.x += speed * DT; truck.speed = Math.abs(speed); truck.signed = speed; c.step(DT, truck, walls, () => [], 0) } }
  return { c, g, truck, run }
}
test('guests: driving off and leaving one loses it, and going back finds it', () => {
  const { c, g, truck, run } = blocked()
  run(4, 16)
  assert.equal(g.state, 'lost'); assert(g.x < -3); assert(c.events.some(e => e.type === 'lost'))
  truck.yaw = -Math.PI / 2; truck.z = 3.2
  for (let t = 0; t < 8 && g.state === 'lost'; t += DT) { truck.x -= 9 * DT; c.step(DT, { ...truck, speed: 9, signed: 9 }, [], () => [], 0) }
  assert.equal(g.state === 'lost', false); assert.equal(c.chain.at(-1), g)
})
test('awkward: traffic standing across the route holds them only for so long', () => {
  const { g, run } = blocked()
  run(2.5, 8)
  assert(g.x < -3, 'held behind it')
  run(9, 0)
  assert(g.x > 0, `only got to ${g.x.toFixed(1)}`)
})
test('awkward: reversing down the road winds the trail in, and they back up out of the way', () => {
  const { s } = underWay(), yaw = s.vehicle.yaw
  steer(s, 2.5, { ...idle, brake: 0.6 })
  const head = s.convoy.trail.head
  const deep = steer(s, 5, { ...idle, brake: 0.6 })
  assert(s.vehicle.signedSpeed < -2 && s.convoy.trail.head < head, 'reversing')
  assert(deep < 0.5 && Math.abs(Math.sin(s.vehicle.yaw - yaw)) < 0.5)
  assert.equal(s.hits.bumper, 0, 'backing off is not run into')
  finishes(s)
})
test('awkward: turning round in the road, and meeting your own convoy coming the other way', () => {
  const { s } = underWay()
  steer(s, 2, { ...idle, brake: 0.5 })
  s.vehicle.reset(s.vehicle.position.x, s.vehicle.position.z, s.vehicle.yaw + Math.PI)
  const from = where(s)
  const deep = steer(s, 4, { ...idle, throttle: 0.5 })
  assert(far(from, where(s)) > 15, 'the truck gets through its own guests')
  assert(deep < 0.5)
  finishes(s)
})
test('awkward: a guest stopped right in the way is shoved aside, never a wall', () => {
  const { s } = underWay()
  const g = s.convoy.chain.pop(), v = s.vehicle, f = v.forward
  g.state = 'parked'; Object.assign(g, { x: v.position.x + f.x * 6, z: v.position.z + f.z * 6, yaw: v.yaw + Math.PI / 2 })
  const from = where(s)
  steer(s, 2.5, { ...idle, throttle: 0.6 })
  assert(far(from, where(s)) > 10)
})
test('awkward: any amount of bad driving, and they can all still be got to church', () => {
  for (let k = 0; k < 4; k++) {
    const { s } = underWay()
    let n = 7919 * (k + 1)
    const rand = () => (n = n * 48271 % 2147483647) / 2147483647
    let deep = 0
    for (let i = 0; i < 40; i++) deep = Math.max(deep, steer(s, 0.4 + rand() * 2, { steer: rand() * 2 - 1, throttle: rand() < 0.7 ? rand() : 0, brake: rand() < 0.2 ? 1 : 0, handbrake: 0 }))
    assert(deep < 0.5, `a guest ${deep.toFixed(2)} m into a wall`)
    finishes(s)
  }
})

const botShift = (def, k = 0) => { const s = new S.Shift(def), bot = new Bot(s); for (let t = 0; t < k * 37; t++) s.traffic.step(DT, s.vehicle); while (!s.done && s.time < 400) { s.step(DT, bot.input(DT)); s.events.length = 0 } return s }
test('bot: finishes every shift within par', () => {
  for (const def of S.SHIFTS) {
    const s = botShift(def)
    assert(s.done && !s.failed, def.name)
    assert(s.time <= def.par, `${def.name}: ${s.time.toFixed(1)} over ${def.par}`)
    assert(def.par <= s.time * 1.3, `${def.name}: par ${def.par} is slack for ${s.time.toFixed(1)}`)
    assert(s.time < 300, def.name)
  }
})
test('all three stars can be won on every shift', () => {
  for (const def of S.SHIFTS) {
    let won = false
    for (let k = 0; k < 8 && !won; k++) { const s = botShift(def, k); won = s.done && !s.failed && s.time <= def.par && s.unspoilt }
    assert(won, def.name)
  }
})

test('traffic: a car met nose to nose backs off, however long the truck stands there', () => {
  const t = new Traffic(1, 500, 500), m = t.movers[0]
  const ahead = { x: m.x + Math.sin(m.yaw) * 7, z: m.z + Math.cos(m.yaw) * 7 }
  const truck = { position: ahead, yaw: m.yaw + Math.PI, speed: 0 }
  let closest = Infinity
  for (let i = 0; i < 120 * 12; i++) { t.step(DT, truck); closest = Math.min(closest, Math.hypot(m.x - ahead.x, m.z - ahead.z)) }
  assert(closest > 3 && Math.hypot(m.x - ahead.x, m.z - ahead.z) > 8)
})
test('storage: the best time and every star earned are kept, under this game’s own keys', () => {
  const kept = new Map()
  globalThis.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)) }
  assert.equal(Store.saveBest('cake', 100, [true, false, true]).best.time, 100)
  assert(!Store.saveBest('cake', 120, [true, true, false]).record)
  assert.deepEqual(Store.loadBest('cake'), { time: 100, stars: [true, true, true] })
  assert([...kept.keys()].every(k => k.startsWith('tt-wedding')))
  delete globalThis.localStorage
})

test('markers: guests in the same direction each get a spot of their own, wherever they are on the edge', () => {
  for (const wide of [375, 852, 1600]) for (let x = 36; x <= wide - 36; x += 0.5) {
    const taken = []
    for (let i = 0; i < 3; i++) taken.push(vacant(taken, x, 700, wide)) // it used to go back and forth for ever near the middle
    assert.equal(new Set(taken.map(t => `${t.x},${t.y}`)).size, 3)
  }
})
