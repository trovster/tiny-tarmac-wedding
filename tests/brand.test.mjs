// Smoke test: the brand files exist and agree with each other.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
test('icons, logo and social card exist', () => {
  for (const f of ['favicon-32.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'logo.webp']) assert.ok(existsSync(new URL('../public/assets/ui/' + f, import.meta.url)), f)
  assert.ok(existsSync(new URL('../public/assets/img/og-image.jpg', import.meta.url)))
})
test('one background colour everywhere', () => {
  const bg = '#26272d'
  for (const f of ['index.html', 'public/site.webmanifest', 'scripts/startup-images.py', 'scripts/artwork.mjs']) assert.ok(read(f).toLowerCase().includes(bg.slice(1)) || read(f).toLowerCase().includes(bg.slice(1).match(/../g).map((h) => '0x' + h).join(', ')), f)
  assert.ok(read('scripts/artwork.mjs').includes("const BG = '#26272d'"), 'the icons are on the colour that every Tiny Tarmac shares')
})
