import { parseCurrencyToCents } from '@/lib/utils'

/**
 * Leitura de etiqueta de preço (gôndola) a partir das palavras do OCR.
 *
 * Funções puras — sem DOM nem tesseract — para poderem ser testadas.
 * O OCR em si fica em `price-tag-ocr.ts`.
 */

/** Palavra reconhecida pelo OCR (saída `blocks` do tesseract.js, achatada). */
export interface OcrWord {
  text: string
  /** 0–100 */
  confidence: number
  bbox: { x0: number; y0: number; x1: number; y1: number }
  /** Linha do OCR a que a palavra pertence — acompanha etiqueta fotografada inclinada. */
  line?: number
}

export interface PriceTagResult {
  name?: string
  /** Preço em centavos */
  priceCents?: number
}

export interface ParsePriceTagOptions {
  /** Nomes já conhecidos (comparador): um nome lido parecido é trocado pela grafia conhecida. */
  knownNames?: string[]
  /** Termos que nunca são nome de produto — ex.: nomes de lojas impressos na etiqueta. */
  ignoreTerms?: string[]
}

interface Token {
  text: string
  confidence: number
  line?: number
  x0: number
  x1: number
  y0: number
  y1: number
}

interface PriceCandidate {
  cents: number
  score: number
  top: number
  tokens: Token[]
  /** Menor confiança do OCR entre as palavras do preço */
  confidence: number
  /** `bare`: "R$ 2799" — a vírgula foi presumida */
  kind: 'full' | 'split' | 'bare'
  /** Preço por kg/L ("R$ 5,60/KG") */
  unitPrice: boolean
}

/** Região da imagem a reler isolada (coordenadas da passada de OCR). */
export interface OcrRect {
  left: number
  top: number
  width: number
  height: number
}

/** O número mais destacado da etiqueta (quase sempre o preço) e onde relê-lo. */
export interface BigNumber {
  index: number
  rect: OcrRect
}

export interface OcrReading {
  text: string
  confidence: number
}

const MAX_NAME_LENGTH = 100
const MIN_NAME_CONFIDENCE = 45
const MIN_WORD_CONFIDENCE = 35
/** Abaixo disso o preço não é usado: preço errado polui o comparador, melhor deixar vazio */
const MIN_PRICE_CONFIDENCE = 60

const LETTER = /[A-Za-zÀ-ÿ]/g
const ALNUM = /[A-Za-zÀ-ÿ0-9]/g

/** "R$", "RS", "R5" (leituras comuns do OCR para o cifrão) */
const CURRENCY_ONLY = /^R[$S5]\$?:?$/i
/** Cifrão colado no número: "R$27,99" */
const CURRENCY_PREFIX = /^R[$S5]\$?:?(?=[\dOoIl|])/i
/** Preço com centavos: "27,99", "27.99", "1.299,99" */
const PRICE_RE = /(\d{1,3}(?:\.\d{3})+|\d{1,5})[,.](\d{2})(?!\d)/g

const UNIT_WORDS = 'KG|KGS|KILO|QUILO|L|LT|LTS|LITRO|ML|M|MT|METRO|100\\s?G|100\\s?ML|G'
/** Depois do preço: "/KG", "O KG", "POR LITRO"… → preço por unidade de medida */
const UNIT_AFTER = new RegExp(`^[\\s/:]*(?:P\\/|POR|O|DO|CADA)?[\\s/]*(?:${UNIT_WORDS})\\b`, 'i')
/** Antes do preço: "Preço do kg: R$ 5,60", "R$/kg 5,60" */
const UNIT_BEFORE = new RegExp(`(?:^|[\\s/])(?:${UNIT_WORDS})[:.]?$`, 'i')
/** Número colado em unidade sem cifrão ("2,25KG") é peso da embalagem, não preço */
const GLUED_QUANTITY = /^(?:KG|G|ML|L|LT|M)\b/i

/** Linhas que não são nome de produto */
const NOISE_RE =
  /\b(PRE[ÇC]OS?|OFERTAS?|PROMO[ÇC][ÃA]O|PROMO|LEVE|PAGUE|C[ÓO]D(?:IGO)?|EAN|GTIN|PLU|VALIDADE|V[ÁA]LID[OA]|ATUALIZAD[OA]|CLUBE|CART[ÃA]O|DESCONTO|ECONOMIZE|APROVEITE|ATACADISTA|SUPERMERCADOS?|HIPERMERCADO)\b/i
