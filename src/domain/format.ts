const money = new Intl.NumberFormat('ru-RU')

export function rub(value: number): string {
  return `${money.format(value)} ₽`
}

export function signedRub(value: number): string {
  if (value > 0) return `+${rub(value)}`
  return rub(value)
}

export function qtyLabel(value: number, unit = 'шт'): string {
  return `${money.format(value)} ${unit}`
}
