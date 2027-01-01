import { at, CHURCHES, COLS, ringOf, ROWS, STREETS, TILE } from './Parish'
import { open } from './World'

export interface Spot { x: number; z: number; yaw: number }
/** Something to find: what it is says its colour. */
export interface Pin { x: number; z: number; name: string; kind: 'pickup' | 'church' | 'lost' | 'guest' }
const PIN = { pickup: '#a8457a', church: '#b8860b', lost: '#d12f25', guest: '#1f8a4c' }

/** The town on a canvas, `t` pixels to a tile. With names: every street and church, and what each pin is. */
export function drawChart(canvas: HTMLCanvasElement, t: number, names: boolean, truck: Spot, pins: Pin[]) {
  const c = canvas.getContext('2d')!, k = t / TILE
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    const key = at(col, row)
    c.fillStyle = key === ',' ? '#b5cf8c' : open(col, row) ? '#fffaf0' : key === 'C' ? '#c9b8d6' : key === 'p' ? '#b5cf8c' : '#d9cfbc'
    c.fillRect(col * t, row * t, t + 0.5, t + 0.5)
  }
  c.textAlign = 'center'; c.textBaseline = 'middle'
  /** A name on a label. */
  const label = (u: number, v: number, text: string, colour: string, ink = '#fff', size = 0.78) => {
    c.font = `italic 900 ${t * size}px Barlow, sans-serif`
    const wide = c.measureText(text).width + t * 0.4, x = u && Math.min(COLS * t - wide / 2, Math.max(wide / 2, u)) // (streets are drawn about their own middle, at 0)
    c.fillStyle = colour; c.fillRect(x - wide / 2, v - t * size * 0.65, wide, t * size * 1.3); c.fillStyle = ink; c.fillText(text, x, v + t * 0.05)
  }
  if (names) {
    for (const s of STREETS) {
      const along = s.row !== undefined, mid = (s.from + s.to) / 2
      const down = s.col! > 18 ? 2 : 5.9 // clear of the churches' names
      c.save()
      c.translate(((along ? mid : s.col!) + 0.5) * t, ((along ? s.row! : mid + down) + 0.5) * t); if (!along) c.rotate(-Math.PI / 2)
      label(0, 0, s.name, '#fffaf0', '#7a4a2a', 0.64)
      c.restore()
    }
    for (const ch of Object.values(CHURCHES)) label((ch.col + 1.5) * t, (ch.row + 1) * t, ch.name, '#4a3b5c')
  }
  const dot = (x: number, z: number, r: number, colour: string) => {
    c.fillStyle = colour; c.strokeStyle = '#1d1e23'; c.lineWidth = Math.max(1, r * 0.22)
    c.beginPath(); c.arc(x * k + t / 2, z * k + t / 2, r, 0, Math.PI * 2); c.fill(); c.stroke()
  }
  // A small cross on each church, for the little map.
  for (const ch of Object.values(CHURCHES)) {
    const p = ringOf(ch), u = p.x * k + t / 2, v = p.z * k + t / 2 - t * 2, s = t * (names ? 0.2 : 0.35)
    if (!names) { c.fillStyle = '#4a3b5c'; c.fillRect(u - s / 2, v - s * 1.6, s, s * 3.4); c.fillRect(u - s * 1.5, v - s * 0.8, s * 3, s) }
  }
  for (const p of pins) dot(p.x, p.z, p.kind === 'guest' ? (names ? t * 0.35 : t * 0.6) : names ? t * 0.6 : t * 1.2, PIN[p.kind])
  if (names) for (const [i, p] of pins.entries()) if (p.kind !== 'guest' && !pins.slice(0, i).some(o => o.name === p.name && Math.hypot(o.x - p.x, o.z - p.z) < 40)) label(p.x * k + t / 2, p.z * k + t / 2 + (p.kind === 'church' ? t * 0.9 : -t * 1.15), p.kind === 'church' ? 'Stop here' : p.name, PIN[p.kind])
  c.save()
  c.translate(truck.x * k + t / 2, truck.z * k + t / 2); c.rotate(-truck.yaw)
  const s = Math.max(9, t * 0.8)
  c.fillStyle = '#1d1e23'; c.strokeStyle = '#fff'; c.lineWidth = 2
  c.beginPath(); c.moveTo(0, s); c.lineTo(s * 0.7, -s * 0.7); c.lineTo(0, -s * 0.3); c.lineTo(-s * 0.7, -s * 0.7); c.closePath(); c.fill(); c.stroke()
  c.restore()
}
