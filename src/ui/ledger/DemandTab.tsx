import { useState } from 'react'
import { ADAPTATION, SIGNAL_LOG_LIMIT } from '../../domain/config'
import { productById, productsForStage } from '../../domain/catalog'
import { useGame } from '../../state/GameProvider'
import { coverLabel, weightLabel } from '../text'

export function DemandTab() {
  const game = useGame()
  const params = game.state.adaptation.params
  const [storeId, setStoreId] = useState(game.state.selectedStoreId)
  const signals = game.state.adaptation.lastSignals.filter((signal) => storeId === 'all' || signal.storeId === storeId)
  const unlocked = productsForStage(game.state.stage)

  return (
    <div className="tab-body">
      <article className="formula-card">
        <h3>Как меняется спрос</h3>
        <p>Это формула, не внешняя модель. Она смотрит только на прожитый день и меняет веса следующих дней. Уже записанные операции не пересчитываются.</p>
        <p>
          Доля дефицита = упущено / (продано + упущено), а если спроса не было — 0. Покрытие = остаток на конец, делённый на большее из проданного количества и 0,5. Штраф залежи растёт, только когда покрытия больше 8 дней. Разрыв цены = цена полки / базовая полка − 1.
        </p>
        <p>
          Дельта = {weightLabel(params.learningRate)} × ({weightLabel(params.stockoutGain)} × дефицит − {weightLabel(params.slowGain)} × залежь − {weightLabel(params.elasticity)} × разрыв цены). Вес зажимается в {weightLabel(params.minWeight)}…{weightLabel(params.maxWeight)}.
        </p>
        <p>Отдельно текущая цена сразу влияет на выбор товара: множитель базовая / полка, в пределах 0,40…1,80. Число людей у двери от цены не зависит. Если поднять все цены одинаково, очередь не редеет, меняется только накопленный вес.</p>
        <p>Стартовые параметры: скорость {weightLabel(ADAPTATION.learningRate)}, дефицит {weightLabel(ADAPTATION.stockoutGain)}, залежь {weightLabel(ADAPTATION.slowGain)}, эластичность {weightLabel(ADAPTATION.elasticity)}. Новая точка начинает с веса 1 и копит свои сигналы. Журнал сигналов хранит последние {SIGNAL_LOG_LIMIT} записей, сами веса — полностью.</p>
      </article>
      <div className="filters">
        <label>
          Точка
          <select value={storeId} onChange={(event) => setStoreId(event.target.value)}>
            <option value="all">Все точки</option>
            {game.state.stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
          </select>
        </label>
        <button
          type="button"
          className="btn secondary"
          onClick={() => {
            if (window.confirm('Сбросить веса спроса к 1? Операции, касса и остатки останутся.')) game.resetDemand()
          }}
        >
          Сбросить спрос
        </button>
      </div>
      {signals.length === 0 && game.state.adaptation.log.length === 0 && (
        <p className="empty">Пересчёта ещё не было. Стартовый вес каждого товара — 1.</p>
      )}
      {signals.length === 0 && game.state.adaptation.log.length > 0 && (
        <p className="empty">В последнем пересчёте для этой выборки сигналов нет. Накопленные веса других точек на месте.</p>
      )}
      {signals.length > 0 && (
        <div className="table-wrap">
          <table className="grid">
            <caption>Последний пересчёт, день {signals[0]?.day}. Открыто товаров: {unlocked.length}.</caption>
            <thead>
              <tr>
                <th>Товар</th>
                <th>Точка</th>
                <th>Продано</th>
                <th>Упущено</th>
                <th>Остаток</th>
                <th>Дефицит</th>
                <th>Покрытие</th>
                <th>Разрыв цены</th>
                <th>Множитель</th>
                <th>Вес</th>
              </tr>
            </thead>
            <tbody>
              {signals.map((signal) => (
                <tr key={`${signal.storeId}-${signal.productId}-${signal.day}`}>
                  <th scope="row">{productById(signal.productId)?.name ?? signal.productId}</th>
                  <td>{game.state.stores.find((store) => store.id === signal.storeId)?.name}</td>
                  <td className="num">{signal.soldQty}</td>
                  <td className="num">{signal.missedQty}</td>
                  <td className="num">{signal.endQty}</td>
                  <td className="num">{weightLabel(signal.stockoutRate)}</td>
                  <td className="num">{coverLabel(signal.cover)}</td>
                  <td className="num">{weightLabel(signal.priceGap)}</td>
                  <td className="num">{weightLabel(signal.priceFactor)}</td>
                  <td className="num">{weightLabel(signal.weightBefore)} → {weightLabel(signal.weightAfter)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