/** Palavras soltas que sozinhas não formam nome (unidade/conectivo) */
const FILLER_WORD =
  /^(P\/|POR|O|DO|DA|DE|E|CADA|KG|KGS|KILO|QUILO|L|LT|LTS|LITRO|ML|UN|UND|UNID|UNIDADE|G|M)$/i
const LOWERCASE_WORDS = new Set([
  'de',
  'da',
  'do',
  'das',
  'dos',
  'e',
  'com',
  'sem',
  'em',
  'para',
  'p/',
  'c/',
  's/',
])
const QUANTITY_TOKEN = /^(\d+(?:[.,]\d+)?)(KG|G|MG|ML|L|LT|M|CM|MM|UN|UND)$/i
/**
 * Etiqueta de atacarejo: "Varejo R$ 12,49 · Atacado R$ 9,99". Os rótulos nunca
 * entram no nome; o preço sob "Varejo" (1 unidade) é o que vai para a lista.
 */
const RETAIL_LABEL = 'varejo'
const WHOLESALE_LABEL = 'atacado'
/** Código de fardo do atacarejo ("FD6" = fardo com 6): não faz parte do nome */
const PACK_CODE = /^FD\d{0,3}$/i
const GENERIC_STORE_WORDS = new Set([
  'supermercado',
  'supermercados',
  'hipermercado',
  'atacadista',
  'atacado',
  'rede',
  'loja',
  'lojas',
])

const height = (t: { y0: number; y1: number }) => t.y1 - t.y0
const count = (s: string, re: RegExp) => s.match(re)?.length ?? 0

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

// ─── Linhas ──────────────────────────────────────────────────────────────────

/**
 * Agrupa palavras em linhas visuais. Parte das linhas do próprio OCR (que
 * acompanham etiqueta inclinada) e junta grupos sobrepostos na vertical: os
 * maiores ancoram, assim o "R$" pequeno e os centavos sobrescritos caem na linha
 * do preço grande. Duas linhas de várias palavras nunca se juntam.
 */
function groupRows(tokens: Token[]): Token[][] {
  const groups = new Map<string, Token[]>()
  tokens.forEach((t, i) => {
    const key = t.line === undefined ? `w${i}` : `l${t.line}`
    groups.set(key, [...(groups.get(key) ?? []), t])
  })

  const rows: { top: number; bottom: number; tokens: Token[] }[] = []
  const tallest = (g: Token[]) => Math.max(...g.map(height))
  for (const group of [...groups.values()].sort((a, b) => tallest(b) - tallest(a))) {
    // Linha de várias palavras usa a faixa típica: uma caixa esticada pelo OCR
    // ("EDS." descendo até a linha de baixo) puxaria palavras de outra linha
    const typical = group.length > 2
    const top = typical ? median(group.map((t) => t.y0)) : Math.min(...group.map((t) => t.y0))
    const bottom = typical ? median(group.map((t) => t.y1)) : Math.max(...group.map((t) => t.y1))
    let best: (typeof rows)[number] | undefined
    let bestRatio = 0
    for (const row of rows) {
      if (group.length > 2 && row.tokens.length > 2) continue
      const overlap = Math.min(row.bottom, bottom) - Math.max(row.top, top)
      const ratio = overlap / Math.min(row.bottom - row.top, bottom - top)
      if (ratio > bestRatio) {
        best = row
        bestRatio = ratio
      }
    }
    if (best && bestRatio >= 0.5) best.tokens.push(...group)
    else rows.push({ top, bottom, tokens: [...group] })
  }
  return rows
    .sort((a, b) => a.top - b.top)
    .map((row) => mergePunctuation(row.tokens.sort((a, b) => a.x0 - b.x0)))
}

/** "27" "," "99" → "27," "99" (vírgula solta vira parte da palavra anterior) */
function mergePunctuation(row: Token[]): Token[] {
  const merged: Token[] = []
  for (const t of row) {
    const prev = merged[merged.length - 1]
    if (prev && /^[,.]$/.test(t.text)) {
      merged[merged.length - 1] = { ...prev, text: prev.text + t.text, x1: Math.max(prev.x1, t.x1) }
    } else {
      merged.push(t)
    }
  }
  return merged
}

