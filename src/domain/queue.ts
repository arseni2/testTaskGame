import { demandScore, productsForStage, sellPriceOf, weightOf } from './catalog'
import { hashSeed, intBetween, mulberry32 } from './rng'
import type { Customer, GameState, Stage } from './types'

export function visitorBounds(stage: Stage): { min: number; max: number } {
  if (stage === 'stall') return { min: 8, max: 13 }
  if (stage === 'store') return { min: 18, max: 26 }
  return { min: 14, max: 24 }
}

function basketSize(rng: () => number): number {
  const roll = rng()
  if (roll < 0.7) return 1
  if (roll < 0.95) return 2
  return 3
}

export function buildQueue(state: GameState): Customer[] {
  const unlocked = productsForStage(state.stage)
  const customers: Customer[] = []
  for (const store of state.stores) {
    const rng = mulberry32(hashSeed([state.seed, state.day, store.id, 'queue']))
    const bounds = visitorBounds(state.stage)
    const count = intBetween(rng, bounds.min, bounds.max)
    for (let index = 0; index < count; index += 1) {
      const picks = new Map<string, number>()
      const size = basketSize(rng)
      for (let unit = 0; unit < size; unit += 1) {
        const productId = pickProduct(state, store.id, unlocked, rng)
        picks.set(productId, (picks.get(productId) ?? 0) + 1)
      }
      customers.push({
        id: `d${state.day}-${store.id}-${index}`,
        storeId: store.id,
        lines: [...picks.entries()].map(([productId, qty]) => ({ productId, qty })),
      })
    }
  }
  return customers
}

function pickProduct(
  state: GameState,
  storeId: string,
  unlocked: ReturnType<typeof productsForStage>,
  rng: () => number,
): string {
  const scored = unlocked.map((product) => ({
    id: product.id,
    score: demandScore(weightOf(state, storeId, product.id), product.basePrice, sellPriceOf(state, storeId, product.id)),
  }))
  const total = scored.reduce((sum, item) => sum + item.score, 0)
  let cursor = rng() * total
  for (const item of scored) {
    cursor -= item.score
    if (cursor <= 0) return item.id
  }
  return scored[scored.length - 1]?.id ?? unlocked[0].id
}
