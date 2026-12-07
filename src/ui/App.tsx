import { useState } from 'react'
import { SAVE_KEY } from '../domain/config'
import { stageTitle } from '../domain/catalog'
import { rub, signedRub } from '../domain/format'
import { periodReport } from '../domain/project'
import { useGame } from '../state/GameProvider'
import { Actions } from './Actions'
import { Ledger } from './Ledger'
import { Scene } from './Scene'
import { Tour } from './Tour'

export function App() {
  const game = useGame()
  const [productId, setProductId] = useState('bread')
  const [seedText, setSeedText] = useState('')
  const [tourRun, setTourRun] = useState(0)
  const tourOpen = tourRun > 0 || !game.state.hintsDismissed
  const store = game.state.stores.find((item) => item.id === game.state.selectedStoreId) ?? game.state.stores[0]
  const today = periodReport(game.state, store.id, game.state.day, game.state.day)
  const yesterday = game.state.day > 1 ? periodReport(game.state, store.id, game.state.day - 1, game.state.day - 1) : null
  const expenses = today.purchases + today.expansion
  const quiet = today.revenue === 0 && expenses === 0

  function exportSave() {
    const blob = new Blob([JSON.stringify(game.state, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `ot-larka-den-${game.state.day}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  function closeTour() {
    setTourRun(0)
    if (!game.state.hintsDismissed) game.dismissHints()
  }

  function startOver() {
    const trimmed = seedText.trim()
    const seed = trimmed === '' ? undefined : Number(trimmed)
    if (seed !== undefined && !Number.isInteger(seed)) {
      window.alert('Зерно новой партии — целое число или пустое поле.')
      return
    }
    if (!window.confirm('Начать новую партию? Текущая останется только если вы её экспортировали.')) return
    game.startNewGame(seed)
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="mark" aria-hidden="true" />
          <div>
            <p className="eyebrow">Торговая партия</p>
            <h1>От ларька</h1>
          </div>
        </div>
        <div className="top-meta">
          <span className="pill">День {game.state.day}</span>
          <span className="pill stage">{stageTitle(game.state.stage)}</span>
          <span className={`pill ${game.ledgerAudit.ok ? 'ok' : 'bad'}`}>
            {game.ledgerAudit.ok ? 'Журнал сходится' : 'Есть расхождение'}
          </span>
        </div>
      </header>

      <section className="metrics" aria-label="Показатели" data-tour="metrics">
        <article className="metric cash">
          <span>Касса «{store.name}»</span>
          <strong>{rub(game.projection.cashByStore[store.id] ?? 0)}</strong>
          <small>деньги магазина</small>
        </article>
        <article className="metric wallet">
          <span>Кошелёк</span>
          <strong>{rub(game.projection.wallet)}</strong>
          <small>ваши деньги, не касса</small>
        </article>
        <article className="metric">
          <span>Выручка этого дня</span>
          <strong>{rub(today.revenue)}</strong>
          <small>{quiet && yesterday ? `вчера ${rub(yesterday.revenue)}` : 'только продажи'}</small>
        </article>
        <article className="metric">
          <span>Расходы этого дня</span>
          <strong>{rub(expenses)}</strong>
          <small>закупки и развитие, без изъятий</small>
        </article>
        <article className="metric">
          <span>Результат этого дня</span>
          <strong>{signedRub(today.result)}</strong>
          <small>{quiet && yesterday ? `вчера ${signedRub(yesterday.result)}` : 'выручка минус расходы'}</small>
        </article>
      </section>
      <p className="rule-line">Результат = выручка − закупки − плата за развитие. Изъятие и взнос двигают кошелёк и в результат не входят.</p>

      {game.state.notice && (
        <div className="banner warn-banner" role="alert">
          <p>{game.state.notice}</p>
          <button type="button" className="btn tiny secondary" onClick={game.dismissNotice}>Скрыть</button>
        </div>
      )}
      <div className="banner" role="status">{game.state.lastNote}</div>

      <div className="play">
        <Scene productId={productId} onPick={setProductId} />
        <Actions productId={productId} onPick={setProductId} />
      </div>
      <Ledger />

      {tourOpen && <Tour key={`${game.state.seed}-${tourRun}`} onClose={closeTour} />}

      <footer className="footer">
        <p>Зерно партии {game.state.seed}. Сохранение в браузере, ключ {SAVE_KEY}. После обновления страницы день, журнал и веса на месте.</p>
        <div className="footer-actions">
          <button type="button" className="btn tiny secondary" onClick={() => setTourRun((value) => value + 1)}>Обучение</button>
          <button type="button" className="btn tiny secondary" onClick={exportSave}>Экспорт JSON</button>
          <label className="file-btn">
            Импорт JSON
            <input
              type="file"
              accept="application/json"
              onChange={async (event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (!file) return
                game.importJson(await file.text())
              }}
            />
          </label>
          <label>
            Зерно новой партии
            <input value={seedText} onChange={(event) => setSeedText(event.target.value)} inputMode="numeric" placeholder="случайно" />
          </label>
          <button type="button" className="btn tiny secondary" onClick={startOver}>Новая игра</button>
        </div>
      </footer>
    </div>
  )
}
