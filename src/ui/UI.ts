import { CHURCHES, PLOTS, ringOf, streetAt } from '../world/Parish'
import { drawChart } from '../world/Chart'
import type { Pin } from '../world/Chart'
import { tileAt } from '../world/World'
import { feeling } from '../game/Cargo'
import { face, icons } from '../game/icons'
import type { Control, Input } from '../game/Input'
import { BILLS, SHIFTS } from '../game/Shift'
import type { Bill, Shift } from '../game/Shift'
import { loadBest, loadSteering, saveSteering } from '../game/Storage'
import type { Best, Steering } from '../game/Storage'
import { LOGO } from './logo'

export const clockTime = (s: number) => { const t = Math.floor(s * 10 + 1e-6); return `${Math.floor(t / 600)}:${String(Math.floor(t / 10) % 60).padStart(2, '0')}.${t % 10}` }
const pounds = (n: number) => `£${n.toLocaleString('en-GB')}`
export const billed = (b: Bill) => `${BILLS[b].why}: −${pounds(BILLS[b].cost)}`
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0')
/** ?unlock opens every shift. Never saved. */
export const unlocked = (i: number) => i === 0 || new URLSearchParams(globalThis.location?.search).has('unlock') || !!loadBest(SHIFTS[i - 1].id)
const BREAKS = ['Cake tin', 'Something blue', 'Confetti break', 'Cold buffet', 'Mince pie']
export interface Actions { start(i: number): void; resume(): void; restart(): void; menu(): void; pause(): void; mute(): void; preview(i: number): void; map(): void }
/** A guest who is out of the picture: where to put the marker (px), which way it points (rad), and how they are getting on. */
export interface Chip { x: number; y: number; angle: number; status: string; colour: number }

function chart(canvas: HTMLCanvasElement, t: number, names: boolean, shift: Shift) {
  const v = shift.vehicle, goal = shift.goal
  const pins: Pin[] = shift.convoy.guests.filter(g => g.state !== 'waiting' && g.state !== 'lost').map(g => ({ x: g.x, z: g.z, name: '', kind: 'guest' }))
  for (const j of shift.waiting) pins.push({ ...j.bay, name: j.def.kind === 'guests' ? `${PLOTS[j.def.at].name}: ${j.def.n} guests` : `${PLOTS[j.def.at].name}: ${j.def.kind}`, kind: 'pickup' })
  if (goal) pins.push({ ...ringOf(shift.church), name: shift.church.name, kind: 'church' })
  for (const g of shift.convoy.lost) pins.push({ x: g.x, z: g.z, name: 'Lost guest', kind: 'lost' })
  drawChart(canvas, t, names, { x: v.position.x, z: v.position.z, yaw: v.yaw }, pins)
}
const starRow = (stars: boolean[]) => `<span class="stars" aria-label="${stars.filter(Boolean).length} of 3 stars">${stars.map(s => `<i class="${s ? 'on' : ''}">${icons.star}</i>`).join('')}</span>`
const pad = (control: Control, label: string, icon: string, text = '') => `<button class="pad ${control}" data-control="${control}" aria-label="${label}">${icon}${text && `<span>${text}</span>`}</button>`

export class UI {
  readonly root = document.createElement('div')
  private $ = <T extends HTMLElement>(s: string) => this.root.querySelector<T>(s)!
  private street = ''
  private toastTimer = 0
  private drawn = 0
  private last: Record<string, string> = {}
  private steering: Steering = loadSteering()

