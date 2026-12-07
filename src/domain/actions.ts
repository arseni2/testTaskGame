import { applyAdaptation } from './adaptation'
import {
  CHAIN_FEE,
  MAX_ORDER_QTY,
  MAX_RULES,
  START_CASH,
  STORE_FEE,
  THIRD_FEE,
} from './config'
import {
  SECOND_STORE,
  STARTER_LINES,
  THIRD_STORE,
  createStore,
  defaultAdaptation,
  defaultPrices,
  defaultWeights,
  firstStore,
  isNonNegativeInt,
  isPositiveInt,
  isUnlocked,
  maxShelfPrice,
  productById,
  sellPriceOf,
  stageTitle,
  storeById,
  unitCost,
} from './catalog'
import { contribute, payExpansion, transfer, withdraw } from './cash'
import { liveDays } from './day'
import { placeOrder, placeSale } from './engine'
import { rub } from './format'
import { project } from './project'
import { buildQueue } from './queue'
import { chainGate, storeGate, thirdGate } from './stages'
import { SCHEMA_VERSION, type GameState, type OrderLine } from './types'

export function randomSeed(): number {
  return 1 + Math.floor(Math.random() * 999_983)
}

export function newGame(seed = randomSeed()): GameState {
  const store = firstStore()
  const state: GameState = {
    schemaVersion: SCHEMA_VERSION,
    seed,
    day: 1,
    stage: 'stall',
    stores: [store],
    operations: [],
    prices: defaultPrices([store.id]),
    rules: [],
    adaptation: defaultAdaptation([store.id]),
    selectedStoreId: store.id,
    seq: 0,
    queue: [],
    queueLocked: false,
    lastNote: `День 1. Касса ${rub(START_CASH)}, полки пустые, кошелёк 0 ₽. Возьмите стартовый набор или соберите заказ сами: без товара покупатели уйдут, а касса не изменится.`,
    notice: null,
    hintsDismissed: false,
  }
  return { ...state, queue: buildQueue(state) }
}

export function starterAvailable(state: GameState): boolean {
  return !state.operations.some((operation) => operation.type === 'delivery' || operation.type === 'automation_delivery')
}

export function buyStarter(state: GameState): GameState {
  if (!starterAvailable(state)) {
    return { ...state, notice: 'Стартовый набор доступен только до первой поставки.' }
  }
  return placeOrder(state, {
    storeId: state.stores[0].id,
    lines: STARTER_LINES.map((line) => ({ ...line })),
    source: 'player',
  })
}

export function deliverSelected(state: GameState, lines: OrderLine[]): GameState {
  return placeOrder(state, { storeId: state.selectedStoreId, lines, source: 'player' })
}

export function sellSelected(state: GameState, productId: string, qty: number): GameState {
  return placeSale(state, { storeId: state.selectedStoreId, productId, qty, source: 'player' })
}

export function serveNext(state: GameState): GameState {
  const index = state.queue.findIndex((customer) => customer.storeId === state.selectedStoreId)
  if (index < 0) {
    return { ...state, notice: 'У этой точки сейчас нет покупателей. Можно прожить день или переключить точку.' }
  }
  const customer = state.queue[index]
  let next: GameState = {
    ...state,
    queue: state.queue.filter((_, itemIndex) => itemIndex !== index),
    queueLocked: true,
    notice: null,
  }
  const notes: string[] = []
  for (const line of customer.lines) {
    next = placeSale(next, {
      storeId: customer.storeId,
      productId: line.productId,
      qty: line.qty,
      source: 'customer',
    })
    const operation = next.operations[next.operations.length - 1]
    if (operation) notes.push(operation.note)
  }
  return { ...next, lastNote: notes.join(' ') }
}

export function playDays(state: GameState, count: number): GameState {
  return liveDays(state, count)
}

export function takeCash(state: GameState, amount: number): GameState {
  return withdraw(state, state.selectedStoreId, amount)
}

export function putCash(state: GameState, amount: number): GameState {
  return contribute(state, state.selectedStoreId, amount)
}

export function moveCash(state: GameState, toId: string, amount: number): GameState {
  return transfer(state, state.selectedStoreId, toId, amount)
}

