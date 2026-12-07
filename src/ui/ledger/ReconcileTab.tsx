import { useState } from 'react'
import { productById } from '../../domain/catalog'
import { rub } from '../../domain/format'
import { bridgeForStore, masterIdentity, periodReport, stockBridgeForStore } from '../../domain/project'
import { useGame } from '../../state/GameProvider'

export function ReconcileTab() {
  const game = useGame()
  const [storeId, setStoreId] = useState(game.state.selectedStoreId)
  const [dayFrom, setDayFrom] = useState('')
  const [dayTo, setDayTo] = useState('')
  const from = dayFrom === '' ? undefined : Number(dayFrom)
  const to = dayTo === '' ? undefined : Number(dayTo)
  const validFrom = from !== undefined && Number.isInteger(from) ? from : undefined
  const validTo = to !== undefined && Number.isInteger(to) ? to : undefined
  const report = periodReport(game.state, storeId === 'all' ? undefined : storeId, validFrom, validTo)
  const identity = masterIdentity(game.state)
  const stores = storeId === 'all' ? game.state.stores : game.state.stores.filter((store) => store.id === storeId)
  const stockStore = game.state.stores.find((store) => store.id === storeId) ?? game.state.stores[0]
  const stockRows = stockBridgeForStore(game.state, stockStore.id, validFrom, validTo).filter((row) => row.inbound !== 0 || row.outbound !== 0 || row.opening !== 0)

  return (
    <div className="tab-body">
      <div className="filters">
        <label>
          Точка
          <select value={storeId} onChange={(event) => setStoreId(event.target.value)}>
            <option value="all">Вся сеть</option>
            {game.state.stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
          </select>
        </label>
        <label>
          День от
          <input value={dayFrom} onChange={(event) => setDayFrom(event.target.value)} inputMode="numeric" />
        </label>
        <label>
          День до
          <input value={dayTo} onChange={(event) => setDayTo(event.target.value)} inputMode="numeric" />
        </label>
      </div>
      <article className="formula-card">
        <h3>Результат периода</h3>
        <p>
          Результат {rub(report.result)} = выручка {rub(report.revenue)} − закупки {rub(report.purchases)} − развитие {rub(report.expansion)}.
        </p>
        <p>В закупки входят ручные поставки и автозаказ. В развитие входит только плата за новый этап или точку.</p>
        <p>Изъятия {rub(report.withdrawals)} и взносы {rub(report.contributions)} в результат не входят: они двигают деньги между кассой и кошельком.</p>
        <p>Переводы исходящие {rub(report.transferOut)} и входящие {rub(report.transferIn)} тоже не входят: это те же деньги в другой точке.</p>
      </article>
      {stores.map((store) => {
        const bridge = bridgeForStore(game.state, store.id, validFrom, validTo)
        return (
          <article key={store.id} className="formula-card">
            <h3>Касса «{store.name}»</h3>
            <p>
              {rub(bridge.opening)} на начало + выручка {rub(bridge.revenue)} − закупки {rub(bridge.purchases)} − развитие {rub(bridge.expansion)} − изъятия {rub(bridge.withdrawals)} + взносы {rub(bridge.contributions)} − исходящие {rub(bridge.transferOut)} + входящие {rub(bridge.transferIn)} = {rub(bridge.expectedClosing)}.
            </p>
            <p className={bridge.ok ? 'ok-line' : 'bad-line'}>
              {bridge.ok
                ? `Совпадает с суммой операций: ${rub(bridge.summedClosing)}.`
                : `Расхождение ${rub(bridge.difference)}. По журналу ${rub(bridge.summedClosing)}.`}
            </p>
          </article>
        )
      })}
      <article className="formula-card identity">
        <h3>Вся партия, не только период</h3>
        <p>Все кассы {rub(identity.cash)} + кошелёк {rub(identity.wallet)} = {rub(identity.left)}.</p>
        <p>
          Стартовые {rub(identity.capital)} + выручка {rub(identity.revenue)} − закупки {rub(identity.purchases)} − развитие {rub(identity.expansion)} = {rub(identity.right)}.
        </p>
        <p className={identity.ok ? 'ok-line' : 'bad-line'}>
          {identity.ok ? 'Контрольная сумма сходится. Кошелёк здесь рядом с кассами, но в результат периода он не подмешан.' : `Контрольная сумма разошлась на ${rub(identity.difference)}.`}
        </p>
        {!game.ledgerAudit.ok && (
          <ul className="problems">
            {game.ledgerAudit.problems.map((problem) => <li key={problem}>{problem}</li>)}
          </ul>
        )}
      </article>
      <div className="table-wrap">
        <table className="grid">
          <caption>Остатки «{stockStore.name}» за тот же период</caption>
          <thead>
            <tr>
              <th>Товар</th>
              <th>Было</th>
              <th>Пришло</th>
              <th>Ушло</th>
              <th>Стало</th>
              <th>Сверка</th>
            </tr>
          </thead>
          <tbody>
            {stockRows.map((row) => (
              <tr key={row.productId}>
                <th scope="row">{productById(row.productId)?.name ?? row.productId}</th>
                <td className="num">{row.opening}</td>
                <td className="num">{row.inbound}</td>
                <td className="num">{row.outbound}</td>
                <td className="num">{row.expectedClosing}</td>
                <td>{row.ok ? 'сходится' : 'расхождение'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {stockRows.length === 0 && <p className="empty">По этой точке за период движений товара не было.</p>}
    </div>
  )
}
