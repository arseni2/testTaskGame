import { productsForStage, stageTitle, storeName } from '../domain/catalog'
import { rub } from '../domain/format'
import { stockQty, stockValue } from '../domain/project'
import { useGame } from '../state/GameProvider'
import { goodsLabel } from './text'

interface SceneProps {
  productId: string
  onPick: (productId: string) => void
}

export function Scene({ productId, onPick }: SceneProps) {
  const game = useGame()
  const store = game.state.stores.find((item) => item.id === game.state.selectedStoreId) ?? game.state.stores[0]
  const unlocked = productsForStage(game.state.stage)
  const customers = game.state.queue.filter((customer) => customer.storeId === store.id)
  const elsewhere = game.state.queue.length - customers.length
  const cash = game.projection.cashByStore[store.id] ?? 0
  const recent = [...game.state.operations].reverse().slice(0, 5)
  const emptyShelves = unlocked.every((product) => stockQty(game.projection, store.id, product.id) === 0)

  return (
    <section className={`scene scene-${game.state.stage}`} aria-label={store.name} data-tour="scene">
      <div className="awning" aria-hidden="true" />
      {game.state.stores.length > 1 && (
        <div className="store-switch" role="tablist" aria-label="Точки сети">
          {game.state.stores.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={item.id === store.id}
              className={item.id === store.id ? 'is-on' : ''}
              onClick={() => game.selectStore(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
      )}
      <div className="signboard">
        <p className="eyebrow">{stageTitle(game.state.stage)} · день {game.state.day}</p>
        <h2>{store.name}</h2>
      </div>
      {emptyShelves && <p className="ribbon">Полки пустые. Покупатели уйдут ни с чем, касса от продажи не вырастет.</p>}
      <div className="shop-floor">
        <div className="shelves">
          {unlocked.map((product) => {
            const qty = stockQty(game.projection, store.id, product.id)
            const price = game.state.prices.find((row) => row.storeId === store.id && row.productId === product.id)?.price ?? product.basePrice
            const tone = qty === 0 ? 'empty' : qty <= 5 ? 'low' : 'ok'
            return (
              <button
                key={product.id}
                type="button"
                className={`shelf shelf-${tone} ${product.id === productId ? 'is-selected' : ''}`}
                onClick={() => onPick(product.id)}
              >
                <span className="glyph" aria-hidden="true">{product.glyph}</span>
                <span className="pname">{product.name}</span>
                <span className="pqty">{qty} {product.unit}</span>
                <span className="pprice">{rub(price)}</span>
                <span className="ptone">{tone === 'empty' ? 'нет' : tone === 'low' ? 'мало' : 'на полке'}</span>
              </button>
            )
          })}
        </div>
        <div className="counter">
          <div className="till">
            <span>Касса магазина</span>
            <strong>{rub(cash)}</strong>
            <span>только эта точка</span>
          </div>
          <div className="pocket">
            <span>Ваши деньги, не касса</span>
            <strong>{rub(game.projection.wallet)}</strong>
            <span>кошелёк игрока</span>
          </div>
          <p className="estimate">
            Оценка остатка по сегодняшней закупочной цене: {rub(stockValue(game.state, game.projection, store.id))}. Это товар, не деньги.
          </p>
        </div>
      </div>
      <div className="queue" aria-label="Очередь">
        {customers.length === 0 ? (
          <p className="queue-empty">У этой точки сейчас никого нет.</p>
        ) : (
          customers.slice(0, 6).map((customer, index) => (
            <figure className="buyer" key={customer.id}>
              <span className={`person shirt-${index % 4}`} aria-hidden="true" />
              <figcaption>{goodsLabel(customer.lines)}</figcaption>
            </figure>
          ))
        )}
        {customers.length > 6 && <p className="more-buyers">Ещё {customers.length - 6} в очереди</p>}
      </div>
      {elsewhere > 0 && <p className="elsewhere">В других точках сегодня ещё {elsewhere} покупателей. День проживается сразу везде.</p>}
      <ol className="ticker">
        {recent.length === 0 && <li>Пока тишина. Первая поставка появится здесь.</li>}
        {recent.map((operation) => (
          <li key={operation.id}>
            <span>День {operation.day}{game.state.stores.length > 1 ? ` · ${storeName(game.state, operation.storeId)}` : ''}</span>
            {operation.note}
          </li>
        ))}
      </ol>
    </section>
  )
}
