export interface Intent {
  /** -1 right to 1 left, from the keys. */
  turn: number
  throttle: number
  /** True while a pointer or finger is down. `dragX/dragY` are screen pixels from where it went down, y down. */
  dragging: boolean
  dragX: number
  dragY: number
  /** Set by any movement input. The game clears it when a voyage starts. */
  moved: boolean
}

export interface Input {
  readonly intent: Intent
  enabled: boolean
  /** The last pointer type seen, so the HUD can name the right control. */
  coarse: boolean
  /** Drops held keys and any drag. Call when the helm is handed back. */
  reset(): void
  dispose(): void
}

const FORWARD = new Set(['KeyW', 'ArrowUp'])
const LEFT = new Set(['KeyA', 'ArrowLeft'])
const RIGHT = new Set(['KeyD', 'ArrowRight'])
const HANDLED = new Set([...FORWARD, ...LEFT, ...RIGHT, 'ArrowDown', 'KeyS'])

export function createInput(thumb: HTMLElement, onQuit: () => void): Input {
  const intent: Intent = { turn: 0, throttle: 0, dragging: false, dragX: 0, dragY: 0, moved: false }
  const held = new Set<string>()
  const knob = thumb.firstElementChild instanceof HTMLElement ? thumb.firstElementChild : null
  let originX = 0
  let originY = 0
  let pointerId = -1

  const input: Input = {
    intent,
    enabled: false,
    coarse: window.matchMedia('(pointer: coarse)').matches,
    reset: () => {
      held.clear()
      recompute()
      release()
      if (knob) knob.style.transform = ''
    },
    dispose: () => controller.abort(),
  }

  function recompute(): void {
    let turn = 0
    let throttle = 0
    for (const code of held) {
      if (LEFT.has(code)) turn += 1
      if (RIGHT.has(code)) turn -= 1
      if (FORWARD.has(code)) throttle = 1
    }
    intent.turn = turn
    intent.throttle = throttle
    if (turn !== 0 || throttle !== 0) intent.moved = true
  }

  const controller = new AbortController()
  const { signal } = controller

  window.addEventListener(
    'keydown',
    (event) => {
      if (event.code === 'Escape' && input.enabled) {
        onQuit()
        return
      }
      if (!input.enabled || !HANDLED.has(event.code) || event.metaKey || event.ctrlKey || event.altKey) return
      event.preventDefault()
      input.coarse = false
      held.add(event.code)
      recompute()
    },
    { signal },
  )
  window.addEventListener(
    'keyup',
    (event) => {
      held.delete(event.code)
      recompute()
    },
    { signal },
  )
  window.addEventListener(
    'blur',
    () => {
      held.clear()
      recompute()
    },
    { signal },
  )

  function release(): void {
    intent.dragging = false
    intent.dragX = 0
    intent.dragY = 0
    pointerId = -1
    thumb.classList.remove('on')
  }

  window.addEventListener(
    'pointerdown',
    (event) => {
      input.coarse = event.pointerType !== 'mouse'
      if (!input.enabled || pointerId !== -1) return
      if (event.target instanceof Element && event.target.closest('button, a')) return
      pointerId = event.pointerId
      originX = event.clientX
      originY = event.clientY
      intent.dragging = true
      intent.dragX = 0
      intent.dragY = 0
      thumb.style.left = `${originX}px`
      thumb.style.top = `${originY}px`
      thumb.classList.add('on')
    },
    { signal },
  )
  window.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerId !== pointerId) return
      intent.dragX = event.clientX - originX
      intent.dragY = event.clientY - originY
      const length = Math.hypot(intent.dragX, intent.dragY)
      if (length > 14) intent.moved = true
      const k = length > 34 ? 34 / length : 1
      if (knob) knob.style.transform = `translate(${intent.dragX * k}px, ${intent.dragY * k}px)`
    },
    { signal },
  )
  const end = (event: PointerEvent): void => {
    if (event.pointerId === pointerId) {
      release()
      if (knob) knob.style.transform = ''
    }
  }
  window.addEventListener('pointerup', end, { signal })
  window.addEventListener('pointercancel', end, { signal })

  return input
}
