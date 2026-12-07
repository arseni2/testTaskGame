import { LOW_STOCK_QTY, START_CASH } from './config'
import { PRODUCTS, priceFactor, productById, unitCost } from './catalog'
import type { GameState, Operation, OperationType, StoreState } from './types'

export interface Projection {
  cashByStore: Record<string, number>
  stock: Record<string, Record<string, number>>
  wallet: number
  revenue: number
  purchases: number
  expansion: number
  withdrawals: number
  contributions: number
  transferOut: number
  transferIn: number
}

export interface CashBridge {
  storeId: string
  opening: number
  revenue: number
  purchases: number
  expansion: number
  withdrawals: number
  contributions: number
  transferOut: number
  transferIn: number
  expectedClosing: number
  summedClosing: number
  difference: number
  ok: boolean
}

export interface StockBridge {
  productId: string
  opening: number
  inbound: number
  outbound: number
  expectedClosing: number
  summedClosing: number
  difference: number
  ok: boolean
}

export interface PeriodReport {
  revenue: number
  purchases: number
  expansion: number
  result: number
  withdrawals: number
  contributions: number
  transferOut: number
  transferIn: number
}

export interface MasterIdentity {
  capital: number
  cash: number
  wallet: number
  left: number
  right: number
  revenue: number
  purchases: number
  expansion: number
  difference: number
  ok: boolean
}

const PURCHASE_TYPES = new Set<OperationType>(['delivery', 'automation_delivery'])

export function emptyStock(): Record<string, number> {
  return {}
}

export function project(state: Pick<GameState, 'stores' | 'operations'>): Projection {
  const cashByStore: Record<string, number> = {}
  const stock: Record<string, Record<string, number>> = {}
  for (const store of state.stores) {
    cashByStore[store.id] = store.initialCash
    stock[store.id] = {}
  }

  const totals = {
    wallet: 0,
    revenue: 0,
    purchases: 0,
    expansion: 0,
    withdrawals: 0,
    contributions: 0,
    transferOut: 0,
    transferIn: 0,
  }

  for (const operation of state.operations) {
    if (cashByStore[operation.storeId] === undefined) cashByStore[operation.storeId] = 0
    if (!stock[operation.storeId]) stock[operation.storeId] = {}
    cashByStore[operation.storeId] += operation.cashDelta
    totals.wallet += operation.walletDelta
    applyStock(stock[operation.storeId], operation)
    addTotals(totals, operation)
  }

  return { cashByStore, stock, ...totals }
}

function applyStock(stock: Record<string, number>, operation: Operation) {
  const sign = PURCHASE_TYPES.has(operation.type) ? 1 : operation.type === 'sale' ? -1 : 0
  if (sign === 0) return
  for (const item of operation.items) {
    stock[item.productId] = (stock[item.productId] ?? 0) + sign * item.qty
  }
}

function addTotals(
  totals: Omit<Projection, 'cashByStore' | 'stock'>,
  operation: Operation,
) {
  if (operation.type === 'sale') totals.revenue += operation.cashDelta
  if (PURCHASE_TYPES.has(operation.type)) totals.purchases += -operation.cashDelta
  if (operation.type === 'expansion') totals.expansion += -operation.cashDelta
  if (operation.type === 'withdraw') totals.withdrawals += operation.walletDelta
  if (operation.type === 'contribution') totals.contributions += -operation.walletDelta
  if (operation.type === 'transfer_out') totals.transferOut += -operation.cashDelta
  if (operation.type === 'transfer_in') totals.transferIn += operation.cashDelta
}

export function stockQty(projection: Projection, storeId: string, productId: string): number {
  return projection.stock[storeId]?.[productId] ?? 0
}

export function inPeriod(operation: Operation, dayFrom?: number, dayTo?: number): boolean {
  if (dayFrom !== undefined && operation.day < dayFrom) return false
  if (dayTo !== undefined && operation.day > dayTo) return false
  return true
}

export function beforePeriod(operation: Operation, dayFrom?: number): boolean {
  return dayFrom !== undefined && operation.day < dayFrom
}

export function bridgeForStore(
  state: Pick<GameState, 'stores' | 'operations'>,
  storeId: string,
  dayFrom?: number,
  dayTo?: number,
): CashBridge {
  const store = state.stores.find((item) => item.id === storeId)
  const openingBase = store?.initialCash ?? 0
  const bucket = emptyBucket()
  let priorDelta = 0
  let rangeDelta = 0

  for (const operation of state.operations) {
    if (operation.storeId !== storeId) continue
    if (beforePeriod(operation, dayFrom)) {
      priorDelta += operation.cashDelta
      continue
    }
    if (!inPeriod(operation, dayFrom, dayTo)) continue
    rangeDelta += operation.cashDelta
    addTotals(bucket, operation)
  }

  const opening = openingBase + priorDelta
  const summedClosing = opening + rangeDelta
  const expectedClosing =
    opening +
    bucket.revenue -
    bucket.purchases -
    bucket.expansion -
    bucket.withdrawals +
    bucket.contributions -
    bucket.transferOut +
    bucket.transferIn
  const difference = expectedClosing - summedClosing

  return {
    storeId,
    opening,
    ...bucket,
    expectedClosing,
    summedClosing,
    difference,
    ok: difference === 0,
  }
}

