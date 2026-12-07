import { describe, expect, it } from 'vitest'
import { applyAdaptation } from './adaptation'
import {
  buyStarter,
  newGame,
  openCompanyChain,
  openCompanyStore,
  openThirdStore,
  resetDemand,
  saveRule,
  selectStore,
  setShelfPrice,
} from './actions'
import { ADAPTATION, START_CASH } from './config'
import { STARTER_LINES, productById, productsForStage, unitCost } from './catalog'
import { contribute, transfer, withdraw } from './cash'
import { placeOrder, placeSale } from './engine'
import { audit, bridgeForStore, masterIdentity, periodReport, project, stockQty } from './project'
import { liveDay, liveDays } from './day'
import { parseSave } from './storage'
import { chainGate, storeGate, thirdGate } from './stages'
import type { GameState } from './types'

function starterCost(): number {
  return STARTER_LINES.reduce((sum, line) => sum + line.qty * unitCost(productById(line.productId)!, 'stall'), 0)
}

describe('поставка, продажа и отказы', () => {
  it('стартовый набор стоит 1 750 ₽ и двигает полку с кассой', () => {
    expect(starterCost()).toBe(1750)
    const next = buyStarter(newGame(7))
    const storeId = next.stores[0].id
    const view = project(next)
    expect(view.cashByStore[storeId]).toBe(START_CASH - 1750)
    expect(stockQty(view, storeId, 'bread')).toBe(20)
    expect(stockQty(view, storeId, 'milk')).toBe(10)
    expect(next.operations[0].type).toBe('delivery')
    expect(next.operations[0].items[0].unitCost).toBe(25)
    expect(audit(next).ok).toBe(true)
  })

  it('продажа уменьшает остаток и увеличивает кассу', () => {
    let state = buyStarter(newGame(7))
    state = placeSale(state, { storeId: state.stores[0].id, productId: 'bread', qty: 2, source: 'player' })
    const view = project(state)
    expect(stockQty(view, state.stores[0].id, 'bread')).toBe(18)
    expect(view.cashByStore[state.stores[0].id]).toBe(START_CASH - 1750 + 90)
    expect(state.operations.at(-1)?.type).toBe('sale')
    expect(audit(state).ok).toBe(true)
  })

  it('не продаёт товар, которого не хватает, и не уходит в минус', () => {
    let state = placeOrder(newGame(3), {
      storeId: 'metro',
      lines: [{ productId: 'bread', qty: 1 }],
      source: 'player',
    })
    state = placeSale(state, { storeId: 'metro', productId: 'bread', qty: 2, source: 'customer' })
    const view = project(state)
    expect(state.operations.at(-1)?.type).toBe('missed_sale')
    expect(state.operations.at(-1)?.cashDelta).toBe(0)
    expect(stockQty(view, 'metro', 'bread')).toBe(1)
    expect(view.cashByStore.metro).toBe(START_CASH - 25)
    expect(state.operations.at(-1)?.note).toMatch(/не изменились/)
    expect(audit(state).ok).toBe(true)
  })

  it('отклоняет заказ без денег и ничего не меняет', () => {
    const state = placeOrder(newGame(3), {
      storeId: 'metro',
      lines: [{ productId: 'bread', qty: 1000 }],
      source: 'player',
    })
    const operation = state.operations[0]
    expect(operation.type).toBe('order_rejected')
    expect(operation.cashDelta).toBe(0)
    expect(operation.shortfall).toBe(25_000 - START_CASH)
    expect(project(state).cashByStore.metro).toBe(START_CASH)
    expect(stockQty(project(state), 'metro', 'bread')).toBe(0)
    expect(operation.note).toMatch(/не изменились/)
    expect(audit(state).ok).toBe(true)
  })
})

describe('кошелёк и результат периода', () => {
  it('изъятие не входит в результат и не смешивается с кассой', () => {
    let state = buyStarter(newGame(4))
    state = placeSale(state, { storeId: 'metro', productId: 'bread', qty: 2, source: 'player' })
    state = withdraw(state, 'metro', 1000)
    const report = periodReport(state)
    const view = project(state)
    expect(report.revenue).toBe(90)
    expect(report.purchases).toBe(1750)
    expect(report.result).toBe(90 - 1750)
    expect(report.withdrawals).toBe(1000)
    expect(view.wallet).toBe(1000)
    expect(view.cashByStore.metro).toBe(START_CASH - 1750 + 90 - 1000)
    expect(masterIdentity(state).ok).toBe(true)
    expect(masterIdentity(state).left).toBe(START_CASH + 90 - 1750)
    const bridge = bridgeForStore(state, 'metro')
    expect(bridge.ok).toBe(true)
    expect(bridge.expectedClosing).toBe(view.cashByStore.metro)
    expect(audit(state).ok).toBe(true)
  })

  it('взнос игрока не считается выручкой', () => {
    let state = withdraw(buyStarter(newGame(4)), 'metro', 500)
    state = contribute(state, 'metro', 200)
    const report = periodReport(state)
    expect(report.contributions).toBe(200)
    expect(report.revenue).toBe(0)
    expect(project(state).wallet).toBe(300)
    expect(masterIdentity(state).ok).toBe(true)
  })
})

