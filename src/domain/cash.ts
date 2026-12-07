import { isPositiveInt, storeById } from './catalog'
import { commit } from './commit'
import { rub } from './format'
import { project } from './project'
import type { GameState } from './types'

export function withdraw(state: GameState, storeId: string, amount: number): GameState {
  const store = storeById(state, storeId)
  if (!store) return { ...state, notice: 'Такой точки нет.' }
  if (!isPositiveInt(amount)) return { ...state, notice: 'Сумма изъятия — целое число рублей больше нуля.' }
  const cash = project(state).cashByStore[storeId] ?? 0
  if (amount > cash) {
    return {
      ...state,
      notice: `В кассе «${store.name}» ${rub(cash)}. Забрать ${rub(amount)} нельзя: кошелёк и касса не изменились.`,
    }
  }
  return commit(state, (projection) => {
    const before = projection.cashByStore[storeId] ?? 0
    const wallet = projection.wallet
    return {
      day: state.day,
      type: 'withdraw',
      storeId,
      source: 'player',
      items: [],
      cashDelta: -amount,
      walletDelta: amount,
      stockEffects: [],
      cashBefore: before,
      cashAfter: before - amount,
      walletBefore: wallet,
      walletAfter: wallet + amount,
      note: `Вы забрали ${rub(amount)} из «${store.name}» себе. Касса ${rub(before)} → ${rub(before - amount)}. Кошелёк ${rub(wallet)} → ${rub(wallet + amount)}. Это не расход магазина и не входит в результат периода.`,
    }
  })
}

export function contribute(state: GameState, storeId: string, amount: number): GameState {
  const store = storeById(state, storeId)
  if (!store) return { ...state, notice: 'Такой точки нет.' }
  if (!isPositiveInt(amount)) return { ...state, notice: 'Сумма взноса — целое число рублей больше нуля.' }
  const wallet = project(state).wallet
  if (amount > wallet) {
    return {
      ...state,
      notice: `В кошельке ${rub(wallet)}. Внести ${rub(amount)} нельзя: это ваши личные деньги, не касса.`,
    }
  }
  return commit(state, (projection) => {
    const before = projection.cashByStore[storeId] ?? 0
    const walletBefore = projection.wallet
    return {
      day: state.day,
      type: 'contribution',
      storeId,
      source: 'player',
      items: [],
      cashDelta: amount,
      walletDelta: -amount,
      stockEffects: [],
      cashBefore: before,
      cashAfter: before + amount,
      walletBefore,
      walletAfter: walletBefore - amount,
      note: `Вы внесли ${rub(amount)} из своих денег в кассу «${store.name}». Касса ${rub(before)} → ${rub(before + amount)}. Кошелёк ${rub(walletBefore)} → ${rub(walletBefore - amount)}. Это не выручка и не входит в результат периода.`,
    }
  })
}

export function transfer(state: GameState, fromId: string, toId: string, amount: number): GameState {
  if (state.stage !== 'chain') {
    return { ...state, notice: 'Переводы между точками открываются вместе с сетью.' }
  }
  const from = storeById(state, fromId)
  const to = storeById(state, toId)
  if (!from || !to) return { ...state, notice: 'Выберите две существующие точки.' }
  if (fromId === toId) return { ...state, notice: 'Нельзя перевести деньги в ту же кассу.' }
  if (!isPositiveInt(amount)) return { ...state, notice: 'Сумма перевода — целое число рублей больше нуля.' }
  const cash = project(state).cashByStore[fromId] ?? 0
  if (amount > cash) {
    return { ...state, notice: `В кассе «${from.name}» ${rub(cash)}. Перевод ${rub(amount)} не проведён.` }
  }

  const linkId = `link-${state.seq + 1}`
  const outgoing = commit(state, (projection) => {
    const before = projection.cashByStore[fromId] ?? 0
    const wallet = projection.wallet
    return {
      day: state.day,
      type: 'transfer_out',
      storeId: fromId,
      source: 'player',
      items: [],
      cashDelta: -amount,
      walletDelta: 0,
      stockEffects: [],
      cashBefore: before,
      cashAfter: before - amount,
      walletBefore: wallet,
      walletAfter: wallet,
      note: `Перевод ${rub(amount)} из «${from.name}» в «${to.name}». Касса отправителя ${rub(before)} → ${rub(before - amount)}. Кошелёк не изменился. На результат периода перевод не влияет.`,
      linkId,
      counterpartyStoreId: toId,
    }
  })
  const incoming = commit(outgoing, (projection) => {
    const before = projection.cashByStore[toId] ?? 0
    const wallet = projection.wallet
    return {
      day: state.day,
      type: 'transfer_in',
      storeId: toId,
      source: 'player',
      items: [],
      cashDelta: amount,
      walletDelta: 0,
      stockEffects: [],
      cashBefore: before,
      cashAfter: before + amount,
      walletBefore: wallet,
      walletAfter: wallet,
      note: `В «${to.name}» пришло ${rub(amount)} из «${from.name}». Касса ${rub(before)} → ${rub(before + amount)}. Кошелёк не изменился.`,
      linkId,
      counterpartyStoreId: fromId,
    }
  })
  return {
    ...incoming,
    lastNote: `Перевод ${rub(amount)} из «${from.name}» в «${to.name}». Сумма касс не изменилась, кошелёк тоже. В результат периода перевод не входит.`,
  }
}

export function payExpansion(state: GameState, storeId: string, fee: number, note: string): GameState {
  const store = storeById(state, storeId)
  if (!store) return { ...state, notice: 'Неоткуда списать плату за развитие.' }
  const cash = project(state).cashByStore[storeId] ?? 0
  if (cash < fee) {
    return {
      ...state,
      notice: `Плата за развитие ${rub(fee)}, в кассе «${store.name}» ${rub(cash)}. Расширение не проведено, деньги и остатки не изменились.`,
    }
  }
  return commit(state, (projection) => {
    const before = projection.cashByStore[storeId] ?? 0
    const wallet = projection.wallet
    return {
      day: state.day,
      type: 'expansion',
      storeId,
      source: 'expansion',
      items: [],
      cashDelta: -fee,
      walletDelta: 0,
      stockEffects: [],
      cashBefore: before,
      cashAfter: before - fee,
      walletBefore: wallet,
      walletAfter: wallet,
      note,
    }
  })
}
