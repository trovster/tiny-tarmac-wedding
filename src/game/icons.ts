import { ArrowDown02Icon, ArrowLeft01Icon, ArrowRight01Icon, ArrowUp02Icon, HandIcon, MapsIcon, PauseIcon, PlayIcon, RefreshIcon, VolumeHighIcon, VolumeMute02Icon } from '@hugeicons/core-free-icons'

type Icon = readonly (readonly [string, { readonly [key: string]: string | number }])[]
/** Hugeicons are `[tag, attributes][]` trees: render one to an inline SVG string that inherits `currentColor` and the font size. */
const svg = (icon: Icon) =>
  `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" aria-hidden="true" focusable="false">${icon
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== 'key').map(([k, v]) => `${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${v}"`).join(' ')}/>`)
    .join('')}</svg>`

export const icons = {
  pause: svg(PauseIcon), play: svg(PlayIcon), sound: svg(VolumeHighIcon), muted: svg(VolumeMute02Icon), reset: svg(RefreshIcon),
  left: svg(ArrowLeft01Icon), right: svg(ArrowRight01Icon), up: svg(ArrowUp02Icon), down: svg(ArrowDown02Icon), handbrake: svg(HandIcon),
  star: '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="m12 2.8 2.9 5.9 6.5.9-4.7 4.6 1.1 6.4L12 17.5l-5.8 3.1 1.1-6.4-4.7-4.6 6.5-.9z"/></svg>',
  lock: '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.6" d="M7 11V8a5 5 0 0 1 10 0v3"/><rect x="4" y="10.5" width="16" height="11" rx="2" fill="currentColor"/></svg>',
  map: svg(MapsIcon),
  car: '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path fill="currentColor" d="M5 11 7 5h10l2 6 2 1.5V18h-2.5v2.5H15V18H9v2.5H5.500V18H3v-5.5zm2.2 0h9.600L15.600 7H8.400zM6.5 15.500h2.500v-2H6.5zm8.500 0h2.500v-2H15z"/></svg>',
  tier: '<svg viewBox="0 0 24 10" width="2.4em" height="1em" aria-hidden="true"><rect x="1" y="1" width="22" height="8" rx="2" fill="currentColor"/></svg>',
}
/** How the bride feels, as a face: the only words it needs. */
const MOUTHS = { happy: 'M7 14q5 6 10 0', fine: 'M8 15.500h8', upset: 'M7.500 17q4.500-4 9 0', crying: 'M8 18q4-6 8 0z' }
export const face = (mood: keyof typeof MOUTHS) => `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="${{ happy: '#8fd16a', fine: '#ffd34d', upset: '#ff9a3c', crying: '#ff6a5a' }[mood]}" stroke="#26272d" stroke-width="1.500"/><g fill="#26272d"><circle cx="8.300" cy="9.500" r="1.700"/><circle cx="15.700" cy="9.500" r="1.700"/></g>${mood === 'upset' || mood === 'crying' ? '<path d="M5.500 7.500l4-2M18.500 7.500l-4-2" stroke="#26272d" stroke-width="1.500" fill="none"/>' : ''}${mood === 'crying' ? '<path fill="#3f9bff" d="M6 12q-3 4.500 0 5t0-5zM18 12q3 4.500 0 5t0-5z"/>' : ''}<path d="${MOUTHS[mood]}" stroke="#26272d" stroke-width="2" stroke-linecap="round" fill="none"/></svg>`
