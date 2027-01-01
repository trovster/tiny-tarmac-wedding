/**
 * The two things that ride on the truck and mind how it is driven. Each is told how the truck is accelerating, forwards and to
 * its left (m/s²), and feels the opposite.
 */
import { clamp } from '../world/Ground'

/** `out`: how far the stack can lean before the top tier goes. `slide`: the push that starts it moving on the bed (m/s²). */
export const CAKE = { out: 0.46, slide: 3.5, rail: 0.5, grace: 3 }
export class Cake {
  tiers = 3
  /** How far the stack leans, to the truck's left and forwards, and how fast that is changing. */
  u = 0; v = 0; du = 0; dv = 0
  /** How far it has slid across the bed (m). */
  x = 0; z = 0
  /** Seconds after losing a tier in which nothing else can happen. */
  safe = 0
  /** The most it has leant, 0 to 1 of the way out. */
  worst = 0
  get lean() { return Math.hypot(this.u, this.v) / CAKE.out }
  /** Returns true if a tier has just gone. */
  step(dt: number, forward: number, left: number) {
    this.du += (-left * 0.32 - this.u * 5 - this.du * 1.9) * dt; this.dv += (-forward * 0.32 - this.v * 5 - this.dv * 1.9) * dt
    this.u += this.du * dt; this.v += this.dv * dt
    // It slides when pushed hard, and creeps back to the middle when it is left alone.
    const push = Math.hypot(forward, left), go = push > CAKE.slide ? (push - CAKE.slide) * 0.35 / push : 0
    this.x = clamp(this.x + (-left * go - this.x * 0.35) * dt, -CAKE.rail, CAKE.rail); this.z = clamp(this.z + (-forward * go - this.z * 0.35) * dt, -CAKE.rail, CAKE.rail)
    this.safe -= dt
    if (this.safe <= 0) this.worst = Math.max(this.worst, this.lean)
    if (this.safe > 0 || this.lean < 1 || !this.tiers) return false
    this.tiers--; this.safe = CAKE.grace; this.u *= 0.2; this.v *= 0.2; this.du = this.dv = 0
    return true
  }
  /** A bang from something solid (m/s). */
  knock(speed: number) { this.du += Math.sign(this.u || 1) * speed * 0.3; this.dv -= speed * 0.2 }
}

/** How hard she can be thrown about before she minds (m/s²). */
const COMFORT = 3.6
export type Feeling = 'happy' | 'fine' | 'upset' | 'crying'
export const feeling = (calm: number): Feeling => calm >= 75 ? 'happy' : calm >= 50 ? 'fine' : calm >= 25 ? 'upset' : 'crying'
export class Bride {
  calm = 100
  lowest = 100
  /** Which way she is being thrown, for drawing. */
  sway = 0
  /** rough: on the grass. Returns how she feels. */
  step(dt: number, forward: number, left: number, rough: boolean) {
    const push = Math.hypot(forward, left)
    this.sway += (clamp(-left * 0.04, -0.35, 0.35) - this.sway) * Math.min(1, dt * 6)
    const upset = Math.max(0, push - COMFORT) * 6 + (rough ? 7 : 0)
    this.calm = clamp(this.calm + (upset ? -upset : push < 2 ? 2.5 : 0) * dt, 0, 100)
    this.lowest = Math.min(this.lowest, this.calm)
    return feeling(this.calm)
  }
  jolt(amount: number) { this.calm = Math.max(0, this.calm - amount); this.lowest = Math.min(this.lowest, this.calm) }
}
