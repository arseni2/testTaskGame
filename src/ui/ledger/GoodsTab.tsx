import { useMemo, useState } from 'react'
import { LOW_STOCK_QTY } from '../../domain/config'
import { isUnlocked, productById, stageTitle } from '../../domain/catalog'
import { rub } from '../../domain/format'
import { productStats, type ProductStat } from '../../domain/project'
import { useGame } from '../../state/GameProvider'
import { coverLabel, weightLabel } from '../text'

const STATUS_LABEL: Record<ProductStat['status'], string> = {
  empty: 'нет на полке',
  low: 'мало',
  slow: 'залеживается',
  ok: 'норма',
}

export function GoodsTab() {
  const game = useGame()
  const [query, setQuery] = useState('')
  const [storeId, setStoreId] = useState(game.state.selectedStoreId)
  const [lowOnly, setLowOnly] = useState(false)
  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return productStats(game.state, game.projection).filter((row) => {
      const product = productById(row.productId)
      if (!product || !isUnlocked(product, game.state.stage)) return false
      if (storeId !== 'all' && row.storeId !== storeId) return false
      if (lowOnly && row.qty > LOW_STOCK_QTY) return false
      if (!needle) return true
      return product.name.toLowerCase().includes(needle)
    })
  }, [game.projection, game.state, lowOnly, query, storeId])

  return (
    <div className="tab-body">
      <div className="filters">
        <label>
          Поиск
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="хлеб" />
        </label>
        <label>
          Точка
          <select value={storeId} onChange={(event) => setStoreId(event.target.value)}>
            <option value="all">Все точки</option>
            {game.state.stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
          </select>
        </label>
        <label className="check-filter">
          <input type="checkbox" checked={lowOnly} onChange={(event) => setLowOnly(event.target.checked)} />
          Только мало, до {LOW_STOCK_QTY}
        </label>
      </div>
      <p className="hint">Закупка в таблице — сегодняшняя оптовая цена этапа «{stageTitle(game.state.stage)}». В старых поставках записана цена того дня.</p>
      <div className="table-wrap">
        <table className="grid products">
          <caption>Товары: {rows.length}</caption>
          <thead>
            <tr>
              <th>Товар</th>
              <th>Точка</th>
              <th>Остаток</th>
              <th>Закупка</th>
              <th>Полка</th>
              <th>Вес</th>
              <th>Множитель</th>
              <th>Покрытие, дни</th>
              <th>Статус</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const product = productById(row.productId)!
              const store = game.state.stores.find((item) => item.id === row.storeId)
              return (
                <tr key={`${row.storeId}-${row.productId}`}>
                  <th scope="row">{product.glyph} {product.name}</th>
                  <td>{store?.name}</td>
                  <td className="num">{row.qty}</td>
                  <td className="num">{rub(row.unitCost)}</td>
                  <td className="num">{rub(row.sellPrice)}</td>
                  <td className="num">{weightLabel(row.weight)}</td>
                  <td className="num">{weightLabel(row.priceFactor)}</td>
                  <td className="num">{coverLabel(row.cover)}</td>
                  <td>{STATUS_LABEL[row.status]}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <p className="empty">Ничего не нашлось. Снимите фильтр или дождитесь нового ассортимента.</p>}
    </div>
  )
}
