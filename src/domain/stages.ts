import {
  CHAIN_FEE,
  CHAIN_MIN_DAY,
  CHAIN_MIN_REVENUE,
  MAX_STORES,
  STORE_FEE,
  STORE_MIN_DAY,
  STORE_MIN_REVENUE,
  THIRD_FEE,
} from './config'
import { rub } from './format'
import { project } from './project'
import type { GameState } from './types'

export interface GateCheck {
  label: string
  ok: boolean
  detail: string
}

export interface Gate {
  kind: 'store' | 'chain' | 'third' | 'done'
  title: string
  fee: number
  ready: boolean
  block: string
  payerStoreId: string | null
  cashAfter: number | null
  checks: GateCheck[]
  perks: string[]
}

export function currentGate(state: GameState): Gate {
  if (state.stage === 'stall') return storeGate(state)
  if (state.stage === 'store') return chainGate(state)
  if (state.stores.length < MAX_STORES) return thirdGate(state)
  return {
    kind: 'done',
    title: 'Сеть из трёх точек',
    fee: 0,
    ready: false,
    block: 'Это потолок партии: три точки с отдельными кассами, полками и спросом.',
    payerStoreId: null,
    cashAfter: null,
    checks: [],
    perks: ['У каждой точки свой журнал, автозаказ и веса спроса.'],
  }
}

function lifetimeRevenue(state: GameState): number {
  return project(state).revenue
}

export function storeGate(state: GameState): Gate {
  const revenue = lifetimeRevenue(state)
  const payer = state.stores[0]
  const cash = payer ? project(state).cashByStore[payer.id] ?? 0 : 0
  const checks: GateCheck[] = [
    { label: 'Дней в игре', ok: state.day >= STORE_MIN_DAY, detail: `${state.day} из ${STORE_MIN_DAY}` },
    { label: 'Накопленная выручка', ok: revenue >= STORE_MIN_REVENUE, detail: `${rub(revenue)} из ${rub(STORE_MIN_REVENUE)}` },
    { label: 'Касса на плату', ok: cash >= STORE_FEE, detail: `${rub(cash)} из ${rub(STORE_FEE)}` },
  ]
  const ready = checks.every((check) => check.ok)
  return {
    kind: 'store',
    title: 'Открыть магазин',
    fee: STORE_FEE,
    ready,
    block: ready ? '' : 'Магазин откроется, когда выполнятся все три условия.',
    payerStoreId: payer?.id ?? null,
    cashAfter: payer ? cash - STORE_FEE : null,
    checks,
    perks: [
      'Та же точка и тот же журнал, больше покупателей.',
      'Закупка дешевле на 8%. Прошлые поставки не пересчитываются.',
      'Новые товары: сыр, яйца, кофе и сок.',
      'До четырёх правил автозаказа.',
    ],
  }
}

export function chainGate(state: GameState): Gate {
  const revenue = lifetimeRevenue(state)
  const payer = state.stores[0]
  const cash = payer ? project(state).cashByStore[payer.id] ?? 0 : 0
  const checks: GateCheck[] = [
    { label: 'Дней в игре', ok: state.day >= CHAIN_MIN_DAY, detail: `${state.day} из ${CHAIN_MIN_DAY}` },
    { label: 'Накопленная выручка', ok: revenue >= CHAIN_MIN_REVENUE, detail: `${rub(revenue)} из ${rub(CHAIN_MIN_REVENUE)}` },
    { label: 'Касса первой точки', ok: cash >= CHAIN_FEE, detail: `${rub(cash)} из ${rub(CHAIN_FEE)}` },
  ]
  const ready = checks.every((check) => check.ok)
  return {
    kind: 'chain',
    title: 'Открыть сеть',
    fee: CHAIN_FEE,
    ready,
    block: ready ? '' : 'Сеть откроется, когда выполнятся все три условия. Плату спишем с первой точки.',
    payerStoreId: payer?.id ?? null,
    cashAfter: payer ? cash - CHAIN_FEE : null,
    checks,
    perks: [
      'Вторая точка с пустой кассой и пустыми полками.',
      'Переводы между кассами. Кошелёк в переводе не участвует.',
      'Закупка дешевле на 15%. Старые цены в журнале остаются.',
      'Чай и печенье. У новой точки свой спрос с весом 1.',
    ],
  }
}

export function thirdGate(state: GameState): Gate {
  const payer = state.stores.find((store) => store.id === state.selectedStoreId) ?? state.stores[0]
  const cash = payer ? project(state).cashByStore[payer.id] ?? 0 : 0
  const checks: GateCheck[] = [
    { label: 'Уже есть сеть', ok: state.stage === 'chain', detail: 'две точки' },
    { label: `Касса «${payer?.name ?? 'точки'}»`, ok: cash >= THIRD_FEE, detail: `${rub(cash)} из ${rub(THIRD_FEE)}` },
  ]
  const ready = checks.every((check) => check.ok)
  return {
    kind: 'third',
    title: 'Открыть третью точку',
    fee: THIRD_FEE,
    ready,
    block: ready ? '' : 'Плату спишем с выбранной точки. Если в ней мало денег, выберите другую.',
    payerStoreId: payer?.id ?? null,
    cashAfter: payer ? cash - THIRD_FEE : null,
    checks,
    perks: ['«Точка у вокзала»: своя касса, полки, автозаказ и веса спроса.'],
  }
}
