import { useState } from 'react'
import { MAX_RULES } from '../../domain/config'
import { productById, productsForStage, stageTitle } from '../../domain/catalog'
import { useGame } from '../../state/GameProvider'
import { wholeQty } from '../text'

interface RulesPanelProps {
  productId: string
}

export function RulesPanel({ productId }: RulesPanelProps) {
  const game = useGame()
  const unlocked = productsForStage(game.state.stage)
  const current = unlocked.some((product) => product.id === productId) ? productId : unlocked[0].id
  const product = productById(current)!
  const storeId = game.state.selectedStoreId
  const rules = game.state.rules.filter((rule) => rule.storeId === storeId)
  const [minQty, setMinQty] = useState('8')
  const [orderQty, setOrderQty] = useState('20')

  return (
    <section className="panel">
      <h3>Автозаказ</h3>
      <p className="hint">
        В конце дня, если остаток не выше порога, правило само делает поставку. На этапе «{stageTitle(game.state.stage)}» у точки не больше {MAX_RULES[game.state.stage]}. Сейчас {rules.length}.
      </p>
      <ul className="rules">
        {rules.length === 0 && <li>Правил пока нет. Без них закупки только вручную.</li>}
        {rules.map((rule) => {
          const name = productById(rule.productId)?.name ?? rule.productId
          return (
            <li key={rule.id}>
              <span>{name}: остаток ≤ {rule.minQty} → заказать {rule.orderQty}. {rule.enabled ? 'включено' : 'выключено'}</span>
              <button type="button" className="btn tiny" onClick={() => game.toggleRule(rule.id)}>
                {rule.enabled ? 'Выключить' : 'Включить'}
              </button>
              <button type="button" className="btn tiny secondary" onClick={() => game.deleteRule(rule.id)}>Удалить</button>
            </li>
          )
        })}
      </ul>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const threshold = wholeQty(minQty)
          const batch = wholeQty(orderQty)
          if (threshold === null || batch === null || batch < 1) return
          game.saveRule({ productId: current, enabled: true, minQty: threshold, orderQty: batch })
        }}
      >
        <p className="hint">Правило запишется на выбранный товар «{product.name}».</p>
        <label>
          Порог остатка
          <input value={minQty} onChange={(event) => setMinQty(event.target.value)} inputMode="numeric" />
        </label>
        <label>
          Сколько заказать
          <input value={orderQty} onChange={(event) => setOrderQty(event.target.value)} inputMode="numeric" />
        </label>
        <button type="submit" className="btn secondary">Сохранить правило</button>
      </form>
    </section>
  )
}