// ─── Preço ───────────────────────────────────────────────────────────────────

/** Corrige confusões do OCR (O→0, l/I→1) só em palavras majoritariamente numéricas. */
function numericText(raw: string): string {
  const t = raw.replace(CURRENCY_PREFIX, '')
  const digits = count(t, /\d/g)
  const alnum = count(t, /[A-Za-z0-9|]/g)
  if (digits === 0 || digits * 2 < alnum) return t
  return t.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1')
}

function findPrice(text: string): { value: string; end: number } | undefined {
  for (const m of text.matchAll(PRICE_RE)) {
    const index = m.index ?? 0
    const end = index + m[0].length
    // Não pegar o meio de um número maior ("123456,78"), datas ("18.12.26") nem percentuais
    if (index > 0 && /[\d.,]/.test(text[index - 1])) continue
    if (/^([.,/]\d|%)/.test(text.slice(end))) continue
    return { value: m[0], end }
  }
  return undefined
}

const letters = (s: string) => s.replace(/[^A-Za-zÀ-ÿ]/g, '').toUpperCase()

function findPriceCandidates(rows: Token[][]): PriceCandidate[] {
  const candidates: PriceCandidate[] = []

  for (const row of rows) {
    const isCurrency = (i: number) => i >= 0 && CURRENCY_ONLY.test(row[i].text)
    // Palavra relevante anterior (pulando o "R$")
    const prevWord = (i: number) => {
      let j = i - 1
      if (isCurrency(j)) j--
      return j >= 0 ? row[j].text : ''
    }

    for (let i = 0; i < row.length; i++) {
      const tok = row[i]
      const text = numericText(tok.text)
      const hasCurrency = CURRENCY_PREFIX.test(tok.text) || isCurrency(i - 1)

      let cents: number | undefined
      let suffix = ''
      let used = [tok]
      let factor = 1
      let kind: PriceCandidate['kind'] = 'full'

      const full = findPrice(text)
      const next = row[i + 1]
      const nextText = next ? numericText(next.text) : ''

      if (full) {
        suffix = text.slice(full.end)
        if (!hasCurrency && GLUED_QUANTITY.test(suffix)) continue
        cents = parseCurrencyToCents(full.value)
      } else if (
        // Centavos separados/sobrescritos: "27" + "99" (ou "27," + "99")
        next &&
        /^\d{1,4}[,.]?$/.test(text) &&
        /^\d{2}$/.test(nextText) &&
        next.x0 - tok.x1 <= height(tok) * 0.8 &&
        (/[,.]$/.test(text) || height(next) <= height(tok) * 0.85 || hasCurrency)
      ) {
        cents = parseInt(text, 10) * 100 + parseInt(nextText, 10)
        used = [tok, next]
        kind = 'split'
      } else if (hasCurrency && /^\d{3,5}$/.test(text)) {
        // "R$ 2799" — vírgula perdida no OCR
        cents = parseInt(text, 10)
        factor *= 0.7
        kind = 'bare'
      }

      if (!cents) continue

      const after = [
        suffix,
        ...row.slice(i + used.length, i + used.length + 2).map((t) => t.text),
      ].join(' ')
      const before = prevWord(i)
      const unitPrice = UNIT_AFTER.test(after) || UNIT_BEFORE.test(before)
      if (unitPrice) factor *= 0.4 // preço por kg/L
      if (letters(before) === 'DE') factor *= 0.5 // "DE R$ 12,99 POR R$ 9,99"
      if (hasCurrency) factor *= 1.15

      candidates.push({
        cents,
        score: Math.max(...used.map(height)) * factor,
        top: Math.min(...used.map((t) => t.y0)),
        tokens: used,
        confidence: Math.min(...used.map((t) => t.confidence)),
        kind,
        unitPrice,
      })
      i += used.length - 1
    }
  }

  return candidates
}

/** Palavra lida como o rótulo, tolerando uma letra errada do OCR ("Ataçade" → atacado) */
function isLabel(text: string, label: string): boolean {
  const word = normalize(text).replace(/ /g, '')
  return Math.abs(word.length - label.length) <= 1 && levenshtein(word, label) <= 1
}

/**
 * Preço logo abaixo do rótulo (ou à direita dele, na mesma faixa). Ancora no
 * "Varejo", que o OCR lê bem; o "Atacado" costuma vir em caixa invertida e
 * muitas vezes nem é lido.
 */
