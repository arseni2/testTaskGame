import { MAX_ORDER_QTY } from './config'
import {
  flowOf,
  isPositiveInt,
  isUnlocked,
  productById,
  productsForStage,
  sellPriceOf,
  storeById,
  unitCost,
} from './catalog'
import { commit } from './commit'
import { rub } from './format'
import { project, stockQty } from './project'
import type { GameState, Operation, OperationItem, OperationSource, OrderLine, StockEffect } from './types'

export function mergeLines(lines: OrderLine[]): OrderLine[] | string {
  const merged = new Map<string, number>()
  if (lines.length === 0) return 'В заказе нет товаров.'
  for (const line of lines) {
    if (!isPositiveInt(line.qty) || line.qty > MAX_ORDER_QTY) {
      return `Количество должно быть целым числом от 1 до ${MAX_ORDER_QTY}.`
    }
    const product = productById(line.productId)
    if (!product) return 'В заказе неизвестный товар.'
    merged.set(line.productId, (merged.get(line.productId) ?? 0) + line.qty)
  }
  return [...merged.entries()].map(([productId, qty]) => ({ productId, qty }))
}

export interface OrderQuoteRow {
  productId: string
  name: string
  qty: number
  unitCost: number
  lineAmount: number
}

export interface OrderQuote {
  ok: boolean
  cost: number
  shortfall: number
  reason: string | null
  rows: OrderQuoteRow[]
}

export function quoteOrder(state: GameState, storeId: string, lines: OrderLine[]): OrderQuote {
  const fail = (reason: string): OrderQuote => ({ ok: false, cost: 0, shortfall: 0, reason, rows: [] })
  if (!storeById(state, storeId)) return fail('Такой точки нет.')
  const merged = mergeLines(lines)
  if (typeof merged === 'string') return fail(merged)
  const rows: OrderQuoteRow[] = []
  let cost = 0
  for (const line of merged) {
    const product = productById(line.productId)!
    if (!isUnlocked(product, state.stage)) {
      return fail(`${product.name} ещё не в ассортименте. Он откроется на следующем этапе.`)
    }
    const costEach = unitCost(product, state.stage)
    const lineAmount = costEach * line.qty
    cost += lineAmount
    rows.push({ productId: product.id, name: product.name, qty: line.qty, unitCost: costEach, lineAmount })
  }
  const cash = project(state).cashByStore[storeId] ?? 0
  const shortfall = Math.max(0, cost - cash)
  return {
    ok: shortfall === 0,
    cost,
    shortfall,
    reason: shortfall > 0 ? `Не хватает ${rub(shortfall)}: заказ стоит ${rub(cost)}, в кассе ${rub(cash)}.` : null,
    rows,
  }
}

export function placeOrder(
  state: GameState,
  input: { storeId: string; lines: OrderLine[]; source: Extract<OperationSource, 'player' | 'automation'>; ruleId?: string },
): GameState {
  const quote = quoteOrder(state, input.storeId, input.lines)
  if (quote.reason && quote.rows.length === 0) return { ...state, notice: quote.reason }
  const store = storeById(state, input.storeId)!
  const rejected = input.source === 'automation' ? 'automation_rejected' : 'order_rejected'
  const accepted = input.source === 'automation' ? 'automation_delivery' : 'delivery'
  const source = input.source === 'automation' ? 'automation' : 'player'

  return commit(state, (projection) => {
    const cash = projection.cashByStore[input.storeId] ?? 0
    const wallet = projection.wallet
    const effects: StockEffect[] = quote.rows.map((row) => {
      const before = stockQty(projection, input.storeId, row.productId)
      const after = quote.shortfall > 0 ? before : before + row.qty
      return { productId: row.productId, before, after }
    })
    const items: OperationItem[] = quote.rows.map((row) => ({
      productId: row.productId,
      qty: quote.shortfall > 0 ? 0 : row.qty,
      wantedQty: row.qty,
      unitCost: row.unitCost,
      unitPrice: null,
      lineAmount: quote.shortfall > 0 ? 0 : row.lineAmount,
    }))
    const list = quote.rows.map((row) => `${row.name} ×${row.qty}`).join(', ')

    if (quote.shortfall > 0) {
      const actor = input.source === 'automation' ? 'Автозаказ' : 'Заказ'
      return {
        day: state.day,
        type: rejected,
        storeId: input.storeId,
        source,
        items: quote.rows.map((row) => ({
          productId: row.productId,
          qty: 0,
          wantedQty: row.qty,
          unitCost: row.unitCost,
          unitPrice: null,
          lineAmount: 0,
        })),
        cashDelta: 0,
        walletDelta: 0,
        stockEffects: effects,
        cashBefore: cash,
        cashAfter: cash,
        walletBefore: wallet,
        walletAfter: wallet,
        note: `${actor} «${store.name}» на ${list} стоит ${rub(quote.cost)}. В кассе ${rub(cash)}, не хватает ${rub(quote.shortfall)}. Заказ не проведён: остатки и касса не изменились.`,
        ruleId: input.ruleId,
        shortfall: quote.shortfall,
        requestedAmount: quote.cost,
      }
    }

    const actor = input.source === 'automation' ? 'Автозаказ привёз' : 'Поставка'
    const stockText = effects.map((effect) => {
      const name = productById(effect.productId)?.name ?? effect.productId
      return `${name} ${effect.before} → ${effect.after}`
    }).join(', ')
    return {
      day: state.day,
      type: accepted,
      storeId: input.storeId,
      source,
      items,
      cashDelta: -quote.cost,
      walletDelta: 0,
      stockEffects: effects,
      cashBefore: cash,
      cashAfter: cash - quote.cost,
      walletBefore: wallet,
      walletAfter: wallet,
      note: `${actor}: ${list} на ${rub(quote.cost)}. Полка: ${stockText}. Касса ${rub(cash)} → ${rub(cash - quote.cost)}.`,
      ruleId: input.ruleId,
      requestedAmount: quote.cost,
    }
  })
}

