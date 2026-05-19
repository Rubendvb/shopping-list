import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useShareList } from './use-share-list'
import type { List, Item, Category } from '@/types'

vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }))
vi.mock('@/app/dashboard/listas/[id]/components/item-card', () => ({
  priorityOrder: { HIGH: 0, MEDIUM: 1, LOW: 2 },
}))

import { toast } from '@/hooks/use-toast'
const mockToast = vi.mocked(toast)

const LIST: List = {
  id: 'list-1',
  name: 'Mercado',
  isCompleted: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

const ITEMS: Item[] = [
  {
    id: 'i1',
    listId: 'list-1',
    name: 'Arroz',
    quantity: 2,
    priority: 'MEDIUM',
    isPurchased: true,
    actualPrice: 1200,
    estimatedPrice: 1000,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'i2',
    listId: 'list-1',
    name: 'Feijão',
    quantity: 1,
    priority: 'MEDIUM',
    isPurchased: false,
    estimatedPrice: 800,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
]

const CATEGORIES: Category[] = []

describe('useShareList — navigator.share path', () => {
  const mockShare = vi.fn().mockResolvedValue(undefined)

  beforeEach(() => {
    vi.clearAllMocks()
    Object.defineProperty(window, 'navigator', {
      value: { share: mockShare },
      configurable: true,
      writable: true,
    })
  })

  it('calls navigator.share with list name and text', async () => {
    const { result } = renderHook(() =>
      useShareList(LIST, ITEMS, { sortBy: 'manual', categories: CATEGORIES })
    )

    await act(async () => {
      await result.current.shareList()
    })

    expect(mockShare).toHaveBeenCalledOnce()
    const call = mockShare.mock.calls[0][0]
    expect(call.title).toBe('Mercado')
    expect(typeof call.text).toBe('string')
    expect(mockToast).toHaveBeenCalledWith('Lista compartilhada!', 'success')
  })

  it('shows destructive toast when share rejects with non-AbortError', async () => {
    mockShare.mockRejectedValueOnce(new Error('Permission denied'))
    const { result } = renderHook(() =>
      useShareList(LIST, ITEMS, { sortBy: 'manual', categories: CATEGORIES })
    )

    await act(async () => {
      await result.current.shareList()
    })

    expect(mockToast).toHaveBeenCalledWith('Não foi possível compartilhar a lista', 'destructive')
  })

  it('silently ignores AbortError when user cancels share sheet', async () => {
    const abortErr = new Error('Abort')
    abortErr.name = 'AbortError'
    mockShare.mockRejectedValueOnce(abortErr)
    const { result } = renderHook(() =>
      useShareList(LIST, ITEMS, { sortBy: 'manual', categories: CATEGORIES })
    )

    await act(async () => {
      await result.current.shareList()
    })

    expect(mockToast).not.toHaveBeenCalled()
  })
})

describe('useShareList — clipboard fallback', () => {
  const mockWriteText = vi.fn().mockResolvedValue(undefined)

  beforeEach(() => {
    vi.clearAllMocks()
    Object.defineProperty(window, 'navigator', {
      value: { clipboard: { writeText: mockWriteText } },
      configurable: true,
      writable: true,
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('copies text to clipboard when navigator.share is unavailable', async () => {
    const { result } = renderHook(() =>
      useShareList(LIST, ITEMS, { sortBy: 'manual', categories: CATEGORIES })
    )

    await act(async () => {
      await result.current.shareList()
    })

    expect(mockWriteText).toHaveBeenCalledOnce()
    expect(mockToast).toHaveBeenCalledWith('Lista copiada para a área de transferência', 'success')
  })

  it('shows destructive toast when clipboard write fails', async () => {
    mockWriteText.mockRejectedValueOnce(new Error('Clipboard denied'))
    const { result } = renderHook(() =>
      useShareList(LIST, ITEMS, { sortBy: 'manual', categories: CATEGORIES })
    )

    await act(async () => {
      await result.current.shareList()
    })

    expect(mockToast).toHaveBeenCalledWith('Não foi possível compartilhar a lista', 'destructive')
  })
})

describe('useShareList — share text format', () => {
  const mockWriteText = vi.fn().mockResolvedValue(undefined)

  beforeEach(() => {
    vi.clearAllMocks()
    Object.defineProperty(window, 'navigator', {
      value: { clipboard: { writeText: mockWriteText } },
      configurable: true,
      writable: true,
    })
  })

  it('uses ✓ prefix for purchased items and □ for pending', async () => {
    const { result } = renderHook(() =>
      useShareList(LIST, ITEMS, { sortBy: 'manual', categories: CATEGORIES })
    )

    await act(async () => {
      await result.current.shareList()
    })

    const text: string = mockWriteText.mock.calls[0][0]
    expect(text).toContain('✓')
    expect(text).toContain('□')
  })

  it('includes list name in the header line', async () => {
    const { result } = renderHook(() =>
      useShareList(LIST, ITEMS, { sortBy: 'manual', categories: CATEGORIES })
    )

    await act(async () => {
      await result.current.shareList()
    })

    const text: string = mockWriteText.mock.calls[0][0]
    const firstLine = text.split('\n')[0]
    expect(firstLine).toContain('Mercado')
  })

  it('does nothing when list is undefined', async () => {
    const { result } = renderHook(() =>
      useShareList(undefined, ITEMS, { sortBy: 'manual', categories: CATEGORIES })
    )

    await act(async () => {
      await result.current.shareList()
    })

    expect(mockWriteText).not.toHaveBeenCalled()
    expect(mockToast).not.toHaveBeenCalled()
  })
})
