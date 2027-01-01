import { Scene, Vector3, WebGLRenderer } from 'three'
import { Haptics } from '../Haptics'
import { Truck } from '../models'
import { CHURCHES, ringOf } from '../world/Parish'
import { Light } from '../world/Light'
import { dispose, Scenery } from '../world/Scenery'
import { snow } from '../world/Shapes'
import { TrafficModel, vehicleMood } from '../world/Vehicles'
import { billed, UI, unlocked } from '../ui/UI'
import type { Chip } from '../ui/UI'
import { Bot } from './Bot'
import { Overhead, vacant } from './Camera'
import { headlights, Puffs, SkidMarks } from './Effects'
import { Input } from './Input'
import { MOODS } from './Mood'
import { Pointers, Props } from './Props'
import { BILLS, SHIFTS, Shift } from './Shift'
import type { ShiftEvent, ShiftId } from './Shift'
import { Sound } from './Sound'
import { loadBest, loadMuted, saveBest, saveMuted } from './Storage'

const STEP = 1 / 120, DUST = 0xd8cdb8, PINK = 0xf49ac1, WHITE = 0xfff6e4, YELLOW = 0xffbe3d
/** Milliseconds on, off, on… for a phone that can be felt. */
const FEEL = { bump: [90, 40, 60, 40], crash: [300, 50, 140, 60, 90, 70, 50], happy: [40, 60, 40, 60, 120, 40], glum: [200, 100] }
const v3 = new Vector3()

type Mode = 'title' | 'playing' | 'paused' | 'chart' | 'results'

