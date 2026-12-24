'use client'
import { useState, useMemo, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { notFound } from 'next/navigation'
import { useShallow } from 'zustand/react/shallow'
import { arrayMove } from '@dnd-kit/sortable'
import type { DragEndEvent } from '@dnd-kit/core'
import {
  ArrowLeft,
  Pencil,
  Copy,
  Share2,
  MoreVertical,
  CheckCircle2,
  Search,
  SlidersHorizontal,
  ShoppingCart,
  X,
  ListChecks,
  Trash2,
  LayoutTemplate,
  Printer,
  Trophy,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { formatCurrency, calcEstimated, calcActual } from '@/lib/utils'
import { useAppStore } from '@/store/use-app-store'
import { useMounted } from '@/hooks/use-mounted'
import { toast } from '@/hooks/use-toast'
import { useListFilters } from '@/hooks/use-list-filters'
import type { SortMode, StatusFilter } from '@/hooks/use-list-filters'
import { useListActions } from '@/hooks/use-list-actions'
import { useShareList } from '@/hooks/use-share-list'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import type { Item } from '@/types'
import { BudgetCard } from './components/budget-card'
import { ItemList } from './components/item-list'
import { EditItemDialog } from './components/edit-item-dialog'
import { EditListDialog } from './components/edit-list-dialog'
import { AddItemForm } from './components/add-item-form'
import { MarkPurchasedDialog } from './components/mark-purchased-dialog'

export function ListDetailClient({ listId }: { listId: string }) {
  const mounted = useMounted()

  const list = useAppStore((s) => s.lists.find((l) => l.id === listId))
  const listItems = useAppStore(useShallow((s) => s.items.filter((i) => i.listId === listId)))
  const categories = useAppStore((s) => s.categories)
  const stores = useAppStore((s) => s.stores)
  const storeReorderItems = useAppStore((s) => s.reorderItems)

  const listProductKeys = useMemo(
    () => new Set(listItems.map((i) => i.name.toLowerCase().trim())),
    [listItems]
  )
  const productPrices = useAppStore(
    useShallow((s) => s.productPrices.filter((p) => listProductKeys.has(p.productKey)))
  )

  // ── filter state (persisted to sessionStorage) ────────────────────────────
  const searchInputRef = useRef<HTMLInputElement>(null)
  const [search, setSearch] = useState(() => {
    if (typeof window === 'undefined') return ''
    try {
      const s = sessionStorage.getItem(`listafacil:list-filters:${listId}`)
      return s ? ((JSON.parse(s) as Record<string, string>).search ?? '') : ''
    } catch {
      return ''
    }
  })
  const [filterCategory, setFilterCategory] = useState(() => {
    if (typeof window === 'undefined') return 'all'
    try {
      const s = sessionStorage.getItem(`listafacil:list-filters:${listId}`)
      return s ? ((JSON.parse(s) as Record<string, string>).filterCategory ?? 'all') : 'all'
    } catch {
      return 'all'
    }
  })
  const [filterStatus, setFilterStatus] = useState<StatusFilter>(() => {
    if (typeof window === 'undefined') return 'all'
    try {
      const s = sessionStorage.getItem(`listafacil:list-filters:${listId}`)
      return s
        ? (((JSON.parse(s) as Record<string, string>).filterStatus ?? 'all') as StatusFilter)
        : 'all'
    } catch {
      return 'all'
    }
  })
  const [sortBy, setSortBy] = useState<SortMode>(() => {
    if (typeof window === 'undefined') return 'priority'
    try {
      return (localStorage.getItem(`listafacil:sort:${listId}`) as SortMode) || 'priority'
    } catch {
      return 'priority'
    }
  })

  useEffect(() => {
    sessionStorage.setItem(
      `listafacil:list-filters:${listId}`,
      JSON.stringify({ search, filterCategory, filterStatus })
    )
  }, [search, filterCategory, filterStatus, listId])

  useEffect(() => {
    localStorage.setItem(`listafacil:sort:${listId}`, sortBy)
  }, [sortBy, listId])

  // ── local UI state ─────────────────────────────────────────────────────────
  const [shoppingMode, setShoppingMode] = useState(
    () =>
      typeof window !== 'undefined' && sessionStorage.getItem(`shopping-mode-${listId}`) === 'true'
  )
  const [selectionMode, setSelectionMode] = useState(false)
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set())
  const [confirmBatchDeleteOpen, setConfirmBatchDeleteOpen] = useState(false)
  const [confirmCompleteOpen, setConfirmCompleteOpen] = useState(false)
  const [editListOpen, setEditListOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<Item | null>(null)
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false)
  const [templateName, setTemplateName] = useState('')

  // ── derived ────────────────────────────────────────────────────────────────
  const { filtered, storeGroups } = useListFilters({
    items: listItems,
    categories,
    stores,
    search,
    filterCategory,
    filterStatus,
    sortBy,
  })

  // ── action hook ───────────────────────────────────────────────────────────
  const actions = useListActions({ listId, listItems })

  // ── share hook ────────────────────────────────────────────────────────────
  const { shareList } = useShareList(list, listItems, { sortBy, categories })

  // ── selection helpers ─────────────────────────────────────────────────────
  function exitSelectionMode() {
    setSelectionMode(false)
    setSelectedItems(new Set())
  }

  function toggleSelection(itemId: string) {
    setSelectedItems((prev) => {
      const next = new Set(prev)
      if (next.has(itemId)) next.delete(itemId)
      else next.add(itemId)
      return next
    })
  }

  function selectAll() {
    const pendingFiltered = filtered.filter((i) => !i.isPurchased)
    const allSelected =
      pendingFiltered.length > 0 && pendingFiltered.every((i) => selectedItems.has(i.id))
    setSelectedItems(allSelected ? new Set() : new Set(pendingFiltered.map((i) => i.id)))
  }

  function toggleShoppingMode() {
    setShoppingMode((v) => {
      const next = !v
      sessionStorage.setItem(`shopping-mode-${listId}`, String(next))
      if (next) {
        setSelectionMode(false)
        setSelectedItems(new Set())
      }
      return next
    })
  }

  // ── MC2: Ctrl+Shift+S toggles shopping mode ───────────────────────────────
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || e.key !== 'S') return
      const tag = (e.target as HTMLElement).tagName.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return
      e.preventDefault()
      if (list?.isCompleted) return
      setShoppingMode((prev) => {
        const next = !prev
        sessionStorage.setItem(`shopping-mode-${listId}`, String(next))
        if (next) {
          setSelectionMode(false)
          setSelectedItems(new Set())
        }
        return next
      })
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [list?.isCompleted, listId])

  // ── drag & drop ───────────────────────────────────────────────────────────
  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return

    const filtersActive = search || filterCategory !== 'all' || filterStatus !== 'all'
    if (filtersActive) {
      toast('Desative os filtros para reordenar os itens', 'destructive')
      return
    }

    const oldIndex = filtered.findIndex((i) => i.id === active.id)
    const newIndex = filtered.findIndex((i) => i.id === over.id)
    if (oldIndex === -1 || newIndex === -1) return

    const newFiltered = arrayMove(filtered, oldIndex, newIndex)

    const allSorted = [...listItems].sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity))
    const filteredIdSet = new Set(filtered.map((i) => i.id))
    const positions = allSorted.reduce<number[]>((acc, item, idx) => {
      if (filteredIdSet.has(item.id)) acc.push(idx)
      return acc
    }, [])

    const newAll = [...allSorted]
    positions.forEach((pos, i) => {
      newAll[pos] = newFiltered[i]
    })

    storeReorderItems(
      listId,
      newAll.map((i) => i.id)
    )
  }

  // ── skeleton / not found ──────────────────────────────────────────────────
  if (!mounted)
    return (
      <div className="space-y-6 pb-6">
        <div className="flex items-start gap-3">
          <Skeleton className="h-9 w-9 shrink-0 rounded-md" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-32" />
          </div>
          <Skeleton className="h-9 w-24 rounded-md" />
        </div>
        <Card>
          <CardContent className="p-4 space-y-3">
            <div className="flex justify-between">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-20" />
            </div>
            <Skeleton className="h-2 w-full rounded-full" />
          </CardContent>
        </Card>
        <div className="flex gap-2">
          <Skeleton className="h-9 flex-1 rounded-md" />
          <Skeleton className="h-9 w-40 rounded-md" />
          <Skeleton className="h-9 w-36 rounded-md" />
        </div>
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-3 flex items-center gap-3">
                <Skeleton className="h-5 w-5 shrink-0 rounded-full" />
                <div className="flex-1 space-y-1">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3 w-20" />
                </div>
                <Skeleton className="h-4 w-16" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    )
  if (!list) notFound()

  const estimated = calcEstimated(listItems)
  const actual = calcActual(listItems)
  const purchased = listItems.filter((i) => i.isPurchased).length
  const progress = listItems.length > 0 ? (purchased / listItems.length) * 100 : 0
  const isDraggable = sortBy === 'manual' && !shoppingMode && !list.isCompleted && !selectionMode

  return (
    <div
      className={`space-y-6 ${(shoppingMode || list.isCompleted) && !selectionMode ? 'pb-6' : 'pb-24 md:pb-6'}`}
    >
      {/* Header */}
      <div className="flex items-start gap-3">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => history.back()}
          className="print:hidden"
          aria-label="Voltar"
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold truncate">{list.name}</h1>
            {list.isCompleted && <Badge variant="success">Concluída</Badge>}
          </div>
          {list.description && (
            <p className="text-[var(--muted-foreground)] text-sm mt-1">{list.description}</p>
          )}
        </div>
        <div className="flex items-center gap-1.5 print:hidden">
          {!list.isCompleted && (
            <Button
              variant={shoppingMode ? 'default' : 'outline'}
              size="sm"
              onClick={toggleShoppingMode}
              aria-label="Modo de compras"
              aria-pressed={shoppingMode}
              title="Modo de compras (Ctrl+Shift+S)"
            >
              <ShoppingCart className="h-4 w-4" />
              <span className="hidden sm:inline">{shoppingMode ? 'Sair' : 'Compras'}</span>
            </Button>
          )}

          {!shoppingMode && (
            <>
              <div className="hidden md:flex items-center gap-1.5">
                {!list.isCompleted && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setEditListOpen(true)}
                    aria-label="Editar lista"
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={actions.handleDuplicateList}
                  aria-label="Duplicar lista"
                >
                  <Copy className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={shareList}
                  aria-label="Compartilhar lista"
                >
                  <Share2 className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={actions.handlePrint}
                  aria-label="Imprimir lista"
                >
                  <Printer className="h-4 w-4" />
                </Button>
                {!list.isCompleted && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setTemplateName(list.name)
                      setSaveTemplateOpen(true)
                    }}
                    aria-label="Salvar como template"
                  >
                    <LayoutTemplate className="h-4 w-4" />
                  </Button>
                )}
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="md:hidden"
                    aria-label="Mais opções"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {!list.isCompleted && (
                    <DropdownMenuItem onClick={() => setEditListOpen(true)}>
                      <Pencil className="h-4 w-4" />
                      Editar lista
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={actions.handleDuplicateList}>
                    <Copy className="h-4 w-4" />
                    Duplicar lista
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={shareList}>
                    <Share2 className="h-4 w-4" />
                    Compartilhar
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={actions.handlePrint}>
                    <Printer className="h-4 w-4" />
                    Imprimir
                  </DropdownMenuItem>
                  {!list.isCompleted && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={() => {
                          setTemplateName(list.name)
                          setSaveTemplateOpen(true)
                        }}
                      >
                        <LayoutTemplate className="h-4 w-4" />
                        Salvar como template
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}

          {!list.isCompleted && !shoppingMode && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmCompleteOpen(true)}
              aria-label="Concluir lista"
              disabled={listItems.length === 0}
              title={listItems.length === 0 ? 'Adicione itens antes de concluir' : undefined}
            >
              <CheckCircle2 className="h-4 w-4" />
              <span className="hidden sm:inline">Concluir</span>
            </Button>
          )}
        </div>
      </div>

      {/* Shopping mode progress bar */}
      {shoppingMode && (
        <div className="space-y-2 print:hidden">
          <div className="flex justify-between text-sm text-[var(--muted-foreground)]">
            <span>
              {purchased}/{listItems.length} itens
            </span>
            <span>{Math.round(progress)}%</span>
          </div>
          <Progress value={progress} />
          {listItems.some((i) => !i.isPurchased) && (
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={actions.markAllAsPurchased}
            >
              <CheckCircle2 className="h-4 w-4" />
              Marcar todos como comprado
            </Button>
          )}
        </div>
      )}

      {/* Budget card */}
      {!shoppingMode && (
        <div className="print:hidden">
          <BudgetCard
            list={list}
            estimated={estimated}
            actual={actual}
            purchased={purchased}
            total={listItems.length}
            progress={progress}
          />
        </div>
      )}

      {/* Print-only summary */}
      <div className="hidden print:flex justify-between text-sm border-b border-[var(--border)] pb-2">
        <span>
          {purchased}/{listItems.length} itens comprados
        </span>
        {actual > 0 && (
          <span className="font-medium">Total pago: {formatCurrency(Math.round(actual))}</span>
        )}
        {actual === 0 && estimated > 0 && (
          <span className="font-medium">Estimado: {formatCurrency(Math.round(estimated))}</span>
        )}
      </div>

      {/* Filters */}
      {!shoppingMode && (
        <div className="flex flex-wrap gap-2 items-center print:hidden">
          <div className="relative flex-1 min-w-40">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--muted-foreground)] pointer-events-none" />
            <Input
              ref={searchInputRef}
              className={search ? 'pl-8 pr-8' : 'pl-8'}
              placeholder="Buscar item..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                onClick={() => {
                  setSearch('')
                  searchInputRef.current?.focus()
                }}
                aria-label="Limpar busca"
                className="absolute right-0 top-0 h-full px-2.5 flex items-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <Select value={filterCategory} onValueChange={setFilterCategory}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Categoria" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas categorias</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.icon} {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filterStatus} onValueChange={(v) => setFilterStatus(v as StatusFilter)}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="pending">Pendentes</SelectItem>
              <SelectItem value="purchased">Comprados</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortMode)}>
            <SelectTrigger className="w-36">
              <SlidersHorizontal className="h-3 w-3 mr-1" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="priority">Prioridade</SelectItem>
              <SelectItem value="name">Nome</SelectItem>
              <SelectItem value="category">Categoria</SelectItem>
              <SelectItem value="store">Por loja</SelectItem>
              <SelectItem value="manual">Manual</SelectItem>
            </SelectContent>
          </Select>
          {!list.isCompleted && (
            <Button
              variant={selectionMode ? 'default' : 'outline'}
              size="sm"
              onClick={() => (selectionMode ? exitSelectionMode() : setSelectionMode(true))}
              aria-label="Modo de seleção"
              aria-pressed={selectionMode}
            >
              <ListChecks className="h-4 w-4" />
              <span className="hidden sm:inline">{selectionMode ? 'Cancelar' : 'Selecionar'}</span>
            </Button>
          )}
        </div>
      )}

      {/* Items list */}
      <ItemList
        listItems={listItems}
        filtered={filtered}
        storeGroups={storeGroups}
        stores={stores}
        categories={categories}
        productPrices={productPrices}
        isDraggable={isDraggable}
        shoppingMode={shoppingMode}
        isCompleted={!!list.isCompleted}
        selectionMode={selectionMode}
        selectedItems={selectedItems}
        onDragEnd={handleDragEnd}
        onToggle={actions.toggleItem}
        onEdit={setEditingItem}
        onDelete={actions.deleteItem}
        onSelect={toggleSelection}
      />

      {/* All-purchased celebration */}
      {!list.isCompleted && purchased === listItems.length && listItems.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-green-500/40 bg-green-50 dark:bg-green-950/40 p-4 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-2 duration-300 motion-reduce:animate-none print:hidden"
        >
          <Trophy
            className="h-6 w-6 text-green-600 dark:text-green-400 shrink-0"
            aria-hidden="true"
          />
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-green-800 dark:text-green-300 text-sm">
              Todos os itens comprados!
            </p>
            <p className="text-xs text-green-700 dark:text-green-400">
              Pronto para finalizar a lista?
            </p>
          </div>
          <Button
            size="sm"
            onClick={() => setConfirmCompleteOpen(true)}
            className="shrink-0 bg-green-600 hover:bg-green-700 dark:bg-green-700 dark:hover:bg-green-600 text-white border-0"
            aria-label="Concluir lista"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span className="hidden sm:inline ml-1.5">Concluir</span>
          </Button>
        </div>
      )}

      {/* Mobile spacer */}
      {!list.isCompleted && !shoppingMode && !selectionMode && (
        <div className="h-24 md:hidden print:hidden" aria-hidden="true" />
      )}

      {/* Add item form */}
      {!list.isCompleted && !shoppingMode && !selectionMode && (
        <div className="print:hidden">
          <AddItemForm listId={listId} categories={categories} stores={stores} />
        </div>
      )}

      {/* Dialogs */}
      <MarkPurchasedDialog
        item={actions.pendingPurchaseItem}
        onConfirm={actions.handleMarkPurchasedConfirm}
        onCancel={() => actions.setPendingPurchaseItem(null)}
      />

      <EditItemDialog
        item={editingItem}
        categories={categories}
        stores={stores}
        onClose={() => setEditingItem(null)}
      />

      <EditListDialog list={list} open={editListOpen} onOpenChange={setEditListOpen} />

      <ConfirmDialog
        open={confirmCompleteOpen}
        onOpenChange={setConfirmCompleteOpen}
        title="Concluir lista"
        description={
          purchased === 0
            ? 'Nenhum item foi marcado como comprado. Deseja concluir mesmo assim?'
            : 'A lista será salva no histórico e não poderá mais ser editada.'
        }
        confirmLabel="Concluir"
        variant={purchased === 0 ? 'destructive' : 'default'}
        onConfirm={actions.executeCompleteList}
      />

      <ConfirmDialog
        open={confirmBatchDeleteOpen}
        onOpenChange={setConfirmBatchDeleteOpen}
        title="Excluir itens selecionados"
        description={`${selectedItems.size} ${selectedItems.size === 1 ? 'item será excluído' : 'itens serão excluídos'} permanentemente. Esta ação não pode ser desfeita.`}
        confirmLabel="Excluir"
        variant="destructive"
        onConfirm={() => actions.deleteSelected(selectedItems, exitSelectionMode)}
      />

      <Dialog open={saveTemplateOpen} onOpenChange={setSaveTemplateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Salvar como template</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="space-y-2">
              <Label>Nome do template</Label>
              <Input
                placeholder="Ex: Mercado semanal"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    actions.handleSaveTemplate(templateName)
                    setSaveTemplateOpen(false)
                    setTemplateName('')
                  }
                }}
                autoFocus
              />
            </div>
            <Button
              className="w-full"
              onClick={() => {
                actions.handleSaveTemplate(templateName)
                setSaveTemplateOpen(false)
                setTemplateName('')
              }}
              disabled={!templateName.trim()}
            >
              Salvar template
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Floating batch action bar */}
      {selectionMode &&
        !shoppingMode &&
        !list.isCompleted &&
        mounted &&
        createPortal(
          <div className="fixed bottom-0 left-0 right-0 md:left-64 z-50 bg-[var(--background)] border-t border-[var(--border)] shadow-lg">
            <div className="px-4 py-3 flex items-center gap-2">
              <span className="text-sm text-[var(--muted-foreground)] flex-1">
                {selectedItems.size} selecionado{selectedItems.size !== 1 ? 's' : ''}
              </span>
              <Button variant="ghost" size="sm" onClick={selectAll}>
                {filtered.filter((i) => !i.isPurchased).length > 0 &&
                filtered.filter((i) => !i.isPurchased).every((i) => selectedItems.has(i.id))
                  ? 'Desmarcar'
                  : 'Todos'}
              </Button>
              <Button
                size="sm"
                onClick={() => actions.markSelectedAsPurchased(selectedItems, exitSelectionMode)}
                disabled={selectedItems.size === 0}
              >
                <CheckCircle2 className="h-4 w-4" />
                <span className="hidden sm:inline">Marcar</span>
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setConfirmBatchDeleteOpen(true)}
                disabled={selectedItems.size === 0}
              >
                <Trash2 className="h-4 w-4" />
                <span className="hidden sm:inline">Excluir</span>
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={exitSelectionMode}
                aria-label="Cancelar seleção"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>,
          document.body
        )}
    </div>
  )
}
