import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ConfiguracoesPage from './page'
import { useAppStore } from '@/store/use-app-store'
import { toast } from '@/hooks/use-toast'
import { resetAppStore } from '@/test/reset-app-store'
import type { UserTemplate } from '@/lib/templates'

vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }))

const T = '2026-05-01T12:00:00.000Z'

const LIST = { id: 'l1', name: 'Feira', isCompleted: false, createdAt: T, updatedAt: T }
const ITEM = {
  id: 'i1',
  listId: 'l1',
  name: 'Arroz',
  quantity: 1,
  priority: 'MEDIUM' as const,
  isPurchased: false,
  order: 0,
  createdAt: T,
  updatedAt: T,
}
const CATEGORY = {
  id: 'cat-mercado',
  name: 'Mercado',
  icon: '🛒',
  color: '#22c55e',
  isDefault: true,
}
const PRICE = {
  productKey: 'arroz',
  productName: 'Arroz',
  storeId: 'store-assai',
  price: 1000,
  updatedAt: T,
}
const RECORD = {
  id: 'r1',
  productKey: 'arroz',
  productName: 'Arroz',
  storeId: 'store-assai',
  price: 900,
  recordedAt: T,
}

function template(id: string): UserTemplate {
  return {
    id,
    name: `Template ${id}`,
    items: [{ name: 'Café', quantity: 1, priority: 'LOW' }],
    createdAt: T,
  }
}

/** What the app exported before `userTemplates` was part of the backup. */
function backup(overrides: Record<string, unknown> = {}) {
  return {
    version: 2,
    schemaVersion: 6,
    exportedAt: T,
    lists: [LIST],
    items: [ITEM],
    categories: [CATEGORY],
    history: [],
    stores: [],
    priceHistory: [],
    productPrices: [],
    ...overrides,
  }
}

async function exportBackup() {
  let blob: Blob | undefined
  URL.createObjectURL = vi.fn((b: Blob | MediaSource) => {
    blob = b as Blob
    return 'blob:x'
  })
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

  const { unmount } = render(<ConfiguracoesPage />)
  await userEvent.click(screen.getByRole('button', { name: 'Exportar' }))
  unmount()
  return JSON.parse(await blob!.text())
}

async function upload(data: unknown) {
  const { container } = render(<ConfiguracoesPage />)
  const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
  const file = new File([JSON.stringify(data)], 'backup.json', { type: 'application/json' })
  await userEvent.upload(input, file)
}

async function importBackup(data: unknown) {
  await upload(data)
  const dialog = await screen.findByRole('alertdialog')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Importar' }))
}

