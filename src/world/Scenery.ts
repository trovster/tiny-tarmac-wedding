import { BufferAttribute, BufferGeometry, CanvasTexture, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Points, ShaderMaterial, SRGBColorSpace, Vector3 } from 'three'
import type { InstancedMesh, Material, Object3D } from 'three'
import { church } from './Churches'
import { at, CHURCHES, COLS, PLOTS, ringOf, ROWS, spotOn, STREETS, TILE } from './Parish'
import type { ChurchId, Plot, Site } from './Parish'
import type { Mood } from './Light'
import { Batch, Grid, seeded, shade, snow, snowy } from './Shapes'
import { pool, Things } from './Things'
import { clock, countryside, lots, park, square, stall, street } from './Town'
import type { Town } from './Town'
import { centre, open, PROPS } from './World'
import type { Tile, World } from './World'

const PAVING = 0xa39a90, RED = 0xdf3b30, CREAM = 0xf3ead6, GRASS = 0x87964f, OUT = 8
const WALLS = [0xf2ead8, 0xf0c9b8, 0xbfd9dc, 0xf3dc9c, 0xd9e2c2, 0xe9b9a4, 0xdcd3e6], ROOFS = [0x8a6d60, 0x6d6670, 0x5d6472, 0x9a5f4c, 0x56657a]
const FACE = [Math.PI / 2, 0, -Math.PI / 2, Math.PI] // the turn that points a model's +z at a plot's road

/** What the weather is doing: `falling` 0 to 1. */
export interface Weather { falling: number; kind: 'none' | 'rain' | 'snow'; festive?: boolean }

/** Everything that isn't a vehicle, a person or a patch the wheels can spoil. Colours are neutral: the light sets the mood. */
export class Scenery {
  readonly root = new Group()
  private snowed = snowy()
  private glass = new MeshLambertMaterial({ vertexColors: true })
  private signs: MeshLambertMaterial[] = []
  private pools: Mesh[] = []
  private things: Things
  private flakes = flakes()
  private festive = new Group()
  private time = 0

