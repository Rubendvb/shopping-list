'use client'
import { useEffect, useRef, useState } from 'react'
import { Camera, LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toast } from '@/hooks/use-toast'
import type { OcrWord } from '@/lib/price-tag'
import type { OcrProgress } from '@/lib/price-tag-ocr'

interface PriceTagScannerProps {
  /** Recebe as palavras lidas da foto da etiqueta (uma lista por passada de OCR). */
  onScan: (passes: OcrWord[][]) => void
  /** Campo ao lado do qual fica o botão da câmera (o nome do item). */
  children: React.ReactNode
}

/**
 * Botão de câmera ao lado do campo: abre a câmera traseira do celular
 * (`capture="environment"`, sem pedir permissão nem exigir HTTPS) e lê a foto
 * da etiqueta com OCR no próprio aparelho.
 */
export function PriceTagScanner({ onScan, children }: PriceTagScannerProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const onScanRef = useRef(onScan)
  const [progress, setProgress] = useState<OcrProgress | null>(null)
  const scanning = progress !== null

  // A leitura termina segundos depois: usar sempre o callback mais recente
  useEffect(() => {
    onScanRef.current = onScan
  })

  // Fechar o dialog cancela a leitura em andamento
  useEffect(() => () => abortRef.current?.abort(), [])

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // permite fotografar de novo
    if (!file) return

    const controller = new AbortController()
    abortRef.current = controller
    setProgress({ stage: 'loading', progress: 0 })
    try {
      const { recognizePriceTag } = await import('@/lib/price-tag-ocr')
      const passes = await recognizePriceTag(file, {
        signal: controller.signal,
        // Ignora avisos que cheguem depois do fim/cancelamento
        onProgress: (p) => abortRef.current === controller && setProgress(p),
      })
      onScanRef.current(passes)
    } catch (err) {
      if (controller.signal.aborted) return
      console.error('[price-tag] OCR falhou', err)
      toast(
        navigator.onLine
          ? 'Não foi possível ler a etiqueta'
          : 'Sem internet: a 1ª leitura precisa baixar o leitor de texto',
        'destructive'
      )
    } finally {
      if (abortRef.current === controller) abortRef.current = null
      setProgress(null)
    }
  }

  const statusText: Record<OcrProgress['stage'], string> = {
    loading: 'Carregando leitor de texto…',
    reading: `Lendo etiqueta… ${Math.round((progress?.progress ?? 0) * 100)}%`,
    checking: 'Conferindo o preço…',
  }

  return (
    <div>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">{children}</div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-10 w-10 shrink-0"
          onClick={() => inputRef.current?.click()}
          disabled={scanning}
          aria-label="Ler etiqueta de preço com a câmera"
          title="Ler etiqueta de preço com a câmera"
        >
          {scanning ? (
            <LoaderCircle className="h-5 w-5 animate-spin" />
          ) : (
            <Camera className="h-5 w-5" />
          )}
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          tabIndex={-1}
          aria-hidden
          onChange={handleFile}
        />
      </div>
      {progress && (
        <p className="mt-1 text-xs text-[var(--muted-foreground)]" aria-hidden>
          {statusText[progress.stage]}
        </p>
      )}
      {/* Anuncia só a etapa (sem a porcentagem, que mudaria a cada instante) */}
      <span className="sr-only" role="status" aria-live="polite">
        {progress ? statusText[progress.stage].replace(/….*$/, '') : ''}
      </span>
    </div>
  )
}