export function setShelfPrice(state: GameState, productId: string, price: number): GameState {
  const product = productById(productId)
  if (!product) return { ...state, notice: 'Нет такого товара.' }
  if (!isUnlocked(product, state.stage)) {
    return { ...state, notice: `${product.name} ещё не в ассортименте.` }
  }
  const min = unitCost(product, state.stage)
  const max = maxShelfPrice(product)
  if (!isPositiveInt(price) || price < min || price > max) {
    return { ...state, notice: `Цена «${product.name}» — целое число от ${rub(min)} до ${rub(max)}.` }
  }
  const storeId = state.selectedStoreId
  const prices = state.prices.some((row) => row.storeId === storeId && row.productId === productId)
    ? state.prices.map((row) => (row.storeId === storeId && row.productId === productId ? { ...row, price } : row))
    : [...state.prices, { storeId, productId, price }]
  const queueNote = state.queueLocked
    ? 'Очередь этого дня уже у прилавка и не меняется, но платят они уже новую цену.'
    : 'Состав очереди пересчитан.'
  let next: GameState = {
    ...state,
    prices,
    notice: null,
    lastNote: `Полка «${storeById(state, storeId)?.name ?? ''}»: ${product.name} теперь ${rub(price)} вместо ${rub(sellPriceOf(state, storeId, productId))}. ${queueNote} Накопленный вес изменится после прожитого дня.`,
  }
  if (!state.queueLocked) next = { ...next, queue: buildQueue(next) }
  return next
}

export function saveRule(
  state: GameState,
  input: { storeId?: string; productId: string; enabled: boolean; minQty: number; orderQty: number },
): GameState {
  const storeId = input.storeId ?? state.selectedStoreId
  const store = storeById(state, storeId)
  const product = productById(input.productId)
  if (!store || !product) return { ...state, notice: 'Не удалось сохранить правило: нет точки или товара.' }
  if (!isUnlocked(product, state.stage)) return { ...state, notice: `${product.name} ещё нельзя заказывать.` }
  if (!isNonNegativeInt(input.minQty) || !isPositiveInt(input.orderQty) || input.orderQty > MAX_ORDER_QTY) {
    return { ...state, notice: `Порог — целое от 0, заказ — от 1 до ${MAX_ORDER_QTY}.` }
  }
  const id = `rule-${storeId}-${product.id}`
  const existing = state.rules.find((rule) => rule.id === id)
  const others = state.rules.filter((rule) => rule.storeId === storeId && rule.id !== id).length
  if (!existing && others >= MAX_RULES[state.stage]) {
    return {
      ...state,
      notice: `На этапе «${stageTitle(state.stage)}» у одной точки не больше ${MAX_RULES[state.stage]} правил. Удалите лишнее или откройте следующий этап.`,
    }
  }
  const rule = {
    id,
    storeId,
    productId: product.id,
    enabled: input.enabled,
    minQty: input.minQty,
    orderQty: input.orderQty,
  }
  const rules = existing ? state.rules.map((item) => (item.id === id ? rule : item)) : [...state.rules, rule]
  return {
    ...state,
    rules,
    notice: null,
    lastNote: input.enabled
      ? `Правило включено: «${product.name}» в «${store.name}», если остаток не выше ${input.minQty}, в конце дня заказать ${input.orderQty}. Если денег не хватит, появится запись без изменения кассы и полки.`
      : `Правило для «${product.name}» сохранено, но выключено.`,
  }
}

export function deleteRule(state: GameState, ruleId: string): GameState {
  if (!state.rules.some((rule) => rule.id === ruleId)) return { ...state, notice: 'Такого правила нет.' }
  return {
    ...state,
    rules: state.rules.filter((rule) => rule.id !== ruleId),
    notice: null,
    lastNote: 'Правило удалено. Уже проведённые автозаказы в журнале остались.',
  }
}

export function toggleRule(state: GameState, ruleId: string): GameState {
  const rule = state.rules.find((item) => item.id === ruleId)
  if (!rule) return { ...state, notice: 'Такого правила нет.' }
  return saveRule(state, { ...rule, enabled: !rule.enabled })
}

export function selectStore(state: GameState, storeId: string): GameState {
  if (!storeById(state, storeId)) return { ...state, notice: 'Такой точки нет.' }
  return { ...state, selectedStoreId: storeId, notice: null }
}

export function openCompanyStore(state: GameState): GameState {
  const gate = storeGate(state)
  if (!gate.ready || !gate.payerStoreId) return { ...state, notice: gate.block || 'Условия магазина ещё не выполнены.' }
  const payer = storeById(state, gate.payerStoreId)!
  const cash = project(state).cashByStore[payer.id] ?? 0
  const next = payExpansion(
    state,
    payer.id,
    STORE_FEE,
    `Ларек стал магазином. Плата ${rub(STORE_FEE)} с «${payer.name}»: касса ${rub(cash)} → ${rub(cash - STORE_FEE)}. Журнал этой точки сохранён.`,
  )
  if (next.operations === state.operations) return next
  let opened: GameState = { ...next, stage: 'store' }
  opened = refreshQueue(opened, `${opened.lastNote} Теперь больше покупателей, закупка новых партий дешевле на 8%, на полках сыр, яйца, кофе и сок. Закажите их, иначе часть очереди уйдёт ни с чем. Правил автозаказа можно четыре.`)
  return opened
}