  constructor(world: World) {
    const rand = seeded(4711), pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)]
    const grid = () => new Grid(40), kit: Town = { ground: grid(), solid: grid(), glass: grid(), rand, pick }
    const { ground, solid } = kit
    for (let r = -OUT; r < ROWS + OUT; r++) for (let c = -OUT; c < COLS + OUT; c++) {
      const k = at(c, r), t: Tile = [c, r], p = centre(t)
      if (k === 'X') countryside(kit, c, r)
      else if (k === '.') street(kit, t)
      else if (k === 'm' || k === '*') square(kit, t)
      else if (k === ',') green(ground.at(p.x, p.z), rand)
      else if (k !== 'C' && k !== 'y') ground.at(p.x, p.z).quad(shade(PAVING, 0.9), TILE, TILE, 0, 0, 0.01)
    }
    lots(kit)
    park(kit, 190, 80, 15, 15)
    for (const id of Object.keys(CHURCHES) as ChurchId[]) church(kit, id)
    for (const [i, name] of (Object.keys(PLOTS) as Site[]).entries()) home(kit, name, i)
    for (const p of PROPS) (p.kind === 'clock' ? clock : stall)(kit, p)
    this.streetNames()
    this.names()
    this.christmas()
    this.things = new Things(world.things)
    this.root.add(...ground.meshes(this.snowed, false), ...solid.meshes(this.snowed), ...kit.glass.meshes(this.glass, false), this.things.root, this.flakes, this.festive)
  }

  /** Each church's name, painted on its forecourt, and each shop's and house's on its roof. Pools of light by the doors. */
  private names() {
    const board = (text: string, x: number, y: number, z: number, wide: number, back: string, ry = 0) => {
      const m = lettering(text, '#fff6e4', wide, back)
      m.position.set(x, y, z); m.rotation.y = ry; this.signs.push(m.material); this.root.add(m)
    }
    const light = (x: number, z: number, size: number, colour: number) => { const m = new Mesh(new PlaneGeometry(size, size).rotateX(-Math.PI / 2), pool(colour)); m.position.set(x, 0.12, z); this.pools.push(m); this.root.add(m) }
    for (const c of Object.values(CHURCHES)) {
      const p = ringOf(c), text = c.name.toUpperCase()
      board(text, p.x, 0.05, p.z - 7.6, Math.min(10.4, text.length * 0.66), '#4a3b5c')
      light(p.x, p.z - 8, 30, 0xffc27a)
    }
    for (const a of Object.values(PLOTS)) {
      const text = a.name.toUpperCase(), p = spotOn(a, -3.1)
      // Over the road end of the roof, with nothing standing on top of it.
      board(text, p.x, 4.62, p.z, Math.min(8.4, text.length * 0.62), '#7a3a4c')
      const yard = spotOn(a, 2); light(yard.x, yard.z, 14, 0xffd9a0)
    }
  }
  /** Each road's name, painted on the tarmac. */
  private streetNames() {
    for (const s of STREETS) {
      const along = s.row !== undefined, spots: number[] = [], length = s.to - s.from
      for (let i = s.from + 1; i < s.to; i++) {
        const c = along ? i : s.col!, r = along ? s.row! : i
        const straight = along ? !open(c, r - 1) && !open(c, r + 1) : !open(c - 1, r) && !open(c + 1, r)
        if (straight && open(c, r) && (!spots.length || i - spots.at(-1)! >= Math.max(3, Math.min(9, length / 3)))) spots.push(i)
      }
      const text = s.name.toUpperCase()
      for (const i of spots) {
        const m = lettering(text, '#f1e9d6', Math.min(9, text.length * 0.62))
        const x = along ? i : s.col!, z = along ? s.row! : i
        m.position.set(x * TILE + (along ? 0 : 1.9), 0.04, z * TILE + (along ? 1.9 : 0)); if (!along) m.rotation.y = Math.PI / 2
        this.signs.push(m.material); this.root.add(m)
      }
    }
  }
  /** A tree in the square and coloured bulbs round the churches and the houses. */
  private christmas() {
    const b = new Batch(), bulbs = new Batch(), colours = [0xff4a3a, 0xffd23a, 0x4ad06a, 0x4ab0ff], tx = 156, tz = 73
    for (let i = 0; i < 4; i++) b.cone(shade(0x2f6b45, 1 + i * 0.07), 2.8 - i * 0.55, 2.6, { x: tx, y: 0.6 + i * 1.5, z: tz }, 9)
    b.cylinder(0x6d4a33, 0.4, 0.8, { x: tx, z: tz }, 8)
    bulbs.blob(0xffd23a, 0.55, { x: tx, y: 7.9, z: tz })
    for (let i = 0; i < 40; i++) { const y = 1 + i / 40 * 5.5, a = i * 2.4, r = 2.7 - i / 40 * 2.1; bulbs.blob(colours[i % 4], 0.22, { x: tx + Math.cos(a) * r, y, z: tz + Math.sin(a) * r }, 0) }
    for (const c of Object.values(CHURCHES)) { const p = ringOf(c); for (let i = 0; i < 24; i++) bulbs.blob(colours[i & 3], 0.22, { x: p.x - 13.8 + i * 1.2, y: 1.05, z: p.z - 10.4 }, 0) }
    for (const [n, a] of Object.values(PLOTS).entries()) for (let i = 0; i < 11; i++) { const p = spotOn(a, -0.4, -3.6 + i * 0.72); bulbs.blob(colours[(i + n) & 3], 0.17, { x: p.x, y: 2.75, z: p.z }, 0) }
    this.festive.add(b.mesh(this.snowed), bulbs.mesh(new MeshBasicMaterial({ vertexColors: true }), false))
  }

  mood(m: Mood, weather: Weather) {
    const glow = m.glow
    this.glass.color.set(glow ? 0x6b5a48 : 0xffffff); this.glass.emissive.set(0xffb04a).multiplyScalar(glow)
    for (const s of this.signs) s.emissive.setScalar(glow * 0.6)
    for (const pool of this.pools) { pool.visible = glow > 0; (pool.material as MeshBasicMaterial).opacity = glow ** 2 * 0.6 }
    this.things.mood(glow)
    snow.value = weather.kind === 'snow' ? 0.85 : 0
    const f = this.flakes.material.uniforms; f.level.value = weather.falling; f.rain.value = weather.kind === 'rain' ? 1 : 0
    this.festive.visible = !!weather.festive
  }
  /** focus: what the camera is looking at. */
  update(dt: number, focus: Vector3) {
    this.time += dt
    this.things.update(dt)
    const u = this.flakes.material.uniforms; u.time.value = this.time; u.at.value.copy(focus)
  }
}

