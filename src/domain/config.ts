import type { AdaptationParams, Stage } from './types'

export const SAVE_KEY = 'ot-larka-save-v1'
export const START_CASH = 12_000
export const SIGNAL_LOG_LIMIT = 1000
export const MAX_SIM_DAYS = 30
export const MAX_ORDER_QTY = 10_000
export const LOW_STOCK_QTY = 5
export const PAGE_SIZE = 25

export const STORE_FEE = 8_000
export const CHAIN_FEE = 20_000
export const THIRD_FEE = 10_000
export const STORE_MIN_DAY = 5
export const STORE_MIN_REVENUE = 20_000
export const CHAIN_MIN_DAY = 12
export const CHAIN_MIN_REVENUE = 70_000
export const MAX_STORES = 3
export const MAX_RULES: Record<Stage, number> = {
  stall: 1,
  store: 4,
  chain: 4,
}

export const ADAPTATION: AdaptationParams = {
  learningRate: 0.25,
  stockoutGain: 0.8,
  slowGain: 0.35,
  elasticity: 0.45,
  minWeight: 0.45,
  maxWeight: 2.4,
}

export const PRICE_FACTOR_MIN = 0.4
export const PRICE_FACTOR_MAX = 1.8
export const COVER_SLOW_FROM = 8