describe('автозаказ и спрос', () => {
  it('показывает срабатывание автозаказа и отказ, если денег нет', () => {
    let state = buyStarter(newGame(5))
    state = saveRule(state, { productId: 'bread', enabled: true, minQty: 100, orderQty: 4 })
    state = liveDay(state)
    const delivery = state.operations.find((operation) => operation.type === 'automation_delivery')
    expect(delivery?.ruleId).toBe('rule-metro-bread')
    expect(delivery?.cashDelta).toBe(-100)
    expect(delivery?.stockEffects[0].after).toBe((delivery?.stockEffects[0].before ?? 0) + 4)
    expect(state.lastNote).toMatch(/Автозаказ/)

    const cash = project(state).cashByStore.metro
    state = withdraw(state, 'metro', cash)
    state = saveRule(state, { productId: 'bread', enabled: true, minQty: 10_000, orderQty: 8_000 })
    state = liveDay(state)
    const rejected = state.operations.find((operation) => operation.type === 'automation_rejected' && operation.day === 2)
    expect(rejected?.cashDelta).toBe(0)
    expect(rejected?.shortfall).toBeGreaterThan(0)
    expect(rejected?.cashBefore).toBe(rejected?.cashAfter)
    expect(rejected?.stockEffects.every((effect) => effect.before === effect.after)).toBe(true)
    expect(rejected?.note).toMatch(/не изменились/)
    expect(audit(state).ok).toBe(true)
  })

  it('дефицит поднимает вес, залежь снижает, прошлые операции не меняются', () => {
    let missed = newGame(1)
    const beforeOps = missed.operations
    missed = placeSale(missed, { storeId: 'metro', productId: 'bread', qty: 2, source: 'customer' })
    const saleOp = missed.operations[0]
    missed = applyAdaptation(missed)
    expect(missed.operations[0]).toBe(saleOp)
    expect(missed.operations.slice(0, beforeOps.length).every((operation, index) => operation === beforeOps[index])).toBe(true)
    expect(missed.adaptation.weights.metro.bread).toBeCloseTo(1.2, 5)

    let slow = buyStarter(newGame(1))
    const delivery = slow.operations[0]
    slow = applyAdaptation(slow)
    expect(slow.operations[0]).toBe(delivery)
    expect(slow.adaptation.weights.metro.bread).toBeCloseTo(1 - ADAPTATION.learningRate * ADAPTATION.slowGain, 5)

    let pricey = placeOrder(newGame(1), {
      storeId: 'metro',
      lines: [{ productId: 'bread', qty: 1 }],
      source: 'player',
    })
    pricey = setShelfPrice(pricey, 'bread', 90)
    const frozen = pricey.operations[0]
    pricey = applyAdaptation(pricey)
    expect(pricey.operations[0]).toBe(frozen)
    expect(pricey.adaptation.weights.metro.bread).toBeCloseTo(1 - ADAPTATION.learningRate * ADAPTATION.elasticity, 5)
  })

  it('сброс спроса возвращает веса и не трогает журнал', () => {
    let state = applyAdaptation(placeSale(newGame(1), {
      storeId: 'metro',
      productId: 'bread',
      qty: 1,
      source: 'customer',
    }))
    const operations = state.operations
    state = resetDemand(state)
    expect(state.operations).toBe(operations)
    expect(state.adaptation.weights.metro.bread).toBe(1)
    expect(state.adaptation.log).toEqual([])
    expect(state.adaptation.params).toEqual(ADAPTATION)
    expect(project(state).cashByStore.metro).toBe(START_CASH)
  })
})

