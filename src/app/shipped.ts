import { person } from '../content/profile'
import { formatTime } from './hud'

function find<T extends HTMLElement>(id: string, type: new () => T): T {
  const el = document.getElementById(id)
  if (!(el instanceof type)) throw new Error(`#${id} is missing from index.html`)
  return el
}

export interface ShippedPanel {
  show(time: number, best: number): void
  hide(): void
  onAgain(listener: () => void): void
  onBack(listener: () => void): void
}

export function createShippedPanel(): ShippedPanel {
  const root = find('shipped', HTMLElement)
  const now = find('time-now', HTMLElement)
  const best = find('time-best', HTMLElement)
  const line = find('profile-line', HTMLElement)
  const again = find('again', HTMLButtonElement)
  const back = find('back', HTMLButtonElement)
  line.textContent = `${person.name}, ${person.role.toLowerCase()}. ${person.pitch}`

  return {
    show(time, record) {
      now.textContent = formatTime(time)
      best.textContent = Number.isFinite(record) ? formatTime(record) : formatTime(time)
      root.hidden = false
      requestAnimationFrame(() => {
        root.classList.add('in')
        root.querySelector('.sheet')?.classList.add('in')
        again.focus({ preventScroll: true })
      })
    },
    hide() {
      root.classList.remove('in')
      root.querySelector('.sheet')?.classList.remove('in')
      root.hidden = true
    },
    onAgain: (listener) => again.addEventListener('click', listener),
    onBack: (listener) => back.addEventListener('click', listener),
  }
}
