import { MAX_SIM_DAYS } from './config'
import { applyAdaptation } from './adaptation'
import { runAutomation } from './automation'
import { PRODUCTS, productById, storeName } from './catalog'
import { placeSale } from './engine'
import { rub } from './format'
import { buildQueue } from './queue'
import type { GameState, Operation } from './types'

export function liveDay(state: GameState): GameState {
  const day = state.day
  const queue = state.queue
  let next: GameState = { ...state, queue: [], queueLocked: true, notice: null }
  for (const customer of queue) {
    for (const line of customer.lines) {
      next = placeSale(next, {
        storeId: customer.storeId,
        productId: line.productId,
        qty: line.qty,
        source: 'customer',
      })
    }
  }
  const beforeAutomation = next.operations.length
  next = runAutomation(next)
  const autoOps = next.operations.slice(beforeAutomation)
  const weightsBefore = snapshotWeights(next)
  next = applyAdaptation(next)
  next = {
    ...next,
    day: day + 1,
    queueLocked: false,
    operations: next.operations,
  }
  next = { ...next, queue: buildQueue(next) }
  next.lastNote = summarizeDay(day, next, autoOps, weightsBefore)
  next.notice = null
  return next
}

export function liveDays(state: GameState, count: number): GameState {
  const days = Math.min(MAX_SIM_DAYS, Math.max(1, Math.floor(count)))
  if (days === 1) return liveDay(state)
  const startDay = state.day
  const weightsBefore = snapshotWeights(state)
  const startLength = state.operations.length
  let next = state
  for (let index = 0; index < days; index += 1) next = liveDay(next)
  const fresh = next.operations.slice(startLength)
  next.lastNote = summarizeSpan(startDay, days, next, fresh, weightsBefore)
  next.notice = null
  return next
}

function snapshotWeights(state: GameState): Record<string, Record<string, number>> {
  const copy: Record<string, Record<string, number>> = {}
  for (const [storeId, products] of Object.entries(state.adaptation.weights)) {
    copy[storeId] = { ...products }
  }
  return copy
}

function summarizeDay(day: number, state: GameState, autoOps: Operation[], weightsBefore: Record<string, Record<string, number>>): string {
  const ops = state.operations.filter((operation) => operation.day === day)
  return `${spanHeadline(day, 1, state.day)} ${movementText(ops)} ${automationText(autoOps)} ${weightText(state, weightsBefore)}`
}

function summarizeSpan(
  startDay: number,
  days: number,
  state: GameState,
  fresh: Operation[],
  weightsBefore: Record<string, Record<string, number>>,
): string {
  const autoOps = fresh.filter((operation) => operation.type === 'automation_delivery' || operation.type === 'automation_rejected')
  return `${spanHeadline(startDay, days, state.day)} ${movementText(fresh)} ${automationText(autoOps)} ${weightText(state, weightsBefore)}`
}

function spanHeadline(startDay: number, days: number, now: number): string {
  if (days === 1) return `Прожит день ${startDay}. Сейчас день ${now}.`
  return `Прожито ${days} дней, с ${startDay} по ${startDay + days - 1}. Сейчас день ${now}.`
}

function movementText(operations: Operation[]): string {
  let revenue = 0
  let purchases = 0
  let missed = 0
  let sales = 0
  for (const operation of operations) {
    if (operation.type === 'sale') {
      sales += 1
      revenue += operation.cashDelta
    }
    if (operation.type === 'delivery' || operation.type === 'automation_delivery') purchases += -operation.cashDelta
    if (operation.type === 'missed_sale') missed += 1
  }
  return `Продаж ${sales} на ${rub(revenue)}, закупок на ${rub(purchases)}, упущенных позиций ${missed}.`
}

function automationText(operations: Operation[]): string {
  const done = operations.filter((operation) => operation.type === 'automation_delivery')
  const rejected = operations.filter((operation) => operation.type === 'automation_rejected')
  if (done.length === 0 && rejected.length === 0) return 'Автозаказ не сработал.'
  const parts: string[] = []
  if (done.length > 0) {
    const names = done.map((operation) => operation.note.split('.')[0]).slice(0, 3)
    parts.push(`Автозаказ провёл ${done.length}: ${names.join('; ')}`)
  }
  if (rejected.length > 0) {
    parts.push(`Автозаказ не прошёл ${rejected.length} раз — не хватило денег, остатки не изменились`)
  }
  return `${parts.join('. ')}.`
}

function weightText(state: GameState, before: Record<string, Record<string, number>>): string {
  const shifts: { label: string; delta: number }[] = []
  for (const store of state.stores) {
    for (const product of PRODUCTS) {
      const nextWeight = state.adaptation.weights[store.id]?.[product.id]
      const prevWeight = before[store.id]?.[product.id]
      if (nextWeight === undefined || prevWeight === undefined) continue
      const delta = nextWeight - prevWeight
      if (Math.abs(delta) < 0.01) continue
      const where = state.stores.length > 1 ? ` (${storeName(state, store.id)})` : ''
      shifts.push({ label: `${productById(product.id)?.name ?? product.id}${where}`, delta })
    }
  }
  if (shifts.length === 0) return 'Веса спроса почти не сдвинулись.'
  shifts.sort((left, right) => Math.abs(right.delta) - Math.abs(left.delta))
  const top = shifts.slice(0, 3).map((shift) => `${shift.label} ${formatDelta(shift.delta)}`)
  return `Спрос изменился для следующих дней: ${top.join(', ')}.`
}

function formatDelta(value: number): string {
  const rounded = Math.round(value * 100) / 100
  const text = rounded.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return rounded > 0 ? `+${text}` : text
}