function isUnderLabel(c: PriceCandidate, labels: Token[]): boolean {
  const x0 = Math.min(...c.tokens.map((t) => t.x0))
  const x1 = Math.max(...c.tokens.map((t) => t.x1))
  const bottom = Math.max(...c.tokens.map((t) => t.y1))
  const h = Math.max(...c.tokens.map(height))
  return labels.some((label) => {
    const above =
      label.y1 <= c.top + h * 0.5 &&
      c.top - label.y1 <= h * 1.5 &&
      label.x0 >= x0 - h * 2 &&
      label.x0 <= x1
    const before =
      label.x1 <= x0 + h * 0.5 && x0 - label.x1 <= h * 3 && label.y1 > c.top && label.y0 < bottom
    return above || before
  })
}

// ─── Nome ────────────────────────────────────────────────────────────────────

interface Phrase {
  tokens: Token[]
  text: string
  x0: number
  x1: number
  top: number
  bottom: number
  height: number
  score: number
}

/** Divide a linha em trechos: espaço grande ou mudança brusca de fonte = outra coluna. */
function splitPhrases(row: Token[]): Token[][] {
  const phrases: Token[][] = []
  let current: Token[] = []
  for (const t of row) {
    const prev = current[current.length - 1]
    if (prev) {
      const hMax = Math.max(height(prev), height(t))
      const hMin = Math.min(height(prev), height(t))
      if (t.x0 - prev.x1 > hMax * 1.5 || hMax / hMin > 1.8) {
        phrases.push(current)
        current = []
      }
    }
    current.push(t)
  }
  if (current.length) phrases.push(current)
  return phrases
}

function cleanWord(text: string): string {
  return text.replace(/[^A-Za-zÀ-ÿ0-9%&+,./-]/g, '').replace(/^[,./-]+|[,.-]+$/g, '')
}

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

function buildPhrase(tokens: Token[], ignoreTerms: string[]): Phrase | undefined {
  const words = tokens
    .filter((t) => t.confidence >= MIN_WORD_CONFIDENCE)
    .map((t) => ({ ...t, text: cleanWord(t.text) }))
    .filter((t) => t.text.length > 0)
  if (!words.length) return undefined

  const text = words.map((t) => t.text).join(' ')
  const letterCount = count(text, LETTER)
  const confidence = words.reduce((s, t) => s + t.confidence, 0) / words.length

  if (letterCount < 3 || letterCount / count(text, ALNUM) < 0.6) return undefined
  if (!words.some((t) => count(t.text, LETTER) >= 3)) return undefined
  if (words.every((t) => FILLER_WORD.test(t.text))) return undefined
  if (confidence < MIN_NAME_CONFIDENCE || NOISE_RE.test(text)) return undefined

  const normalized = ` ${normalize(text)} `
  if (words.length <= 3 && ignoreTerms.some((term) => normalized.includes(` ${term} `)))
    return undefined

  const h = median(words.map(height))
  return {
    tokens: words,
    text,
    x0: Math.min(...words.map((t) => t.x0)),
    x1: Math.max(...words.map((t) => t.x1)),
    top: Math.min(...words.map((t) => t.y0)),
    bottom: Math.max(...words.map((t) => t.y1)),
    height: h,
    score: h * Math.sqrt(Math.min(letterCount, 30)) * (confidence / 100),
  }
}

/** Termos a ignorar a partir dos nomes das lojas ("Rio Sul Supermercado" → "rio sul"). */
function toIgnoreTerms(terms: string[]): string[] {
  return terms
    .map((t) =>
      normalize(t)
        .split(' ')
        .filter((w) => !GENERIC_STORE_WORDS.has(w))
        .join(' ')
    )
    .filter((t) => t.length >= 4)
}

/** Cifrão, rótulos de atacarejo e código de fardo nunca entram no nome */
const isNotNameWord = (text: string) =>
  CURRENCY_ONLY.test(text) ||
  PACK_CODE.test(cleanWord(text)) ||
  isLabel(text, RETAIL_LABEL) ||
  isLabel(text, WHOLESALE_LABEL)

