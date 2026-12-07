import {
  ADAPTATION,
  PRICE_FACTOR_MAX,
  PRICE_FACTOR_MIN,
  START_CASH,
} from './config'
import { rub } from './format'
import type {
  AdaptationState,
  Flow,
  GameState,
  OperationType,
  ShelfPrice,
  Stage,
  StoreState,
} from './types'

export interface ProductDef {
  id: string
  name: string
  unit: string
  glyph: string
  baseCost: number
  basePrice: number
  unlockAt: Stage
}

export const PRODUCTS: ProductDef[] = [
  { id: 'bread', name: 'Хлеб', unit: 'шт', glyph: '🍞', baseCost: 25, basePrice: 45, unlockAt: 'stall' },
  { id: 'milk', name: 'Молоко', unit: 'шт', glyph: '🥛', baseCost: 60, basePrice: 95, unlockAt: 'stall' },
  { id: 'water', name: 'Вода', unit: 'шт', glyph: '💧', baseCost: 20, basePrice: 40, unlockAt: 'stall' },
  { id: 'chocolate', name: 'Батончик', unit: 'шт', glyph: '🍫', baseCost: 35, basePrice: 70, unlockAt: 'stall' },
  { id: 'cheese', name: 'Сыр', unit: 'шт', glyph: '🧀', baseCost: 180, basePrice: 280, unlockAt: 'store' },
  { id: 'eggs', name: 'Яйца', unit: 'шт', glyph: '🥚', baseCost: 90, basePrice: 150, unlockAt: 'store' },
  { id: 'coffee', name: 'Кофе', unit: 'шт', glyph: '☕', baseCost: 220, basePrice: 390, unlockAt: 'store' },
  { id: 'juice', name: 'Сок', unit: 'шт', glyph: '🧃', baseCost: 70, basePrice: 130, unlockAt: 'store' },
  { id: 'tea', name: 'Чай', unit: 'шт', glyph: '🍵', baseCost: 80, basePrice: 150, unlockAt: 'chain' },
  { id: 'cookies', name: 'Печенье', unit: 'шт', glyph: '🍪', baseCost: 45, basePrice: 90, unlockAt: 'chain' },
]

export const STARTER_LINES = [
  { productId: 'bread', qty: 20 },
  { productId: 'milk', qty: 10 },
  { productId: 'water', qty: 15 },
  { productId: 'chocolate', qty: 10 },
] as const

export const FIRST_STORE = {
  id: 'metro',
  name: 'Ларек у метро',
} as const

export const SECOND_STORE = {
  id: 'central',
  name: 'Магазин на Центральной',
} as const

export const THIRD_STORE = {
  id: 'station',
  name: 'Точка у вокзала',
} as const

export const STAGE_LABEL: Record<Stage, string> = {
  stall: 'Ларек',
  store: 'Магазин',
  chain: 'Сеть',
}

export const WHOLESALE: Record<Stage, number> = {
  stall: 1,
  store: 0.92,
  chain: 0.85,
}

export const OPERATION_LABEL: Record<OperationType, string> = {
  delivery: 'Поставка',
  sale: 'Продажа',
  missed_sale: 'Нет товара',
  order_rejected: 'Заказ отклонён',
  automation_rejected: 'Автозаказ не прошёл',
  automation_delivery: 'Автозаказ',
  expansion: 'Развитие',
  withdraw: 'Изъятие',
  contribution: 'Взнос',
  transfer_out: 'Перевод исходящий',
  transfer_in: 'Перевод входящий',
}

export const SOURCE_LABEL = {
  player: 'Игрок',
  customer: 'Покупатель',
  automation: 'Автозаказ',
  expansion: 'Развитие',
} as const

export function stageRank(stage: Stage): number {
  if (stage === 'stall') return 0
  if (stage === 'store') return 1
  return 2
}

export function productById(productId: string): ProductDef | undefined {
  return PRODUCTS.find((product) => product.id === productId)
}

export function isUnlocked(product: ProductDef, stage: Stage): boolean {
  return stageRank(product.unlockAt) <= stageRank(stage)
}

export function productsForStage(stage: Stage): ProductDef[] {
  return PRODUCTS.filter((product) => isUnlocked(product, stage))
}

export function unitCost(product: ProductDef, stage: Stage): number {
  return Math.round(product.baseCost * WHOLESALE[stage])
}

export function maxShelfPrice(product: ProductDef): number {
  return product.basePrice * 3
}

export function priceFactor(basePrice: number, sellPrice: number): number {
  if (sellPrice <= 0) return PRICE_FACTOR_MAX
  const raw = basePrice / sellPrice
  return clamp(raw, PRICE_FACTOR_MIN, PRICE_FACTOR_MAX)
}

export function demandScore(weight: number, basePrice: number, sellPrice: number): number {
  return weight * priceFactor(basePrice, sellPrice)
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function isPositiveInt(value: number): boolean {
  return Number.isInteger(value) && value > 0
}

export function isNonNegativeInt(value: number): boolean {
  return Number.isInteger(value) && value >= 0
}

export function defaultPrices(storeIds: string[]): ShelfPrice[] {
  return storeIds.flatMap((storeId) =>
    PRODUCTS.map((product) => ({
      storeId,
      productId: product.id,
      price: product.basePrice,
    })),
  )
}

export function defaultWeights(storeIds: string[]): Record<string, Record<string, number>> {
  const weights: Record<string, Record<string, number>> = {}
  for (const storeId of storeIds) {
    weights[storeId] = {}
    for (const product of PRODUCTS) weights[storeId][product.id] = 1
  }
  return weights
}

export function defaultAdaptation(storeIds: string[]): AdaptationState {
  return {
    params: { ...ADAPTATION },
    weights: defaultWeights(storeIds),
    lastSignals: [],
    log: [],
  }
}

export function createStore(id: string, name: string, day: number, initialCash: number): StoreState {
  return { id, name, openedOnDay: day, initialCash }
}

export function firstStore(): StoreState {
  return createStore(FIRST_STORE.id, FIRST_STORE.name, 1, START_CASH)
}

export function sellPriceOf(state: GameState, storeId: string, productId: string): number {
  const row = state.prices.find((price) => price.storeId === storeId && price.productId === productId)
  return row?.price ?? productById(productId)?.basePrice ?? 0
}

export function weightOf(state: GameState, storeId: string, productId: string): number {
  return state.adaptation.weights[storeId]?.[productId] ?? 1
}

export function storeById(state: GameState, storeId: string): StoreState | undefined {
  return state.stores.find((store) => store.id === storeId)
}

export function storeName(state: GameState, storeId: string): string {
  return storeById(state, storeId)?.name ?? storeId
}

export function flowOf(type: OperationType): Flow {
  if (type === 'sale' || type === 'contribution' || type === 'transfer_in') return 'in'
  if (type === 'withdraw') return 'draw'
  if (type === 'transfer_out') return 'shift'
  if (type === 'missed_sale' || type === 'order_rejected' || type === 'automation_rejected') return 'flat'
  return 'out'
}

export function stageTitle(stage: Stage): string {
  return STAGE_LABEL[stage]
}

export function wholesaleLabel(stage: Stage): string {
  const discount = Math.round((1 - WHOLESALE[stage]) * 100)
  if (discount === 0) return 'закупка по базовой цене'
  return `закупка дешевле на ${discount}%`
}

export function moneyPhrase(amount: number): string {
  return rub(amount)
}
