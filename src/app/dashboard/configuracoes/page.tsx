'use client'
import { useRef, useState, useMemo } from 'react'
import { Download, Upload, AlertTriangle, HardDrive, History, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { useAppStore, STORE_VERSION } from '@/store/use-app-store'
import { MAX_PRICE_HISTORY } from '@/store/helpers'
import { useMounted } from '@/hooks/use-mounted'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

interface BackupFile {
  lists: unknown[]
  items: unknown[]
  categories: unknown[]
  history: unknown[]
  stores?: unknown[]
  priceHistory?: unknown[]
  productPrices?: unknown[]
  schemaVersion?: number
}

function isValidBackup(data: unknown): data is BackupFile {
  if (!data || typeof data !== 'object') return false
  const d = data as Record<string, unknown>
  return (
    Array.isArray(d.lists) &&
    Array.isArray(d.items) &&
    Array.isArray(d.categories) &&
    Array.isArray(d.history)
  )
}

const CLEAN_DAY_OPTIONS = [
  { value: 30, label: '30 dias' },
  { value: 60, label: '60 dias' },
  { value: 90, label: '90 dias' },
  { value: 180, label: '180 dias' },
]

export default function ConfiguracoesPage() {
  const mounted = useMounted()
  const lists = useAppStore((s) => s.lists)
  const items = useAppStore((s) => s.items)
  const categories = useAppStore((s) => s.categories)
  const history = useAppStore((s) => s.history)
  const stores = useAppStore((s) => s.stores)
  const priceHistory = useAppStore((s) => s.priceHistory)
  const productPrices = useAppStore((s) => s.productPrices)
  const importData = useAppStore((s) => s.importData)
  const cleanPriceHistory = useAppStore((s) => s.cleanPriceHistory)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const [pendingImport, setPendingImport] = useState<BackupFile | null>(null)
  const [confirmImportOpen, setConfirmImportOpen] = useState(false)

  const [cleanHistoryOpen, setCleanHistoryOpen] = useState(false)
  const [cleanDays, setCleanDays] = useState(90)

  const toRemoveCount = useMemo(() => {
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - cleanDays)
    const cutoffISO = cutoff.toISOString()
    return priceHistory.filter((r) => r.recordedAt < cutoffISO).length
  }, [priceHistory, cleanDays])

  if (!mounted) return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-36" />
      <div className="grid gap-6 md:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-6 space-y-4">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-9 w-36 rounded-md" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )

  function handleExport() {
    const data = {
      version: 2,
      schemaVersion: STORE_VERSION,
      exportedAt: new Date().toISOString(),
      lists,
      items,
      categories,
      history,
      stores,
      priceHistory,
      productPrices,
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `listafacil-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    toast('Backup exportado com sucesso', 'success')
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = (ev) => {
      if (fileInputRef.current) fileInputRef.current.value = ''
      try {
        const parsed: unknown = JSON.parse(ev.target?.result as string)
        if (!isValidBackup(parsed)) {
          toast('Arquivo inválido: estrutura não reconhecida', 'destructive')
          return
        }
        if (parsed.schemaVersion && parsed.schemaVersion > STORE_VERSION) {
          toast(
            `Backup criado com uma versão mais nova (schema v${parsed.schemaVersion}). Alguns dados podem não ser importados corretamente.`,
            'destructive'
          )
        }
        setPendingImport(parsed)
        setConfirmImportOpen(true)
      } catch {
        toast('Erro ao ler o arquivo — verifique se é um JSON válido', 'destructive')
      }
    }
    reader.readAsText(file)
  }

  function executeImport() {
    if (!pendingImport) return
    importData({
      lists: pendingImport.lists as never,
      items: pendingImport.items as never,
      categories: pendingImport.categories as never,
      history: pendingImport.history as never,
      stores: pendingImport.stores as never,
      priceHistory: pendingImport.priceHistory as never,
      productPrices: pendingImport.productPrices as never,
    })
    setPendingImport(null)
    toast('Dados importados com sucesso', 'success')
  }

  function executeCleanHistory() {
    const removed = cleanPriceHistory(cleanDays)
    setCleanHistoryOpen(false)
    if (removed > 0) {
      toast(
        `${removed} ${removed === 1 ? 'registro removido' : 'registros removidos'} do histórico de preços`,
        'success'
      )
    } else {
      toast('Nenhum registro antigo encontrado', 'default')
    }
  }

  const storageRaw = localStorage.getItem('listafacil-storage') ?? ''
  const storageSizeBytes = new Blob([storageRaw]).size
  const storageSizeKB = storageSizeBytes / 1024
  const storageDisplay = storageSizeKB >= 1024
    ? `${(storageSizeKB / 1024).toFixed(1)} MB`
    : `${Math.round(storageSizeKB)} KB`
  const storageHighAlert = storageSizeBytes > 4 * 1024 * 1024
  const storageWarning = storageSizeBytes > 2 * 1024 * 1024

  const stats = [
    { label: 'Listas', value: lists.length },
    { label: 'Itens', value: items.length },
    { label: 'Categorias', value: categories.length },
    { label: 'Histórico', value: history.length },
    { label: 'Lojas', value: stores.length },
    { label: 'Preços', value: productPrices.length },
  ]

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Configurações</h1>

      {/* Backup & restore */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center justify-between">
            <span>Backup e Restauração</span>
            <span className="text-xs font-normal text-[var(--muted-foreground)]">
              Schema v{STORE_VERSION}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Current data summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {stats.map(({ label, value }) => (
              <div key={label} className="rounded-lg bg-[var(--secondary)] p-3 text-center">
                <p className="text-xl font-bold">{value}</p>
                <p className="text-xs text-[var(--muted-foreground)] mt-0.5">{label}</p>
              </div>
            ))}
          </div>

          {/* Storage usage */}
          <div className="rounded-lg border border-[var(--border)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-[var(--muted-foreground)]" />
                <span className="text-sm font-medium">Armazenamento usado</span>
              </div>
              <span className={cn(
                'text-sm font-semibold',
                storageHighAlert ? 'text-red-500' : storageWarning ? 'text-orange-500' : ''
              )}>
                {storageDisplay}
              </span>
            </div>
            <div className="w-full bg-[var(--secondary)] rounded-full h-2 overflow-hidden">
              <div
                className={cn(
                  'h-2 rounded-full transition-all',
                  storageHighAlert ? 'bg-red-500' : storageWarning ? 'bg-orange-400' : 'bg-[var(--primary)]'
                )}
                style={{ width: `${Math.min((storageSizeBytes / (5 * 1024 * 1024)) * 100, 100)}%` }}
              />
            </div>
            {storageHighAlert && (
              <div className="flex items-start gap-2 text-xs text-red-600 dark:text-red-400">
                <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                <p>Armazenamento alto. Exporte um backup e limpe o histórico para liberar espaço.</p>
              </div>
            )}
          </div>

          {/* Export */}
          <div className="flex items-start gap-4 rounded-lg border border-[var(--border)] p-4">
            <Download className="mt-0.5 h-5 w-5 shrink-0 text-[var(--primary)]" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium">Exportar dados</p>
              <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                Salva listas, itens, categorias e histórico em um arquivo <code>.json</code>.
              </p>
            </div>
            <Button size="sm" onClick={handleExport} className="shrink-0">
              Exportar
            </Button>
          </div>

          {/* Import */}
          <div className="flex items-start gap-4 rounded-lg border border-[var(--border)] p-4">
            <Upload className="mt-0.5 h-5 w-5 shrink-0 text-[var(--primary)]" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium">Importar dados</p>
              <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                Restaura a partir de um arquivo <code>.json</code> exportado anteriormente.
                Substitui todos os dados atuais.
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="shrink-0"
              onClick={() => fileInputRef.current?.click()}
            >
              Importar
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleImportFile}
            />
          </div>

          {/* Warning */}
          <div className="flex items-start gap-2 text-xs text-[var(--muted-foreground)]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-400" />
            <p>
              A importação substitui permanentemente todos os dados atuais. Exporte um backup antes
              de importar um arquivo externo.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Price history management */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Histórico de Preços</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2 text-[var(--muted-foreground)]">
              <History className="h-4 w-4" />
              <span>
                {priceHistory.length} {priceHistory.length === 1 ? 'registro' : 'registros'}
                {' '}(cap: {MAX_PRICE_HISTORY})
              </span>
            </div>
            <div className="w-32 bg-[var(--secondary)] rounded-full h-1.5 overflow-hidden">
              <div
                className={cn(
                  'h-1.5 rounded-full transition-all',
                  priceHistory.length / MAX_PRICE_HISTORY > 0.8 ? 'bg-orange-400' : 'bg-[var(--primary)]'
                )}
                style={{ width: `${Math.min((priceHistory.length / MAX_PRICE_HISTORY) * 100, 100)}%` }}
              />
            </div>
          </div>

          <div className="flex items-start gap-4 rounded-lg border border-[var(--border)] p-4">
            <Trash2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--muted-foreground)]" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium">Limpar histórico antigo</p>
              <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                Remove registros antigos mantendo apenas os mais recentes.
                Os preços atuais no Comparador não são afetados.
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="shrink-0"
              onClick={() => setCleanHistoryOpen(true)}
              disabled={priceHistory.length === 0}
            >
              Limpar
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Confirm import dialog */}
      <ConfirmDialog
        open={confirmImportOpen}
        onOpenChange={(open) => {
          setConfirmImportOpen(open)
          if (!open) setPendingImport(null)
        }}
        title="Importar dados"
        description={`Isso substituirá ${lists.length} lista(s) e ${items.length} item(ns) atuais. Esta ação não pode ser desfeita.`}
        confirmLabel="Importar"
        cancelLabel="Cancelar"
        variant="destructive"
        onConfirm={executeImport}
      />

      {/* Clean price history dialog */}
      <Dialog open={cleanHistoryOpen} onOpenChange={setCleanHistoryOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Limpar histórico antigo</DialogTitle>
          </DialogHeader>
          <div className="space-y-5 mt-2">
            <div className="space-y-1.5">
              <Label>Manter registros dos últimos</Label>
              <Select
                value={String(cleanDays)}
                onValueChange={(v) => setCleanDays(Number(v))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CLEAN_DAY_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={String(o.value)}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className={cn(
              'rounded-lg p-3 text-sm text-center',
              toRemoveCount > 0
                ? 'bg-orange-50 dark:bg-orange-950 text-orange-700 dark:text-orange-300'
                : 'bg-[var(--secondary)] text-[var(--muted-foreground)]'
            )}>
              {toRemoveCount > 0
                ? `${toRemoveCount} ${toRemoveCount === 1 ? 'registro será removido' : 'registros serão removidos'}`
                : 'Nenhum registro antigo para remover'}
            </div>

            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setCleanHistoryOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                variant="destructive"
                className="flex-1"
                onClick={executeCleanHistory}
                disabled={toRemoveCount === 0}
              >
                Remover {toRemoveCount > 0 ? toRemoveCount : ''}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
