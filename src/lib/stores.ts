import type { Store } from '@/types'

export const DEFAULT_STORES: Store[] = [
  { id: 'store-assai', name: 'Assaí', icon: '🏪', color: '#e11d48', isDefault: true },
  { id: 'store-atacadao', name: 'Atacadão', icon: '🏬', color: '#dc2626', isDefault: true },
  { id: 'store-guanabara', name: 'Guanabara', icon: '🛒', color: '#2563eb', isDefault: true },
  { id: 'store-mundial', name: 'Mundial', icon: '🏪', color: '#059669', isDefault: true },
  { id: 'store-prezunic', name: 'Prezunic', icon: '🛍️', color: '#d97706', isDefault: true },
  { id: 'store-carrefour', name: 'Carrefour', icon: '🏢', color: '#1d4ed8', isDefault: true },
  { id: 'store-ml', name: 'Mercado Livre', icon: '🟡', color: '#f59e0b', isDefault: true },
  { id: 'store-amazon', name: 'Amazon', icon: '📦', color: '#f97316', isDefault: true },
  { id: 'store-shopee', name: 'Shopee', icon: '🍊', color: '#ea580c', isDefault: true },
  {
    id: 'store-summer',
    name: 'Summer Supermercados',
    icon: '🏪',
    color: '#0891b2',
    isDefault: true,
  },
  {
    id: 'store-rede-economia',
    name: 'Rede Economia',
    icon: '🏬',
    color: '#7c3aed',
    isDefault: true,
  },
  {
    id: 'store-riosul',
    name: 'Rio Sul Supermercado',
    icon: '🛒',
    color: '#0d9488',
    isDefault: true,
  },
  {
    id: 'store-supermarket',
    name: 'Super Market Supermercados',
    icon: '🛍️',
    color: '#be185d',
    isDefault: true,
  },
]
