import { cargo, type CargoId } from '../content/profile'
import { gates } from '../world/layout'

export const cargoTotal = cargo.length
export const gateTotal = gates.length

export type Voyage =
  | { readonly kind: 'tour' }
  | { readonly kind: 'collecting'; readonly held: readonly CargoId[]; readonly elapsed: number }
  | { readonly kind: 'shipping'; readonly gatesPassed: number; readonly elapsed: number }
  | { readonly kind: 'shipped'; readonly elapsed: number; readonly best: number }

export type VoyageEvent =
  | { readonly type: 'start' }
  | { readonly type: 'tick'; readonly dt: number }
  | { readonly type: 'pickup'; readonly id: CargoId }
  | { readonly type: 'gate'; readonly index: number }
  /** `previousBest` is Infinity when there is no stored time. */
  | { readonly type: 'dock'; readonly previousBest: number }
  | { readonly type: 'quit' }

export const initialVoyage: Voyage = { kind: 'tour' }

export function reduce(state: Voyage, event: VoyageEvent): Voyage {
  switch (event.type) {
    case 'quit':
      return initialVoyage
    case 'start':
      return state.kind === 'tour' || state.kind === 'shipped'
        ? { kind: 'collecting', held: [], elapsed: 0 }
        : state
    case 'tick':
      if (state.kind === 'collecting' || state.kind === 'shipping') {
        return { ...state, elapsed: state.elapsed + event.dt }
      }
      return state
    case 'pickup': {
      if (state.kind !== 'collecting' || state.held.includes(event.id)) return state
      const held = [...state.held, event.id]
      return held.length === cargoTotal
        ? { kind: 'shipping', gatesPassed: 0, elapsed: state.elapsed }
        : { ...state, held }
    }
    case 'gate':
      return state.kind === 'shipping' && event.index === state.gatesPassed
        ? { ...state, gatesPassed: state.gatesPassed + 1 }
        : state
    case 'dock':
      return state.kind === 'shipping' && state.gatesPassed === gateTotal
        ? { kind: 'shipped', elapsed: state.elapsed, best: Math.min(event.previousBest, state.elapsed) }
        : state
  }
}

/** The sky the game asks for. Collecting crates moves the day from morning toward dusk. */
export function dayOf(state: Voyage): number {
  switch (state.kind) {
    case 'tour':
      return 0.05
    case 'collecting':
      return 0.05 + 0.8 * (state.held.length / cargoTotal)
    case 'shipping':
    case 'shipped':
      return 1
  }
}
