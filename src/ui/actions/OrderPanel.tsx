import { useState } from 'react'
import { STARTER_LINES, productsForStage } from '../../domain/catalog'
import { quoteOrder } from '../../domain/engine'
import { rub } from '../../domain/format'
import { starterAvailable } from '../../domain/actions'
import { useGame } from '../../state/GameProvider'
import { wholeQty } from '../text'

interface OrderPanelProps {
  productId: string
  onPick: (productId: string) => void
}

export function OrderPanel({ productId, onPick }: OrderPanelProps) {
  const game = useGame()
  const unlocked = productsForStage(game.state.stage)
  const current = unlocked.some((product) => product.id === productId) ? productId : unlocked[0].id
  const storeId = game.state.selectedStoreId
  const [qty, setQty] = useState('10')
  const orderAmount = wholeQty(qty)
  const quote = orderAmount && orderAmount > 0
    ? quoteOrder(game.state, storeId, [{ productId: current, qty: orderAmount }])
    : null
  const starter = quoteOrder(game.state, game.state.stores[0].id, STARTER_LINES.map((line) => ({ ...line })))

  return (
    <section className="panel" data-tour="order">
      <h3>Заказ поставщику</h3>
      <p className="hint">Поставка сразу увеличивает полку и уменьшает кассу. Цена партии фиксируется в журнале.</p>
      {starterAvailable(game.state) && (
        <button type="button" className="btn starter" onClick={game.buyStarter}>
          Стартовый набор за {rub(starter.cost)}
        </button>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!orderAmount || orderAmount < 1) return
          game.deliver([{ productId: current, qty: orderAmount }])
        }}
      >
        <label>
          Товар
          <select value={current} onChange={(event) => onPick(event.target.value)}>
            {unlocked.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </label>
        <label>
          Количество
          <input value={qty} onChange={(event) => setQty(event.target.value)} inputMode="numeric" />
        </label>
        {quote && (
          <p className={quote.shortfall > 0 ? 'warn' : 'hint'}>
            {quote.rows[0] ? `${quote.rows[0].qty} × ${rub(quote.rows[0].unitCost)} = ${rub(quote.cost)}. ` : ''}
            {quote.shortfall > 0
              ? `Не хватает ${rub(quote.shortfall)}. Нажатие запишет отказ: полка и касса не изменятся.`
              : 'Денег хватает, заказ пройдёт.'}
          </p>
        )}
        <button type="submit" className="btn">Заказать</button>
      </form>
    </section>
  )
}
