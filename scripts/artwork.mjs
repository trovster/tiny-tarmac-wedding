// Regenerates the brand artwork in public/assets/ from the game's own code: node scripts/artwork.mjs [URL]
// (npm run artwork). Needs `npm run dev` running (default http://127.0.0.1:5173/) and Chrome or Playwright's headless Chromium.
// See docs/artwork.md.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { ICON, LOGO } from '../src/ui/logo.ts'

const ROOT = resolve(import.meta.dirname, '..')
const URL_ = process.argv[2] ?? process.env.ARTWORK_URL ?? 'http://127.0.0.1:5173/'
const OUT = join(ROOT, 'public/assets')
const BG = '#26272d'
const cache = join(homedir(), 'Library/Caches/ms-playwright')
const BIN = [process.env.CHROME_BIN, ...(existsSync(cache) ? readdirSync(cache).filter(d => d.startsWith('chromium_headless_shell-')).map(d => join(cache, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell')) : []), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p))
if (!BIN) throw new Error('No Chrome found: set CHROME_BIN')
for (const d of ['ui', 'img']) mkdirSync(join(OUT, d), { recursive: true })
const profile = mkdtempSync(join(tmpdir(), 'artwork-'))
const chrome = spawn(BIN, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--mute-audio', 'about:blank'], { stdio: 'ignore' })
const done = (code = 0) => { chrome.kill('SIGKILL'); rmSync(profile, { recursive: true, force: true, maxRetries: 4 }); process.exit(code) }
for (let t = 0; !existsSync(join(profile, 'DevToolsActivePort')) || !readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').includes('\n'); t++) {
  if (t > 100) throw new Error('Chrome did not start')
  await new Promise(r => setTimeout(r, 100))
}
const port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]
const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page')
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 0
const pending = new Map()
ws.onmessage = ({ data }) => {
  const msg = JSON.parse(data)
  if (msg.id && pending.has(msg.id)) { const { res, rej } = pending.get(msg.id); pending.delete(msg.id); msg.error ? rej(new Error(msg.error.message)) : res(msg.result) }
}
const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; pending.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })) })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const run = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
  return r.result.value
}
const open = async (url, width, height, transparent = false) => {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  await send('Emulation.setDefaultBackgroundColorOverride', transparent ? { color: { r: 0, g: 0, b: 0, a: 0 } } : {})
  await send('Page.navigate', { url })
  await sleep(500)
}
const shot = async (file, format = 'png', quality) => writeFileSync(join(OUT, file), Buffer.from((await send('Page.captureScreenshot', { format, quality, fromSurface: true })).data, 'base64'))
const page = (html, ...size) => open('data:text/html;charset=utf-8;base64,' + Buffer.from(html).toString('base64'), ...size)
await send('Runtime.enable'); await send('Page.enable')

const face = `@font-face{font-family:Barlow;font-weight:900;font-style:italic;src:url(data:font/woff2;base64,${readFileSync(join(ROOT, 'node_modules/@fontsource/barlow/files/barlow-latin-900-italic.woff2')).toString('base64')})}`

// 1. Icons: the loaded truck, on the brand background, square and full-bleed (iOS and Android apply their own corner masks).
for (const [file, size, fill] of [['favicon-32', 32, 0.94], ['apple-touch-icon', 180, 0.76], ['icon-192', 192, 0.76], ['icon-512', 512, 0.76]]) {
  await page(`<style>${face}</style><body style="margin:0;background:${BG};display:grid;place-items:center;height:100vh"><svg style="width:${fill * 100}%;overflow:visible" viewBox="0 -20 256 196">${ICON}</svg>`, size, size)
  await sleep(200) // the font
  await shot(`ui/${file}.png`)
}

// 2. Logo: the title lockup, on its own and transparent.
await page(`<style>${face}body{margin:0}svg{display:block;width:100vw}</style>${LOGO}`, 1500, 930, true)
await run('document.fonts.ready.then(() => document.fonts.size)')
await sleep(200)
await shot('ui/logo.webp', 'webp', 90)

// 3. Social card: the running game with the logo over it, staged outside the Cathedral on a golden evening: cake and bride
// aboard and three cars behind, heading west, so that the logo has the left and the wedding the right.
await open(new URL('?shift=4&unlock', URL_).href, 1200, 630)
for (let t = 0; !await run('!!window.game && !document.getElementById("splash")'); t++) { if (t > 100) throw new Error('The game did not start: is npm run dev running?'); await sleep(200) }
await run(`(async () => {
  const { Trail } = await import('/src/game/Convoy.ts'), { Bride, Cake } = await import('/src/game/Cargo.ts')
  const s = game.run, v = s.vehicle, west = -Math.PI / 2, x = 196, z = 61.6, idle = { steer: 0, throttle: 0, brake: 0, handbrake: 1 }
  game.renderer.setAnimationLoop(null)
  s.traffic.movers.length = 0
  s.jobs = []; s.stage = 0; s.def = { ...s.def, stages: [{ church: 'cathedral', pickups: [] }] }
  v.reset(x, z, west); s.cake = new Cake(); s.bride = new Bride()
  s.done = true // or, outside a church with nothing left to collect, the cars would turn in to park
  s.convoy.trail = new Trail(x, z, west)
  const cars = [1, 4, 0].map((id, i) => { const g = s.convoy.add(x + 8.8 + i * 6.4, z, west, ''); Object.defineProperty(g, 'colour', { value: [0x4fb0c9, 0xf2c94c, 0x8456b8][i] }); return g })
  s.convoy.collect(cars)
  cars.forEach((g, i) => Object.assign(g, { s: 20 - 8.8 - i * 6.4, passed: 20, x: x + 8.8 + i * 6.4, z, ox: 0, oz: 0 }))
  game.mode = 'title'; game.bot = { input: () => idle }; game.ending = 1e3 // done, but not yet time to start another
  document.querySelector('.ui').hidden = true
  let now = performance.now(); performance.now = () => now; game.last = now
  for (let i = 0; i < 50; i++) { now += 1000 / 60; game.frame() }
  game.pointers.root.visible = false
  const c = game.view.camera, at = v.position
  game.view.focus.set(at.x - 3, 0, at.z - 6); c.position.set(at.x - 3.4, 27.5, at.z + 27.5); c.lookAt(at.x - 3.4, 0, at.z - 6); game.draw()
})()`)
await sleep(450)
const scene = (await send('Page.captureScreenshot', { format: 'png' })).data
await page(`<style>${face}body{margin:0;width:1200px;height:630px;overflow:hidden;background:url(data:image/png;base64,${scene}) center/cover}
div{position:absolute;inset:0;background:linear-gradient(90deg,${BG}d9 0,${BG}8c 30%,transparent 52%)}svg{position:absolute;left:36px;top:150px;width:540px;overflow:visible}</style><div></div>${LOGO}`, 1200, 630)
await run('document.fonts.ready.then(() => document.fonts.size)')
await sleep(300)
await shot('img/og-image.jpg', 'jpeg', 84)
ws.close()
done()
