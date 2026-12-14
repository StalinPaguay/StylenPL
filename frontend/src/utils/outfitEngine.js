export const CATEGORIES = {
  camiseta: 'Prendas superiores',
  pantalon: 'Prendas inferiores',
  vestido: 'Vestidos',
  chaqueta: 'Chaquetas y abrigos',
  calzado: 'Calzado',
  accesorio: 'Accesorios',
  otro: 'Otras prendas',
}

export const OCCASIONS = {
  casual: 'Casual',
  formal: 'Formal',
  deportivo: 'Deportivo',
  universidad: 'Universidad',
  trabajo: 'Trabajo',
  fiesta: 'Fiesta',
  diario: 'Uso diario',
  otro: 'Otra ocasion',
}

const neutralColors = [
  'blanco', 'negro', 'gris', 'beige',
  'crema', 'marfil', 'azul marino',
]

function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

export function canCombine(selected, clothing) {
  if (selected.length >= 10) return false

  if (selected.some(item => item.id === clothing.id)) {
    return false
  }

  const category = clothing.category
  const categories = selected.map(item => item.category)

  if (
    !['accesorio', 'otro'].includes(category) &&
    categories.includes(category)
  ) {
    return false
  }

  if (
    category === 'vestido' &&
    categories.some(item => ['camiseta', 'pantalon'].includes(item))
  ) {
    return false
  }

  if (
    ['camiseta', 'pantalon'].includes(category) &&
    categories.includes('vestido')
  ) {
    return false
  }

  return true
}

export function colorCompatibility(first, second) {
  const a = normalize(first)
  const b = normalize(second)

  if (!a || !b) return 0.5
  if (a === b) return 0.9

  if (
    neutralColors.some(color => a === color) ||
    neutralColors.some(color => b === color)
  ) {
    return 1
  }

  const combinations = [
    ['azul', 'marron'],
    ['azul', 'beige'],
    ['verde', 'marron'],
    ['rosa', 'azul'],
    ['rojo', 'azul'],
    ['verde', 'crema'],
    ['amarillo', 'azul'],
    ['morado', 'rosa'],
  ]

  return combinations.some(
    ([x, y]) => (a === x && b === y) || (a === y && b === x)
  ) ? 0.9 : 0.4
}

function occasionScore(clothing, occasion) {
  const text = normalize(
    `${clothing.name} ${clothing.description || ''} ${clothing.subcategory || ''}`
  )

  const keywords = {
    formal: ['formal', 'elegante', 'traje', 'blazer', 'vestir'],
    deportivo: ['deportivo', 'sport', 'running', 'entrenamiento'],
    casual: ['casual', 'jean', 'denim', 'basico'],
    universidad: ['casual', 'comodo', 'jean', 'mochila'],
    trabajo: ['formal', 'camisa', 'blazer', 'elegante'],
    fiesta: ['fiesta', 'elegante', 'noche', 'vestido'],
    diario: ['casual', 'basico', 'comodo'],
  }

  return (keywords[occasion] || []).some(
    word => text.includes(word)
  ) ? 2 : 0
}

function choose(items, selected, occasion) {
  const candidates = items
    .filter(item => canCombine(selected, item))
    .map(item => ({
      item,
      score:
        occasionScore(item, occasion) +
        selected.reduce(
          (sum, other) =>
            sum + colorCompatibility(item.color, other.color),
          0
        ) / Math.max(selected.length, 1) +
        Math.random() * 0.8,
    }))
    .sort((a, b) => b.score - a.score)

  return candidates[0]?.item || null
}

export function generateOutfit(
  clothes,
  occasion = 'casual',
  fixedIds = []
) {
  const selected = []

  // Conservar las prendas elegidas manualmente.
  for (const id of fixedIds) {
    const item = clothes.find(clothing => clothing.id === id)

    if (item && canCombine(selected, item)) {
      selected.push(item)
    }
  }

  const groups = Object.fromEntries(
    Object.keys(CATEGORIES).map(category => [
      category,
      clothes.filter(item => item.category === category),
    ])
  )

  function has(category) {
    return selected.some(item => item.category === category)
  }

  function add(category) {
    if (has(category)) return

    const item = choose(
      groups[category] || [],
      selected,
      occasion
    )

    if (item) selected.push(item)
  }

  const hasDress = has('vestido')
  const hasSeparates = has('camiseta') || has('pantalon')

  const useDress = hasDress || (
    !hasSeparates &&
    groups.vestido.length > 0 &&
    (
      !groups.camiseta.length ||
      !groups.pantalon.length ||
      occasion === 'fiesta' ||
      (occasion !== 'deportivo' && Math.random() < 0.35)
    )
  )

  if (useDress) {
    add('vestido')
  } else {
    add('camiseta')
    add('pantalon')
  }

  add('calzado')

  if (occasion !== 'deportivo') {
    add('chaqueta')
  }

  add('accesorio')

  if (selected.length < 2) {
    for (const item of clothes) {
      if (canCombine(selected, item)) selected.push(item)
      if (selected.length >= 2) break
    }
  }

  return selected
}