function emptyBucket() {
  return {
    wallet: 0,
    revenue: 0,
    purchases: 0,
    expansion: 0,
    withdrawals: 0,
    contributions: 0,
    transferOut: 0,
    transferIn: 0,
  }
}

export function periodReport(
  state: Pick<GameState, 'operations'>,
  storeId?: string,
  dayFrom?: number,
  dayTo?: number,
): PeriodReport {
  const bucket = emptyBucket()
  for (const operation of state.operations) {
    if (storeId && operation.storeId !== storeId) continue
    if (!inPeriod(operation, dayFrom, dayTo)) continue
    addTotals(bucket, operation)
  }
  return {
    revenue: bucket.revenue,
    purchases: bucket.purchases,
    expansion: bucket.expansion,
    result: bucket.revenue - bucket.purchases - bucket.expansion,
    withdrawals: bucket.withdrawals,
    contributions: bucket.contributions,
    transferOut: bucket.transferOut,
    transferIn: bucket.transferIn,
  }
}

export function stockBridgeForStore(
  state: Pick<GameState, 'operations'>,
  storeId: string,
  dayFrom?: number,
  dayTo?: number,
): StockBridge[] {
  const ids = new Set<string>()
  for (const operation of state.operations) {
    if (operation.storeId !== storeId) continue
    for (const item of operation.items) ids.add(item.productId)
    for (const effect of operation.stockEffects) ids.add(effect.productId)
  }

  return [...ids].map((productId) => {
    let opening = 0
    let inbound = 0
    let outbound = 0
    let running = 0
    for (const operation of state.operations) {
      if (operation.storeId !== storeId) continue
      const moved = movedQty(operation, productId)
      const inRange = !beforePeriod(operation, dayFrom) && inPeriod(operation, dayFrom, dayTo)
      if (beforePeriod(operation, dayFrom)) {
        opening += moved
        running += moved
        continue
      }
      if (!inRange) continue
      if (moved > 0) inbound += moved
      if (moved < 0) outbound += -moved
      running += moved
    }
    const expectedClosing = opening + inbound - outbound
    return {
      productId,
      opening,
      inbound,
      outbound,
      expectedClosing,
      summedClosing: running,
      difference: expectedClosing - running,
      ok: expectedClosing === running,
    }
  })
}

function movedQty(operation: Operation, productId: string): number {
  const sign = PURCHASE_TYPES.has(operation.type) ? 1 : operation.type === 'sale' ? -1 : 0
  if (sign === 0) return 0
  return operation.items
    .filter((item) => item.productId === productId)
    .reduce((sum, item) => sum + sign * item.qty, 0)
}

export function masterIdentity(state: Pick<GameState, 'stores' | 'operations'>): MasterIdentity {
  const projection = project(state)
  const capital = state.stores.reduce((sum, store) => sum + store.initialCash, 0)
  const cash = Object.values(projection.cashByStore).reduce((sum, value) => sum + value, 0)
  const left = cash + projection.wallet
  const right = capital + projection.revenue - projection.purchases - projection.expansion
  return {
    capital,
    cash,
    wallet: projection.wallet,
    left,
    right,
    revenue: projection.revenue,
    purchases: projection.purchases,
    expansion: projection.expansion,
    difference: left - right,
    ok: left === right,
  }
}

export interface Audit {
  ok: boolean
  problems: string[]
}

