import { useRef, useState } from 'react'
import {
  compressImage,
  loadImageFromUrl,
} from '../utils/imageService'

function ClothingImagePicker({
  value = null,
  onChange,
  disabled = false,
  onProcessingChange,
}) {
  const [mode, setMode] = useState('device')
  const [url, setUrl] = useState('')
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState('')
  const fileInput = useRef(null)
  const busy = disabled || processing

  async function processImage(loader) {
    if (busy) return

    setProcessing(true)
    onProcessingChange?.(true)
    setError('')

    try {
      const result = await loader()
      onChange(result)
      setUrl('')
    } catch (err) {
      setError(
        err.message || 'No se pudo procesar la fotografia.'
      )
    } finally {
      setProcessing(false)
      onProcessingChange?.(false)
    }
  }

  async function handleFileChange(event) {
    const file = event.target.files?.[0]

    if (!file) return

    event.target.value = ''

    await processImage(() => compressImage(file))
  }

  async function handleUrlLoad() {
    if (!url.trim()) {
      setError('Introduce la URL de una fotografia.')
      return
    }

    await processImage(() => loadImageFromUrl(url))
  }

  function handleRemove() {
    onChange(null)
    setError('')
    setUrl('')

    if (fileInput.current) {
      fileInput.current.value = ''
    }
  }

  function changeMode(nextMode) {
    setMode(nextMode)
    setError('')
  }

  return (
    <div
      className="clothing-image-picker"
      aria-busy={processing}
    >
      <div className="image-picker-heading">
        <strong>Fotografia de la prenda</strong>
        <span>Opcional</span>
      </div>

      <div
        className="image-picker-tabs"
        role="group"
        aria-label="Origen de la fotografia"
      >
        <button
          type="button"
          disabled={busy}
          aria-pressed={mode === 'device'}
          className={mode === 'device' ? 'image-tab-active' : ''}
          onClick={() => changeMode('device')}
        >
          Desde dispositivo
        </button>

        <button
          type="button"
          disabled={busy}
          aria-pressed={mode === 'url'}
          className={mode === 'url' ? 'image-tab-active' : ''}
          onClick={() => changeMode('url')}
        >
          Mediante URL
        </button>
      </div>

      {value ? (
        <div className="image-picker-preview">
          <img
            src={value}
            alt="Vista previa de la prenda"
          />

          <button
            type="button"
            className="image-remove-button"
            disabled={busy}
            onClick={handleRemove}
          >
            Eliminar fotografia
          </button>
        </div>
      ) : (
        <div className="image-picker-placeholder">
          <span aria-hidden="true">📷</span>
          <strong>Agrega una fotografia</strong>
          <p>
            Muestra los detalles y el estilo de tu prenda.
          </p>
        </div>
      )}

      {mode === 'device' ? (
        <div className="image-picker-device">
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Seleccionar fotografia"
            onChange={handleFileChange}
            disabled={busy}
            hidden
          />

          <button
            type="button"
            disabled={busy}
            onClick={() => fileInput.current?.click()}
          >
            {value
              ? 'Cambiar fotografia'
              : 'Seleccionar fotografia'}
          </button>

          <small>JPG, PNG o WebP. Maximo 10 MB.</small>
        </div>
      ) : (
        <div className="image-picker-url">
          <input
            type="url"
            value={url}
            disabled={busy}
            aria-label="URL de la fotografia"
            placeholder="https://ejemplo.com/prenda.jpg"
            onChange={(event) => setUrl(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                handleUrlLoad()
              }
            }}
          />

          <button
            type="button"
            disabled={busy}
            onClick={handleUrlLoad}
          >
            Cargar imagen
          </button>
        </div>
      )}

      {processing && (
        <p className="image-picker-loading" role="status">
          Procesando fotografia...
        </p>
      )}

      {error && (
        <p className="image-picker-error" role="alert">
          {error}
        </p>
      )}

      <small className="image-picker-help">
        Las fotografias se optimizan automaticamente
        antes de almacenarse.
      </small>
    </div>
  )
}

export default ClothingImagePicker
