/** A tier of the cake: how wide, where its top is, and how high. Icing runs down the front. */
const tier = (w: number, y: number, h: number, colour: string) => `<g transform="translate(${78 - w / 2} ${y})"><rect width="${w}" height="${h}" rx="6" fill="${colour}"/><path fill="#f49ac1" stroke-width="4" d="M0 0h${w}v9${Array.from({ length: Math.round(w / 16) }, () => `q${-w / Math.round(w / 16) / 2} ${h * 0.62} ${-w / Math.round(w / 16)} 0`).join('')}z"/></g>`
/** The truck's load: three tiers of cake, with a heart on top. */
const LOAD = tier(140, 80, 40, '#fff') + tier(102, 43, 38, '#f3ead6') + tier(62, 9, 35, '#fff')
  + '<path fill="#df3b30" stroke-width="6" d="M78 9Q58-5 61-16t17-3q14-8 17 3T78 9z"/>'
const FONT = 'font-family="Barlow, sans-serif" font-weight="900" font-style="italic"'
/** The truck seen from the side, about 250 × 175, wheels on y = 175. */
const truck = (load: string) => `
  <g stroke="#1d1e23" stroke-width="7" stroke-linejoin="round">
    ${load}
    <path fill="#df3b30" d="M4 118h148V52q0-12 12-12h38q12 0 18 10l22 40q4 7 4 16v38H4z"/>
    <path fill="#9fd0d8" d="M174 58h24q7 0 10 6l14 26h-48z"/>
    <path fill="#fff" stroke-width="5" d="M234 108h12v16h-12z"/><path fill="none" stroke-width="5" d="M8 131h142"/>
    <circle cx="48" cy="148" r="24" fill="#2f3138"/><circle cx="196" cy="148" r="24" fill="#2f3138"/><circle cx="48" cy="148" r="8" fill="#f3ead6"/><circle cx="196" cy="148" r="8" fill="#f3ead6"/>
  </g>`
/** The app icons: the loaded truck, about 256 × 196, from y = -20: the truck is where Tiny Tarmac's icon has it. */
export const ICON = truck(LOAD)
/** The tagline, and again with a narrower outline: the wide one alone leaves see-through specks inside letters like o. */
const outlined = (text: string) => text + text.replace('stroke-width="14"', 'stroke-width="7"')
/** The title lockup: road-sign slabs, the truck, and a plate for the game's name, in the yellow of TINY. All but the truck's load and the words is the same on every Odd Job. */
export const LOGO = `<svg class="logo-art" viewBox="0 -20 1000 620" role="img" aria-label="Tiny Tarmac: The Wedding">
  <g transform="rotate(-3 500 300)">
    <g fill="#fff" stroke="#fff" stroke-width="34" stroke-linejoin="round"><path d="M78 66h432l-22 146H56zM52 200h922l-34 224H18z"/><g transform="translate(560 27)"><path d="M2 40 30-12h70l54 50 50-2 46 66v60H4z"/></g><path d="M104 414h800l-14 102H90z"/></g>
    <path fill="#26272d" d="M78 66h432l-22 146H56zM52 200h922l-34 224H18z"/>
    <path fill="#34353d" d="M66 372h880l-8 52H18l4-24z"/>
    <g fill="#f3ead6"><path d="M66 387h70l-2 12H64zM186 387h70l-2 12h-70zM306 387h70l-2 12h-70zM426 387h70l-2 12h-70zM546 387h70l-2 12h-70zM666 387h70l-2 12h-70zM786 387h70l-2 12h-70z"/></g>
    <g ${FONT}>
      <text x="92" y="190" font-size="156" fill="#ffbe3d" textLength="372" lengthAdjust="spacingAndGlyphs">TINY</text>
      <text x="58" y="364" font-size="216" fill="#fff" textLength="872" lengthAdjust="spacingAndGlyphs">TARMAC</text>
    </g>
    <g transform="translate(562 26)">${truck(LOAD)}</g>
    <path fill="#ffbe3d" stroke="#26272d" stroke-width="10" stroke-linejoin="round" d="M104 416h800l-14 100H90z"/>
    <text x="494" y="497" text-anchor="middle" ${FONT} font-size="88" fill="#26272d" textLength="540" lengthAdjust="spacingAndGlyphs">THE WEDDING</text>
    ${outlined(`<text x="494" y="578" text-anchor="middle" ${FONT} font-size="44" fill="#fff6e4" stroke="#26272d" stroke-width="14" stroke-linejoin="round" paint-order="stroke">Till kerb do us part.</text>`)}
  </g></svg>`