/** The green: mown grass you can drive across, if you don't mind who follows. */
function green(b: Batch, rand: () => number) {
  b.quad(shade(GRASS, 0.98 + rand() * 0.06), TILE, TILE, 0, 0, 0.012)
  for (let i = 0; i < 4; i++) b.quad(shade(GRASS, 1.08), 1.2, TILE, -3.8 + i * 2.5, 0, 0.014)
  for (let i = 0; i < 9; i++) b.disc([0xf0ead6, 0xe8d9a0, 0xd9a6b8][i % 3], 0.14, (rand() - 0.5) * 9, (rand() - 0.5) * 9, 0.018, 5)
}

/** A plot where something is collected: the building at the back, and in front a yard with no fence, for cars to leave by. */
function home(kit: Town, name: Site, n: number) {
  const a: Plot = PLOTS[name], { solid, ground, glass, rand } = kit, p = centre([a.col, a.row]), b = solid.put(p, FACE[a.face]), g = glass.put(p, FACE[a.face]), floor = ground.put(p, FACE[a.face])
  const wall = WALLS[n % WALLS.length], roof = ROOFS[n % ROOFS.length]
  floor.box(shade(0xb9ad94, 0.96 + rand() * 0.08), 10, 0.03, 10)
  for (const s of [-1, 1]) b.box(shade(0x5f7440, 0.9 + rand() * 0.2), 0.5, 0.9, 9.4, { x: s * 4.7 })
  b.box(shade(0x5f7440, 0.9), 9.4, 0.9, 0.5, { z: -4.75 })
  // The building, its roof flat enough to carry its name.
  b.box(wall, 8.6, 3.6, 3.8, { z: -2.7 }).box(roof, 9, 0.5, 4.2, { y: 3.6, z: -2.7 }).box(shade(roof, 0.75), 9.2, 0.25, 4.4, { y: 3.6, z: -2.7 })
  b.box(0x8a5f7a, 1.1, 2.1, 0.12, { z: -0.76 })
  for (const x of [-2.8, 2.8]) g.box(0x54707f, 1.7, 1.3, 0.12, { x, y: 1, z: -0.78 })
  const stripes = (c: number) => { for (let i = 0; i < 12; i++) b.box(i % 2 ? CREAM : c, 0.72, 0.08, 1.2, { x: -3.96 + i * 0.72, y: 2.6, z: -0.25, rx: 0.34 }) }
  if (name === 'bakery') { stripes(0xe05a86); b.cylinder(0xf7e8d0, 0.8, 0.8, { x: 3.4, y: 4.2, z: -3.4 }, 12).blob(0xf49ac1, 0.85, { x: 3.4, y: 5.1, z: -3.4, sy: 0.7 }, 2).blob(RED, 0.25, { x: 3.4, y: 5.8, z: -3.4 }, 1) }
  else if (name === 'pub') { stripes(0x2f6b45); for (const x of [-3.2, 3.2]) b.box(0x8a6238, 1.6, 0.6, 0.8, { x, z: -0.2 }); b.box(0x5b4636, 0.15, 3.4, 0.15, { x: 4.4, z: -0.4 }).box(0xffbe3d, 1.1, 0.9, 0.12, { x: 4.4, y: 2.6, z: -0.4 }) }
  else if (name === 'tearoom') { stripes(0x4fb0c9); for (const x of [-3.4, 3.4]) b.cylinder(CREAM, 0.8, 0.1, { x, y: 0.9, z: -0.1 }, 10).box(0x5b4636, 0.1, 0.9, 0.1, { x, z: -0.1 }) }
  else if (name === 'scouts') b.cylinder(CREAM, 0.08, 6, { x: -4.3, z: -0.4 }, 6).box(0x8456b8, 1.4, 0.9, 0.08, { x: -3.6, y: 5, z: -0.4 })
  else if (name === 'club') for (let i = 0; i < 5; i++) b.blob(0x26272d, 0.26, { x: -3.6 + i * 0.55, y: 0.25, z: -0.2 }, 1)
  else for (const x of [-3.6, 3.6]) { b.box(0x7a5a40, 1.4, 0.5, 0.6, { x, z: -0.45 }); for (let i = 0; i < 4; i++) b.blob(i % 2 ? 0xe05a86 : 0xffbe3d, 0.18, { x: x - 0.45 + i * 0.3, y: 0.65, z: -0.45 }, 1) } // window boxes
  if (name === 'nan' || name === 'flat' || name === 'cottage') for (const [x, c] of [[-4.2, 0xf49ac1], [4.2, 0xffffff]] as const) b.box(CREAM, 0.06, 1.6, 0.06, { x, z: -0.5 }).blob(c, 0.4, { x, y: 2, z: -0.5, sy: 1.25 }, 1) // balloons: somebody is getting married
}

