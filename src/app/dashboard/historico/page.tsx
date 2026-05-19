'use client'
import { useState, useMemo } from 'react'
import { formatCurrency, normalizeText, cn } from '@/lib/utils'
import { Card, CardContent } from '@/components/ui/card'
import {
  History,
  TrendingUp,
  TrendingDown,
  ChevronDown,
  CheckCircle2,
  XCircle,
  Search,
  Trash2,
  Calendar,
} from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '@/store/use-app-store'
import { useMounted } from '@/hooks/use-mounted'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { toast } from '@/hooks/use-toast'
import { unitAbbr, normalizeUnit } from '@/lib/units'
import { periodOptions, getPeriodCutoff } from '@/hooks/use-statistics'
import type { Period } from '@/hooks/use-statistics'
import type { ItemSummary } from '@/types'

function ItemRow({ item }: { item: ItemSummary }) {
  const unit = normalizeUnit(item.unit)
  return (
    <div className="flex items-center justify-between py-1.5 gap-3">
      <div className="flex-1 min-w-0">
        <span className={cn('text-sm', !item.isPurchased && 'text-[var(--muted-foreground)]')}>
          {item.name}
        </span>
        <span className="text-xs text-[var(--muted-foreground)] ml-1.5">
          {item.quantity}
          {unit ? ` ${unitAbbr(unit)}` : 'x'}
        </span>
        {item.category && (
          <span className="ml-1.5 text-xs text-[var(--muted-foreground)]">· {item.category}</span>
        )}
      </div>
      <div className="text-right shrink-0 text-xs space-y-0.5">
        {item.actualPrice != null && (
          <p className="font-medium text-green-600">
            {formatCurrency(Math.round(item.actualPrice * item.quantity))}
          </p>
        )}
        {item.estimatedPrice != null && item.actualPrice == null && (
          <p className="text-[var(--muted-foreground)]">
            {formatCurrency(Math.round(item.estimatedPrice * item.quantity))}
          </p>
        )}
        {item.estimatedPrice != null && item.actualPrice != null && (
          <p className="text-[var(--muted-foreground)] line-through">
            {formatCurrency(Math.round(item.estimatedPrice * item.quantity))}
          </p>
        )}
      </div>
    </div>
  )
}

