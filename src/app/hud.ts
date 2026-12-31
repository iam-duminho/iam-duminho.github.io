import { cargo, type Cargo, type CargoId } from '../content/profile'
import { cargoTotal, gateTotal } from '../game/voyage'

function element<T extends HTMLElement>(id: string, type: new () => T): T {
  const found = document.getElementById(id)
  if (!(found instanceof type)) throw new Error(`#${id} is missing from index.html`)
  return found
}

export interface Hud {
  show(): void
  hide(): void
  reset(): void
  setHeld(held: readonly CargoId[]): void
  setTime(seconds: number): void
  /** `angle` is radians clockwise from straight up on screen. */
  setPointer(name: string, distance: number, angle: number): void
  hidePointer(): void
  setHint(text: string): void
  clearHint(): void
  showLabel(item: Cargo): void
  announce(text: string): void
}

export function formatTime(seconds: number): string {
  const whole = Math.floor(seconds)
  const tenth = Math.floor((seconds - whole) * 10)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}.${tenth}`
}

export function createHud(): Hud {
  const root = element('hud', HTMLDivElement)
  const slots = element('slots', HTMLOListElement)
  const timer = element('timer', HTMLParagraphElement)
  const arrow = document.getElementById('arrow')
  const pointerName = element('pointer-name', HTMLSpanElement)
  const pointerDistance = element('pointer-distance', HTMLElement)
  const pointer = element('pointer', HTMLDivElement)
  const hint = element('hint', HTMLParagraphElement)
  const label = element('label', HTMLElement)
  const labelName = element('label-name', HTMLParagraphElement)
  const labelNote = element('label-note', HTMLParagraphElement)
  const announcer = element('announce', HTMLParagraphElement)

  const cells = new Map<CargoId, HTMLLIElement>()
  for (const item of cargo) {
    const cell = document.createElement('li')
    cell.className = 'slot'
    cell.title = item.label
    const text = document.createElement('span')
    text.textContent = item.label
    cell.append(text)
    cells.set(item.id, cell)
    slots.append(cell)
  }

  let labelTimer = 0
  let lastSeconds = -1
  let lastDistance = -1
  let lastName = ''

  function setHeld(held: readonly CargoId[]): void {
    for (const item of cargo) {
      const cell = cells.get(item.id)
      if (!cell) continue
      const isHeld = held.includes(item.id)
      if (isHeld && !cell.classList.contains('full')) {
        cell.style.setProperty('--slot', item.color)
        cell.setAttribute('aria-label', `${item.label}, loaded`)
      }
      cell.classList.toggle('full', isHeld)
    }
  }

  return {
    show: () => {
      root.hidden = false
    },
    hide: () => {
      root.hidden = true
      label.classList.remove('show')
    },
    reset: () => {
      setHeld([])
      hint.classList.remove('gone')
      pointer.hidden = false
      lastSeconds = -1
      timer.textContent = formatTime(0)
      label.classList.remove('show')
    },
    setHeld,
    setTime: (seconds) => {
      const tenths = Math.floor(seconds * 10)
      if (tenths === lastSeconds) return
      lastSeconds = tenths
      timer.textContent = formatTime(seconds)
    },
    setPointer: (name, distance, angle) => {
      pointer.hidden = false
      if (arrow) arrow.style.transform = `rotate(${angle}rad)`
      const rounded = Math.round(distance)
      if (rounded !== lastDistance) {
        lastDistance = rounded
        pointerDistance.textContent = `${rounded} m`
      }
      if (name !== lastName) {
        lastName = name
        pointerName.textContent = name
      }
    },
    hidePointer: () => {
      pointer.hidden = true
    },
    setHint: (text) => {
      hint.textContent = text
      hint.classList.remove('gone')
    },
    clearHint: () => hint.classList.add('gone'),
    showLabel: (item) => {
      labelName.textContent = item.label
      labelNote.textContent = item.note
      label.style.setProperty('--tag', item.color)
      label.classList.add('show')
      window.clearTimeout(labelTimer)
      labelTimer = window.setTimeout(() => label.classList.remove('show'), 3000)
    },
    announce: (text) => {
      announcer.textContent = text
    },
  }
}

export const allAboard = 'All aboard. Take it through build, test and deploy.'
export const progressText = (held: number): string => `${held} of ${cargoTotal} crates loaded`
export const gateText = (passed: number): string => `${passed} of ${gateTotal} gates passed`
