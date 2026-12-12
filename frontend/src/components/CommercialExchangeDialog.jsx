import { useEffect, useRef, useState } from 'react'
import ExchangeRequestForm from './ExchangeRequestForm'
import { exchangeService } from '../services/exchangeService'
import { exchangeRequestService } from '../services/exchangeRequestService'
import './CommercialExchangeDialog.css'

export default function CommercialExchangeDialog({
  token,
  userId,
  publicationId,
  onBusyChange,
  onClose,
}) {
  const dialogRef = useRef(null)
  const [publication, setPublication] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [created, setCreated] = useState(false)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const element = dialogRef.current
    element.showModal()

    return () => {
      if (element.open) element.close()
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    async function load() {
      setLoading(true)
      setError('')
      setPublication(null)

      try {
        const [item, sent] = await Promise.all([
          exchangeService.getById(
            publicationId,
            controller.signal
          ),
          exchangeRequestService.sent(token),
        ])

        if (!active) return

        if (
          item.status !== 'disponible' ||
          item.owner_id === userId ||
          !['intercambio', 'ambos'].includes(
            item.mode || 'intercambio'
          )
        ) {
          throw new Error(
            'Esta publicaci\u00f3n no admite intercambios actualmente.'
          )
        }

        if (!Array.isArray(sent)) {
          throw new Error(
            'No se pudo verificar el historial de solicitudes.'
          )
        }

        if (sent.some((request) =>
          request.exchange_id === publicationId &&
          request.status === 'pendiente'
        )) {
          throw new Error(
            'Ya tienes una solicitud pendiente para esta prenda.'
          )
        }

        setPublication(item)
      } catch (failure) {
        if (active && failure.name !== 'AbortError') {
          setError(
            failure.message ||
            'No se pudo consultar la publicaci\u00f3n.'
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()

    return () => {
      active = false
      controller.abort()
    }
  }, [token, userId, publicationId, revision])

  function changeBusy(value) {
    setBusy(value)
    onBusyChange?.(value)
  }

  function close() {
    if (!busy) onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      className="commercial-exchange-dialog"
      aria-labelledby="commercial-exchange-title"
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
    >
      <header>
        <h2 id="commercial-exchange-title">
          Solicitud de intercambio
        </h2>

        <button
          type="button"
          disabled={busy}
          onClick={close}
          aria-label="Cerrar solicitud"
        >
          Cerrar
        </button>
      </header>

      {loading && (
        <p role="status">Verificando disponibilidad...</p>
      )}

      {error && (
        <div role="alert">
          <p>{error}</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => setRevision((value) => value + 1)}
          >
            Volver a consultar
          </button>
        </div>
      )}

      {created ? (
        <div role="status">
          <h3>Solicitud enviada correctamente</h3>
          <p>
            Consulta su estado en el panel de intercambios,
            dentro de tus solicitudes enviadas.
          </p>
          <button type="button" onClick={close} disabled={busy}>
            Continuar explorando
          </button>
        </div>
      ) : publication && !loading && !error ? (
        <ExchangeRequestForm
          token={token}
          exchange={publication}
          onBusyChange={changeBusy}
          onCreated={() => setCreated(true)}
          onUnavailable={() => {
            setPublication(null)
            setError(
              'La publicaci\u00f3n ya no est\u00e1 disponible.'
            )
          }}
        />
      ) : null}
    </dialog>
  )
}