function findName(
  rows: Token[][],
  priceTokens: Set<Token>,
  mainPrice: PriceCandidate | undefined,
  ignoreTerms: string[]
): { name: string; height: number } | undefined {
  const phrases: Phrase[] = []
  for (const row of rows) {
    const remaining = row.filter((t) => !priceTokens.has(t) && !isNotNameWord(t.text))
    for (const tokens of splitPhrases(remaining)) {
      const phrase = buildPhrase(tokens, ignoreTerms)
      if (phrase) phrases.push(phrase)
    }
  }
  if (!phrases.length) return undefined

  // Nas etiquetas brasileiras a descrição costuma vir acima do preço
  const isAbovePrice = (p: Phrase) => !mainPrice || p.bottom <= mainPrice.top + p.height * 0.25
  const best = phrases.reduce((a, b) =>
    b.score * (isAbovePrice(b) ? 1.3 : 1) > a.score * (isAbovePrice(a) ? 1.3 : 1) ? b : a
  )

  // Descrição quebrada em duas linhas de mesmo tamanho
  const center = (p: Phrase) => (p.top + p.bottom) / 2
  const continuation = phrases
    .filter((p) => p !== best)
    .filter((p) => {
      const ratio = p.height / best.height
      const alignedOrOverlapping =
        Math.min(p.x1, best.x1) > Math.max(p.x0, best.x0) ||
        Math.abs(p.x0 - best.x0) <= best.height * 1.5
      // Pelo centro vertical: tolera linhas inclinadas
      const dy = center(p) - center(best)
      const adjacent = Math.abs(dy) >= best.height * 0.6 && Math.abs(dy) <= best.height * 2.2
      const crossesPrice = mainPrice !== undefined && dy > 0 && p.top >= mainPrice.top
      return ratio >= 0.7 && ratio <= 1.43 && alignedOrOverlapping && adjacent && !crossesPrice
    })
    .sort((a, b) => Math.abs(center(a) - center(best)) - Math.abs(center(b) - center(best)))[0]

  const parts = continuation ? [best, continuation].sort((a, b) => a.top - b.top) : [best]
  return { name: formatProductName(parts.map((p) => p.text).join(' ')), height: best.height }
}

const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()

/** "ARROZ TIO JOÃO TIPO1 5KG" → "Arroz Tio João Tipo 1 5kg" */
export function formatProductName(raw: string): string {
  const words = raw.split(/\s+/).filter(Boolean)
  const formatted = words.map((word, i) => {
    const quantity = word.match(QUANTITY_TOKEN)
    if (quantity) {
      const unit = quantity[2].toUpperCase() === 'L' ? 'L' : quantity[2].toLowerCase()
      return quantity[1] + unit
    }
    const lower = word.toLowerCase()
    if (i > 0 && LOWERCASE_WORDS.has(lower)) return lower
    // "TIPO1" → "Tipo 1"; códigos curtos ("T1", "C/12") ficam como estão
    const glued = word.match(/^([A-Za-zÀ-ÿ]{3,})(\d{1,2})$/)
    if (glued) return `${capitalize(glued[1])} ${glued[2]}`
    if (/\d/.test(word)) return word.toUpperCase()
    return capitalize(word)
  })

  let name = ''
  for (const word of formatted) {
    const next = name ? `${name} ${word}` : word
    if (next.length > MAX_NAME_LENGTH) break
    name = next
  }
  return name
}

// ─── Nome conhecido ──────────────────────────────────────────────────────────

function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  const row = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0]
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const above = row[j]
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1))
      diagonal = above
    }
  }
  return row[b.length]
}

/** Números que distinguem produtos: "5kg", "500g", "t1", "12". Ignora dígitos lidos errado dentro de palavras ("p1lao"). */
function quantityNumbers(normalized: string): string {
  return normalized
    .split(' ')
    .filter((w) => /\d/.test(w) && (/^\d/.test(w) || w.length <= 3))
    .map((w) => w.replace(/\D/g, ''))
    .join(' ')
}

/**
 * Procura entre os nomes conhecidos um que seja a mesma coisa que o nome lido,
 * tolerando acentos e erros pequenos do OCR. Números (peso, tipo) precisam bater
 * exatamente: "Arroz 5kg" nunca vira "Arroz 1kg".
 */