beforeEach(() => {
  resetAppStore()
  vi.mocked(toast).mockClear()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('backup — nome do arquivo', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('usa a data local, não a data em UTC', async () => {
    vi.stubEnv('TZ', 'America/Sao_Paulo')
    vi.useFakeTimers({ now: new Date(2026, 4, 31, 22, 0), toFake: ['Date'] })
    await exportBackup()
    const link = vi.mocked(HTMLAnchorElement.prototype.click).mock.contexts[0]
    expect((link as HTMLAnchorElement).download).toBe('listafacil-backup-2026-05-31.json')
  })
})

describe('backup — templates do usuário', () => {
  it('exporta userTemplates', async () => {
    useAppStore.setState({ userTemplates: [template('t1')] })
    const exported = await exportBackup()
    expect(exported.userTemplates).toEqual([template('t1')])
  })

  it('importa os templates do arquivo', async () => {
    useAppStore.setState({ userTemplates: [template('antigo')] })
    await importBackup(backup({ userTemplates: [template('novo')] }))
    expect(useAppStore.getState().userTemplates).toEqual([template('novo')])
  })

  it('preserva os templates atuais quando o backup não tem o campo', async () => {
    useAppStore.setState({ userTemplates: [template('t1')] })
    await importBackup(backup())
    expect(useAppStore.getState().lists).toEqual([LIST])
    expect(useAppStore.getState().userTemplates).toEqual([template('t1')])
  })

  it('preserva os templates atuais também em backups que passam pela migração v6', async () => {
    useAppStore.setState({ userTemplates: [template('t1')] })
    await importBackup(backup({ schemaVersion: undefined }))
    expect(useAppStore.getState().userTemplates).toEqual([template('t1')])
  })

  it('uma lista vazia no arquivo substitui os templates atuais', async () => {
    useAppStore.setState({ userTemplates: [template('t1')] })
    await importBackup(backup({ userTemplates: [] }))
    expect(useAppStore.getState().userTemplates).toEqual([])
  })
})

describe('backup — migração no import', () => {
  it('migra um backup da primeira versão (só 4 campos, sem schemaVersion)', async () => {
    const oldItem = { ...ITEM, order: undefined }
    await importBackup({
      version: 1,
      exportedAt: T,
      lists: [LIST],
      items: [oldItem, { ...oldItem, id: 'i2', name: 'Feijão', unit: 'quilograma' }],
      categories: [CATEGORY],
      history: [],
    })

    const s = useAppStore.getState()
    expect(s.categories.find((c) => c.id === 'cat-mercado')?.name).toBe('Mercearia')
    expect(s.categories.some((c) => c.id === 'cat-congelados')).toBe(true)
    expect(s.items.map((i) => i.order)).toEqual([0, 1])
    expect(s.stores.length).toBeGreaterThan(0)
  })

  it('reconstrói productPrices quando o backup só tem priceHistory', async () => {
    const { version, exportedAt, lists, items, categories, history, stores } = backup()
    await importBackup({
      version,
      exportedAt,
      lists,
      items,
      categories,
      history,
      stores,
      priceHistory: [RECORD],
    })
    expect(useAppStore.getState().productPrices).toEqual([{ ...PRICE, price: 900 }])
  })

  it('não recalcula productPrices quando o backup sem schemaVersion já traz o campo', async () => {
    // Editar um preço no Comparador não grava priceHistory: recalcular perderia a edição
    await importBackup(
      backup({ schemaVersion: undefined, priceHistory: [RECORD], productPrices: [PRICE] })
    )
    expect(useAppStore.getState().productPrices).toEqual([PRICE])
  })

  it('aplica as migrações a partir do schemaVersion informado', async () => {
    await importBackup(
      backup({ schemaVersion: 4, priceHistory: [RECORD], productPrices: undefined })
    )
    expect(useAppStore.getState().productPrices).toEqual([{ ...PRICE, price: 900 }])
  })
})

describe('backup — validação', () => {
  const invalid: [string, Record<string, unknown>][] = [
    ['item vazio', { items: [{}] }],
    ['registro nulo', { lists: [null] }],
    ['preço como texto', { items: [{ ...ITEM, estimatedPrice: '10,00' }] }],
    ['preço em reais (fracionado)', { productPrices: [{ ...PRICE, price: 10.5 }] }],
    ['prioridade desconhecida', { items: [{ ...ITEM, priority: 'URGENTE' }] }],
    ['data inválida', { priceHistory: [{ ...RECORD, recordedAt: 'ontem' }] }],
    ['campo opcional que não é array', { priceHistory: {} }],
    ['loja sem nome', { stores: [{ id: 's1', isDefault: false }] }],
    [
      'resumo de histórico inválido',
      {
        history: [
          {
            id: 'h1',
            listId: 'l1',
            listName: 'Feira',
            totalEstimated: 0,
            totalActual: 0,
            itemCount: 1,
            itemsSummary: [{ quantity: 1 }],
            completedAt: T,
          },
        ],
      },
    ],
    ['template sem itens', { userTemplates: [{ id: 't', name: 'x', createdAt: T }] }],
    ['schemaVersion inválido', { schemaVersion: 'seis' }],
  ]

  it.each(invalid)('rejeita %s sem alterar o store', async (_name, overrides) => {
    useAppStore.setState({ lists: [{ ...LIST, id: 'atual' }], userTemplates: [template('t1')] })
    const before = useAppStore.getState()

    await upload(backup(overrides))

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(expect.stringContaining('Arquivo inválido'), 'destructive')
    )
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(useAppStore.getState()).toBe(before)
  })

  it('aceita dados legítimos antigos: unidade em texto livre, null e referências órfãs', async () => {
    await importBackup(
      backup({
        items: [{ ...ITEM, unit: 'pacotes', categoryId: 'apagada', estimatedPrice: null }],
        priceHistory: [{ ...RECORD, storeId: 'loja-apagada' }],
      })
    )
    const [item] = useAppStore.getState().items
    expect(item).toMatchObject({ unit: 'pacotes', categoryId: 'apagada' })
    expect(item.estimatedPrice).toBeUndefined()
  })
})

describe('backup — ida e volta', () => {
  it('restaura exatamente o que o app exportou', async () => {
    const app = () => useAppStore.getState()
    const itemByName = (name: string) => app().items.find((i) => i.name === name)!

    app().addStore({ name: 'Mercadinho' })
    app().addStore({ name: 'Loja fechada' })
    const [shop, closedShop] = app().stores.slice(-2)
    app().addCategory({ name: 'Pet' })
    const pet = app().categories.at(-1)!

    const listId = app().addList({ name: 'Mês', description: 'Compra grande', budget: 350.5 })
    app().addItem({
      listId,
      name: 'Ração',
      quantity: 1.5,
      unit: 'KG',
      estimatedPrice: 19.99,
      categoryId: pet.id,
      storeId: shop.id,
      priority: 'HIGH',
      notes: 'sem corante',
    })
    app().addItem({ listId, name: 'Pão' })
    app().addItem({ listId, name: 'Sabão', estimatedPrice: 5, storeId: closedShop.id })
    app().updateItem(itemByName('Ração').id, { isPurchased: true, actualPrice: 21.37 })
    app().saveListAsTemplate(listId, 'Mensal')
    app().completeList(listId)
    app().duplicateList(listId)
    app().deleteStore(closedShop.id) // leaves its id in priceHistory and history

    const {
      lists,
      items,
      categories,
      history,
      stores,
      priceHistory,
      productPrices,
      userTemplates,
    } = app()
    const expected = {
      lists,
      items,
      categories,
      history,
      stores,
      priceHistory,
      productPrices,
      userTemplates,
    }
    expect(history).toHaveLength(1)
    expect(priceHistory.some((r) => r.storeId === closedShop.id)).toBe(true)

    const file = await exportBackup()
    resetAppStore()
    await importBackup(file)

    expect(useAppStore.getState()).toMatchObject(JSON.parse(JSON.stringify(expected)))
    expect(useAppStore.getState().userTemplates).toHaveLength(1)
  })
})
