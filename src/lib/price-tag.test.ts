import { describe, it, expect } from 'vitest'
import {
  parsePriceTag,
  matchKnownProductName,
  formatProductName,
  findBigNumber,
  applyBigNumberReading,
  hasConfidentPrice,
  type OcrWord,
} from './price-tag'

/** Monta as palavras de uma linha de texto: largura proporcional ao nº de letras. */
function line(
  text: string,
  { x = 10, y, h, conf = 90 }: { x?: number; y: number; h: number; conf?: number }
): OcrWord[] {
  let cursor = x
  return text.split(' ').map((word) => {
    const width = word.length * h * 0.6
    const bbox = { x0: cursor, y0: y, x1: cursor + width, y1: y + h }
    cursor += width + h * 0.4
    return { text: word, confidence: conf, bbox }
  })
}

describe('parsePriceTag — preço', () => {
  it('lê nome e preço de uma etiqueta comum, ignorando o preço por kg e o EAN', () => {
    const words = [
      ...line('ARROZ TIO JOÃO TIPO 1 5KG', { y: 20, h: 30 }),
      ...line('R$', { x: 40, y: 110, h: 30 }),
      ...line('27,99', { x: 90, y: 80, h: 90 }),
      ...line('R$ 5,60/KG', { y: 200, h: 18 }),
      ...line('7896006716112', { y: 240, h: 14 }),
    ]
    expect(parsePriceTag(words)).toEqual({ name: 'Arroz Tio João Tipo 1 5kg', priceCents: 2799 })
  })

  it('prefere o preço principal quando o preço por kg tem a mesma fonte', () => {
    const words = [
      ...line('FEIJÃO PRETO KICALDO 1KG', { y: 20, h: 30 }),
      ...line('R$ 8,49', { y: 80, h: 60 }),
      ...line('R$ 8,49 / KG', { x: 400, y: 80, h: 60 }),
    ]
    expect(parsePriceTag(words).priceCents).toBe(849)

    const unitFirst = [
      ...line('PREÇO DO KG: R$ 9,98', { y: 80, h: 40 }),
      ...line('R$ 4,99', { y: 140, h: 40 }),
    ]
    expect(parsePriceTag(unitFirst).priceCents).toBe(499)
  })

  it('em promoção "DE … POR …" escolhe o preço POR', () => {
    const words = [
      ...line('CAFÉ PILÃO 500G', { y: 20, h: 30 }),
      ...line('DE R$ 19,90 POR R$ 15,90', { y: 80, h: 50 }),
    ]
    expect(parsePriceTag(words).priceCents).toBe(1590)
  })

  it('junta centavos sobrescritos ("27" grande + "99" pequeno)', () => {
    const words = [
      ...line('AZEITE GALLO 500ML', { y: 20, h: 30 }),
      ...line('R$', { x: 10, y: 100, h: 30 }),
      { text: '27', confidence: 90, bbox: { x0: 60, y0: 80, x1: 160, y1: 180 } },
      { text: '99', confidence: 90, bbox: { x0: 170, y0: 82, x1: 220, y1: 122 } },
    ]
    expect(parsePriceTag(words)).toEqual({ name: 'Azeite Gallo 500ml', priceCents: 2799 })
  })

  it('aceita vírgula solta, ponto no lugar da vírgula, milhar e confusões O→0', () => {
    expect(parsePriceTag(line('R$ 12 , 50', { y: 10, h: 40 })).priceCents).toBe(1250)
    expect(parsePriceTag(line('R$ 12.50', { y: 10, h: 40 })).priceCents).toBe(1250)
    expect(parsePriceTag(line('R$ 1.299,00', { y: 10, h: 40 })).priceCents).toBe(129900)
    expect(parsePriceTag(line('R$ 2O,9O', { y: 10, h: 40 })).priceCents).toBe(2090)
    expect(parsePriceTag(line('R$27,99', { y: 10, h: 40 })).priceCents).toBe(2799)
  })

  it('não presume a vírgula em "R$ 2799", nem cai para o preço por kg', () => {
    expect(parsePriceTag(line('R$ 2799', { y: 10, h: 40 })).priceCents).toBeUndefined()
    const words = [...line('R$ 2799', { y: 10, h: 90 }), ...line('R$ 5,60 /KG', { y: 120, h: 20 })]
    expect(parsePriceTag(words).priceCents).toBeUndefined()
  })

  it('descarta preço lido com baixa confiança', () => {
    expect(parsePriceTag(line('R$ 27,99', { y: 10, h: 60, conf: 40 })).priceCents).toBeUndefined()
  })

  it('descarta o preço quando há um número maior que não foi lido (o preço de verdade)', () => {
    const words = [
      ...line('ARROZ TIO JOÃO 5KG', { y: 20, h: 30 }),
      ...line('“2/,99', { y: 80, h: 160, conf: 34 }),
      ...line('R$ 5,60 /KG', { y: 260, h: 26 }),
    ]
    expect(parsePriceTag(words)).toEqual({ name: 'Arroz Tio João 5kg' })
  })

  it('aceita preço por kg quando ele é o destaque da etiqueta (hortifrúti)', () => {
    const words = [
      ...line('TOMATE ITALIANO', { y: 20, h: 30 }),
      ...line('R$ 6,99 /KG', { y: 80, h: 90 }),
    ]
    expect(parsePriceTag(words)).toEqual({ name: 'Tomate Italiano', priceCents: 699 })
  })

  it('não confunde datas, percentuais, códigos e peso da embalagem com preço', () => {
    const words = [
      ...line('VÁLIDO ATÉ 18.12.2026', { y: 10, h: 40 }),
      ...line('DESCONTO 10,00%', { y: 60, h: 40 }),
      ...line('7896006716112', { y: 110, h: 40 }),
      ...line('PICANHA BOVINA 1,25KG', { y: 160, h: 40 }),
    ]
    expect(parsePriceTag(words).priceCents).toBeUndefined()
  })
})

