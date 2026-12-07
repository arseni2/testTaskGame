import { productsForStage } from '../domain/catalog'
import { useGame } from '../state/GameProvider'
import { goodsLabel } from './text'
import { CashPanel } from './actions/CashPanel'
import { GatePanel } from './actions/GatePanel'
import { OrderPanel } from './actions/OrderPanel'
import { RulesPanel } from './actions/RulesPanel'
import { SalePanel } from './actions/SalePanel'

interface ActionsProps {
  productId: string
  onPick: (productId: string) => void
}

export function Actions({ productId, onPick }: ActionsProps) {
  const game = useGame()
  const nextCustomer = game.state.queue.find((customer) => customer.storeId === game.state.selectedStoreId)
  const unlocked = productsForStage(game.state.stage)
  const current = unlocked.some((product) => product.id === productId) ? productId : unlocked[0].id

  return (
    <aside className="actions" aria-label="Действия">
      <div className="primary-bar" data-tour="play">
        <button type="button" className="btn" onClick={game.serveNext} disabled={!nextCustomer}>
          {nextCustomer ? `Обслужить: ${goodsLabel(nextCustomer.lines)}` : 'В очереди пусто'}
        </button>
        <button type="button" className="btn" onClick={() => game.live(1)}>
          {game.state.stores.length > 1 ? 'Прожить день везде' : 'Прожить день'}
        </button>
        <button type="button" className="btn secondary" onClick={() => game.live(7)}>7 дней</button>
        <button type="button" className="btn secondary" onClick={() => game.live(14)}>14 дней</button>
        <button type="button" className="btn secondary" onClick={() => game.live(30)}>30 дней</button>
      </div>
      <GatePanel />
      <OrderPanel productId={current} onPick={onPick} />
      <SalePanel productId={current} onPick={onPick} />
      <CashPanel />
      <RulesPanel productId={current} />
    </aside>
  )
}