export function audit(state: Pick<GameState, 'stores' | 'operations'>): Audit {
  const problems: string[] = []
  const projection = project(state)
  const identity = masterIdentity(state)
  if (!identity.ok) {
    problems.push(`Контрольная сумма разошлась на ${identity.difference}.`)
  }
  if (identity.capital !== START_CASH && state.stores.some((store) => store.initialCash > 0)) {
    const extra = state.stores.filter((store) => store.initialCash !== 0 && store.initialCash !== START_CASH)
    if (extra.length > 0) problems.push('Стартовая касса записана не по правилам партии.')
  }

  for (const store of state.stores) {
    const cash = projection.cashByStore[store.id] ?? 0
    if (cash < 0) problems.push(`Касса «${store.name}» ушла в минус.`)
    for (const [productId, qty] of Object.entries(projection.stock[store.id] ?? {})) {
      if (qty < 0) problems.push(`Остаток ${productId} в «${store.name}» ушёл в минус.`)
    }
    const bridge = bridgeForStore(state, store.id)
    if (!bridge.ok) problems.push(`Формула кассы не сходится в «${store.name}».`)
    if (bridge.summedClosing !== cash) problems.push(`Касса «${store.name}» не равна сумме операций.`)
  }
  if (projection.wallet < 0) problems.push('Кошелёк ушёл в минус.')

  const runningCash: Record<string, number> = {}
  for (const store of state.stores) runningCash[store.id] = store.initialCash
  let wallet = 0
  const effectStock: Record<string, Record<string, number>> = {}
  for (const store of state.stores) effectStock[store.id] = {}

  for (const operation of state.operations) {
    const cash = runningCash[operation.storeId]
    if (cash === undefined) {
      problems.push(`Операция ${operation.id} ссылается на неизвестную точку.`)
      continue
    }
    if (operation.cashBefore !== cash) problems.push(`Операция ${operation.id}: касса «до» не совпадает с журналом.`)
    if (operation.walletBefore !== wallet) problems.push(`Операция ${operation.id}: кошелёк «до» не совпадает с журналом.`)
    runningCash[operation.storeId] = cash + operation.cashDelta
    wallet += operation.walletDelta
    if (operation.cashAfter !== runningCash[operation.storeId]) {
      problems.push(`Операция ${operation.id}: касса «после» не равна кассе «до» плюс сумма.`)
    }
    if (operation.walletAfter !== wallet) {
      problems.push(`Операция ${operation.id}: кошелёк «после» не сходится.`)
    }
    if (operation.cashAfter < 0) problems.push(`Операция ${operation.id} уводит кассу в минус.`)
    for (const effect of operation.stockEffects) {
      const before = effectStock[operation.storeId][effect.productId] ?? 0
      if (effect.before !== before) {
        problems.push(`Операция ${operation.id}: остаток «до» для ${effect.productId} не сходится.`)
      }
      effectStock[operation.storeId][effect.productId] = effect.after
    }
  }

  for (const store of state.stores) {
    const fromItems = projection.stock[store.id] ?? {}
    const fromEffects = effectStock[store.id] ?? {}
    const ids = new Set([...Object.keys(fromItems), ...Object.keys(fromEffects)])
    for (const productId of ids) {
      if ((fromItems[productId] ?? 0) !== (fromEffects[productId] ?? 0)) {
        problems.push(`Остаток ${productId} в «${store.name}» по строкам и по снимкам не совпал.`)
      }
    }
  }

  return { problems, ok: problems.length === 0 }
}

export function dayMovement(state: Pick<GameState, 'operations' | 'day'>, storeId: string, productId: string, day = state.day) {
  let soldQty = 0
  let missedQty = 0
  for (const operation of state.operations) {
    if (operation.day !== day || operation.storeId !== storeId) continue
    for (const item of operation.items) {
      if (item.productId !== productId) continue
      if (operation.type === 'sale') soldQty += item.qty
      if (operation.type === 'missed_sale') missedQty += item.wantedQty
    }
  }
  return { soldQty, missedQty }
}

export interface ProductStat {
  productId: string
  storeId: string
  qty: number
  unitCost: number
  sellPrice: number
  weight: number
  priceFactor: number
  cover: number
  low: boolean
  status: 'empty' | 'low' | 'slow' | 'ok'
}

export function productStats(state: GameState, projection: Projection): ProductStat[] {
  const rows: ProductStat[] = []
  const span = 7
  const from = Math.max(1, state.day - span + 1)
  for (const store of state.stores) {
    for (const product of PRODUCTS) {
      const qty = stockQty(projection, store.id, product.id)
      const sellPrice = state.prices.find((price) => price.storeId === store.id && price.productId === product.id)?.price ?? product.basePrice
      const weight = state.adaptation.weights[store.id]?.[product.id] ?? 1
      let sold = 0
      for (const operation of state.operations) {
        if (operation.storeId !== store.id || operation.type !== 'sale') continue
        if (operation.day < from || operation.day > state.day) continue
        for (const item of operation.items) {
          if (item.productId === product.id) sold += item.qty
        }
      }
      const days = state.day - from + 1
      const average = sold / days
      const cover = qty / Math.max(average, 0.5)
      const low = qty <= LOW_STOCK_QTY
      const status = qty === 0 ? 'empty' : low ? 'low' : cover > 8 ? 'slow' : 'ok'
      rows.push({
        productId: product.id,
        storeId: store.id,
        qty,
        unitCost: unitCost(product, state.stage),
        sellPrice,
        weight,
        priceFactor: priceFactor(product.basePrice, sellPrice),
        cover,
        low,
        status,
      })
    }
  }
  return rows
}

export function stockValue(state: GameState, projection: Projection, storeId: string): number {
  let total = 0
  for (const product of PRODUCTS) {
    total += stockQty(projection, storeId, product.id) * unitCost(product, state.stage)
  }
  return total
}

export function capitalOf(stores: StoreState[]): number {
  return stores.reduce((sum, store) => sum + store.initialCash, 0)
}

export function knownProductName(productId: string): string {
  return productById(productId)?.name ?? productId
}
