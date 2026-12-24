'use client'
import { useState } from 'react'
import { ShoppingCart } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { CurrencyInput } from '@/components/ui/currency-input'
import { formatCurrency } from '@/lib/utils'
import type { Item } from '@/types'

interface MarkPurchasedDialogProps {
  item: Item | null
  onConfirm: (itemId: string, actualPriceCents: number | undefined, notes?: string) => void
  onCancel: () => void
}

export function MarkPurchasedDialog({ item, ...props }: MarkPurchasedDialogProps) {
  if (!item) return null
  // The key remounts the dialog for each item, so price and notes start from its data
  return <MarkPurchasedContent key={item.id} item={item} {...props} />
}

function MarkPurchasedContent({
  item,
  onConfirm,
  onCancel,
}: MarkPurchasedDialogProps & { item: Item }) {
  const [price, setPrice] = useState<number | undefined>(item.estimatedPrice)
  const [notes, setNotes] = useState<string>(item.notes ?? '')

  function handleConfirm() {
    onConfirm(item.id, price, notes.trim() || undefined)
  }

  function handleSkip() {
    onConfirm(item.id, undefined, notes.trim() || undefined)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <ShoppingCart className="h-5 w-5 text-[var(--primary)] shrink-0" />
            <DialogTitle>Marcar como comprado</DialogTitle>
          </div>
          <DialogDescription className="pt-1">
            <span className="font-medium text-[var(--foreground)]">{item.name}</span>
            {' '}não tem preço real registrado. Informe o valor pago ou prossiga sem preço.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="actual-price">Preço pago (R$)</Label>
            <CurrencyInput
              id="actual-price"
              autoFocus
              value={price}
              onChange={setPrice}
              onKeyDown={(e) => e.key === 'Enter' && handleConfirm()}
            />
            {item.estimatedPrice && price !== item.estimatedPrice && (
              <p className="text-xs text-[var(--muted-foreground)]">
                Estimado: {formatCurrency(item.estimatedPrice)}
              </p>
            )}
          </div>
          <div className="space-y-1">
            <Label htmlFor="purchase-notes">Observação (opcional)</Label>
            <Input
              id="purchase-notes"
              placeholder="Ex: comprei o menor"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Button onClick={handleConfirm} disabled={!price}>
            Confirmar com preço
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={handleSkip}>
              Marcar sem preço
            </Button>
            <Button variant="ghost" className="flex-1" onClick={onCancel}>
              Cancelar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