export function matchKnownProductName(name: string, knownNames: string[]): string | undefined {
  const target = normalize(name)
  if (!target) return undefined
  const targetNumbers = quantityNumbers(target)

  let best: string | undefined
  let bestSimilarity = 0
  for (const known of knownNames) {
    const candidate = normalize(known)
    if (!candidate || quantityNumbers(candidate) !== targetNumbers) continue
    const similarity =
      1 - levenshtein(target, candidate) / Math.max(target.length, candidate.length)
    if (similarity > bestSimilarity) {
      best = known
      bestSimilarity = similarity
    }
  }
  return bestSimilarity >= 0.8 ? best : undefined
}

// ─── Releitura do número grande ──────────────────────────────────────────────

const wordHeight = (w: OcrWord) => w.bbox.y1 - w.bbox.y0

/**
 * Acha o número mais alto da imagem quando ele se destaca do resto (o preço).
 * O OCR erra dígitos enormes numa linha com "R$" e centavos pequenos; relido
 * isolado o resultado é bem melhor. O recorte vai até os vizinhos menores.
 */
export function findBigNumber(
  words: OcrWord[],
  imageWidth: number,
  imageHeight: number
): BigNumber | undefined {
  let index = -1
  words.forEach((w, i) => {
    if (/\d/.test(w.text) && (index < 0 || wordHeight(w) > wordHeight(words[index]))) index = i
  })
  if (index < 0) return undefined

  const big = words[index]
  const H = wordHeight(big)
  if (H < median(words.map(wordHeight)) * 1.3) return undefined

  const smallInBand = words.filter(
    (w) =>
      w !== big && wordHeight(w) < H * 0.7 && w.bbox.y1 > big.bbox.y0 && w.bbox.y0 < big.bbox.y1
  )
  const left = Math.max(
    0,
    big.bbox.x0 - H * 0.8,
    ...smallInBand.filter((w) => w.bbox.x1 <= big.bbox.x0).map((w) => w.bbox.x1)
  )
  const right = Math.min(
    imageWidth,
    big.bbox.x1 + H,
    ...smallInBand.filter((w) => w.bbox.x0 >= big.bbox.x1).map((w) => w.bbox.x0)
  )
  const top = Math.max(0, big.bbox.y0 - H * 0.15)
  const bottom = Math.min(imageHeight, big.bbox.y1 + H * 0.15)
  return {
    index,
    rect: {
      left: Math.round(left),
      top: Math.round(top),
      width: Math.round(right - left),
      height: Math.round(bottom - top),
    },
  }
}

/** Valor numérico de uma leitura ("| = 27,99" → "27,99"; "27" → "27") */
function readingValue(text: string): { value: string; isPrice: boolean } | undefined {
  const t = numericText(text.replace(/\s+/g, ''))
  const price = findPrice(t)
  if (price) return { value: t.slice(price.end - price.value.length, price.end), isPrice: true }
  const integer = t.match(/\d{1,4}[,.]?/)
  if (integer && count(t, /\d/g) / t.length >= 0.6) return { value: integer[0], isPrice: false }
  return undefined
}

/**
 * Troca a palavra do número grande pela melhor leitura entre a original e as
 * releituras do recorte. Preço completo ("4,79") vence número solto ("79").
 */
export function applyBigNumberReading(
  words: OcrWord[],
  big: BigNumber,
  readings: OcrReading[]
): OcrWord[] {
  const original = words[big.index]
  const options = [
    { ...original, fromCrop: false },
    ...readings.map((r) => ({ ...r, fromCrop: true })),
  ]
    .map((r) => ({ ...r, parsed: readingValue(r.text) }))
    .filter((r) => r.parsed)
  if (!options.length) return words

  const prices = options.filter((r) => r.parsed?.isPrice && r.confidence >= 50)
  const pool = prices.length ? prices : options
  const best = pool.reduce((a, b) => (b.confidence > a.confidence ? b : a))
  if (!best.fromCrop) return words

  const { left, top, width, height: h } = big.rect
  const inside = (w: OcrWord) => {
    const cx = (w.bbox.x0 + w.bbox.x1) / 2
    const cy = (w.bbox.y0 + w.bbox.y1) / 2
    return cx >= left && cx <= left + width && cy >= top && cy <= top + h
  }
  const replaced: OcrWord = {
    text: best.parsed!.value,
    confidence: best.confidence,
    bbox: { x0: left, x1: left + width, y0: original.bbox.y0, y1: original.bbox.y1 },
  }
  // Palavras dentro do recorte já fazem parte da releitura
  return words.flatMap((w, i) => (i === big.index ? [replaced] : inside(w) ? [] : [w]))
}

