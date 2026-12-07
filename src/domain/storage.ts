import { newGame } from './actions'
import { SAVE_KEY } from './config'
import { defaultAdaptation, defaultPrices, defaultWeights } from './catalog'
import { buildQueue } from './queue'
import { SCHEMA_VERSION, type Customer, type GameState, type Operation, type OperationType, type Stage } from './types'

const OPERATION_TYPES = new Set<OperationType>([
  'delivery',
  'sale',
  'missed_sale',
  'order_rejected',
  'automation_rejected',
  'automation_delivery',
  'expansion',
  'withdraw',
  'contribution',
  'transfer_out',
  'transfer_in',
])

const STAGES = new Set<Stage>(['stall', 'store', 'chain'])
const SOURCES = new Set(['player', 'customer', 'automation', 'expansion'])
const MAX_OPERATIONS = 20_000

export type ParseResult = { ok: true; state: GameState } | { ok: false; error: string }

export function parseSave(raw: string): ParseResult {
  try {
    return sanitize(JSON.parse(raw) as unknown)
  } catch {
    return { ok: false, error: 'Файл не похож на JSON.' }
  }
}

export function loadGame(): { state: GameState; notice: string | null } {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return { state: newGame(), notice: null }
    const parsed = parseSave(raw)
    if (!parsed.ok) return { state: newGame(), notice: `${parsed.error} Начата новая партия.` }
    return { state: parsed.state, notice: null }
  } catch {
    return { state: newGame(), notice: 'Сохранение не прочиталось. Начата новая партия.' }
  }
}

export function saveGame(state: GameState) {
  localStorage.setItem(SAVE_KEY, JSON.stringify(state))
}

function sanitize(value: unknown): ParseResult {
  if (!isRecord(value)) return { ok: false, error: 'В сохранении нет партии.' }
  if (value.schemaVersion !== SCHEMA_VERSION) return { ok: false, error: 'Эта версия сохранения не поддерживается.' }
  if (!STAGES.has(value.stage as Stage)) return { ok: false, error: 'В сохранении неизвестный этап.' }
  if (!Array.isArray(value.stores) || value.stores.length < 1 || value.stores.length > 3) {
    return { ok: false, error: 'В сохранении нет точек.' }
  }
  if (!Array.isArray(value.operations) || value.operations.length > MAX_OPERATIONS) {
    return { ok: false, error: 'Журнал слишком большой.' }
  }

  const stores = value.stores.map(asStore)
  if (stores.some((store) => store === null)) return { ok: false, error: 'Точка в сохранении записана неполно.' }
  const operations = value.operations.map(asOperation)
  if (operations.some((operation) => operation === null)) return { ok: false, error: 'В журнале есть непонятная операция.' }

  const storeList = stores as GameState['stores']
  const operationList = operations as Operation[]
  const storeIds = storeList.map((store) => store.id)
  if (operationList.some((operation) => !storeIds.includes(operation.storeId))) {
    return { ok: false, error: 'Операция ссылается на точку, которой нет.' }
  }

  const maxSeq = operationList.reduce((max, operation) => Math.max(max, operation.seq), 0)
  const selected = typeof value.selectedStoreId === 'string' && storeIds.includes(value.selectedStoreId)
    ? value.selectedStoreId
    : storeList[0].id
  const seed = finiteNumber(value.seed) ?? 1
  const day = positiveInt(value.day) ?? 1

  const state: GameState = {
    schemaVersion: SCHEMA_VERSION,
    seed,
    day,
    stage: value.stage as Stage,
    stores: storeList,
    operations: operationList,
    prices: Array.isArray(value.prices) ? value.prices as GameState['prices'] : defaultPrices(storeIds),
    rules: Array.isArray(value.rules) ? value.rules as GameState['rules'] : [],
    adaptation: asAdaptation(value.adaptation, storeIds),
    selectedStoreId: selected,
    seq: Math.max(finiteNumber(value.seq) ?? 0, maxSeq),
    queue: [],
    queueLocked: value.queueLocked === true,
    lastNote: typeof value.lastNote === 'string' ? value.lastNote : 'Партия загружена из сохранения.',
    notice: typeof value.notice === 'string' ? value.notice : null,
    hintsDismissed: value.hintsDismissed === true,
  }
  state.queue = asQueue(value.queue) ?? buildQueue(state)
  return { ok: true, state }
}

function asStore(value: unknown): GameState['stores'][number] | null {
  if (!isRecord(value)) return null
  if (typeof value.id !== 'string' || typeof value.name !== 'string') return null
  if (!Number.isInteger(value.initialCash) || !Number.isInteger(value.openedOnDay)) return null
  return {
    id: value.id,
    name: value.name,
    openedOnDay: value.openedOnDay as number,
    initialCash: value.initialCash as number,
  }
}

function asOperation(value: unknown): Operation | null {
  if (!isRecord(value)) return null
  if (typeof value.id !== 'string' || typeof value.storeId !== 'string' || typeof value.note !== 'string') return null
  if (!OPERATION_TYPES.has(value.type as OperationType)) return null
  if (!SOURCES.has(value.source as string)) return null
  if (!Number.isInteger(value.day) || !Number.isInteger(value.seq)) return null
  if (!Number.isFinite(value.cashDelta) || !Number.isFinite(value.walletDelta)) return null
  if (!Number.isFinite(value.cashBefore) || !Number.isFinite(value.cashAfter)) return null
  if (!Number.isFinite(value.walletBefore) || !Number.isFinite(value.walletAfter)) return null
  if (!Array.isArray(value.items) || !Array.isArray(value.stockEffects)) return null
  return value as unknown as Operation
}

function asAdaptation(value: unknown, storeIds: string[]): GameState['adaptation'] {
  const fallback = defaultAdaptation(storeIds)
  if (!isRecord(value)) return fallback
  const weights = isRecord(value.weights) ? value.weights as GameState['adaptation']['weights'] : defaultWeights(storeIds)
  for (const storeId of storeIds) {
    if (!isRecord(weights[storeId])) weights[storeId] = defaultWeights([storeId])[storeId]
  }
  return {
    params: { ...fallback.params, ...(isRecord(value.params) ? value.params : {}) },
    weights,
    lastSignals: Array.isArray(value.lastSignals) ? value.lastSignals as GameState['adaptation']['lastSignals'] : [],
    log: Array.isArray(value.log) ? value.log as GameState['adaptation']['log'] : [],
  }
}

function asQueue(value: unknown): Customer[] | null {
  if (!Array.isArray(value)) return null
  const queue: Customer[] = []
  for (const item of value) {
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.storeId !== 'string' || !Array.isArray(item.lines)) {
      return null
    }
    const lines = []
    for (const line of item.lines) {
      if (!isRecord(line) || typeof line.productId !== 'string' || !Number.isInteger(line.qty)) return null
      lines.push({ productId: line.productId, qty: line.qty as number })
    }
    queue.push({ id: item.id, storeId: item.storeId, lines })
  }
  return queue
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function positiveInt(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null
}