  private actions: Actions
  constructor(parent: HTMLElement, input: Input, actions: Actions) {
    this.actions = actions
    this.root.className = 'ui'
    this.root.innerHTML = `
      <section class="title" aria-label="Title screen">
        <div class="lockup">${LOGO}</div>
        <div class="levels"></div>
        <p class="keys"><span><kbd>← → ↑ ↓</kbd> or <kbd>WASD</kbd> Drive</span><span><kbd>Space</kbd> Handbrake</span><span><kbd>H</kbd> Horn</span><span><kbd>L</kbd> Lights</span><span><kbd>R</kbd> Reset</span><span><kbd>M</kbd> Map</span></p>
      </section>
      <div class="markers" aria-hidden="true"></div>
      <section class="hud" aria-label="Shift">
        <div class="card time"><b>0:00.0</b><span class="vicar"></span><span class="bill"></span></div>
        <div class="order">
          <div class="card wedding"><b></b><span></span></div>
          <div class="card cake" hidden><b>Cake</b><span class="tiers"><i></i><i></i><i></i></span><i class="meter" aria-label="How far it is leaning"><i></i></i></div>
          <div class="card bride" hidden><span class="face"></span><b>Bride</b><i class="meter" aria-label="How calm she is"><i></i></i></div>
          <div class="card convoy" hidden><b>Guests</b><span class="cars"></span><span class="astray"></span></div>
        </div>
        <button class="sign" aria-label="Open the map"></button>
        <button class="mini" aria-label="Open the map"><canvas width="216" height="168"></canvas></button>
        <div class="toast" role="status" aria-live="polite"></div>
      </section>
      <nav class="tools" aria-label="Game controls"><button class="map" aria-label="Map">${icons.map}</button><button class="mute"></button><button class="pause" aria-label="Pause">${icons.pause}</button></nav>
      <div class="touch-controls">
        <div class="steer">${pad('left', 'Steer left', icons.left)}${pad('right', 'Steer right', icons.right)}</div>
        <div class="stick" aria-label="Thumbstick: push the way you want to go"><i></i></div>
        <div class="pedals">${pad('handbrake', 'Handbrake', icons.handbrake)}${pad('brake', 'Brake and reverse', icons.down, 'Brake')}${pad('throttle', 'Drive', icons.up, 'Drive')}</div>
        ${pad('reset', 'Reset the truck', icons.reset)}
      </div>
      <section class="sheet paused" aria-label="Paused" hidden><div>
        <h2></h2>
        <button class="big resume">${icons.play} Carry on</button>
        <button class="big plain restart">${icons.reset} Restart shift</button>
        <fieldset class="steering"><legend>Steering</legend>${(['buttons', 'stick'] as const).map(s => `<label><input type="radio" name="steering" value="${s}"><span>${s === 'stick' ? 'Thumbstick' : 'Buttons'}</span></label>`).join('')}</fieldset>
        <button class="link menu">Clock off</button>
      </div></section>
      <section class="sheet chart" aria-label="Map of the town" hidden><div>
        <div class="scroll"><canvas></canvas></div>
        <p class="legend"><span class="pickup">Collect</span><span class="church">Church</span><span class="guest">Guest</span><span class="lost">Lost</span></p>
        <button class="big closemap">${icons.play} Back to the road</button>
      </div></section>
      <section class="sheet results" aria-label="Results" hidden><div>
        <h2></h2>
        <p class="why"></p>
        <ol class="won"></ol>
        <dl></dl>
        <button class="big next"></button>
        <button class="big plain restart">${icons.reset} Work it again</button>
        <button class="link menu">Clock off</button>
      </div></section>`
    parent.append(this.root)
    this.root.querySelectorAll<HTMLElement>('[data-control]').forEach(el => input.bind(el, el.dataset.control as Control))
    input.bindStick(this.$('.stick'))
    const on = (s: string, f: () => void) => this.root.querySelectorAll(s).forEach(el => el.addEventListener('click', f))
    on('.resume', actions.resume); on('.map', actions.map); on('.closemap', actions.map); on('.sign', actions.map); on('.mini', actions.map)
    on('.restart', actions.restart); on('.menu', actions.menu); on('.pause', actions.pause); on('.mute', actions.mute)
    this.root.querySelectorAll<HTMLInputElement>('[name=steering]').forEach(el => { el.checked = el.value === this.steering; el.addEventListener('change', () => { this.steering = el.value as Steering; saveSteering(this.steering); this.applySteering() }) })
    this.applySteering()
    const touch = () => document.body.classList.add('touch')
    if (matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).get('touch') === '1') touch()
    addEventListener('touchstart', touch, { once: true, passive: true })
    this.root.addEventListener('contextmenu', e => e.preventDefault())
  }
  private applySteering() { document.body.classList.toggle('sticks', this.steering === 'stick') }

  private screen(name: 'title' | 'playing' | 'paused' | 'chart' | 'results') {
    document.body.dataset.screen = name
    this.$('.paused').hidden = name !== 'paused'; this.$('.results').hidden = name !== 'results'; this.$('.sheet.chart').hidden = name !== 'chart'
    this.$('.title').inert = name !== 'title'
  }
  title() {
    this.screen('title')
    const list = this.$('.levels')
    list.innerHTML = SHIFTS.map((s, i) => {
      const best = loadBest(s.id), free = unlocked(i)
      return `<button class="level ${s.id}" ${free ? '' : 'disabled'}><b>${s.name}</b><small>${free ? best ? `best ${clockTime(best.time)}` : `beat ${clockTime(s.par)}` : `Finish ${SHIFTS[i - 1].name} first`}</small>${free ? starRow(best?.stars ?? [false, false, false]) : `<span class="lock">${icons.lock}</span>`}</button>`
    }).join('')
    list.querySelectorAll('button').forEach((el, i) => {
      el.addEventListener('click', () => this.actions.start(i))
      if (!el.disabled) for (const type of ['pointerenter', 'focus']) el.addEventListener(type, () => this.actions.preview(i))
    })
  }
  play(shift: Shift) { this.street = ''; this.drawn = 0; this.update(shift); this.screen('playing'); if (document.activeElement instanceof HTMLElement) document.activeElement.blur() }
  /** A new shift: nothing left over from the last. */
  fresh() { this.toast(''); this.last = {}; this.$('.markers').innerHTML = '' }
  pause(index: number) { this.$('.paused h2').textContent = BREAKS[index]; this.screen('paused'); this.$('.resume').focus({ preventScroll: true }) }
  chart(shift: Shift) {
    this.screen('chart')
    const scroll = this.$('.chart .scroll'), canvas = scroll.querySelector('canvas')!, ratio = Math.min(2, devicePixelRatio)
    const t = Math.max(18, Math.floor(Math.min(scroll.clientWidth / 27, (innerHeight - 190) / 21))), v = shift.vehicle
    canvas.width = 27 * t * ratio; canvas.height = 21 * t * ratio; canvas.style.width = `${27 * t}px`
    chart(canvas, t * ratio, true, shift)
    scroll.scrollTo(v.position.x * t / 10 - scroll.clientWidth / 2, v.position.z * t / 10 - scroll.clientHeight / 2)
    this.$('.closemap').focus({ preventScroll: true })
  }
  results(index: number, shift: Shift, stars: boolean[], best: Best | null, record: boolean, onStar: (i: number) => void) {
    this.screen('results')
    const def = shift.def, failed = !!shift.failed, next = !failed && index + 1 < SHIFTS.length, el = this.$('.results')
    el.querySelector('h2')!.textContent = failed ? 'Wedding off' : shift.unspoilt ? 'Perfect day!' : 'Married, anyway'
    el.querySelector('.why')!.textContent = shift.failed
    el.querySelector('.won')!.innerHTML = ['All wed', `Under ${clockTime(def.par)}`, 'Nothing spoilt'].map((t, i) => `<li class="${stars[i] ? 'on' : ''}" style="--i:${i}"><i>${icons.star}</i>${t}</li>`).join('')
    el.querySelector('dl')!.innerHTML = [
      ['Time', `${clockTime(shift.time)}${record ? ' <mark>New best</mark>' : ''}`], ...(!best || record || best.time === shift.time ? [] : [['Best', clockTime(best.time)]]),
      ...shift.tiersSent ? [['Cake tiers arrived', `${shift.tiersArrived} of ${shift.tiersSent}`]] : [],
      ...shift.brides || shift.bride ? [['The bride', { happy: 'Smiling', fine: 'A bit shaken', upset: 'Cross', crying: 'In tears' }[feeling(shift.calmest)]]] : [],
      ...shift.convoy.guests.length ? [['Guests in their places', `${shift.delivered} of ${shift.convoy.guests.length}`], ['Guests lost on the way', shift.strayed]] : [],
      ...(Object.keys(BILLS) as Bill[]).filter(b => shift.hits[b]).map(b => [BILLS[b].why, `${shift.hits[b]} × ${pounds(BILLS[b].cost)}`]),
      ['The bill', pounds(shift.owed)],
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')
    const button = el.querySelector<HTMLButtonElement>('.next')!
    button.hidden = !next
    button.innerHTML = next ? `${icons.play} ${SHIFTS[index + 1].name}` : ''
    button.onclick = () => this.actions.start(index + 1)
    stars.forEach((s, i) => { if (s) setTimeout(() => { if (document.body.dataset.screen === 'results') onStar(i) }, 350 + i * 260) })
    el.querySelector<HTMLElement>(next ? '.next' : '.restart')!.focus({ preventScroll: true })
  }
  muted(on: boolean) { const b = this.$('.mute'); b.innerHTML = on ? icons.muted : icons.sound; b.setAttribute('aria-label', on ? 'Unmute' : 'Mute') }
  toast(text: string, warn = false) {
    const el = this.$('.toast')
    clearTimeout(this.toastTimer)
    el.className = 'toast'; void el.offsetWidth
    el.textContent = text; if (!text) return
    el.classList.add('show'); el.classList.toggle('warn', warn)
    this.toastTimer = window.setTimeout(() => el.classList.remove('show'), 1800 + text.length * 30)
  }
  /** A price, floating up from where the damage was done (px). */
  pop(x: number, y: number, text: string) {
    const el = document.createElement('span')
    el.className = 'pop'; el.textContent = text; el.style.left = `${x}px`; el.style.top = `${y}px`
    this.$('.markers').append(el); setTimeout(() => el.remove(), 1300)
  }
  /** Arrows at the edge of the picture for guests who are out of it. */
  chips(list: Chip[]) {
    const box = this.$('.markers'), all = box.querySelectorAll<HTMLElement>('.chip')
    for (let i = all.length; i < list.length; i++) box.insertAdjacentHTML('beforeend', `<span class="chip"><i></i>${icons.car}<b></b></span>`)
    box.querySelectorAll<HTMLElement>('.chip').forEach((el, i) => {
      const c = list[i]
      el.hidden = !c
      if (!c) return
      el.style.translate = `${c.x}px ${c.y}px`; el.style.setProperty('--turn', `${c.angle}rad`); el.style.color = hex(c.colour)
      if (el.dataset.status !== c.status) { el.dataset.status = c.status; el.querySelector('b')!.textContent = c.status === 'lost' ? 'Lost' : '' }
    })
  }
  private text(selector: string, text: string) { const el = this.$(selector); if (el.textContent !== text) el.textContent = text }
  private html(selector: string, html: string) { if (this.last[selector] !== html) { this.last[selector] = html; this.$(selector).innerHTML = html } }
  /** Called every frame; only touches the page when something has changed. */
  update(shift: Shift) {
    this.text('.time b', clockTime(shift.time))
    const left = shift.def.par - shift.time
    this.text('.vicar', left >= 0 ? `Vicar ${Math.floor(Math.ceil(left) / 60)}:${String(Math.ceil(left) % 60).padStart(2, '0')}` : 'Running late')
    this.$('.vicar').classList.toggle('late', left < 15)
    this.text('.bill', shift.owed ? `−${pounds(shift.owed)}` : '')
    const job = shift.waiting[0], cars = shift.convoy.guests.filter(g => shift.party.includes(g))
    this.text('.wedding b', Object.values(CHURCHES).includes(shift.church) ? shift.church.name : '')
    this.text('.wedding span', job ? `Collect ${job.def.kind === 'guests' ? `${job.def.n} guest${job.def.n > 1 ? 's' : ''}` : job.def.kind === 'cake' ? 'the cake' : 'the bride'}: ${PLOTS[job.def.at].name}`
      : shift.convoy.lost.length ? 'Go back for your lost guests' : cars.some(g => g.state !== 'parked') || shift.cake || shift.bride ? 'Take them to church' : '')
    const cake = shift.cake, cakeCard = this.$('.card.cake')
    cakeCard.hidden = !cake
    if (cake) {
      cakeCard.querySelectorAll('.tiers i').forEach((t, i) => t.classList.toggle('gone', i < 3 - cake.tiers))
      cakeCard.style.setProperty('--left', `${Math.min(100, Math.round(cake.lean * 100))}%`); cakeCard.classList.toggle('low', cake.lean > 0.7)
    }
    const bride = shift.bride, brideCard = this.$('.card.bride')
    brideCard.hidden = !bride
    if (bride) {
      this.html('.face', face(feeling(bride.calm)))
      brideCard.style.setProperty('--left', `${Math.round(bride.calm)}%`); brideCard.classList.toggle('low', bride.calm < 50)
    }
    const convoy = this.$('.card.convoy'), lost = shift.convoy.lost.length
    convoy.hidden = !cars.length
    // In the order they are following, then everybody else.
    const order = [...shift.convoy.chain, ...cars.filter(g => !shift.convoy.chain.includes(g))].filter(g => cars.includes(g))
    this.html('.cars', order.map(g => `<i class="${shift.convoy.status(g)}" style="--car:${hex(g.colour)}">${icons.car}</i>`).join(''))
    this.text('.astray', lost ? `${lost} lost` : '')
    convoy.classList.toggle('low', !!lost)
    const v = shift.vehicle, [c, r] = tileAt(v.position.x, v.position.z), street = streetAt(c, r)
    if (street !== this.street) { this.street = street; this.$('.sign').innerHTML = street && `<b>${street}</b>` }
    // The little map, a few times a second.
    const now = performance.now()
    if (now - this.drawn < 90) return
    this.drawn = now
    chart(this.$<HTMLButtonElement>('.mini').querySelector('canvas')!, 8, false, shift)
  }
}
