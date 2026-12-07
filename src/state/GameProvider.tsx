import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  buyStarter,
  deleteRule,
  deliverSelected,
  dismissHints,
  dismissNotice,
  moveCash,
  newGame,
  openCompanyChain,
  openCompanyStore,
  openThirdStore,
  playDays,
  putCash,
  resetDemand,
  saveRule,
  selectStore,
  sellSelected,
  serveNext,
  setShelfPrice,
  takeCash,
  toggleRule,
} from '../domain/actions'
import { audit, project, type Audit, type Projection } from '../domain/project'
import { parseSave, saveGame, loadGame } from '../domain/storage'
import type { GameState, OrderLine } from '../domain/types'

interface RuleInput {
  productId: string
  enabled: boolean
  minQty: number
  orderQty: number
}

interface GameApi {
  state: GameState
  projection: Projection
  ledgerAudit: Audit
  buyStarter: () => void
  deliver: (lines: OrderLine[]) => void
  serveNext: () => void
  sell: (productId: string, qty: number) => void
  live: (days: number) => void
  withdraw: (amount: number) => void
  contribute: (amount: number) => void
  transfer: (toId: string, amount: number) => void
  setPrice: (productId: string, price: number) => void
  saveRule: (input: RuleInput) => void
  deleteRule: (ruleId: string) => void
  toggleRule: (ruleId: string) => void
  openStore: () => void
  openChain: () => void
  openThird: () => void
  selectStore: (storeId: string) => void
  resetDemand: () => void
  startNewGame: (seed?: number) => void
  importJson: (raw: string) => void
  dismissNotice: () => void
  dismissHints: () => void
}

const GameContext = createContext<GameApi | null>(null)

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GameState>(() => {
    const loaded = loadGame()
    return loaded.notice ? { ...loaded.state, notice: loaded.notice } : loaded.state
  })

  useEffect(() => {
    saveGame(state)
  }, [state])

  const api = useMemo<GameApi>(() => {
    const update = (change: (current: GameState) => GameState) => setState(change)
    return {
      state,
      projection: project(state),
      ledgerAudit: audit(state),
      buyStarter: () => update(buyStarter),
      deliver: (lines) => update((current) => deliverSelected(current, lines)),
      serveNext: () => update(serveNext),
      sell: (productId, qty) => update((current) => sellSelected(current, productId, qty)),
      live: (days) => update((current) => playDays(current, days)),
      withdraw: (amount) => update((current) => takeCash(current, amount)),
      contribute: (amount) => update((current) => putCash(current, amount)),
      transfer: (toId, amount) => update((current) => moveCash(current, toId, amount)),
      setPrice: (productId, price) => update((current) => setShelfPrice(current, productId, price)),
      saveRule: (input) => update((current) => saveRule(current, input)),
      deleteRule: (ruleId) => update((current) => deleteRule(current, ruleId)),
      toggleRule: (ruleId) => update((current) => toggleRule(current, ruleId)),
      openStore: () => update(openCompanyStore),
      openChain: () => update(openCompanyChain),
      openThird: () => update(openThirdStore),
      selectStore: (storeId) => update((current) => selectStore(current, storeId)),
      resetDemand: () => update(resetDemand),
      startNewGame: (seed) => setState(newGame(seed)),
      importJson: (raw) => {
        const parsed = parseSave(raw)
        if (!parsed.ok) {
          setState((current) => ({ ...current, notice: parsed.error }))
          return
        }
        setState({ ...parsed.state, notice: 'Партия загружена из файла. Касса и остатки снова собраны из журнала.' })
      },
      dismissNotice: () => update(dismissNotice),
      dismissHints: () => update(dismissHints),
    }
  }, [state])

  return <GameContext.Provider value={api}>{children}</GameContext.Provider>
}

export function useGame(): GameApi {
  const api = useContext(GameContext)
  if (!api) throw new Error('Экран открыт вне партии')
  return api
}
