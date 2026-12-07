import { placeOrder } from './engine'
import { project, stockQty } from './project'
import type { GameState } from './types'

export function runAutomation(state: GameState): GameState {
  let next = state
  for (const rule of state.rules) {
    if (!rule.enabled) continue
    if (!next.stores.some((store) => store.id === rule.storeId)) continue
    const available = stockQty(project(next), rule.storeId, rule.productId)
    if (available > rule.minQty) continue
    next = placeOrder(next, {
      storeId: rule.storeId,
      lines: [{ productId: rule.productId, qty: rule.orderQty }],
      source: 'automation',
      ruleId: rule.id,
    })
  }
  return next
}
