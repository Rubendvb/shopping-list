import {
  applyBigNumberReading,
  findBigNumber,
  hasConfidentPrice,
  type OcrReading,
  type OcrWord,
} from './price-tag'

/**
 * OCR de etiqueta de preço no próprio aparelho (tesseract.js).
 *
 * O tesseract.js é importado sob demanda: nada entra no bundle das páginas.
 * Na 1ª leitura o worker, o core WASM e o idioma português são baixados do
 * jsDelivr; depois o idioma fica no IndexedDB e o resto no cache HTTP.
 *
 * Por passada: lê a imagem inteira e relê isolado o número mais destacado
 * (dígitos gigantes ao lado de "R$" e centavos pequenos confundem o OCR).
 * Sem preço confiável, repete com a imagem menor.
 */

export interface OcrProgress {
  /** `loading`: baixando/iniciando o leitor · `reading`: lendo a etiqueta · `checking`: relendo o preço */
  stage: 'loading' | 'reading' | 'checking'
  /** 0–1 */
  progress: number
}

interface RecognizeOptions {
  signal?: AbortSignal
  onProgress?: (progress: OcrProgress) => void
}

/** Lado maior (px) da imagem em cada passada. Fotos de 12 MP deixam a leitura lenta no celular. */
const PASS_SIDES = [1400, 700]

const abortError = () => new DOMException('Leitura cancelada', 'AbortError')

function drawScaled(source: ImageBitmap, maxSide: number): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(source.width, source.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(source.width * scale))
  canvas.height = Math.max(1, Math.round(source.height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D indisponível')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}

/** Retorna as palavras de cada passada de OCR (a 1ª é a de maior resolução). */
export async function recognizePriceTag(
  image: Blob,
  { signal, onProgress }: RecognizeOptions = {}
): Promise<OcrWord[][]> {
  if (signal?.aborted) throw abortError()

  // Rejeita assim que a leitura é cancelada (o tesseract não cancela jobs em andamento)
  let onAbort = () => {}
  const aborted = new Promise<never>((_, reject) => {
    onAbort = () => reject(abortError())
    signal?.addEventListener('abort', onAbort, { once: true })
  })
  aborted.catch(() => {})
  const race = <T>(promise: Promise<T>) => Promise.race([promise, aborted])

  let stage: OcrProgress['stage'] = 'loading'
  let bitmap: ImageBitmap | undefined

  try {
    // `from-image` respeita a orientação EXIF da foto do celular
    bitmap = await race(createImageBitmap(image, { imageOrientation: 'from-image' }))
    const { createWorker, OEM, PSM } = await race(import('tesseract.js'))

    const creating = createWorker('por', OEM.LSTM_ONLY, {
      logger: (m) => {
        if (stage === 'loading' || m.status === 'recognizing text') {
          onProgress?.({ stage, progress: m.progress })
        }
      },
      // Erros já chegam pelas promises; sem isso o tesseract também lança no console
      errorHandler: () => {},
    })
    const worker = await race(creating).catch((err) => {
      creating.then((w) => w.terminate()).catch(() => {})
      throw err
    })

    const readPass = async (canvas: HTMLCanvasElement): Promise<OcrWord[]> => {
      // Texto esparso: a etiqueta tem blocos soltos de tamanhos bem diferentes
      await race(worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT }))
      const { data } = await race(worker.recognize(canvas, {}, { blocks: true }))
      const lines = (data.blocks ?? []).flatMap((block) =>
        block.paragraphs.flatMap((paragraph) => paragraph.lines)
      )
      const words: OcrWord[] = lines.flatMap((line, lineIndex) =>
        line.words.map((word) => ({
          text: word.text,
          confidence: word.confidence,
          bbox: word.bbox,
          line: lineIndex,
        }))
      )

      const big = findBigNumber(words, canvas.width, canvas.height)
      if (!big) return words
      stage = 'checking'
      // Palavra única e linha única acertam casos diferentes: fica a melhor leitura
      const readings: OcrReading[] = []
      for (const psm of [PSM.SINGLE_WORD, PSM.SINGLE_LINE]) {
        await race(worker.setParameters({ tessedit_pageseg_mode: psm }))
        const { data: crop } = await race(worker.recognize(canvas, { rectangle: big.rect }))
        readings.push({ text: crop.text, confidence: crop.confidence })
      }
      return applyBigNumberReading(words, big, readings)
    }

    try {
      // Sauvola (limiar adaptativo): com o limiar global, etiqueta colorida sobre
      // prateleira escura pode sumir inteira.
      // Não fixar `user_defined_dpi`: calaria o "Estimating resolution as N" que o
      // Tesseract imprime no console, mas piorou a leitura nos testes.
      await race(worker.setParameters({ thresholding_method: '2' }))

      const passes: OcrWord[][] = []
      for (const [i, side] of PASS_SIDES.entries()) {
        stage = i === 0 ? 'reading' : 'checking'
        const words = await readPass(drawScaled(bitmap, side))
        passes.push(words)
        if (hasConfidentPrice(words)) break
      }
      return passes
    } finally {
      worker.terminate().catch(() => {})
    }
  } finally {
    bitmap?.close()
    signal?.removeEventListener('abort', onAbort)
  }
}
