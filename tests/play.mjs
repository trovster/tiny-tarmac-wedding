// Lets the bot play whole shifts and prints how it got on: node tests/play.mjs [shift number]. V=1 lists what happened.
import { modules } from './harness.mjs'
const { server, result: [{ Shift, SHIFTS }, { Bot }] } = await modules(['game/Shift', 'game/Bot'])
const DT = 1 / 120, only = process.argv[2]
for (const def of only ? [SHIFTS[only - 1]] : SHIFTS) {
  const s = new Shift(def), bot = new Bot(s), n = {}
  let lean = 0
  for (let t = 0; t < +(process.env.L ?? 600) && !s.done; t += DT) {
    s.step(DT, bot.input(DT))
    lean = Math.max(lean, s.cake?.lean ?? 0)
    for (const e of s.events.splice(0)) {
      n[e.type] = (n[e.type] ?? 0) + 1
      if (process.env.V && !['honk', 'bump'].includes(e.type)) console.log(s.time.toFixed(1), e.type, e.bill ?? e.text ?? '', `${e.at.x.toFixed(0)},${e.at.z.toFixed(0)}`)
    }
    if (process.env.T && Math.floor(t / 5) !== Math.floor((t - DT) / 5)) console.log('  t', s.time.toFixed(0), `${s.vehicle.position.x.toFixed(0)},${s.vehicle.position.z.toFixed(0)}`, s.vehicle.yaw.toFixed(1), s.goal?.name, s.convoy.chain.map(g => s.convoy.excess(g).toFixed(0)).join(' '))
  }
  const p = s.vehicle.position
  console.log(def.name.padEnd(12), s.done && !s.failed ? 'done' : s.failed || `STUCK at ${p.x.toFixed(0)},${p.z.toFixed(0)}`, `${s.time.toFixed(1)}s of ${def.par}`, `owed £${s.owed}`, `tiers ${s.tiersArrived}/${s.tiersSent} calm ${s.calmest.toFixed(0)} strayed ${s.strayed} delivered ${s.delivered} lean ${lean.toFixed(2)} bumps ${n.bump ?? 0} honks ${n.honk ?? 0}`)
}
await server.close()
