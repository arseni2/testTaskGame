import { COVER_SLOW_FROM, SIGNAL_LOG_LIMIT } from './config'
import { PRODUCTS, clamp, priceFactor, productsForStage, sellPriceOf } from './catalog'
import { dayMovement, project, stockQty } from './project'
import type { DemandSignal, GameState } from './types'

export function applyAdaptation(state: GameState): GameState {
  const projection = project(state)
  const params = state.adaptation.params
  const weights: Record<string, Record<string, number>> = {}
  for (const [storeId, products] of Object.entries(state.adaptation.weights)) {
    weights[storeId] = { ...products }
  }
  const signals: DemandSignal[] = []
  const unlocked = productsForStage(state.stage)

  for (const store of state.stores) {
    if (!weights[store.id]) weights[store.id] = {}
    for (const product of unlocked) {
      const movement = dayMovement(state, store.id, product.id, state.day)
      const endQty = stockQty(projection, store.id, product.id)
      const sellPrice = sellPriceOf(state, store.id, product.id)
      const demand = movement.soldQty + movement.missedQty
      const stockoutRate = demand === 0 ? 0 : movement.missedQty / demand
      const cover = endQty / Math.max(movement.soldQty, 0.5)
      const slow = clamp((cover - COVER_SLOW_FROM) / COVER_SLOW_FROM, 0, 1)
      const gap = sellPrice / product.basePrice - 1
      const delta =
        params.learningRate *
        (params.stockoutGain * stockoutRate - params.slowGain * slow - params.elasticity * gap)
      const weightBefore = weights[store.id][product.id] ?? 1
      const weightAfter = clamp(weightBefore + delta, params.minWeight, params.maxWeight)
      weights[store.id][product.id] = weightAfter
      signals.push({
        day: state.day,
        storeId: store.id,
        productId: product.id,
        soldQty: movement.soldQty,
        missedQty: movement.missedQty,
        endQty,
        sellPrice,
        basePrice: product.basePrice,
        stockoutRate,
        cover,
        slow,
        priceGap: gap,
        priceFactor: priceFactor(product.basePrice, sellPrice),
        delta: weightAfter - weightBefore,
        weightBefore,
        weightAfter,
      })
    }
    for (const product of PRODUCTS) {
      if (weights[store.id][product.id] === undefined) weights[store.id][product.id] = 1
    }
  }

  return {
    ...state,
    operations: state.operations,
    adaptation: {
      ...state.adaptation,
      weights,
      lastSignals: signals,
      log: [...state.adaptation.log, ...signals].slice(-SIGNAL_LOG_LIMIT),
    },
  }
}