describe('parsePriceTag — nome', () => {
  it('junta a descrição quebrada em duas linhas', () => {
    const words = [
      ...line('SABÃO EM PÓ OMO', { y: 20, h: 30 }),
      ...line('LAVAGEM PERFEITA 1,6KG', { y: 56, h: 30 }),
      ...line('R$ 21,90', { y: 120, h: 70 }),
    ]
    expect(parsePriceTag(words)).toEqual({
      name: 'Sabão em Pó Omo Lavagem Perfeita 1,6kg',
      priceCents: 2190,
    })
  })

  it('mantém inteira a linha do nome numa foto inclinada (linhas do OCR)', () => {
    // Cada palavra desce ~10px: "CAFÉ" quase não se sobrepõe a "500G"
    const tilted = (text: string, lineId: number, y: number) =>
      line(text, { y, h: 36 }).map((w, i) => ({
        ...w,
        line: lineId,
        bbox: { ...w.bbox, y0: w.bbox.y0 + i * 10, y1: w.bbox.y1 + i * 10 },
      }))
    const words = [
      ...tilted('CAFÉ PILÃO TRADICIONAL 500G', 1, 20),
      ...tilted('EXTRA FORTE', 2, 66),
      ...line('R$ 15,90', { y: 160, h: 90 }).map((w) => ({ ...w, line: 3 })),
    ]
    expect(parsePriceTag(words)).toEqual({
      name: 'Café Pilão Tradicional 500g Extra Forte',
      priceCents: 1590,
    })
  })

  it('ignora cabeçalhos, códigos, datas e o nome da loja', () => {
    const words = [
      ...line('ASSAÍ ATACADISTA', { y: 0, h: 40 }),
      ...line('OFERTA', { x: 500, y: 0, h: 40 }),
      ...line('LEITE INTEGRAL ITALAC 1L', { y: 60, h: 28 }),
      ...line('R$ 4,79', { y: 110, h: 70 }),
      ...line('CÓD 12345 18/12/26', { y: 200, h: 16 }),
    ]
    expect(parsePriceTag(words, { ignoreTerms: ['Assaí'] })).toEqual({
      name: 'Leite Integral Italac 1L',
      priceCents: 479,
    })
  })

  it('descarta palavras com baixa confiança e linhas de lixo', () => {
    const words = [
      ...line('MACARRÃO RENATA', { y: 20, h: 30 }),
      ...line('~#', { x: 400, y: 20, h: 30, conf: 20 }),
      ...line('a | e i', { y: 60, h: 20, conf: 30 }),
      ...line('R$ 5,49', { y: 100, h: 60 }),
    ]
    expect(parsePriceTag(words).name).toBe('Macarrão Renata')
  })

  it('troca o nome lido pela grafia de um produto já conhecido', () => {
    const words = [
      ...line('ARROZ TIO JOAO 5KG', { y: 20, h: 30 }),
      ...line('R$ 27,99', { y: 80, h: 60 }),
    ]
    expect(parsePriceTag(words, { knownNames: ['Feijão', 'Arroz Tio João 5kg'] }).name).toBe(
      'Arroz Tio João 5kg'
    )
  })

  it('retorna vazio quando não reconhece nada', () => {
    expect(parsePriceTag([])).toEqual({})
    expect(parsePriceTag(line('| ~ .', { y: 10, h: 20, conf: 20 }))).toEqual({})
  })
})

