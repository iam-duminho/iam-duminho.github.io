import { links } from '../content/profile'
import { stopIds, stopProgress } from './tour'

function all<T extends Element>(selector: string, type: new () => T): T[] {
  return [...document.querySelectorAll(selector)].filter((el): el is T => el instanceof type)
}

export interface Page {
  /** Scroll position as tour progress, 0 to 1. */
  progress(): number
  scrollToEnd(): void
  /** The 3D name is rising, so the printed one can go. */
  setReady(): void
  onHelm(listener: () => void): void
}

export function createPage(): Page {
  const root = document.documentElement
  const chapters = stopIds.map((id) => document.getElementById(id))
  const finale = document.getElementById('play')
  let anchors: number[] = []
  let maxScroll = 1

  function measure(): void {
    const viewport = window.innerHeight
    anchors = chapters.map((el) => {
      if (!el) return 0
      const box = el.getBoundingClientRect()
      return box.top + window.scrollY + box.height / 2 - viewport / 2
    })
    maxScroll = Math.max(document.documentElement.scrollHeight - viewport, (anchors[anchors.length - 1] ?? 0) + 1)
  }
  measure()
  window.addEventListener('resize', measure)
  window.addEventListener('load', measure)
  void document.fonts.ready.then(measure)
  new ResizeObserver(measure).observe(document.body)

  function progress(): number {
    const y = window.scrollY
    let lastY = 0
    let lastP = 0
    for (let i = 0; i <= anchors.length; i++) {
      const knotY = i < anchors.length ? (anchors[i] ?? 0) : maxScroll
      const knotP = i < anchors.length ? (stopProgress[i] ?? 1) : 1
      if (y <= knotY || i === anchors.length) {
        const span = knotY - lastY
        return span <= 0 ? knotP : lastP + ((knotP - lastP) * Math.min(Math.max(y - lastY, 0), span)) / span
      }
      lastY = knotY
      lastP = knotP
    }
    return 1
  }

  // One line across the screen decides which section is on. It sits low, so a card is gone before it reaches the bar.
  const line = { rootMargin: '-75% 0px -25% 0px' }
  const sheets = all('.chapter, .finale', HTMLElement)
  const routeLinks = all('.route a', HTMLAnchorElement)
  const crossing = new Set<Element>()
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) crossing.add(entry.target)
        else crossing.delete(entry.target)
      }
      // Two sections cross at once when their shared edge is exactly on the line. The later one wins.
      const current = sheets.findLast((section) => crossing.has(section))
      for (const section of sheets) section.querySelector('.sheet')?.classList.toggle('in', section === current)
      for (const link of routeLinks) {
        if (current && link.hash === `#${current.id}`) link.setAttribute('aria-current', 'true')
        else link.removeAttribute('aria-current')
      }
    },
    line,
  )
  for (const section of sheets) observer.observe(section)

  const hero = document.getElementById('top')
  if (hero) {
    new IntersectionObserver(([entry]) => root.classList.toggle('in-hero', entry?.isIntersecting ?? false), line).observe(hero)
  }

  const contact = document.getElementById('contact')
  if (contact && links.length > 0) {
    for (const link of links) {
      const item = document.createElement('li')
      const a = document.createElement('a')
      a.href = link.href
      a.textContent = link.label
      a.rel = 'noopener'
      item.append(a)
      contact.append(item)
    }
    contact.hidden = false
  } else if (finale && !root.classList.contains('gl')) {
    // Nothing to offer here without the game or any links.
    queueMicrotask(() => {
      if (!root.classList.contains('gl')) finale.hidden = true
    })
  }

  return {
    progress,
    scrollToEnd: () => window.scrollTo({ top: maxScroll, behavior: 'instant' }),
    setReady: () => root.classList.add('ready'),
    onHelm: (listener) => {
      for (const button of all('[data-action="helm"]', HTMLButtonElement)) button.addEventListener('click', listener)
    },
  }
}
