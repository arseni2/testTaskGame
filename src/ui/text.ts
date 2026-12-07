import { productById } from '../domain/catalog'
import { OPERATION_LABEL } from '../domain/catalog'
import type { Operation } from '../domain/types'

export function goodsLabel(items: { productId: string; qty: number; wantedQty?: number }[], missed = false): string {
  if (items.length === 0) return 'без товаров'
  return items.map((item) => {
    const name = productById(item.productId)?.name ?? item.productId
    if (missed) return `${name}, просили ${item.wantedQty ?? item.qty}`
    return `${name} ×${item.qty}`
  }).join(', ')
}

export function operationGoods(operation: Operation): string {
  const missed = operation.type === 'missed_sale' || operation.type === 'order_rejected' || operation.type === 'automation_rejected'
  return goodsLabel(operation.items, missed)
}

export function stockChange(operation: Operation): string {
  if (operation.stockEffects.length === 0) return 'полка без изменений'
  return operation.stockEffects.map((effect) => {
    const name = productById(effect.productId)?.name ?? effect.productId
    return `${name} ${effect.before} → ${effect.after}`
  }).join(', ')
}

export function operationTitle(operation: Operation): string {
  return OPERATION_LABEL[operation.type]
}

export function wholeQty(value: string): number | null {
  if (!/^\d+$/.test(value)) return null
  const number = Number(value)
  return Number.isInteger(number) ? number : null
}

export function coverLabel(value: number): string {
  return value.toLocaleString('ru-RU', { maximumFractionDigits: 1 })
}

export function weightLabel(value: number): string {
  return value.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