/** Lettering lying flat: painted on the road, or on a board if it has a `back`. */
export function lettering(text: string, colour: string, width: number, back?: string) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, font = 'italic 900 120px Barlow, sans-serif'
  ctx.font = font; canvas.width = Math.ceil(ctx.measureText(text).width * 1.04) + 70; canvas.height = 150
  const map = new CanvasTexture(canvas), draw = () => {
    ctx.clearRect(0, 0, canvas.width, 150)
    if (back) { ctx.fillStyle = back; ctx.fillRect(0, 0, canvas.width, 150) }
    ctx.font = font; ctx.fillStyle = colour; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillText(text, canvas.width / 2, 80, canvas.width - 40)
    map.needsUpdate = true
  }
  map.colorSpace = SRGBColorSpace; map.anisotropy = 8
  draw(); void document.fonts.load(font).then(draw) // again once the font has arrived, if it hadn't
  const material = new MeshLambertMaterial({ map, transparent: !back, emissive: 0, emissiveMap: map })
  return new Mesh(new PlaneGeometry(width, width * canvas.height / canvas.width).rotateX(-Math.PI / 2), material)
}

/** Falling snow or rain: a box of dots that goes wherever the camera does, and wraps round so that nobody can tell. */
function flakes() {
  const n = 1100, rand = seeded(91), g = new BufferGeometry(), box = 90
  g.setAttribute('position', new BufferAttribute(Float32Array.from({ length: n * 3 }, () => rand() * box), 3))
  g.setAttribute('kind', new BufferAttribute(Float32Array.from({ length: n }, () => rand()), 1))
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, level: { value: 0 }, rain: { value: 0 }, at: { value: new Vector3() } },
    vertexShader: `uniform float time, level, rain; uniform vec3 at; attribute float kind; varying float a, wet;
      void main() {
        vec3 p = position + mix(vec3(time * 1.6 + sin(time * 0.9 + kind * 40.0) * 0.9, -time * (3.0 + kind * 2.5), time * 0.7), vec3(time * 3.0, -time * (24.0 + kind * 6.0), time * 1.2), rain);
        p.xz = mod(p.xz - at.xz, ${box}.0) - ${box / 2}.0 + at.xz; p.y = at.y + mod(p.y, 34.0);
        a = kind < level ? mix(0.85, 0.5, rain) : 0.0; wet = rain;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        gl_PointSize = projectionMatrix[1][1] * mix(90.0 + 90.0 * kind, 300.0, rain) / gl_Position.w;
      }`,
    fragmentShader: `varying float a, wet; void main() {
        if (a == 0.0) discard;
        vec2 c = gl_PointCoord - 0.5;
        float d = wet > 0.5 ? max(abs(c.x - c.y * 0.12) * 18.0, abs(c.y) * 2.0) : length(c) * 2.0;
        gl_FragColor = vec4(mix(vec3(0.95, 0.97, 1.0), vec3(0.7, 0.8, 1.0), wet), a * smoothstep(1.0, 0.45, d)); }`,
  })
  const p = new Points(g, m)
  p.frustumCulled = false; p.renderOrder = 6
  return p
}

export function dispose(o: Object3D) {
  o.traverse(c => { const m = c as Mesh; m.geometry?.dispose(); (m as InstancedMesh).isInstancedMesh && (m as InstancedMesh).dispose(); for (const x of [m.material ?? []].flat() as Material[]) { (x as MeshBasicMaterial).map?.dispose(); x.dispose() } })
}