// ─── Entrada ─────────────────────────────────────────────────────────────────

interface PassAnalysis {
  name?: string
  price?: { cents: number; confident: boolean }
}

function analyzePass(words: OcrWord[], ignoreTerms: string[]): PassAnalysis {
  const tokens: Token[] = words
    .map((w) => ({ text: w.text.trim(), confidence: w.confidence, line: w.line, ...w.bbox }))
    .filter((t) => t.text.length > 0 && t.y1 > t.y0 && t.x1 > t.x0)
  if (!tokens.length) return {}

  const rows = groupRows(tokens)
  const candidates = findPriceCandidates(rows)
  const highest = (list: PriceCandidate[]) =>
    list.reduce<PriceCandidate | undefined>((b, c) => (!b || c.score > b.score ? c : b), undefined)
  // Etiqueta de atacarejo: vale o preço de varejo (1 unidade), mesmo que o de atacado seja maior
  const retailLabels = rows.flat().filter((t) => isLabel(t.text, RETAIL_LABEL))
  const retailPrice = highest(candidates.filter((c) => isUnderLabel(c, retailLabels)))
  const mainPrice = retailPrice ?? highest(candidates)
  const priceTokens = new Set(candidates.flatMap((c) => c.tokens))
  const found = findName(rows, priceTokens, mainPrice, ignoreTerms)
  const name = found?.name
  if (!mainPrice) return { name }

  // Número bem maior que o preço escolhido e que não virou preço = o preço de verdade não foi lido
  const priceHeight = Math.max(...mainPrice.tokens.map(height))
  const unreadBiggerNumber = rows
    .flat()
    .some((t) => !priceTokens.has(t) && /\d/.test(t.text) && height(t) >= priceHeight * 1.5)
  // Preço por kg/L menor que a descrição é o secundário: o principal não foi lido (nem como número)
  const minorUnitPrice = mainPrice.unitPrice && found !== undefined && priceHeight < found.height
  // Tem "Varejo" mas o preço dele não foi lido: o que sobrou é o de atacado
  const missingRetailPrice = retailLabels.length > 0 && !retailPrice
  const confident =
    mainPrice.kind !== 'bare' &&
    mainPrice.confidence >= MIN_PRICE_CONFIDENCE &&
    !unreadBiggerNumber &&
    !minorUnitPrice &&
    !missingRetailPrice

  return { name, price: { cents: mainPrice.cents, confident } }
}

/** Se a passada de OCR já trouxe um preço confiável (senão vale reler em outra escala). */
export function hasConfidentPrice(words: OcrWord[]): boolean {
  return analyzePass(words, []).price?.confident ?? false
}

/**
 * Extrai nome e preço de uma etiqueta de gôndola.
 *
 * Aceita uma ou várias passadas de OCR (escalas diferentes): o nome vem da
 * primeira que tiver um, o preço da primeira com leitura confiável.
 *
 * Preço: o de fonte maior vence; preço por kg/L e o "DE" de promoções são
 * penalizados; em etiqueta de atacarejo vale o de varejo (1 unidade); leitura
 * duvidosa é descartada.
 * Nome: o trecho de texto mais destacado (preferindo o que fica acima do preço),
 * juntando uma segunda linha quando a descrição quebra.
 */
export function parsePriceTag(
  input: OcrWord[] | OcrWord[][],
  options: ParsePriceTagOptions = {}
): PriceTagResult {
  const passes = (input.length && Array.isArray(input[0]) ? input : [input]) as OcrWord[][]
  const ignoreTerms = toIgnoreTerms(options.ignoreTerms ?? [])

  let rawName: string | undefined
  let priceCents: number | undefined
  for (const words of passes) {
    const pass = analyzePass(words, ignoreTerms)
    rawName ??= pass.name
    if (priceCents === undefined && pass.price?.confident) priceCents = pass.price.cents
  }

  const name =
    rawName && options.knownNames?.length
      ? (matchKnownProductName(rawName, options.knownNames) ?? rawName)
      : rawName

  const result: PriceTagResult = {}
  if (name) result.name = name
  if (priceCents !== undefined) result.priceCents = priceCents
  return result
}
