/** What is drawn for the jobs: the guests and the marks under them, the trail, the lights, the patches and the pointers. */
import { CircleGeometry, CanvasTexture, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Sprite, SpriteMaterial, SRGBColorSpace, Vector3 } from 'three'
import { bride, cakeModel, guestCar } from '../models'
import { at, DIRS, LIGHTS, ringOf, spotOn, PLOTS } from '../world/Parish'
import { green } from '../world/Traffic'
import { Batch, shade } from '../world/Shapes'
import { PATCHES } from '../world/World'
import type { Patch } from '../world/World'
import { dispose } from '../world/Scenery'
import type { Guest } from './Convoy'
import { face } from './icons'
import { feeling } from './Cargo'
import type { Feeling } from './Cargo'
import { HOLD, RING, type Shift } from './Shift'

const INK = 0x24262c, WHITE = 0xfff6e4, YELLOW = 0xffbe3d, RED = 0xff3b30, OK = 0x5fd16a, LATE = 0xffa21a
const basic = () => new MeshBasicMaterial({ vertexColors: true })

/** A dashed ring on the ground, with a dark edge so it shows on anything. */
export function ring(radius: number, colour: number, thick = 0.42) {
  const g = new Batch(), n = Math.round(radius * 3) * 2, r = (a: number, d: number): [number, number] => [Math.cos(a) * d, Math.sin(a) * d]
  for (const [tint, grow, y] of [[INK, 0.1, 0], [colour, 0, 0.012]]) for (let i = 0; i < n; i += 2) {
    const e = grow / radius, a = i / n * Math.PI * 2 - e, b = (i + 1.3) / n * Math.PI * 2 + e
    g.poly(tint, [r(a, radius - thick - grow), r(b, radius - thick - grow), r(b, radius + grow), r(a, radius + grow)], { y })
  }
  return new Mesh(g.geometry(), basic())
}

class Car {
  readonly root = new Group()
  private body: Mesh
  private marks = [ring(2.6, OK, 0.35), ring(2.6, LATE, 0.45), ring(3.4, RED, 0.7)]
  /** A great red exclamation mark, over one that is lost. */
  private shout: Mesh
  constructor(g: Guest) {
    this.body = guestCar(g.colour, g.tins)
    this.shout = new Batch().taper(RED, 0.5, 1.8, 0.5, 1, 1, { y: 1 }).box(RED, 0.75, 0.65, 0.75, { y: 0 }).mesh(new MeshBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }), false)
    this.shout.renderOrder = 22
    this.root.add(this.body, ...this.marks, this.shout)
  }
  update(g: Guest, status: string, time: number) {
    this.root.position.set(g.x, 0, g.z)
    this.body.rotation.y = g.yaw; this.body.position.y = Math.sin(Math.min(1, g.hop / 0.35) * Math.PI) * 0.45
    const which = status === 'ok' ? 0 : status === 'behind' ? 1 : status === 'lost' ? 2 : -1
    this.marks.forEach((m, i) => { m.visible = i === which; m.position.y = 0.14 })
    this.marks[2].scale.setScalar(1 + Math.sin(time * 6) * 0.12); this.marks[2].rotation.y = -time
    this.shout.visible = which === 2; this.shout.position.y = 4.5 + Math.abs(Math.sin(time * 4))
  }
}

