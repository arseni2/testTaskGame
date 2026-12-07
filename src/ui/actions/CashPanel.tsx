import { useState } from 'react'
import { useGame } from '../../state/GameProvider'
import { wholeQty } from '../text'

export function CashPanel() {
  const game = useGame()
  const storeId = game.state.selectedStoreId
  const [amount, setAmount] = useState('1000')
  const [targetId, setTargetId] = useState(game.state.stores.find((store) => store.id !== storeId)?.id ?? '')
  const others = game.state.stores.filter((store) => store.id !== storeId)
  if (others.length > 0 && !others.some((store) => store.id === targetId)) {
    setTargetId(others[0].id)
  }

  return (
    <section className="panel">
      <h3>Касса и кошелёк</h3>
      <p className="hint">Изъятие забирает деньги себе и не входит в результат. Взнос возвращает их в кассу и не считается выручкой.</p>
      <form
        onSubmit={(event) => {
          event.preventDefault()
        }}
      >
        <label>
          Сумма
          <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="numeric" />
        </label>
        <div className="row-buttons">
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              const sum = wholeQty(amount)
              if (sum) game.withdraw(sum)
            }}
          >
            Забрать себе
          </button>
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              const sum = wholeQty(amount)
              if (sum) game.contribute(sum)
            }}
          >
            Внести из своих
          </button>
        </div>
      </form>
      {game.state.stage === 'chain' && others.length > 0 && (
        <form
          className="transfer"
          onSubmit={(event) => {
            event.preventDefault()
            const sum = wholeQty(amount)
            if (sum && targetId) game.transfer(targetId, sum)
          }}
        >
          <label>
            Перевести в другую кассу
            <select value={targetId} onChange={(event) => setTargetId(event.target.value)}>
              {others.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
            </select>
          </label>
          <button type="submit" className="btn secondary">Перевести</button>
          <p className="hint">Перевод не меняет кошелёк и не входит в результат. Это те же деньги в другой точке.</p>
        </form>
      )}
    </section>
  )
}
