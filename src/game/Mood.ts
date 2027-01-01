import type { Mood } from '../world/Light'
import type { Weather } from '../world/Scenery'
import type { ShiftId } from './Shift'

/** The time of day and the weather for each shift. */
export const MOODS: Record<ShiftId, { light: Mood; weather: Weather }> = {
  cake: { light: { sun: 0xffd9a0, power: 2.7, from: [0.85, 0.8, -0.3], sky: 0xc4ccee, earth: 0x8a7468, fill: 1.35, back: 0xd9b58e, glow: 0, haze: 0xf5b870 }, weather: { kind: 'none', falling: 0 } },
  bride: { light: { sun: 0xfff4e0, power: 3, from: [0.25, 1.5, -0.2], sky: 0xbfdcff, earth: 0x9a9468, fill: 1.35, back: 0xb8c890, glow: 0, haze: 0xcfe0a0 }, weather: { kind: 'none', falling: 0 } },
  convoy: { light: { sun: 0xd0d4e8, power: 1.8, from: [-0.8, 0.9, -0.4], sky: 0xb4c0e0, earth: 0x747c86, fill: 2, back: 0x66748e, glow: 0.25, haze: 0x55657e }, weather: { kind: 'rain', falling: 0.55 } },
  day: { light: { sun: 0xffb46a, power: 2.4, from: [-0.9, 0.55, 0.2], sky: 0xb0a8e0, earth: 0x86605c, fill: 1.5, back: 0xc98a6a, glow: 0.35, haze: 0xd9704a }, weather: { kind: 'none', falling: 0 } },
  christmas: { light: { sun: 0xa8c0ff, power: 0.95, from: [0.5, 1.1, -0.5], sky: 0x7c94dc, earth: 0x44507c, fill: 1.35, back: 0x22305e, glow: 1, haze: 0x182450 }, weather: { kind: 'snow', falling: 0.55, festive: true } },
}