/** The face over the bride's head. */
function faces() {
  const make = (mood: Feeling) => {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128
    const map = new CanvasTexture(canvas), img = new Image()
    map.colorSpace = SRGBColorSpace
    img.onload = () => { canvas.getContext('2d')!.drawImage(img, 0, 0, 128, 128); map.needsUpdate = true }
    img.src = 'data:image/svg+xml,' + encodeURIComponent(face(mood).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" '))
    return new SpriteMaterial({ map, depthTest: false, transparent: true })
  }
  return { happy: make('happy'), fine: make('fine'), upset: make('upset'), crying: make('crying') }
}

const m4 = new Matrix4(), DOTS = 160

/** Everything that belongs to one shift and moves, or changes. */
export class Props {
  readonly root = new Group()
  private cars: Car[] = []
  private dots = new InstancedMesh(new CircleGeometry(0.3, 8).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0xf06fae, transparent: true, opacity: 0.85, depthWrite: false }), DOTS)
  private lamps: { mesh: Mesh<any, MeshBasicMaterial>; col: number; row: number; dir: number }[] = []
  private patches: { patch: Patch; clean: Mesh; spoiled: Mesh }[] = []
  private cake = cakeModel()
  private bride = bride()
  private done = [cakeModel(), cakeModel()]
  private wed = [bride(), bride()]
  private table: Mesh
  private heads = faces()
  private face = new Sprite()
  /** Tiers that have gone over the side, falling or lying. */
  private fallen: { mesh: Group; t: number; vx: number; vz: number }[] = []

  constructor(snow: boolean) {
    this.dots.frustumCulled = false; this.dots.count = 0
    for (const [col, row] of LIGHTS) DIRS.forEach(([dx, dz], dir) => {
      if (at(col - dx, row - dz) === '#') return
      const mesh = new Mesh(new Batch().box(0xffffff, dx ? 0.55 : 3.2, 0.06, dx ? 3.2 : 0.55).geometry(), new MeshBasicMaterial())
      mesh.position.set(col * 10 - dx * 5.2 + dz * 1.75, 0.03, row * 10 - dz * 5.2 - dx * 1.75)
      this.lamps.push({ mesh, col, row, dir })
    })
    for (const p of PATCHES) {
      if (p.kind === 'verge') continue
      const clean = new Batch(), spoiled = new Batch(), r = p.r
      if (p.kind === 'kerb') {
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const w = r * 2 / 3; clean.quad((i + j) % 2 ? 0xf2c12e : 0x3b3c45, w, w, -r + w * (i + 0.5), -r + w * (j + 0.5), 0.03); spoiled.quad((i + j) % 2 ? 0x8f7a45 : 0x2a2a30, w * 0.9, w * 0.9, -r + w * (i + 0.5) + ((i * 5 + j) % 3 - 1) * 0.12, -r + w * (j + 0.5) + ((j * 7 + i) % 3 - 1) * 0.12, 0.03) }
        spoiled.disc(0x1c1c20, r * 0.6, 0, 0, 0.034, 7)
      } else {
        const soil = (b: Batch) => p.square ? b.quad(0x6a4a34, r * 2, r * 2, 0, 0, 0.025) : b.disc(0x6a4a34, r, 0, 0, 0.025, 14)
        soil(clean); soil(spoiled)
        const colours = [0xe05a86, 0xffbe3d, 0xf4f0e4, 0x8456b8, 0xdf3b30]
        for (let i = 0; i < r * r * 9; i++) {
          const a = i * 2.4, d = Math.sqrt((i + 0.5) / (r * r * 9)) * r * 0.9, x = Math.cos(a) * d, z = Math.sin(a) * d
          clean.blob(0x5f8a3e, 0.24, { x, y: 0.12, z, sy: 0.6 }, 0).blob(snow ? 0xf4f0e4 : colours[i % 5], 0.16, { x, y: 0.34, z }, 0)
          if (i % 2) spoiled.box(shade(0x4d6b34, 0.8), 0.55, 0.05, 0.14, { x, y: 0.03, z, ry: a }).blob(colours[i % 5], 0.09, { x: x + 0.3, y: 0.06, z: z - 0.2, sy: 0.3 }, 0)
        }
        for (const s of [-1, 1]) spoiled.box(0x3a281c, 0.35, 0.04, r * 2, { x: s * 0.5, y: 0.035, ry: 0.5 })
      }
      const pair = { patch: p, clean: clean.mesh(basic(), false), spoiled: spoiled.mesh(basic(), false) }
      for (const m of [pair.clean, pair.spoiled]) { m.material.dispose(); m.material = PAINT; m.position.set(p.x, 0, p.z); this.root.add(m) }
      pair.spoiled.visible = false
      this.patches.push(pair)
    }
    this.table = new Batch().cylinder(0xfffaf2, 1.8, 0.9, {}, 20).cylinder(0x8a6238, 0.3, 0.9, {}, 8).mesh()
    this.face.scale.setScalar(2.2); this.face.renderOrder = 23
    this.root.add(this.dots, ...this.lamps.map(l => l.mesh), this.cake.root, this.table, this.bride, ...this.done.map(c => c.root), ...this.wed, this.face)
    for (const c of this.done) c.root.visible = false
    for (const b of this.wed) b.visible = false
  }
  /** The top tier has gone over the side of the truck. */
  drop(tier: number, x: number, z: number, vx: number, vz: number) {
    const model = cakeModel()
    model.root.children.forEach((c, i) => { c.visible = i === tier + 1 })
    model.root.children[tier + 1].position.set(0, 0, 0)
    model.root.position.set(x, 3, z); this.root.add(model.root)
    this.fallen.push({ mesh: model.root, t: 0, vx, vz })
  }
  update(run: Shift, truck: Vector3, time: number, dt: number) {
    const { convoy } = run
    // The guests.
    while (this.cars.length < convoy.guests.length) { const c = new Car(convoy.guests[this.cars.length]); this.cars.push(c); this.root.add(c.root) }
    this.cars.forEach((c, i) => c.update(convoy.guests[i], convoy.status(convoy.guests[i]), time))
    // Their route, from the back of the line to the truck.
    let n = 0
    const tail = convoy.chain.reduce((a, g) => Math.min(a, g.s), Infinity), trail = convoy.trail
    for (let s = Math.ceil(tail / 2.4) * 2.4; s < trail.head - 4 && n < DOTS; s += 2.4) { const p = trail.at(s); this.dots.setMatrixAt(n++, m4.makeTranslation(p.x, 0.1, p.z)) }
    this.dots.count = n; this.dots.instanceMatrix.needsUpdate = true
    for (const l of this.lamps) l.mesh.material.color.set(green(l.col, l.row, l.dir, run.traffic.time) ? 0x35e060 : 0xff3226)
    for (const p of this.patches) {
      const hit = convoy.truckSpoiled.has(p.patch.id) || convoy.guests.some(g => g.spoiled.has(p.patch.id))
      p.clean.visible = !hit; p.spoiled.visible = hit
    }
    // Waiting to be collected.
    const cake = run.waiting.find(j => j.def.kind === 'cake'), her = run.waiting.find(j => j.def.kind === 'bride')
    this.cake.root.visible = this.table.visible = !!cake
    if (cake) { const p = spotOn(PLOTS[cake.def.at], 1.6); this.table.position.set(p.x, 0, p.z); this.cake.root.position.set(p.x, 0.9, p.z) }
    this.bride.visible = !!her
    if (her) { const p = spotOn(PLOTS[her.def.at], 1.8); this.bride.position.set(p.x, Math.abs(Math.sin(time * 4)) * 0.35, p.z); this.bride.scale.setScalar(1.4); this.bride.rotation.y = Math.atan2(truck.x - p.x, truck.z - p.z) }
    // Delivered: on show outside the church until the next wedding.
    const c = ringOf(run.church)
    this.done[0].root.visible = run.handed.cake
    this.done[0].root.position.set(c.x - 3.4, 0.05, c.z - 12.4)
    this.wed[0].visible = run.handed.bride
    this.wed[0].position.set(c.x + 2.6, 0, c.z - 12.4); this.wed[0].scale.setScalar(1.4)
    // Her face, over her head while she is aboard.
    this.face.visible = !!run.bride
    if (run.bride) { this.face.material = this.heads[feeling(run.bride.calm)]; const s = Math.sin(run.vehicle.yaw), k = Math.cos(run.vehicle.yaw); this.face.position.set(truck.x + s * 0.6, 6.4 + Math.sin(time * 3) * 0.15, truck.z + k * 0.6) }
    for (const f of this.fallen) {
      if (f.t > 0.6) continue
      f.t += dt
      const t = Math.min(1, f.t / 0.6)
      f.mesh.position.x += f.vx * dt; f.mesh.position.z += f.vz * dt; f.mesh.position.y = Math.max(0.05, 3 * (1 - t * t))
      f.mesh.rotation.z = t * 1.3
      if (t >= 1) { f.mesh.rotation.z = 0; f.mesh.scale.set(1.5, 0.3, 1.5) }
    }
  }
  dispose() { this.root.removeFromParent(); dispose(this.root) }
}
const PAINT = basic()

