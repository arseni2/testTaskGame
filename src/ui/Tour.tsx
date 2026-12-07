import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'

interface Step {
  id: string
  title: string
  body: string
  scroll: ScrollLogicalPosition
}

const STEPS: Step[] = [
  {
    id: 'scene',
    title: 'Лавка',
    body: 'Здесь полки, очередь и касса этой точки. На полке видно, сколько товара лежит и почём он продаётся.',
    scroll: 'center',
  },
  {
    id: 'order',
    title: 'Сначала поставка',
    body: 'Заказ сразу кладёт товар на полку и списывает кассу. Стартовый набор — такая же поставка. Без товара на полке продажа кассу не увеличивает.',
    scroll: 'center',
  },
  {
    id: 'play',
    title: 'Покупатели',
    body: '«Обслужить» проводит следующего в очереди. «Прожить день» обслуживает оставшихся и закрывает день. Продажа снимает товар с полки и кладёт деньги в кассу.',
    scroll: 'nearest',
  },
  {
    id: 'metrics',
    title: 'Касса и кошелёк',
    body: 'Касса — деньги магазина. Кошелёк — ваши. Это разные суммы: изъятие и взнос двигают кошелёк и в результат дня не входят.',
    scroll: 'start',
  },
  {
    id: 'ledger',
    title: 'Сверка',
    body: 'Учёт внизу собран из журнала. На вкладке «Сверка» видно, из каких операций получились касса, остатки и результат.',
    scroll: 'start',
  },
]

const PAD = 8
const GAP = 12
const MARGIN = 12

interface Box {
  top: number
  left: number
  width: number
  height: number
}

interface TourProps {
  onClose: () => void
}

export function Tour({ onClose }: TourProps) {
  const [index, setIndex] = useState(0)
  const [hole, setHole] = useState<Box | null>(null)
  const [cardPos, setCardPos] = useState<{ top: number; left: number } | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const step = STEPS[index]
  const last = index === STEPS.length - 1

  useLayoutEffect(() => {
    const place = () => {
      const target = document.querySelector(`[data-tour="${step.id}"]`)
      const card = cardRef.current
      if (!card) return
      const cardBox = card.getBoundingClientRect()
      if (!target) {
        setHole(null)
        setCardPos({
          top: Math.max(MARGIN, (window.innerHeight - cardBox.height) / 2),
          left: Math.max(MARGIN, (window.innerWidth - cardBox.width) / 2),
        })
        return
      }
      const nextHole = holeFor(target.getBoundingClientRect(), cardBox.height)
      setHole(nextHole)
      setCardPos(placeCard(nextHole, cardBox))
    }

    const reveal = () => {
      document.querySelector(`[data-tour="${step.id}"]`)?.scrollIntoView({
        block: step.scroll,
        inline: 'nearest',
        behavior: 'auto',
      })
      place()
    }

    reveal()
    window.addEventListener('resize', reveal)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', reveal)
      window.removeEventListener('scroll', place, true)
    }
  }, [step])

  useEffect(() => {
    nextRef.current?.focus()
  }, [index])

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
      return
    }
    if (event.key !== 'Tab' || !rootRef.current) return
    const nodes = [...rootRef.current.querySelectorAll<HTMLElement>('button')]
    const first = nodes[0]
    const lastNode = nodes[nodes.length - 1]
    if (!first || !lastNode) return
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      lastNode.focus()
    } else if (!event.shiftKey && document.activeElement === lastNode) {
      event.preventDefault()
      first.focus()
    }
  }

  function advance() {
    if (last) onClose()
    else setIndex((value) => value + 1)
  }

  return (
    <div
      className="tour"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-title"
      aria-describedby="tour-body"
      ref={rootRef}
      onKeyDown={onKeyDown}
    >
      {hole && (
        <div
          className="tour-hole"
          style={{ top: hole.top, left: hole.left, width: hole.width, height: hole.height }}
        />
      )}
      <div
        className="tour-card"
        ref={cardRef}
        style={cardPos ? { top: cardPos.top, left: cardPos.left } : undefined}
      >
        <p className="tour-kicker">{index + 1} из {STEPS.length}</p>
        <h2 id="tour-title">{step.title}</h2>
        <p id="tour-body">{step.body}</p>
        <div className="tour-actions">
          <button type="button" className="btn tiny secondary" onClick={onClose}>Пропустить</button>
          <button type="button" className="btn tiny" ref={nextRef} onClick={advance}>
            {last ? 'Понятно' : 'Дальше'}
          </button>
        </div>
      </div>
    </div>
  )
}

function holeFor(rect: DOMRect, cardHeight: number): Box {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const narrow = vw <= 720
  let top = Math.max(0, rect.top - PAD)
  let left = Math.max(0, rect.left - PAD)
  let right = Math.min(vw, rect.right + PAD)
  let bottom = Math.min(vh, rect.bottom + PAD)
  let reserve = cardHeight + GAP + MARGIN
  if (narrow) {
    const bar = document.querySelector('[data-tour="play"]')?.getBoundingClientRect()
    if (bar && bar.bottom > vh - 80) reserve = cardHeight + Math.max(MARGIN, vh - bar.top + GAP)
  }
  const maxBottom = vh - reserve
  if (rect.height > vh * 0.55 && bottom > maxBottom) {
    bottom = Math.max(top + 160, maxBottom)
  }
  return {
    top,
    left,
    width: Math.max(32, right - left),
    height: Math.max(32, bottom - top),
  }
}

function placeCard(hole: Box, card: DOMRect) {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const narrow = vw <= 720
  if (narrow) {
    const bar = document.querySelector('[data-tour="play"]')?.getBoundingClientRect()
    let top = vh - card.height - MARGIN
    if (bar && bar.bottom > 0 && bar.top < vh) {
      const aboveBar = bar.top - GAP - card.height
      const overlapsBar = top < bar.bottom && top + card.height > bar.top
      const stuck = bar.bottom > vh - 80
      if ((overlapsBar || stuck) && aboveBar >= MARGIN) top = aboveBar
    }
    const overlapsHole = top < hole.top + hole.height && top + card.height > hole.top
    if (overlapsHole) {
      const above = hole.top - GAP - card.height
      if (above >= MARGIN) top = above
    }
    return { top: Math.max(MARGIN, top), left: MARGIN }
  }

  const spots = [
    { top: hole.top + hole.height + GAP, left: hole.left },
    { top: hole.top - GAP - card.height, left: hole.left },
    { top: Math.max(MARGIN, hole.top), left: hole.left + hole.width + GAP },
    { top: Math.max(MARGIN, hole.top), left: hole.left - GAP - card.width },
  ]
  for (const spot of spots) {
    let left = spot.left
    if (left + card.width > vw - MARGIN) left = vw - MARGIN - card.width
    if (left < MARGIN) left = MARGIN
    const fits = spot.top >= MARGIN
      && left >= MARGIN
      && spot.top + card.height <= vh - MARGIN
      && left + card.width <= vw - MARGIN
    if (fits) return { top: spot.top, left }
  }
  let left = hole.left
  if (left + card.width > vw - MARGIN) left = vw - MARGIN - card.width
  return { top: Math.max(MARGIN, vh - MARGIN - card.height), left: Math.max(MARGIN, left) }
}
