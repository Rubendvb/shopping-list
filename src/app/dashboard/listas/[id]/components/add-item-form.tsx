'use client'
import { useState, useMemo, useRef } from 'react'
import { Plus, AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CurrencyInput } from '@/components/ui/currency-input'
import { ItemNameInput } from '@/components/ui/item-name-input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { UNITS } from '@/lib/units'
import { useAppStore } from '@/store/use-app-store'
import { useShallow } from 'zustand/react/shallow'
import { useItemSuggestions } from '@/hooks/use-item-suggestions'
import { toast } from '@/hooks/use-toast'
import { getPriceAlert } from '@/lib/price-alert'
import { formatCurrency } from '@/lib/utils'
import { parsePriceTag } from '@/lib/price-tag'
import type { OcrWord, PriceTagResult } from '@/lib/price-tag'
import { PriceAlertBanner } from './price-alert-banner'
import { SuggestionHint } from './suggestion-hint'
import { PriceTagScanner } from './price-tag-scanner'
import type { SuggestionData } from './suggestion-hint'
import type { Category, Store, Priority, Unit } from '@/types'
import type { ItemSuggestion } from '@/hooks/use-item-suggestions'

interface AddItemFormProps {
  listId: string
  categories: Category[]
  stores: Store[]
}

export function AddItemForm({ listId, categories, stores }: AddItemFormProps) {
  const addItem = useAppStore((s) => s.addItem)
  const productPrices = useAppStore(useShallow((s) => s.productPrices))

  const [showAdd, setShowAdd] = useState(false)
  const [name, setName] = useState('')
  const [qty, setQty] = useState('1')
  const [unit, setUnit] = useState<Unit | ''>('')
  const [price, setPrice] = useState<number | undefined>(undefined)
  const [category, setCategory] = useState('')
  const [storeId, setStoreId] = useState('')
  const [priority, setPriority] = useState<Priority>('MEDIUM')

  const suggestion = useMemo((): SuggestionData | null => {
    const productKey = name.toLowerCase().trim()
    if (productKey.length < 2) return null
    const entries = productPrices.filter((p) => p.productKey === productKey)
    if (!entries.length) return null

    const minPrice = Math.min(...entries.map((p) => p.price))
    const avgPrice = Math.round(entries.reduce((s, p) => s + p.price, 0) / entries.length)
    const bestEntries = entries.filter((p) => p.price === minPrice)
    const bestStoreNames = bestEntries
      .map((p) => stores.find((s) => s.id === p.storeId)?.name)
      .filter(Boolean) as string[]

    return { minPrice, avgPrice, bestStoreNames, bestStoreId: bestEntries[0]?.storeId ?? '' }
  }, [name, productPrices, stores])

  const priceAlert = useMemo(
    () => (price ? getPriceAlert(name, price, storeId || undefined, productPrices, stores) : null),
    [name, price, storeId, productPrices, stores]
  )

  // U2: warn when typed price exceeds known best price by more than 20%
  const priceAboveSuggestion = useMemo(
    () => !!(price && suggestion && price > suggestion.minPrice * 1.2),
    [price, suggestion]
  )

  const autocompleteSuggestions = useItemSuggestions(name)

  // Leitura de etiqueta: o que a última leitura preencheu (para não sobrescrever o que foi digitado)
  const lastScanRef = useRef<PriceTagResult>({})
  const knownProductNames = useMemo(
    () => [...new Set(productPrices.map((p) => p.productName))],
    [productPrices]
  )

  function handleScan(passes: OcrWord[][]) {
    const result = parsePriceTag(passes, {
      knownNames: knownProductNames,
      ignoreTerms: stores.map((s) => s.name),
    })
    if (!result.name && !result.priceCents) {
      toast('Não consegui ler a etiqueta. Aproxime a câmera e tente com mais luz.', 'destructive')
      return
    }

    // Só substitui campo vazio ou preenchido por uma leitura anterior
    const last = lastScanRef.current
    const next = { ...last }
    if (result.name && (!name.trim() || name === last.name)) {
      setName(result.name)
      next.name = result.name
    }
    if (result.priceCents && (!price || price === last.priceCents)) {
      setPrice(result.priceCents)
      next.priceCents = result.priceCents
    }
    lastScanRef.current = next

    if (result.name && result.priceCents) toast('Etiqueta lida. Confira nome e preço.', 'success')
    else if (result.priceCents) toast('Li o preço, mas não o nome.')
    else toast('Li o nome, mas não o preço.')
  }

  function handleSelectSuggestion(s: ItemSuggestion) {
    setName(s.displayName)
    if (s.categoryId && !category) setCategory(s.categoryId)
    if (s.unit && !unit) setUnit(s.unit)
    if (s.storeId && !storeId) setStoreId(s.storeId)
    if (s.price !== undefined && price === undefined) setPrice(s.price)
  }

  function applySuggestion() {
    if (!suggestion) return
    setPrice(suggestion.minPrice)
    setStoreId(suggestion.bestStoreId)
  }

  function reset() {
    setName('')
    setQty('1')
    setUnit('')
    setPrice(undefined)
    setCategory('')
    setStoreId('')
    setPriority('MEDIUM')
    setShowAdd(false)
    lastScanRef.current = {}
  }

  function handleAdd() {
    if (!name.trim()) return
    const ok = addItem({
      listId,
      name: name.trim(),
      quantity: parseFloat(qty) || 1,
      unit: unit || undefined,
      estimatedPrice: price !== undefined ? price / 100 : undefined,
      categoryId: category || undefined,
      storeId: storeId || undefined,
      priority,
    })
    if (!ok) {
      toast('Item já existe na lista', 'destructive')
      return
    }
    reset()
    toast('Item adicionado', 'success')
  }

  return (
    <>
      {/* Mobile FAB */}
      <Button
        className="fixed right-6 shadow-lg rounded-full h-14 w-14 p-0 md:hidden"
        style={{ bottom: 'calc(1.5rem + env(safe-area-inset-bottom, 0px))' }}
        onClick={() => setShowAdd(true)}
        aria-label="Adicionar item"
      >
        <Plus className="h-6 w-6" />
      </Button>

      {/* Desktop inline card */}
      <Card className="hidden md:block">
        <CardContent className="p-4">
          <h3 className="font-semibold mb-3">Adicionar item</h3>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="col-span-2 md:col-span-1 space-y-1">
              <Label className="text-xs">Nome *</Label>
              <ItemNameInput
                placeholder="Ex: Arroz"
                value={name}
                onChange={setName}
                onSelect={handleSelectSuggestion}
                suggestions={autocompleteSuggestions}
                onEnter={handleAdd}
                maxLength={100}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Qtd</Label>
              <Input
                type="number"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                min="0.01"
                step="0.01"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Unidade</Label>
              <Select value={unit} onValueChange={(v) => setUnit(v as Unit)}>
                <SelectTrigger>
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  {UNITS.map((u) => (
                    <SelectItem key={u.value} value={u.value}>
                      {u.abbr} — {u.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Preço (R$)</Label>
              <CurrencyInput value={price} onChange={setPrice} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Loja</Label>
              <Select value={storeId} onValueChange={setStoreId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecionar" />
                </SelectTrigger>
                <SelectContent>
                  {stores.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.icon} {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Categoria</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecionar" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.icon} {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Prioridade</Label>
              <Select value={priority} onValueChange={(v) => setPriority(v as Priority)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="HIGH">🔴 Alta</SelectItem>
                  <SelectItem value="MEDIUM">🟡 Média</SelectItem>
                  <SelectItem value="LOW">🟢 Baixa</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button className="w-full" onClick={handleAdd} disabled={!name.trim()}>
                <Plus className="h-4 w-4" />
                Adicionar
              </Button>
            </div>
          </div>
          {suggestion && !price && (
            <div className="mt-3">
              <SuggestionHint data={suggestion} onApply={applySuggestion} />
            </div>
          )}
          {priceAboveSuggestion && suggestion && (
            <p className="mt-2 text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Preço acima do histórico. Melhor encontrado: {formatCurrency(suggestion.minPrice)}
            </p>
          )}
          {priceAlert && (
            <div className="mt-3">
              <PriceAlertBanner alert={priceAlert} />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Mobile dialog */}
      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)]">
          {/* Header fixo: botão de envio sempre visível (abaixo do X), mesmo com teclado aberto */}
          <DialogHeader className="flex-row items-center justify-between space-y-0 pt-6 text-left">
            <DialogTitle>Adicionar item</DialogTitle>
            <Button className="h-10 shrink-0" onClick={handleAdd} disabled={!name.trim()}>
              <Plus className="h-4 w-4" />
              Adicionar
            </Button>
          </DialogHeader>
          <div className="space-y-3 overflow-y-auto -mx-1 px-1 pb-1">
            <div className="space-y-1">
              <Label>Nome *</Label>
              <PriceTagScanner onScan={handleScan}>
                <ItemNameInput
                  autoFocus
                  placeholder="Ex: Arroz"
                  value={name}
                  onChange={setName}
                  onSelect={handleSelectSuggestion}
                  suggestions={autocompleteSuggestions}
                  maxLength={100}
                  className="h-10"
                />
              </PriceTagScanner>
            </div>
            {suggestion && !price && <SuggestionHint data={suggestion} onApply={applySuggestion} />}
            {priceAboveSuggestion && suggestion && (
              <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                Preço acima do histórico. Melhor: {formatCurrency(suggestion.minPrice)}
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Quantidade</Label>
                <Input
                  type="number"
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  min="0.01"
                  step="0.01"
                />
              </div>
              <div className="space-y-1">
                <Label>Unidade</Label>
                <Select value={unit} onValueChange={(v) => setUnit(v as Unit)}>
                  <SelectTrigger>
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    {UNITS.map((u) => (
                      <SelectItem key={u.value} value={u.value}>
                        {u.abbr} — {u.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Preço estimado (R$)</Label>
              <CurrencyInput value={price} onChange={setPrice} />
            </div>
            <PriceAlertBanner alert={priceAlert} />
            <div className="space-y-1">
              <Label>Loja</Label>
              <Select value={storeId} onValueChange={setStoreId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecionar" />
                </SelectTrigger>
                <SelectContent>
                  {stores.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.icon} {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Categoria</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecionar" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.icon} {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Prioridade</Label>
              <Select value={priority} onValueChange={(v) => setPriority(v as Priority)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="HIGH">🔴 Alta</SelectItem>
                  <SelectItem value="MEDIUM">🟡 Média</SelectItem>
                  <SelectItem value="LOW">🟢 Baixa</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
