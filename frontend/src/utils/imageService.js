const MAX_INPUT_BYTES = 10 * 1024 * 1024
const MAX_OUTPUT_BYTES = 1024 * 1024
const MAX_DIMENSION = 1200
const MAX_PIXELS = 40000000

const ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
]

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()

    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }

    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('No se pudo leer la fotografia.'))
    }

    image.src = url
  })
}

function getImageBytes(dataUrl) {
  const encoded = dataUrl.split(',')[1] || ''
  const padding = encoded.endsWith('==')
    ? 2
    : encoded.endsWith('=')
      ? 1
      : 0

  return Math.floor(encoded.length * 3 / 4) - padding
}

export async function compressImage(file) {
  if (!(file instanceof Blob)) {
    throw new Error('Selecciona una fotografia valida.')
  }

  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error('Solo se permiten imagenes JPG, PNG y WebP.')
  }

  if (file.size === 0) {
    throw new Error('La fotografia esta vacia.')
  }

  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('La fotografia no puede superar 10 MB.')
  }

  const image = await loadImage(file)

  const originalWidth = image.naturalWidth
  const originalHeight = image.naturalHeight

  if (!originalWidth || !originalHeight) {
    throw new Error('La fotografia tiene dimensiones invalidas.')
  }

  if (originalWidth * originalHeight > MAX_PIXELS) {
    throw new Error('La resolucion de la fotografia es demasiado grande.')
  }

  const scale = Math.min(
    1,
    MAX_DIMENSION / Math.max(originalWidth, originalHeight)
  )

  let width = Math.max(1, Math.round(originalWidth * scale))
  let height = Math.max(1, Math.round(originalHeight * scale))

  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')

  if (!context) {
    throw new Error('El navegador no permite procesar imagenes.')
  }

  const formats = ['image/webp', 'image/jpeg']

  for (let attempt = 0; attempt < 6; attempt += 1) {
    canvas.width = width
    canvas.height = height

    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, width, height)

    context.drawImage(image, 0, 0, width, height)

    for (const format of formats) {
      for (const quality of [0.85, 0.75, 0.65, 0.5, 0.35]) {
        const result = canvas.toDataURL(format, quality)

        if (
          result.startsWith(`data:${format};base64,`) &&
          getImageBytes(result) <= MAX_OUTPUT_BYTES
        ) {
          return result
        }
      }
    }

    width = Math.max(1, Math.round(width * 0.8))
    height = Math.max(1, Math.round(height * 0.8))
  }

  throw new Error('No se pudo comprimir la fotografia.')
}

export const imageService = {
  compressImage,
}

export async function loadImageFromUrl(value) {
  let url

  try {
    url = new URL(value.trim())
  } catch {
    throw new Error('Introduce una URL valida.')
  }

  if (url.protocol !== 'https:') {
    throw new Error('La URL debe utilizar HTTPS.')
  }

  if (url.username || url.password) {
    throw new Error('La URL no puede contener credenciales.')
  }

  const controller = new AbortController()

  const timeout = setTimeout(() => {
    controller.abort()
  }, 15000)

  try {
    const response = await fetch(url.href, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal: controller.signal,
    })

    if (!response.ok) {
      throw new Error('No se pudo obtener la fotografia.')
    }

    const contentType = (
      response.headers.get('content-type') || ''
    ).split(';')[0].trim().toLowerCase()

    if (!ALLOWED_TYPES.includes(contentType)) {
      throw new Error('La URL debe apuntar a una imagen JPG, PNG o WebP.')
    }

    const declaredSize = Number(
      response.headers.get('content-length') || 0
    )

    if (declaredSize > MAX_INPUT_BYTES) {
      throw new Error('La fotografia no puede superar 10 MB.')
    }

    if (!response.body) {
      throw new Error('No se pudo leer la fotografia.')
    }

    const reader = response.body.getReader()
    const chunks = []
    let totalBytes = 0

    try {
      while (true) {
        const { done, value } = await reader.read()

        if (done) {
          break
        }

        totalBytes += value.byteLength

        if (totalBytes > MAX_INPUT_BYTES) {
          await reader.cancel()
          throw new Error('La fotografia no puede superar 10 MB.')
        }

        chunks.push(value)
      }
    } finally {
      reader.releaseLock()
    }

    const blob = new Blob(chunks, {
      type: contentType,
    })

    return await compressImage(blob)

  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error(
        'La descarga de la fotografia tardo demasiado.',
        { cause: error }
      )
    }

    if (error instanceof TypeError) {
      throw new Error(
        'El sitio no permite descargar esta imagen. Intenta otra URL o sube la fotografia desde tu dispositivo.',
        { cause: error }
      )
    }

    throw error

  } finally {
    clearTimeout(timeout)
  }
}