export function openCompanyChain(state: GameState): GameState {
  const gate = chainGate(state)
  if (!gate.ready || !gate.payerStoreId) return { ...state, notice: gate.block || 'Условия сети ещё не выполнены.' }
  const payer = storeById(state, gate.payerStoreId)!
  const cash = project(state).cashByStore[payer.id] ?? 0
  const paid = payExpansion(
    state,
    payer.id,
    CHAIN_FEE,
    `Открыта сеть. Плата ${rub(CHAIN_FEE)} с «${payer.name}»: касса ${rub(cash)} → ${rub(cash - CHAIN_FEE)}.`,
  )
  if (paid.operations === state.operations) return paid
  const store = createStore(SECOND_STORE.id, SECOND_STORE.name, paid.day, 0)
  let opened = attachStore({ ...paid, stage: 'chain' }, store)
  opened = refreshQueue(
    opened,
    `Открыта сеть. Плата ${rub(CHAIN_FEE)}: касса «${payer.name}» ${rub(cash)} → ${rub(cash - CHAIN_FEE)}. «${store.name}» начинает с пустой кассы и пустых полок — переведите туда деньги отдельной операцией. Новые партии дешевле на 15%. У новой точки свой спрос с весом 1. ${queueTiming(state)}`,
  )
  return opened
}

export function openThirdStore(state: GameState): GameState {
  const gate = thirdGate(state)
  if (!gate.ready || !gate.payerStoreId) return { ...state, notice: gate.block || 'Третью точку пока не открыть.' }
  if (state.stores.length >= 3) return { ...state, notice: 'В партии уже три точки.' }
  const payer = storeById(state, gate.payerStoreId)!
  const cash = project(state).cashByStore[payer.id] ?? 0
  const paid = payExpansion(
    state,
    payer.id,
    THIRD_FEE,
    `Открыта третья точка. Плата ${rub(THIRD_FEE)} с «${payer.name}»: касса ${rub(cash)} → ${rub(cash - THIRD_FEE)}.`,
  )
  if (paid.operations === state.operations) return paid
  const store = createStore(THIRD_STORE.id, THIRD_STORE.name, paid.day, 0)
  let opened = attachStore(paid, store)
  opened = refreshQueue(
    opened,
    `Открыта «${store.name}». Плата ${rub(THIRD_FEE)} с «${payer.name}»: касса ${rub(cash)} → ${rub(cash - THIRD_FEE)}. Новая точка пустая: переведите ей деньги и сделайте поставку. Спрос у неё свой, стартовый вес 1. ${queueTiming(state)}`,
  )
  return opened
}

export function resetDemand(state: GameState): GameState {
  const next: GameState = {
    ...state,
    operations: state.operations,
    adaptation: defaultAdaptation(state.stores.map((store) => store.id)),
    notice: null,
    lastNote: 'Спрос сброшен: веса снова 1, параметры начальные, журнал сигналов пуст. Проведённые операции, касса, кошелёк и остатки не изменились.',
  }
  if (!state.queueLocked) {
    return {
      ...next,
      queue: buildQueue(next),
      lastNote: `${next.lastNote} Сегодняшняя очередь пересчитана со стартовыми весами.`,
    }
  }
  return {
    ...next,
    lastNote: `${next.lastNote} Сегодняшняя очередь уже у прилавка. Новые веса начнут выбирать товары со следующего дня.`,
  }
}

export function dismissNotice(state: GameState): GameState {
  return { ...state, notice: null }
}

export function dismissHints(state: GameState): GameState {
  return { ...state, hintsDismissed: true }
}

export function adaptCurrentDay(state: GameState): GameState {
  return applyAdaptation(state)
}

function attachStore(state: GameState, store: ReturnType<typeof createStore>): GameState {
  return {
    ...state,
    stores: [...state.stores, store],
    prices: [...state.prices, ...defaultPrices([store.id])],
    adaptation: {
      ...state.adaptation,
      weights: { ...state.adaptation.weights, [store.id]: defaultWeights([store.id])[store.id] },
    },
  }
}

function queueTiming(state: GameState): string {
  return state.queueLocked
    ? 'Очередь этого дня уже набрана: новая точка встретит покупателей со следующего дня.'
    : 'Покупатели новой точки уже подходят.'
}

function refreshQueue(state: GameState, note: string): GameState {
  if (state.queueLocked) return { ...state, lastNote: note }
  return { ...state, queue: buildQueue(state), lastNote: note }
}
