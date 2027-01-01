import { AdditiveBlending, CanvasTexture, Group, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three'
import { Batch, snowy } from './Shapes'
import type { Thing } from './World'

// Things that fall over, and pools of light. From Garbage Collection's Effects.ts.
const DARK = 0x26272d, m4 = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), axis = new Vector3(), lean = new Quaternion()

/** A picture made from a brightness (0 to 1) for each point (0 to 1 across and down), added to whatever it is drawn over. */
export function glow(w: number, h: number, colour: number, level: (u: number, v: number) => number) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, image = ctx.createImageData(w, h)
  canvas.width = w; canvas.height = h
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = level((x + 0.5) / w, (y + 0.5) / h) * 255; image.data.set([v, v, v, 255], (y * w + x) * 4) }
  ctx.putImageData(image, 0, 0)
  return new MeshBasicMaterial({ map: new CanvasTexture(canvas), color: colour, transparent: true, blending: AdditiveBlending, depthWrite: false })
}

/** Lampposts, cones and gnomes: they wobble when nudged, and go over when they are hit. All but the lamps go for a slide as well. */
export class Things {
  readonly root = new Group()
  private things: Thing[]
  private meshes: Record<Thing['kind'], InstancedMesh>
  private heads: InstancedMesh
  private pools: InstancedMesh
  private index: number[]
  private state: { tilt: number; speed: number; slide: number }[]
  private lit = 0
  constructor(things: Thing[]) {
    this.things = things
    const count = { lamp: 0, cone: 0, gnome: 0 }
    this.index = things.map(o => count[o.kind]++)
    const b = new Batch(), h = new Batch(), c = new Batch(), m = new Batch() // the arm of a lamp reaches out over the road, along +z
    b.cylinder(0x3b4048, 0.24, 0.5, {}, 8).cylinder(0x4a515c, 0.12, 4.9, { y: 0.4 }, 8, 0.09).box(0x4a515c, 0.12, 0.12, 1.5, { y: 5.2, z: 0.62 }).taper(0x3b4048, 0.62, 0.24, 1.05, 0.4, 0.8, { y: 5.22, z: 1.5 })
    for (let i = 0; i < 3; i++) b.cylinder(i % 2 ? 0xe9e2d2 : 0x3b4048, 0.145, 0.32, { y: 0.55 + i * 0.32 }, 8)
    h.box(0xffffff, 0.5, 0.1, 0.9, { y: 5.12, z: 1.5 })
    c.box(0x2f3138, 0.74, 0.08, 0.74).cylinder(0xf07a22, 0.28, 0.4, { y: 0.08 }, 9, 0.2).cylinder(0xf6f1e4, 0.21, 0.24, { y: 0.44 }, 9, 0.15).cylinder(0xf07a22, 0.15, 0.3, { y: 0.66 }, 9, 0.06)
    // Leaning back, so that his face shows from above. He has a fishing rod.
    m.cylinder(0x3f7fc1, 0.34, 0.6, { y: 0.1 }, 9, 0.24).box(DARK, 0.62, 0.1, 0.5, { y: 0.02, z: 0.1 }).blob(0xf0c9a8, 0.26, { y: 0.86, z: 0.02 }).cone(0xf6f1e4, 0.24, 0.5, { y: 0.86, z: 0.12, rx: 2.4 }, 7).blob(0xe08a6a, 0.07, { y: 0.92, z: 0.27 }).cone(0xdf3b30, 0.3, 0.75, { y: 0.96, z: -0.04, rx: -0.45 }, 9)
    m.cylinder(0x8a6238, 0.03, 1.5, { x: 0.3, y: 0.45, z: 0.1, rx: 1 }, 5)
    const make = (g: Batch, n: number) => { const o = new InstancedMesh(g.geometry(), snowy(), n); o.castShadow = o.receiveShadow = true; return o }
    this.meshes = { lamp: make(b, count.lamp), cone: make(c, count.cone), gnome: make(m, count.gnome) }
    this.heads = new InstancedMesh(h.geometry(), new MeshBasicMaterial({ color: 0xd9d4c8 }), count.lamp)
    this.pools = new InstancedMesh(new PlaneGeometry(17, 17).rotateX(-Math.PI / 2), pool(0xffa03c), count.lamp)
    this.state = things.map(() => ({ tilt: 0, speed: 0, slide: 0 }))
    this.root.add(...this.all)
    for (const o of this.all) o.frustumCulled = false
    this.update(0, true)
  }
  private get all() { return [...Object.values(this.meshes), this.heads, this.pools] }
  /** glow: 0 by day, 1 at night. */
  mood(glow: number) {
    this.lit = glow; this.pools.visible = glow > 0
    ;(this.heads.material as MeshBasicMaterial).color.set(glow ? 0xffe3a6 : 0xd9d4c8);(this.pools.material as MeshBasicMaterial).opacity = glow ** 2 * 0.8
    this.update(0, true)
  }
  update(dt: number, all = false) {
    let changed = all
    this.things.forEach((o, n) => {
      const t = this.state[n], i = this.index[n], slides = o.kind !== 'lamp'
      if (o.wobble) { t.speed += Math.min(3, o.wobble); o.wobble = 0 }
      if (!all && !o.down && !t.tilt && !t.speed) return
      if (o.down) { // over it goes, with one bounce
        if (slides) t.slide = Math.min(1, t.slide + dt * 1.6)
        if (t.tilt < 1.5 || t.speed < 0) {
          t.speed += (5 + 16 * Math.sin(Math.min(1.5, t.tilt))) * dt * (o.soft ? 2.5 : 1); t.tilt += t.speed * dt
          if (t.tilt > 1.5) { t.tilt = 1.5; t.speed = t.speed > 2 ? -t.speed * 0.28 : 0 }
        }
      } else {
        t.speed += (-t.tilt * 260 - t.speed * 3.2) * dt; t.tilt += t.speed * dt
        if (Math.abs(t.tilt) + Math.abs(t.speed) < 0.004) t.tilt = t.speed = 0
      }
      changed = true
      q.setFromAxisAngle(axis.set(0, 1, 0), o.facing + t.slide * 5)
      lean.setFromAxisAngle(axis.set(o.dz, 0, -o.dx).normalize(), o.dx || o.dz ? t.tilt : 0)
      const far = t.slide * (2 - t.slide) * 3, y = (slides ? Math.sin(Math.PI * t.slide) * 1.1 + (o.down ? 0.2 * t.slide : 0) : 0)
      m4.compose(p.set(o.x + o.dx * far, y, o.z + o.dz * far), lean.multiply(q), s.setScalar(1))
      this.meshes[o.kind].setMatrixAt(i, m4)
      if (o.kind !== 'lamp') return
      this.heads.setMatrixAt(i, o.down ? m4.clone().scale(s.setScalar(0)) : m4)
      m4.makeScale(o.down || !this.lit ? 0 : 1, 1, o.down || !this.lit ? 0 : 1).setPosition(o.x + Math.sin(o.facing) * 1.7, 0.03, o.z + Math.cos(o.facing) * 1.7)
      this.pools.setMatrixAt(i, m4)
    })
    if (changed) for (const m of this.all) m.instanceMatrix.needsUpdate = true
  }
}
/** A round pool of light on the ground. */
export function pool(colour: number): MeshBasicMaterial { return glow(128, 128, colour, (u, v) => 0.8 * Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2) ** 1.8) }