describe('сохранение', () => {
  it('читает партию обратно и отвергает чужой файл', () => {
    const state = buyStarter(newGame(9))
    const parsed = parseSave(JSON.stringify(state))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.state.seed).toBe(9)
    expect(project(parsed.state).cashByStore.metro).toBe(START_CASH - 1750)
    expect(parsed.state.queue.length).toBeGreaterThan(0)
    expect(parseSave('нет').ok).toBe(false)
    expect(parseSave('{"schemaVersion":2}').ok).toBe(false)
  })
})

describe('партия до сети', () => {
  it('сохраняет цену поставки, сходится на трёх точках и не переписывает журнал', () => {
    const played = playToChain(11)
    expect(played.stage).toBe('chain')
    expect(played.stores).toHaveLength(3)
    const earlyDelivery = played.operations.find((operation) => operation.type === 'delivery')
    expect(earlyDelivery?.items[0].unitCost).toBe(25)

    const cheese = productById('cheese')!
    expect(unitCost(cheese, 'chain')).toBe(Math.round(cheese.baseCost * 0.85))
    const chainOrder = placeOrder(played, {
      storeId: played.stores[0].id,
      lines: [{ productId: 'cheese', qty: 1 }],
      source: 'player',
    })
    expect(chainOrder.operations.at(-1)?.items[0].unitCost).toBe(Math.round(cheese.baseCost * 0.85))
    expect(earlyDelivery?.items[0].unitCost).toBe(25)

    const withTransfer = transfer(played, 'metro', 'central', 500)
    expect(project(withTransfer).cashByStore.central).toBe(500)
    expect(masterIdentity(withTransfer).ok).toBe(true)

    const prefix = withTransfer.operations
    const simulated = liveDays(withTransfer, 30)
    expect(simulated.operations.slice(0, prefix.length).every((operation, index) => operation === prefix[index])).toBe(true)
    expect(simulated.day).toBe(withTransfer.day + 30)
    const result = audit(simulated)
    expect(result.problems).toEqual([])
    expect(masterIdentity(simulated).ok).toBe(true)
    for (const store of simulated.stores) {
      expect(project(simulated).cashByStore[store.id]).toBeGreaterThanOrEqual(0)
      for (const qty of Object.values(project(simulated).stock[store.id] ?? {})) {
        expect(qty).toBeGreaterThanOrEqual(0)
      }
    }
  })
})

function playToChain(seed: number): GameState {
  let state = buyStarter(newGame(seed))
  for (let step = 0; step < 160 && state.stores.length < 3; step += 1) {
    state = restock(state)
    state = ensureRules(state)
    state = liveDay(state)
    if (state.stage === 'stall' && storeGate(state).ready) state = openCompanyStore(state)
    if (state.stage === 'store' && chainGate(state).ready) state = openCompanyChain(state)
    if (state.stage === 'chain' && state.stores.length === 2) {
      const view = project(state)
      const payer = [...state.stores].reverse().find((store) => (view.cashByStore[store.id] ?? 0) >= 10_000)
      if (payer) state = selectStore(state, payer.id)
      if (thirdGate(state).ready) state = openThirdStore(state)
    }
  }
  if (state.stores.length < 3) {
    const view = project(state)
    throw new Error(`Не дошли до трёх точек за ${state.day - 1} дней. Выручка ${view.revenue}, касса ${JSON.stringify(view.cashByStore)}, этап ${state.stage}.`)
  }
  return state
}

function restock(state: GameState): GameState {
  let next = state
  for (const store of next.stores) {
    for (const product of productsForStage(next.stage)) {
      const have = stockQty(project(next), store.id, product.id)
      if (have >= 24) continue
      const cost = unitCost(product, next.stage)
      const cash = project(next).cashByStore[store.id] ?? 0
      const qty = Math.min(36, Math.floor((cash - 500) / cost))
      if (qty < 8) continue
      next = placeOrder(next, { storeId: store.id, lines: [{ productId: product.id, qty }], source: 'player' })
    }
  }
  return next
}

function ensureRules(state: GameState): GameState {
  let next = state
  const limit = state.stage === 'stall' ? 1 : 4
  for (const store of next.stores) {
    const existing = next.rules.filter((rule) => rule.storeId === store.id).length
    if (existing >= limit) continue
    for (const product of productsForStage(next.stage)) {
      if (next.rules.filter((rule) => rule.storeId === store.id).length >= limit) break
      if (next.rules.some((rule) => rule.storeId === store.id && rule.productId === product.id)) continue
      next = saveRule(next, { storeId: store.id, productId: product.id, enabled: true, minQty: 18, orderQty: 24 })
    }
  }
  return next
}
