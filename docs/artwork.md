# Tiny Tarmac: The Wedding artwork

The tagline is **Till kerb do us part.** and the brand background is `#26272d` (the page, splash, theme colour and icons).

Everything below is generated from the game's own code:

```sh
npm run dev          # in one terminal
npm run artwork      # in another (ARTWORK_URL=... if the server is not on :5173)
```

It needs Chrome (or Playwright's headless Chromium; set `CHROME_BIN` to point elsewhere) and, for the launch images, Python with Pillow (`pip install pillow`). Run it again after changing the logo, the truck or the look of the streets.

- **Logo:** `public/assets/ui/logo.webp`, drawn from `src/ui/logo.ts`. Tiny Tarmac's road-sign slabs, the loaded truck, and a plate with the game's name in the yellow of TINY, as on every Odd Job. The title screen uses the same source directly. The splash in `index.html` shows it with a loading bar underneath; if the logo's shape changes, update the `aspect-ratio` there.
- **App icons:** `favicon-32.png`, `apple-touch-icon.png` (180 × 180), `icon-192.png` and `icon-512.png` in `public/assets/ui/`. The loaded truck from the logo, square and full-bleed, because iOS and Android round the corners themselves.
- **Social card:** `public/assets/img/og-image.jpg` (1200 × 630): the logo over the running game, staged outside the Cathedral on a golden evening, with the cake and the bride aboard and three guests behind.
- **iOS launch images:** `scripts/startup-images.py` draws the logo at every iPhone and iPad size, and prints the matching tags for `index.html`. They are not committed; the deploy workflow makes them before the build.

Interface icons are [Hugeicons](https://hugeicons.com) (`@hugeicons/core-free-icons`, MIT), turned into inline SVG by `src/game/icons.ts`.
