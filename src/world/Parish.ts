/**
 * The town and its churches, in Tiny Tarmac: Where's the Fire?'s map format. One character per 10 m tile,
 * north up, with the truck keeping left. Every edge is built up, so there is always something to see to stop at.
 *
 * Open (you can drive on it)
 *   .  town road: tarmac, with pavements along closed sides
 *   m  the market square        y  a church's forecourt        ,  the green: drive on it and it churns
 *
 * Closed (solid)
 *   #  built up: houses, shops, offices, gardens
 *   C  a church and its churchyard     p  a park     *  the middle of the square (the clock)
 *   X  fields (outside the map only)
 */
export const MAP = [
  '###########################',
  '###########################',
  '#.........................#',
  '#.CCC.###.,,,.###.CCC.###.#',
  '#.CCC.###.,,,.###.CCC.###.#',
  '#.yyy.###.,,,.###.yyy.###.#',
  '#.........................#',
  '#.###.CCC.###.mmm.ppp.###.#',
  '#.###.CCC.###.m*m.ppp.###.#',
  '#.###.yyy.###.mmm.ppp.###.#',
  '#.........................#',
  '#.###.###.CCC.###.,,,.###.#',
  '#.###.###.CCC.###.,,,.###.#',
  '#.###.###.yyy.###.,,,.###.#',
  '#.........................#',
  '#.###.###.###.###.###.CCC.#',
  '#.###.###.###.###.###.CCC.#',
  '#.###.###.###.###.###.yyy.#',
  '#.........................#',
  '###########################',
  '###########################',
]
export const TILE = 10
export const COLS = MAP[0].length, ROWS = MAP.length

/** The letter at a tile. Outside the map the town gives way to fields. */
export const at = (col: number, row: number) => MAP[row]?.[col] ?? 'X'
export const isOpen = (k: string) => '.,my'.includes(k)

/** East, south, west, north: turning right adds one. */
export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const
export type Dir = 0 | 1 | 2 | 3
const S = 1, N = 3

/** A named road: painted on the ground, on the map and at the top of the screen. It runs along `row` from `from` to `to`, or down `col`. */
export interface Street { name: string; row?: number; col?: number; from: number; to: number }
export const STREETS: Street[] = [
  { name: 'Bell Lane', row: 2, from: 1, to: 25 },
  { name: 'Confetti Row', row: 6, from: 1, to: 25 },
  { name: 'High Street', row: 10, from: 1, to: 25 },
  { name: 'Posy Parade', row: 14, from: 1, to: 25 },
  { name: 'Marzipan Road', row: 18, from: 1, to: 25 },
  { name: 'Ring Road', col: 1, from: 2, to: 18 },
  { name: 'Veil Walk', col: 5, from: 2, to: 18 },
  { name: 'Aisle Street', col: 9, from: 2, to: 18 },
  { name: 'Toast Hill', col: 13, from: 2, to: 18 },
  { name: 'Garter Grove', col: 17, from: 2, to: 18 },
  { name: 'Trifle Way', col: 21, from: 2, to: 18 },
  { name: 'Best Man Close', col: 25, from: 2, to: 18 },
]
export function streetAt(col: number, row: number) {
  return (STREETS.find(s => s.row === row && col >= s.from && col <= s.to) ?? STREETS.find(s => s.col === col && row >= s.from && row <= s.to))?.name ?? ''
}

/** The churches, each three tiles by three: the building, and in front of it (south) the forecourt. `col`, `row` is its north-west tile. */
export type ChurchId = 'spire' | 'cathedral' | 'round' | 'dome' | 'abbey'
export interface Church { name: string; col: number; row: number }
export const CHURCHES: Record<ChurchId, Church> = {
  spire: { name: 'St Agatha’s', col: 2, row: 3 },
  cathedral: { name: 'The Cathedral', col: 18, row: 3 },
  round: { name: 'The Round Church', col: 6, row: 7 },
  dome: { name: 'St Cuthbert’s Dome', col: 10, row: 11 },
  abbey: { name: 'Quilby Abbey', col: 22, row: 15 },
}
export const churchAt = (col: number, row: number) => Object.values(CHURCHES).find(c => col >= c.col && col < c.col + 3 && row >= c.row && row < c.row + 3)
/** Where to stop at a church: the road in front of its lychgate. */
export const ringOf = (c: Church) => ({ x: (c.col + 1) * TILE, z: (c.row + 3) * TILE })
/** Where guests leave their cars: along both sides of the forecourt, noses to the church. */
export const parkingOf = (c: Church) => [-7.4, 7.4, -10.6, 10.6, -13.8, 13.8].map(x => ({ x: (c.col + 1) * TILE + x, z: (c.row + 2) * TILE + 0.4 }))

/** A closed tile with something on it, facing the road on its `face` side. */
export interface Plot { col: number; row: number; face: Dir; name: string }
const plot = (col: number, row: number, face: Dir, name: string): Plot => ({ col, row, face, name })
/** Where things are collected from. */
export const PLOTS = {
  bakery: plot(15, 13, S, 'The bakery'),
  nan: plot(7, 5, S, 'Nan’s'),
  flat: plot(22, 11, N, 'The flat'),
  cottage: plot(3, 11, N, 'Rose Cottage'),
  pub: plot(7, 13, S, 'The Jolly Vicar'),
  scouts: plot(15, 3, N, 'The Scout hut'),
  tearoom: plot(23, 7, N, 'The tea room'),
  club: plot(3, 15, N, 'The bowls club'),
} as const
export type Site = keyof typeof PLOTS

/** The road tile in front of a plot: stop there. */
export const bayOf = (a: Plot) => ({ x: (a.col + DIRS[a.face][0]) * TILE, z: (a.row + DIRS[a.face][1]) * TILE })
/** A spot on a plot, `out` metres from its middle towards its road and `across` to the side. */
export const spotOn = (a: Plot, out: number, across = 0) => { const [u, v] = DIRS[a.face]; return { x: a.col * TILE + u * out - v * across, z: a.row * TILE + v * out + u * across } }

/** Crossroads with lights. */
export const LIGHTS: [col: number, row: number][] = [[5, 10], [13, 6], [21, 10], [9, 14], [17, 14]]
