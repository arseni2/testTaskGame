import { storeById } from '../../domain/catalog'
import { rub } from '../../domain/format'
import { currentGate } from '../../domain/stages'
import { useGame } from '../../state/GameProvider'

export function GatePanel() {
  const game = useGame()
  const gate = currentGate(game.state)

  return (
    <section className="panel">
      <h3>{gate.title}</h3>
      {gate.checks.length > 0 && (
        <ul className="checks">
          {gate.checks.map((check) => (
            <li key={check.label} data-ok={check.ok}>
              <span>{check.label}</span>
              <strong>{check.detail}</strong>
              <em>{check.ok ? 'готово' : 'ещё нет'}</em>
            </li>
          ))}
        </ul>
      )}
      {gate.fee > 0 && gate.cashAfter !== null && (
        <p className="hint">
          {gate.cashAfter >= 0
            ? `После оплаты ${rub(gate.fee)} в кассе «${storeById(game.state, gate.payerStoreId ?? '')?.name ?? 'точки'}» останется ${rub(gate.cashAfter)}.`
            : `В кассе «${storeById(game.state, gate.payerStoreId ?? '')?.name ?? 'точки'}» не хватает ${rub(-gate.cashAfter)} до платы ${rub(gate.fee)}.`}
        </p>
      )}
      {gate.perks.length > 0 && (
        <ul className="perks">
          {gate.perks.map((perk) => <li key={perk}>{perk}</li>)}
        </ul>
      )}
      {gate.block && <p className="hint">{gate.block}</p>}
      {gate.kind !== 'done' && (
        <button
          type="button"
          className="btn"
          disabled={!gate.ready}
          onClick={() => {
            if (gate.kind === 'store') game.openStore()
            if (gate.kind === 'chain') game.openChain()
            if (gate.kind === 'third') game.openThird()
          }}
        >
          {gate.title} за {rub(gate.fee)}
        </button>
      )}
    </section>
  )
}
