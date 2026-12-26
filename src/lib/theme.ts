const KEY = 'theme'
const DARK = '(prefers-color-scheme: dark)'

/** Runs before the first paint, so a saved theme never flashes. */
export const THEME_SCRIPT = `try{const t=localStorage.getItem('${KEY}');if(t)document.documentElement.dataset.theme=t}catch{}`

/** Flips the theme with a short fade where the browser supports it. */
export function toggleTheme(): void {
  if (document.startViewTransition) document.startViewTransition(flipTheme)
  else flipTheme()
}

// Choosing the system's own theme goes back to following the system.
function flipTheme(): void {
  const { dataset } = document.documentElement
  const system = matchMedia(DARK).matches ? 'dark' : 'light'
  const next = (dataset.theme ?? system) === 'dark' ? 'light' : 'dark'
  if (next === system) delete dataset.theme
  else dataset.theme = next
  try {
    if (next === system) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, next)
  } catch {
    // Private windows may refuse storage; the choice still works for this visit.
  }
}