export default function HistoricoPage() {
  const mounted = useMounted()
  const history = useAppStore(useShallow((s) => s.history))
  const deleteHistory = useAppStore((s) => s.deleteHistory)

  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [period, setPeriod] = useState<Period>('all')
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null)

  const filteredHistory = useMemo(() => {
    const cutoff = getPeriodCutoff(period)
    const query = normalizeText(search.trim())
    return history.filter((h) => {
      if (cutoff) {
        try {
          if (new Date(h.completedAt) < cutoff) return false
        } catch {
          return false
        }
      }
      if (query && !normalizeText(h.listName).includes(query)) return false
      return true
    })
  }, [history, period, search])

  const deleteTargetEntry = useMemo(
    () => history.find((h) => h.id === deleteTarget),
    [history, deleteTarget]
  )

  function handleDelete() {
    if (!deleteTarget) return
    deleteHistory(deleteTarget)
    if (expandedId === deleteTarget) setExpandedId(null)
    setDeleteTarget(null)
    toast('Entrada removida do histórico', 'success')
  }

  if (!mounted)
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-52" />
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-4 space-y-3">
                <div className="flex justify-between items-center">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-4 w-20" />
                </div>
                <div className="flex gap-4">
                  <Skeleton className="h-3 w-28" />
                  <Skeleton className="h-3 w-24" />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from({ length: 3 }).map((_, j) => (
                    <Skeleton key={j} className="h-5 w-16 rounded-full" />
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    )

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Histórico de Compras</h1>

      {/* Filters */}
      {history.length > 0 && (
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--muted-foreground)] pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome da lista..."
              className="w-full pl-10 pr-3 py-2 text-sm rounded-md border border-[var(--border)] bg-[var(--background)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Calendar className="h-4 w-4 text-[var(--muted-foreground)]" />
            <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {periodOptions.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {history.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-20 text-center">
            <History className="h-12 w-12 text-[var(--muted-foreground)] mb-4" />
            <p className="text-[var(--muted-foreground)]">Nenhum histórico ainda</p>
            <p className="text-sm text-[var(--muted-foreground)] mt-1">
              Conclua uma lista para registrar no histórico
            </p>
          </CardContent>
        </Card>
      ) : filteredHistory.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <Search className="h-10 w-10 text-[var(--muted-foreground)] mb-3" />
            <p className="text-[var(--muted-foreground)]">Nenhum resultado encontrado</p>
            <p className="text-sm text-[var(--muted-foreground)] mt-1">
              Tente ajustar a busca ou selecionar um período mais amplo
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredHistory.map((h) => {
            const diff = h.totalActual - h.totalEstimated
            const saved = diff < 0
            const isExpanded = expandedId === h.id
            const purchased = h.itemsSummary.filter((i) => i.isPurchased)
            const notPurchased = h.itemsSummary.filter((i) => !i.isPurchased)

            return (
              <Card key={h.id} className="overflow-hidden group">
                <CardContent className="p-4">
                  {/* Header row — always visible */}
                  <div className="flex items-start gap-2">
                    <button
                      className="flex-1 min-w-0 text-left cursor-pointer"
                      onClick={() => setExpandedId(isExpanded ? null : h.id)}
                      aria-expanded={isExpanded}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <h3 className="font-medium truncate">{h.listName}</h3>
                          <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                            {new Date(h.completedAt).toLocaleDateString('pt-BR', {
                              day: '2-digit',
                              month: 'long',
                              year: 'numeric',
                            })}
                            {' · '}
                            {h.itemCount} itens
                          </p>
                        </div>
                        <div className="flex items-start gap-2 shrink-0">
                          <div className="text-right">
                            <p className="font-bold text-lg leading-tight">
                              {formatCurrency(h.totalActual)}
                            </p>
                            {h.totalEstimated > 0 && diff !== 0 && (
                              <div
                                className={cn(
                                  'flex items-center gap-1 text-xs justify-end',
                                  saved ? 'text-green-600' : 'text-red-500'
                                )}
                              >
                                {saved ? (
                                  <TrendingDown className="h-3 w-3" />
                                ) : (
                                  <TrendingUp className="h-3 w-3" />
                                )}
                                {saved ? 'Economizou' : 'Gastou a mais'}{' '}
                                {formatCurrency(Math.abs(diff))}
                              </div>
                            )}
                          </div>
                          <ChevronDown
                            className={cn(
                              'h-4 w-4 text-[var(--muted-foreground)] mt-1 transition-transform duration-200',
                              isExpanded && 'rotate-180'
                            )}
                          />
                        </div>
                      </div>

                      {/* Preview pills — only when collapsed */}
                      {!isExpanded && (
                        <div className="mt-3 flex flex-wrap gap-1">
                          {purchased.slice(0, 6).map((item, idx) => (
                            <span
                              key={idx}
                              className="text-xs bg-[var(--secondary)] px-2 py-0.5 rounded-full"
                            >
                              {item.name}
                            </span>
                          ))}
                          {purchased.length > 6 && (
                            <span className="text-xs text-[var(--muted-foreground)]">
                              +{purchased.length - 6} itens
                            </span>
                          )}
                        </div>
                      )}
                    </button>

                    {/* Delete button */}
                    <button
                      onClick={() => setDeleteTarget(h.id)}
                      className="shrink-0 h-8 w-8 flex items-center justify-center rounded-md text-[var(--muted-foreground)] hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors opacity-100 md:opacity-0 md:group-hover:opacity-100 mt-0.5 cursor-pointer"
                      aria-label={`Remover "${h.listName}" do histórico`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Expanded detail */}
                  {isExpanded && (
                    <div className="mt-4 space-y-4">
                      {purchased.length > 0 && (
                        <div>
                          <div className="flex items-center gap-1.5 mb-2">
                            <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />
                            <span className="text-xs font-semibold text-green-600">
                              Comprados ({purchased.length})
                            </span>
                          </div>
                          <div className="divide-y divide-[var(--border)]">
                            {purchased.map((item, idx) => (
                              <ItemRow key={idx} item={item} />
                            ))}
                          </div>
                        </div>
                      )}

                      {notPurchased.length > 0 && (
                        <div>
                          <div className="flex items-center gap-1.5 mb-2">
                            <XCircle className="h-3.5 w-3.5 text-[var(--muted-foreground)]" />
                            <span className="text-xs font-semibold text-[var(--muted-foreground)]">
                              Não comprados ({notPurchased.length})
                            </span>
                          </div>
                          <div className="divide-y divide-[var(--border)]">
                            {notPurchased.map((item, idx) => (
                              <ItemRow key={idx} item={item} />
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Totals footer */}
                      <div className="pt-3 border-t border-[var(--border)] grid grid-cols-2 gap-2 text-sm">
                        <div>
                          <p className="text-xs text-[var(--muted-foreground)]">Estimado</p>
                          <p className="font-semibold">{formatCurrency(h.totalEstimated)}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-[var(--muted-foreground)]">Real</p>
                          <p className="font-semibold text-green-600">
                            {formatCurrency(h.totalActual)}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Remover do histórico?"
        description={
          deleteTargetEntry
            ? `A entrada "${deleteTargetEntry.listName}" será removida permanentemente do histórico. As estatísticas serão atualizadas.`
            : undefined
        }
        confirmLabel="Remover"
        variant="destructive"
        onConfirm={handleDelete}
      />
    </div>
  )
}