describe('matchKnownProductName', () => {
  const known = ['Arroz Tio João 5kg', 'Arroz Tio João 1kg', 'Café Pilão 500g', 'Arroz T2 5kg']

  it('tolera acentos, caixa e pequenos erros do OCR', () => {
    expect(matchKnownProductName('ARROZ TIO JOAO 5KG', known)).toBe('Arroz Tio João 5kg')
    expect(matchKnownProductName('Cafe P1lao 500g', known)).toBe('Café Pilão 500g')
  })

  it('nunca troca quando os números (peso/tipo) são diferentes', () => {
    expect(matchKnownProductName('Arroz Tio João 2kg', known)).toBeUndefined()
    expect(matchKnownProductName('Arroz T1 5kg', known)).toBeUndefined()
  })

  it('não troca por nomes apenas parecidos', () => {
    expect(matchKnownProductName('Arroz Camil', known)).toBeUndefined()
  })
})

describe('formatProductName', () => {
  it('aplica caixa de título, conectivos minúsculos e unidades', () => {
    expect(formatProductName('REFRIGERANTE COCA-COLA PET 2L')).toBe('Refrigerante Coca-cola Pet 2L')
    expect(formatProductName('BISCOITO DE POLVILHO C/12 350ML')).toBe(
      'Biscoito de Polvilho C/12 350ml'
    )
  })

  it('limita o tamanho sem cortar palavras', () => {
    const name = formatProductName('PALAVRA '.repeat(30))
    expect(name.length).toBeLessThanOrEqual(100)
    expect(name.endsWith('Palavra')).toBe(true)
  })
})

describe('várias passadas de OCR', () => {
  it('pega o nome da 1ª passada e o preço da 1ª passada confiável', () => {
    const first = [
      ...line('CAFÉ PILÃO 500G', { y: 20, h: 30 }),
      ...line('15,90', { y: 80, h: 160, conf: 20 }),
    ]
    const second = [...line('CAFF PIAO', { y: 10, h: 15 }), ...line('R$ 15,90', { y: 40, h: 80 })]
    expect(hasConfidentPrice(first)).toBe(false)
    expect(hasConfidentPrice(second)).toBe(true)
    expect(parsePriceTag([first, second])).toEqual({ name: 'Café Pilão 500g', priceCents: 1590 })
  })
})

describe('releitura do número grande', () => {
  // "R$" pequeno, "27" gigante lido como "2", centavos "99" sobrescritos
  const superscript: OcrWord[] = [
    ...line('AZEITE GALLO 500ML', { y: 20, h: 30 }),
    { text: 'R$', confidence: 90, bbox: { x0: 100, y0: 140, x1: 150, y1: 180 } },
    { text: '2', confidence: 8, bbox: { x0: 170, y0: 100, x1: 250, y1: 222 } },
    { text: '99', confidence: 96, bbox: { x0: 360, y0: 102, x1: 430, y1: 160 } },
  ]

  it('recorta o número mais alto até os vizinhos menores', () => {
    const big = findBigNumber(superscript, 1400, 1000)
    expect(big?.index).toBe(4)
    expect(big?.rect).toEqual({ left: 150, top: 82, width: 210, height: 159 })
  })

  it('não relê quando nenhum número se destaca', () => {
    expect(findBigNumber(line('ARROZ 5KG R$ 27,99', { y: 10, h: 30 }), 1400, 1000)).toBeUndefined()
  })

  it('usa a releitura de maior confiança e junta com os centavos', () => {
    const big = findBigNumber(superscript, 1400, 1000)!
    const words = applyBigNumberReading(superscript, big, [
      { text: '21', confidence: 52 },
      { text: '27', confidence: 96 },
    ])
    expect(parsePriceTag(words)).toEqual({ name: 'Azeite Gallo 500ml', priceCents: 2799 })
  })

  it('prefere preço completo a número solto e limpa lixo da leitura', () => {
    const words: OcrWord[] = [
      ...line('LEITE ITALAC 1L', { y: 20, h: 30 }),
      { text: '79', confidence: 77, bbox: { x0: 300, y0: 100, x1: 500, y1: 300 } },
    ]
    const big = findBigNumber(words, 1400, 1000)!
    const fixed = applyBigNumberReading(words, big, [
      { text: '4,/9', confidence: 90 },
      { text: '| = 4,79', confidence: 62 },
    ])
    expect(parsePriceTag(fixed).priceCents).toBe(479)
  })

  it('mantém a palavra original quando ela é a melhor leitura', () => {
    const words = [...line('ARROZ', { y: 20, h: 30 }), ...line('27,99', { y: 80, h: 120 })]
    const big = findBigNumber(words, 1400, 1000)!
    expect(applyBigNumberReading(words, big, [{ text: '21,99', confidence: 40 }])).toBe(words)
  })
})
