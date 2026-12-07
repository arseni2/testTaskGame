import { useState } from 'react'
import { useGame } from '../state/GameProvider'
import { DemandTab } from './ledger/DemandTab'
import { GoodsTab } from './ledger/GoodsTab'
import { OperationsTab } from './ledger/OperationsTab'
import { ReconcileTab } from './ledger/ReconcileTab'

type Tab = 'goods' | 'ops' | 'check' | 'demand'

const TABS: { id: Tab; label: string }[] = [
  { id: 'goods', label: 'Товары' },
  { id: 'ops', label: 'Операции' },
  { id: 'check', label: 'Сверка' },
  { id: 'demand', label: 'Спрос' },
]

export function Ledger() {
  const game = useGame()
  const [tab, setTab] = useState<Tab>('goods')
  return (
    <section className="ledger" aria-label="Учёт" data-tour="ledger">
      <div className="tabs" role="tablist">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={tab === item.id ? 'is-on' : ''}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {tab === 'goods' && <GoodsTab />}
      {tab === 'ops' && <OperationsTab />}
      {tab === 'check' && <ReconcileTab />}
      {tab === 'demand' && <DemandTab />}
      <p className="ledger-foot">Журнал — источник кассы и остатков. {game.ledgerAudit.ok ? 'Сверка сходится.' : 'Есть расхождение, откройте вкладку «Сверка».'}</p>
    </section>
  )
}
