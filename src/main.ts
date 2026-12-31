import '@fontsource/barlow/latin-900-italic.css'
import './style.css'
import { LOGO } from './ui/logo'

// Only the name so far: the game goes here.
document.querySelector('#app')!.innerHTML = `${LOGO}<p>Under construction.</p>`
document.getElementById('splash')?.remove()
