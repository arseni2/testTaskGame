import { useState } from 'react'
import { maxShelfPrice, productById, productsForStage, sellPriceOf, unitCost } from '../../domain/catalog'
import { rub } from '../../domain/format'
import { stockQty } from '../../domain/project'
import { useGame } from '../../state/GameProvider'
import { wholeQty } from '../text'

interface SalePanelProps {
  productId: string
  onPick: (productId: string) => void
}

export function SalePanel({ productId }: SalePanelProps) {
  const game = useGame()
  const unlocked = productsForStage(game.state.stage)
  const current = unlocked.some((product) => product.id === productId) ? productId : unlocked[0].id
  const product = productById(current)!
  const storeId = game.state.selectedStoreId
  const have = stockQty(game.projection, storeId, current)
  const price = sellPriceOf(game.state, storeId, current)
  const [sellQty, setSellQty] = useState('1')
  const priceKey = `${storeId}:${current}:${price}`
  const [trackedPrice, setTrackedPrice] = useState(priceKey)
  const [shelfPrice, setShelfPrice] = useState(String(price))
  if (trackedPrice !== priceKey) {
    setTrackedPrice(priceKey)
    setShelfPrice(String(price))
  }

  return (
    <section className="panel">
      <h3>Продажа и цена</h3>
      <p className="hint">
        На полке {have} {product.unit}. Сейчас {rub(price)}. Нельзя продать больше, чем есть: неполная партия не проводится.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const count = wholeQty(sellQty)
          if (!count || count < 1) return
          game.sell(current, count)
        }}
      >
        <label>
          Сколько продать
          <input value={sellQty} onChange={(event) => setSellQty(event.target.value)} inputMode="numeric" />
        </label>
        {wholeQty(sellQty) !== null && wholeQty(sellQty)! > have && (
          <p className="warn">Просили больше, чем на полке. Продажа не пройдёт, остаток и касса не изменятся.</p>
        )}
        <button type="submit" className="btn secondary">Продать выбранное</button>
      </form>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const next = wholeQty(shelfPrice)
          if (next === null) return
          game.setPrice(current, next)
        }}
      >
        <label>
          Цена полки, от {rub(unitCost(product, game.state.stage))} до {rub(maxShelfPrice(product))}
          <input value={shelfPrice} onChange={(event) => setShelfPrice(event.target.value)} inputMode="numeric" />
        </label>
        <button type="submit" className="btn secondary">Поставить цену</button>
      </form>
    </section>
  )
}