export function placeSale(
  state: GameState,
  input: { storeId: string; productId: string; qty: number; source: Extract<OperationSource, 'player' | 'customer'> },
): GameState {
  const store = storeById(state, input.storeId)
  if (!store) return { ...state, notice: 'Такой точки нет.' }
  const product = productById(input.productId)
  if (!product) return { ...state, notice: 'Нет такого товара.' }
  if (!isUnlocked(product, state.stage)) {
    return { ...state, notice: `${product.name} ещё не продаётся. Сначала откройте следующий этап.` }
  }
  if (!isPositiveInt(input.qty) || input.qty > MAX_ORDER_QTY) {
    return { ...state, notice: `Количество продажи — целое число от 1 до ${MAX_ORDER_QTY}.` }
  }

  return commit(state, (projection) => {
    const have = stockQty(projection, input.storeId, product.id)
    const price = sellPriceOf(state, input.storeId, product.id)
    const cash = projection.cashByStore[input.storeId] ?? 0
    const wallet = projection.wallet
    const who = input.source === 'customer' ? 'Покупатель' : 'Продажа'

    if (input.qty > have) {
      const reason = have === 0
        ? `${product.name}: на полке ничего нет, просили ${input.qty}.`
        : `${product.name}: просили ${input.qty}, на полке ${have}.`
      return {
        day: state.day,
        type: 'missed_sale',
        storeId: input.storeId,
        source: input.source,
        items: [{
          productId: product.id,
          qty: 0,
          wantedQty: input.qty,
          unitCost: null,
          unitPrice: price,
          lineAmount: 0,
        }],
        cashDelta: 0,
        walletDelta: 0,
        stockEffects: [{ productId: product.id, before: have, after: have }],
        cashBefore: cash,
        cashAfter: cash,
        walletBefore: wallet,
        walletAfter: wallet,
        note: `${who} в «${store.name}». ${reason} Продажа не прошла: нельзя продать товар, которого не хватает. Касса и остаток не изменились.`,
        requestedAmount: price * input.qty,
      }
    }

    const amount = price * input.qty
    return {
      day: state.day,
      type: 'sale',
      storeId: input.storeId,
      source: input.source,
      items: [{
        productId: product.id,
        qty: input.qty,
        wantedQty: input.qty,
        unitCost: null,
        unitPrice: price,
        lineAmount: amount,
      }],
      cashDelta: amount,
      walletDelta: 0,
      stockEffects: [{ productId: product.id, before: have, after: have - input.qty }],
      cashBefore: cash,
      cashAfter: cash + amount,
      walletBefore: wallet,
      walletAfter: wallet,
      note: `${who}: ${product.name} ×${input.qty} по ${rub(price)}. Остаток ${have} → ${have - input.qty}. Касса ${rub(cash)} → ${rub(cash + amount)}.`,
    }
  })
}

export function unlockedNames(state: GameState): string {
  return productsForStage(state.stage).map((product) => product.name).join(', ')
}

export function isPurchase(type: Operation['type']): boolean {
  return type === 'delivery' || type === 'automation_delivery'
}

export function describeFlow(type: Operation['type']): string {
  const flow = flowOf(type)
  if (flow === 'in') return 'приход'
  if (flow === 'out') return 'расход'
  if (flow === 'draw') return 'изъятие'
  if (flow === 'shift') return 'перевод'
  return 'без движения'
}
