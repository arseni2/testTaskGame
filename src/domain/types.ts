export const SCHEMA_VERSION = 1 as const

export type Stage = 'stall' | 'store' | 'chain'

export type OperationType =
  | 'delivery'
  | 'sale'
  | 'missed_sale'
  | 'order_rejected'
  | 'automation_rejected'
  | 'automation_delivery'
  | 'expansion'
  | 'withdraw'
  | 'contribution'
  | 'transfer_out'
  | 'transfer_in'

export type OperationSource = 'player' | 'customer' | 'automation' | 'expansion'

export type Flow = 'in' | 'out' | 'flat' | 'draw' | 'shift'

export interface OperationItem {
  productId: string
  qty: number
  wantedQty: number
  unitCost: number | null
  unitPrice: number | null
  lineAmount: number
}

export interface StockEffect {
  productId: string
  before: number
  after: number
}

export interface Operation {
  id: string
  day: number
  seq: number
  type: OperationType
  storeId: string
  source: OperationSource
  items: OperationItem[]
  cashDelta: number
  walletDelta: number
  stockEffects: StockEffect[]
  cashBefore: number
  cashAfter: number
  walletBefore: number
  walletAfter: number
  note: string
  ruleId?: string
  linkId?: string
  counterpartyStoreId?: string
  shortfall?: number
  requestedAmount?: number
}

export interface StoreState {
  id: string
  name: string
  openedOnDay: number
  initialCash: number
}

export interface ShelfPrice {
  storeId: string
  productId: string
  price: number
}

export interface AutomationRule {
  id: string
  storeId: string
  productId: string
  enabled: boolean
  minQty: number
  orderQty: number
}

export interface AdaptationParams {
  learningRate: number
  stockoutGain: number
  slowGain: number
  elasticity: number
  minWeight: number
  maxWeight: number
}

export interface DemandSignal {
  day: number
  storeId: string
  productId: string
  soldQty: number
  missedQty: number
  endQty: number
  sellPrice: number
  basePrice: number
  stockoutRate: number
  cover: number
  slow: number
  priceGap: number
  priceFactor: number
  delta: number
  weightBefore: number
  weightAfter: number
}

export interface AdaptationState {
  params: AdaptationParams
  weights: Record<string, Record<string, number>>
  lastSignals: DemandSignal[]
  log: DemandSignal[]
}

export interface BasketLine {
  productId: string
  qty: number
}

export interface Customer {
  id: string
  storeId: string
  lines: BasketLine[]
}

export interface GameState {
  schemaVersion: typeof SCHEMA_VERSION
  seed: number
  day: number
  stage: Stage
  stores: StoreState[]
  operations: Operation[]
  prices: ShelfPrice[]
  rules: AutomationRule[]
  adaptation: AdaptationState
  selectedStoreId: string
  seq: number
  queue: Customer[]
  queueLocked: boolean
  lastNote: string
  notice: string | null
  hintsDismissed: boolean
}

export interface OrderLine {
  productId: string
  qty: number
}