/** The arrow round the truck, the marker over where to go and the rings to stop in. */
export class Pointers {
  readonly root = new Group()
  private arrow = new Group()
  private marker = new Group()
  private rings = Array.from({ length: 5 }, () => ring(RING, WHITE))
  private church = ring(RING, YELLOW, 0.55)
  private hold = ring(2.2, YELLOW)
  private tint = new MeshBasicMaterial({ color: WHITE, depthTest: false, transparent: true })
  constructor() {
    const arrow = (grow: number): [number, number][] => [[0, 1.5 + grow * 1.5], [1.25 + grow * 1.3, -0.35 - grow * 0.4], [0.5 + grow, -0.35 - grow * 0.4], [0.5 + grow, -1.2 - grow], [-0.5 - grow, -1.2 - grow], [-0.5 - grow, -0.35 - grow * 0.4], [-1.25 - grow * 1.3, -0.35 - grow * 0.4]]
    const dark = new MeshBasicMaterial({ color: INK, depthTest: false, transparent: true })
    const outlined = new Mesh(new Batch().poly(INK, arrow(0.24)).geometry(), dark), fill = new Mesh(new Batch().poly(WHITE, arrow(0)).geometry(), this.tint)
    outlined.renderOrder = 20; fill.renderOrder = 21
    this.arrow.add(outlined, fill)
    const cone = new Mesh(new Batch().cone(WHITE, 1, 1.5, { y: 1.5, rx: Math.PI }, 4).geometry(), this.tint), shell = new Mesh(new Batch().cone(INK, 1.32, 1.95, { y: 1.72, rx: Math.PI }, 4).geometry(), dark)
    shell.renderOrder = 18; cone.renderOrder = 19
    this.marker.add(shell, cone)
    this.root.add(this.arrow, this.marker, ...this.rings, this.church, this.hold)
  }
  update(run: Shift, truck: Vector3, time: number, visible: boolean) {
    const t = run.goal, show = visible && !!t, pulse = 1 + Math.sin(time * 5) * 0.03
    const away = t ? Math.hypot(t.x - truck.x, t.z - truck.z) : 0
    this.marker.visible = show && away > 14 && t!.kind !== 'lost'
    this.arrow.visible = show && away > 20
    if (t) {
      const dx = (t.x - truck.x) / (away || 1), dz = (t.z - truck.z) / (away || 1)
      this.tint.color.set(t.kind === 'lost' ? RED : t.kind === 'church' ? YELLOW : WHITE)
      this.arrow.position.set(truck.x + dx * 8, 5.5, truck.z + dz * 8)
      this.arrow.rotation.y = Math.atan2(dx, dz); this.arrow.scale.setScalar(1.05 + Math.sin(time * 6) * 0.06)
      this.marker.position.set(t.x, 6 + Math.abs(Math.sin(time * 4)) * 0.9, t.z); this.marker.rotation.y = time * 2
    }
    const waiting = run.waiting
    this.rings.forEach((r, i) => { const j = waiting[i]; r.visible = visible && !!j; if (j) { r.position.set(j.bay.x, 0.17, j.bay.z); r.rotation.y = -time * 0.4; r.scale.setScalar(pulse) } })
    const c = ringOf(run.church)
    this.church.visible = visible; this.church.position.set(c.x, 0.18, c.z); this.church.rotation.y = time * 0.4; this.church.scale.setScalar(waiting.length ? 1 : pulse)
    this.hold.visible = visible && run.held > 0
    if (run.held > 0) { this.hold.position.set(truck.x, 0.22, truck.z); this.hold.scale.setScalar(2.4 - run.held / HOLD * 1.2); this.hold.rotation.y = time * 3 }
  }
}
