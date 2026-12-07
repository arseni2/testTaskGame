import { useMemo, useState } from 'react'
import { PAGE_SIZE } from '../../domain/config'
import { OPERATION_LABEL, PRODUCTS, SOURCE_LABEL, flowOf, productById } from '../../domain/catalog'
import { describeFlow } from '../../domain/engine'
import { rub, signedRub } from '../../domain/format'
import { useGame } from '../../state/GameProvider'
import { operationGoods, operationTitle, stockChange } from '../text'
import type { OperationType } from '../../domain/types'

export function OperationsTab() {
  const game = useGame()
  const [query, setQuery] = useState('')
  const [type, setType] = useState<'all' | OperationType>('all')
  const [storeId, setStoreId] = useState('all')
  const [productId, setProductId] = useState('all')
  const [dayFrom, setDayFrom] = useState('')
  const [dayTo, setDayTo] = useState('')
  const [page, setPage] = useState(0)

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const from = dayFrom === '' ? undefined : Number(dayFrom)
    const to = dayTo === '' ? undefined : Number(dayTo)
    return [...game.state.operations].reverse().filter((operation) => {
      if (type !== 'all' && operation.type !== type) return false
      if (storeId !== 'all' && operation.storeId !== storeId) return false
      if (productId !== 'all' && !operation.items.some((item) => item.productId === productId) && !operation.stockEffects.some((effect) => effect.productId === productId)) {
        return false
      }
      if (from !== undefined && Number.isFinite(from) && operation.day < from) return false
      if (to !== undefined && Number.isFinite(to) && operation.day > to) return false
      if (!needle) return true
      const productNames = operation.items.map((item) => productById(item.productId)?.name ?? '').join(' ')
      const haystack = `${operation.note} ${operationTitle(operation)} ${productNames}`.toLowerCase()
      return haystack.includes(needle)
    })
  }, [dayFrom, dayTo, game.state.operations, productId, query, storeId, type])

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const safePage = Math.min(page, pages - 1)
  const visible = rows.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE)
  const fromIndex = rows.length === 0 ? 0 : safePage * PAGE_SIZE + 1
  const toIndex = Math.min(rows.length, (safePage + 1) * PAGE_SIZE)

  return (
    <div className="tab-body">
      <div className="filters">
        <label>
          Поиск
          <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(0) }} placeholder="автозаказ, хлеб" />
        </label>
        <label>
          Тип
          <select value={type} onChange={(event) => { setType(event.target.value as 'all' | OperationType); setPage(0) }}>
            <option value="all">Все типы</option>
            {Object.entries(OPERATION_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label>
          Точка
          <select value={storeId} onChange={(event) => { setStoreId(event.target.value); setPage(0) }}>
            <option value="all">Все точки</option>
            {game.state.stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
          </select>
        </label>
        <label>
          Товар
          <select value={productId} onChange={(event) => { setProductId(event.target.value); setPage(0) }}>
            <option value="all">Все товары</option>
            {PRODUCTS.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
          </select>
        </label>
        <label>
          День от
          <input value={dayFrom} onChange={(event) => { setDayFrom(event.target.value); setPage(0) }} inputMode="numeric" />
        </label>
        <label>
          День до
          <input value={dayTo} onChange={(event) => { setDayTo(event.target.value); setPage(0) }} inputMode="numeric" />
        </label>
      </div>
      <p className="hint">Показаны {fromIndex}–{toIndex} из {rows.length}. Новые записи сверху. Автозаказ отмечен отдельно.</p>
      <div className="table-wrap wide-only">
        <table className="grid ops">
          <caption>Операции</caption>
          <thead>
            <tr>
              <th>День</th>
              <th>Тип</th>
              <th>Точка</th>
              <th>Товары</th>
              <th>Сумма</th>
              <th>Касса</th>
              <th>Остаток</th>
              <th>Источник</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((operation) => (
              <tr key={operation.id} className={`flow-${flowOf(operation.type)} ${operation.type.startsWith('automation') ? 'is-auto' : ''}`}>
                <td className="num">{operation.day}</td>
                <td>{operationTitle(operation)} <span className="flow-name">{describeFlow(operation.type)}</span></td>
                <td>{game.state.stores.find((store) => store.id === operation.storeId)?.name}</td>
                <td>
                  {operationGoods(operation)}
                  <span className="note-line">{operation.note}</span>
                </td>
                <td className="num money">{operation.cashDelta === 0 && operation.walletDelta === 0 ? '0 ₽' : signedRub(operation.cashDelta)}</td>
                <td className="num money">{rub(operation.cashBefore)} → {rub(operation.cashAfter)}</td>
                <td>{stockChange(operation)}</td>
                <td>{SOURCE_LABEL[operation.source]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="narrow-only op-cards">
        {visible.map((operation) => (
          <article key={operation.id} className={`op-card flow-${flowOf(operation.type)} ${operation.type.startsWith('automation') ? 'is-auto' : ''}`}>
            <header>
              <span>День {operation.day}</span>
              <strong>{operationTitle(operation)}</strong>
              <em>{describeFlow(operation.type)}</em>
            </header>
            <p>{game.state.stores.find((store) => store.id === operation.storeId)?.name}. {operationGoods(operation)}</p>
            <p>Сумма {operation.cashDelta === 0 && operation.walletDelta === 0 ? '0 ₽, без движения' : signedRub(operation.cashDelta)}. Касса {rub(operation.cashBefore)} → {rub(operation.cashAfter)}.</p>
            {operation.walletDelta !== 0 && <p>Кошелёк {rub(operation.walletBefore)} → {rub(operation.walletAfter)}.</p>}
            <p>{stockChange(operation)}</p>
            <p className="note-line">{operation.note}</p>
          </article>
        ))}
      </div>
      {rows.length === 0 && <p className="empty">Операций с такими условиями нет.</p>}
      <div className="pager">
        <button type="button" className="btn tiny secondary" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>Назад</button>
        <span>Страница {safePage + 1} из {pages}</span>
        <button type="button" className="btn tiny secondary" disabled={safePage >= pages - 1} onClick={() => setPage(safePage + 1)}>Дальше</button>
      </div>
    </div>
  )
}
