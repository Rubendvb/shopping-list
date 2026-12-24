import type { ProductPrice } from '@/types'

export const MAX_PRICE_HISTORY = 1000

export function genId(): string {
  return typeof crypto !== 'undefined' ? crypto.randomUUID() : Math.random().toString(36).slice(2)
}

export function now(): string {
  return new Date().toISOString()
}

export function upsertProductPrice(
  current: ProductPrice[],
  productName: string,
  storeId: string,
  price: number,
  t: string
): ProductPrice[] {
  const productKey = productName.toLowerCase().trim()
  const idx = current.findIndex((p) => p.productKey === productKey && p.storeId === storeId)
  const entry: ProductPrice = { productKey, productName, storeId, price, updatedAt: t }
  if (idx === -1) return [...current, entry]
  const next = [...current]
  next[idx] = entry
  return next
}

/** Keeps one price per product and store: the one with the most recent updatedAt. */
export function dedupeProductPrices(prices: ProductPrice[]): ProductPrice[] {
  const keyOf = (p: ProductPrice) => JSON.stringify([p.productKey, p.storeId])
  const latest = new Map<string, ProductPrice>()
  for (const p of prices) {
    const current = latest.get(keyOf(p))
    if (!current || p.updatedAt > current.updatedAt) latest.set(keyOf(p), p)
  }
  return prices.filter((p) => latest.get(keyOf(p)) === p)
}

/** Moves every price of `oldKey` to the product `newName`, merging with the ones it already had. */
export function renameProductPrices(
  current: ProductPrice[],
  oldKey: string,
  newName: string
): ProductPrice[] {
  const newKey = newName.toLowerCase().trim()
  return dedupeProductPrices(
    current.map((p) =>
      p.productKey === oldKey || p.productKey === newKey
        ? { ...p, productKey: newKey, productName: newName }
        : p
    )
  )
}
