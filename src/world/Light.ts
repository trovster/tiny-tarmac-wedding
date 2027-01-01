import { Color, DirectionalLight, HemisphereLight, PCFShadowMap, Vector3 } from 'three'
import type { Scene, WebGLRenderer } from 'three'

/** The light for a time of day. `from` is where the sun (or the moon) is; `haze` tints the edges of the picture (style.css). glow: how lit up everything is, 0 to 1. */
export interface Mood { sun: number; power: number; from: [number, number, number]; sky: number; earth: number; fill: number; back: number; glow: number; haze: number }

export class Light {
  /** The time of day last set, for scripts that draw the county. */
  current?: Mood
  private sun = new DirectionalLight()
  private sky = new HemisphereLight()
  private from = new Vector3()
  private scene: Scene
  constructor(scene: Scene, renderer: WebGLRenderer) {
    this.scene = scene
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap
    this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(2048)
    this.sun.shadow.normalBias = 0.05; this.sun.shadow.bias = -0.0004; this.sun.shadow.radius = 1
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 170
    scene.background = new Color()
    scene.add(this.sun, this.sun.target, this.sky)
  }
  set(m: Mood) {
    this.current = m
    this.sun.color.set(m.sun); this.sun.intensity = m.power; this.from.set(...m.from).normalize()
    this.sky.color.set(m.sky); this.sky.groundColor.set(m.earth); this.sky.intensity = m.fill
    ;(this.scene.background as Color).set(m.back)
    document.documentElement.style.setProperty('--haze', '#' + m.haze.toString(16).padStart(6, '0'))
  }
  /** Keeps the shadows sharp by covering only what can be seen. Moves in whole texels so edges don't crawl. */
  follow(focus: Vector3, reach: number) {
    const c = this.sun.shadow.camera, size = Math.ceil(reach / 4) * 4, texel = size * 2 / 2048
    if (c.right !== size) { c.right = c.top = size; c.left = c.bottom = -size; c.updateProjectionMatrix() }
    this.sun.target.position.set(Math.round(focus.x / texel) * texel, focus.y, Math.round(focus.z / texel) * texel)
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.from, 85)
  }
}