export class Game {
  readonly renderer: WebGLRenderer
  readonly input = new Input()
  readonly ui: UI
  run!: Shift
  mode: Mode = 'title'
  private scene = new Scene()
  private view = new Overhead()
  private light: Light
  private scenery?: Scenery
  private props?: Props
  private truck = new Truck()
  private beams = headlights()
  private pointers = new Pointers()
  private skids = new SkidMarks()
  private puffs = new Puffs()
  private traffic: TrafficModel[] = []
  private haptics: Haptics
  private sound?: Sound
  private muted = loadMuted()
  private bot?: Bot
  private index = 0
  private accumulator = 0
  private last = 0
  private time = 0
  private ending = 0
  private told = new Set<string>()
  private billedAt = 0
  private ratio = Math.min(devicePixelRatio, 2)
  private slow = 0
  private controller = new AbortController()
  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement, parent: HTMLElement) {
    this.canvas = canvas
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.light = new Light(this.scene, this.renderer)
    this.scene.add(this.truck.root, this.pointers.root, this.beams, this.skids.mesh, this.puffs.mesh)
    const { signal } = this.controller
    this.ui = new UI(parent, this.input, {
      start: i => this.start(i), resume: () => this.pause(), restart: () => this.start(this.index), menu: () => this.title(), pause: () => this.pause(), mute: () => this.mute(), preview: i => this.mood(SHIFTS[i].id),
      map: () => this.map(),
    })
    this.ui.muted(this.muted)
    this.haptics = new Haptics(...this.ui.root.querySelectorAll<HTMLElement>('.pad, .stick'))
    this.ui.root.querySelectorAll<HTMLElement>('.big, .tools button').forEach(b => this.haptics.button(b))
    const sizer = new ResizeObserver(() => this.resize())
    sizer.observe(canvas); signal.addEventListener('abort', () => sizer.disconnect())
    addEventListener('blur', () => { if (this.mode === 'playing') this.pause() }, { signal })
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'playing') this.pause() }, { signal })
    // Tapping the road sounds the horn.
    canvas.addEventListener('pointerdown', e => { if (this.mode === 'playing') this.input.press('horn', 'tap' + e.pointerId) }, { signal })
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) canvas.addEventListener(type, e => this.input.release('horn', 'tap' + e.pointerId), { signal })
    // Sound needs a tap or key press first, which ?shift= skips.
    const wake = () => { if (this.mode === 'playing') this.wake() }
    addEventListener('pointerdown', wake, { signal }); addEventListener('keydown', wake, { signal })
    this.title()
    this.resize()
    this.renderer.setAnimationLoop(() => this.frame())
  }
  private resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    if (!w || !h) return
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false)
    this.view.resize(w, h); this.follow(0, true)
    this.draw()
  }
  private get aside() { return this.mode === 'title' ? this.canvas.clientWidth > this.canvas.clientHeight ? 0.2 : 0.0001 : 0 }
  /** The church being pulled up at, to look up at it: from further off if it is the one that is wanted. */
  private get sight() {
    const p = this.run.vehicle.position, goal = this.run.goal?.kind === 'church' && this.run.church
    let sight: { x: number; z: number; much: number } | undefined
    for (const c of Object.values(CHURCHES)) {
      const r = ringOf(c), from = c === goal ? 34 : 16, much = Math.min(1, (from - Math.hypot(r.x - p.x, r.z - p.z)) / (from * 0.6))
      if (much > 0 && this.mode !== 'title') sight = { x: r.x, z: r.z - 22, much }
    }
    return sight
  }
  private follow(dt: number, snap = false) {
    const group = this.run.convoy.guests.filter(g => g.state === 'following' || g.state === 'pulling')
    this.view.update(this.run.vehicle, snap ? this.run.vehicle.position : this.truck.root.position, dt, this.aside, snap, group, this.sight)
  }
  private wake() {
    try { this.sound ??= new Sound(this.muted); this.sound.setActive(true) } catch { /* sound is optional */ }
  }
  /** The truck's headlamps. They come on by themselves after dark, and L switches them. */
  private lights(on: boolean) { this.beams.visible = on; this.truck.lights(on) }
  private mood(id: ShiftId) {
    const { light, weather } = MOODS[id]
    this.light.set(light); this.scenery?.mood(light, weather); vehicleMood(light.glow * 0.7)
    snow.value = weather.kind === 'snow' ? 0.85 : 0
    document.body.dataset.mood = id
    this.lights(light.glow > 0.2)
    this.beams.material.opacity = id === 'christmas' ? 0.4 : 0.85 // snow is bright already
  }
  private load(run: Shift) {
    this.run = run
    if (this.scenery) { this.scenery.root.removeFromParent(); dispose(this.scenery.root) }
    this.scenery = new Scenery(run.world)
    this.props?.dispose()
    this.props = new Props(run.def.id === 'christmas')
    for (const t of this.traffic) t.root.removeFromParent()
    this.traffic = []
    this.scene.add(this.scenery.root, this.props.root)
    this.skids.clear(); this.ui.fresh(); this.told.clear()
    this.accumulator = 0; this.ending = 0; this.last = performance.now()
    this.input.clear(); this.haptics.stop()
    this.mood(run.def.id)
  }
  title() { this.mode = 'title'; this.sound?.setActive(false); this.demo(); this.ui.title() }
  /** The bot works a shift behind the title, over and over: one with a convoy, and never Christmas, as the pictures of this screen aren't. `i` picks one. */
  demo(i = Math.max(2, SHIFTS.findLastIndex((s, i) => unlocked(i) && s.id !== 'christmas'))) {
    this.load(new Shift(SHIFTS[i])); this.bot = new Bot(this.run)
    // Skip to where the guests are on the road behind.
    const together = () => { const c = this.run.convoy; return c.chain.length >= 2 && c.chain.every(g => g.state === 'following' && c.excess(g) < 3) }
    for (let t = 0; t < 90 && !(t > 24 && this.run.vehicle.speed > 6 && together()); t += STEP) this.run.step(STEP, this.bot.input(STEP))
    this.run.events = []
    this.follow(0, true)
  }
  start(i: number) {
    this.mode = 'playing'; this.index = i; this.bot = undefined
    this.wake(); this.sound?.play('tap')
    this.load(new Shift(SHIFTS[i])); this.ui.play(this.run)
    this.view.update(this.run.vehicle, this.run.vehicle.position, 0, 0, true)
    this.later(0.5)
  }
  pause() {
    if (this.mode === 'playing') { this.mode = 'paused'; this.ui.pause(this.index); this.sound?.setActive(false); this.haptics.stop() }
    else if (this.mode === 'paused' || this.mode === 'chart') this.resume()
    this.input.clear()
  }
  private resume() { this.mode = 'playing'; this.ui.play(this.run); this.sound?.setActive(true); this.last = performance.now() }
  /** The map of the town. The clocks stop while you look. */
  map() {
    if (this.mode === 'playing') { this.mode = 'chart'; this.ui.chart(this.run); this.sound?.setActive(false); this.haptics.stop() }
    else if (this.mode === 'chart') this.resume()
    this.input.clear()
  }
  private mute() { this.muted = !this.muted; saveMuted(this.muted); this.sound?.setMuted(this.muted); this.ui.muted(this.muted) }
  /** Something to learn, said the first time only. */
  private teach(id: string, text: string, warn = false) { if (this.mode === 'playing' && !this.told.has(id)) { this.told.add(id); this.ui.toast(text, warn) } }
  /** Says what the next wedding wants. */
  private brief() {
    const s = this.run, job = s.waiting[0]
    if (!job) return
    const what = job.def.kind === 'cake' ? 'the cake' : job.def.kind === 'bride' ? 'the bride' : 'your guests'
    this.ui.toast(`${s.church.name}. Collect ${what}: stop in the ring`)
  }
  /** Gives the last thing that was said time to be read before the next. */
  private later(seconds: number) { const s = this.run, stage = s.stage; setTimeout(() => { if (this.run === s && s.stage === stage && this.mode === 'playing' && !s.done) this.brief() }, seconds * 1000) }
  private finish() {
    const s = this.run, { def, time } = s, ok = !s.failed
    const stars = [ok, ok && time <= def.par, ok && s.unspoilt]
    const saved = ok ? saveBest(def.id, time, stars) : { best: loadBest(def.id), record: false }
    this.mode = 'results'
    this.ui.results(this.index, s, stars, saved.best, saved.record, i => this.sound?.play('star', i))
    this.input.clear(); this.haptics.stop()
  }
  /** Where a spot on the road is on the screen (px). */
  private screen(x: number, y: number, z: number) {
    v3.set(x, y, z).project(this.view.camera)
    return { x: (v3.x + 1) / 2 * this.canvas.clientWidth, y: (1 - v3.y) / 2 * this.canvas.clientHeight }
  }

  private react(e: ShiftEvent) {
    const s = this.run, quiet = this.mode === 'title', { x, z } = e.at, near = Math.max(0, 1 - Math.hypot(x - s.vehicle.position.x, z - s.vehicle.position.z) / 70)
    const say = (text: string, warn = false) => { if (!quiet) this.ui.toast(text, warn) }, sound = (...a: Parameters<Sound['play']>) => { if (!quiet) this.sound?.play(...a) }
    const feel = (p: number[]) => { if (!quiet) this.haptics.play(p) }, shake = (n: number) => { if (!quiet) this.view.shake(n) }
    const petals = (n = 30) => this.puffs.burst(x, 2.5, z, [PINK, WHITE, YELLOW, 0x8456b8], n, 0.24, 8)
    switch (e.type) {
      case 'stage': sound('warn'); this.later(2.6); break
      case 'cake': petals(14); sound('load', 3); feel(FEEL.happy); say('Three tiers aboard. Corner gently, or lose one'); break
      case 'bride': petals(20); sound('happy'); feel(FEEL.happy); say('Here she comes. No jolts, and watch her face'); break
      case 'guests': sound('honk', 1, 1); say(this.told.has('follow') ? 'Your guests are following' : 'Guests follow your exact route. Cut a corner and so do they'); this.told.add('follow'); break
      case 'arrived':
        petals(50); sound('bells'); feel(FEEL.happy)
        say(e.text === 'cake' ? ['', 'One tier. They’ll manage', 'Two tiers. Nobody counts', 'All three tiers, and not a thumbprint'][e.power!] : e.power! >= 75 ? 'Delivered, and beaming' : e.power! >= 40 ? 'Delivered. She’ll get over it' : 'Delivered, in floods'); break
      case 'tier':
        this.puffs.burst(x, 2.5, z, [WHITE, PINK, 0xf7e8d0], 24, 0.4, 5); sound('glum'); feel(FEEL.glum); shake(0.5)
        if (e.power! >= 0) { const v = s.vehicle, side = Math.sign(s.cake?.u || s.push.left) || 1; this.props!.drop(e.power!, v.position.x, v.position.z, Math.cos(v.yaw) * side * 5 + v.velocity.x * 0.4, -Math.sin(v.yaw) * side * 5 + v.velocity.z * 0.4) }
        if (e.power) say(e.power === 2 ? 'The top tier’s gone, and the couple with it' : 'Another tier! One left', true); break
      case 'mood': sound(e.text === 'fine' ? 'tap' : 'warn'); if (e.text !== 'fine') { feel(FEEL.glum); say(e.text === 'crying' ? 'She’s in tears. Gently!' : 'She didn’t care for that', true) } break
      case 'lost': sound('warn'); feel(FEEL.glum); say('You’ve lost a guest! Go back for the red one', true); break
      case 'found': sound('happy'); this.puffs.burst(x, 2, z, [WHITE, 0x5fd16a], 16, 0.22, 6); say('Found them. They’ll tag on at the back'); break
      case 'parked': sound('load', 5); this.puffs.burst(x, 2, z, [PINK, WHITE], 8, 0.2, 4); break
      case 'early': say(e.text === 'guests' ? 'Not without your guests' : e.text === 'cake' ? 'Not without the cake' : 'Not without the bride', true); break
      case 'missing': say(e.power! > 1 ? `${e.power} guests short. Go and find them` : 'One guest short. Go and find them', true); break
      case 'bill': {
        const p = this.screen(x, 1.5, z), bill = e.bill!
        if (!quiet) this.ui.pop(p.x, p.y, `−£${BILLS[bill].cost}`)
        this.puffs.burst(x, 0.8, z, bill === 'bed' ? [PINK, YELLOW, 0x5f8a3e] : bill === 'verge' ? [0x7d6a42, 0x5f7440] : bill === 'lamp' ? [0x8f949c, 0xffe3a6] : [0xf07a22, WHITE], bill === 'verge' || bill === 'kerb' ? 5 : 14, 0.2, 5)
        sound(bill === 'lamp' ? 'felled' : 'knock'); feel(FEEL.bump); if (bill === 'lamp' || bill === 'bumper') shake(0.5)
        if (performance.now() - this.billedAt > 2500) { this.billedAt = performance.now(); say(billed(bill), true) }
        break
      }
      case 'bump': sound('bump', e.power, near); if (e.power! > 2) { feel(e.power! > 5 ? FEEL.crash : FEEL.bump); shake(e.power! * 0.09) } break
      case 'honk': sound('honk', 1, near); break
      case 'done': petals(80); sound('done'); this.ending = 3.4; break
      case 'fail': say(s.failed, true); sound('fail'); this.ending = 3; break
    }
  }
  private frame() {
    const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.1, raw)
    this.last = now
    if (this.input.consume('mute')) this.mute()
    if (this.input.consume('map')) this.map()
    if (this.input.consume('pause')) this.pause()
    if (this.mode === 'paused' || this.mode === 'chart' || document.hidden) return
    if (this.input.consume('lights') && this.mode === 'playing') { this.lights(!this.beams.visible); this.sound?.play('tap') }
    if (this.input.consume('reset') && this.mode === 'playing') { this.run.recover(); this.follow(0, true) }
    const s = this.run, v = s.vehicle
    this.time += dt; this.accumulator += dt
    while (this.accumulator >= STEP) {
      this.input.update(STEP, v.yaw)
      s.step(STEP, this.bot ? this.bot.input(STEP) : this.input)
      this.accumulator -= STEP
    }
    const at = this.truck.root.position
    this.truck.update(v, this.accumulator / STEP, dt)
    const { cake, bride } = this.truck
    cake.root.visible = !!s.cake && s.cake.tiers > 0
    if (s.cake) cake.set(s.cake.tiers, s.cake.u, s.cake.v, s.cake.x, s.cake.z)
    bride.visible = !!s.bride
    if (s.bride) bride.rotation.z = -s.bride.sway
    for (const e of s.events.splice(0)) this.react(e)

    this.beams.position.set(at.x, 0, at.z); this.beams.rotation.y = v.yaw
    this.scenery!.update(dt, this.view.focus)
    this.props!.update(s, at, this.time, dt)
    s.traffic.movers.forEach((m, i) => {
      if (!this.traffic[i]) this.scene.add((this.traffic[i] = new TrafficModel(m)).root)
      this.traffic[i].update(m, dt)
    })
    this.skids.update(v)
    this.smoke(dt)
    this.puffs.update(dt)
    this.follow(dt)
    this.pointers.update(s, at, this.time, this.mode === 'playing')
    if (this.mode === 'playing') {
      this.sound?.update(v, this.input.throttle, this.input.isHeld('horn'), s.cake?.lean ?? 0)
      this.ui.update(s)
      this.edges()
      if (s.convoy.chain.some(g => s.convoy.status(g) === 'behind')) this.teach('behind', 'Someone’s falling behind. Ease off', true)
      if (s.done && (this.ending -= dt) <= 0) this.finish()
    } else this.sound?.update(v, 0, false, 0)
    if (this.mode === 'title' && s.done && (this.ending -= dt) <= 0) this.demo()
    this.draw()
    this.adapt(raw)
  }
  /** A marker at the edge of the picture for each guest on the road, or lost, that can't be seen. */
  private edges() {
    const s = this.run, w = this.canvas.clientWidth, h = this.canvas.clientHeight, list: Chip[] = []
    const below = document.body.classList.contains('touch') ? h > w ? 190 : 130 : 64
    for (const g of s.convoy.guests) {
      if (g.state === 'waiting' || g.state === 'parked' || g.state === 'parking') continue
      const p = this.screen(g.x, 1, g.z)
      if (p.x > 10 && p.x < w - 10 && p.y > 10 && p.y < h - 10) continue
      // Along the line from the middle of the screen, as far as a margin that keeps clear of the panels.
      const dx = p.x - w / 2, dy = p.y - h / 2, k = Math.min(1, (w / 2 - 36) / Math.abs(dx || 1), (h / 2 - (dy < 0 ? 96 : below)) / Math.abs(dy || 1))
      // Those going the same way queue up along the edge.
      list.push({ ...vacant(list, w / 2 + dx * k, h / 2 + dy * k, w), angle: Math.atan2(dx, -dy), status: s.convoy.status(g), colour: g.colour })
    }
    this.ui.chips(list)
  }
  private smoke(dt: number) {
    const v = this.run.vehicle, f = v.forward, { x, z } = v.position
    v.wheels.forEach((w, i) => {
      const side = i % 2 ? 1 : -1, grass = w.surface.drag > 2
      if ((w.skid > 0.25 || grass && v.speed > 3) && w.grounded && Math.random() < dt * 20) this.puffs.add(w.point.x, 0.2, w.point.z, grass ? 0x7d6a42 : DUST, 0.25 + Math.random() * 0.3, 0.6, v.velocity.x * 0.18 + side * f.z * 0.6, 0.7, v.velocity.z * 0.18 - side * f.x * 0.6)
    })
    if (this.input.throttle && this.mode === 'playing' && Math.random() < dt * 8) this.puffs.add(x - f.x * 3.9, 0.9, z - f.z * 3.9, 0x8d8a88, 0.18 + Math.random() * 0.14, 0.7, 0, 1.2, 0)
  }
  private draw() { this.light.follow(this.view.focus, this.view.reach); this.renderer.render(this.scene, this.view.camera) }
  /** Lowers the resolution, a step at a time, if the device can't keep up. */
  private adapt(raw: number) {
    this.slow = raw > 0.2 ? this.slow : this.slow * 0.98 + raw * 0.02
    if (this.slow > 1 / 45 && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.25); this.slow = 1 / 60; this.renderer.setPixelRatio(this.ratio); this.draw() } // not resize(), which makes the camera jump
  }
  dispose() { this.controller.abort(); this.renderer.setAnimationLoop(null); this.input.dispose(); this.sound?.dispose(); if (this.scenery) dispose(this.scenery.root); this.props?.dispose(); this.renderer.dispose(); this.ui.root.remove() }
}
