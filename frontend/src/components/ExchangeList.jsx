import { useState } from 'react'
import FeedbackMessage from './FeedbackMessage'
import ClothingImage from './ClothingImage'
import { exchangeService } from '../services/exchangeService'


const MODE_LABELS = {
  intercambio: 'Intercambio',
  venta: 'Venta',
  ambos: 'Venta e intercambio',
}

const CONDITION_LABELS = {
  nuevo: 'Nueva',
  como_nuevo: 'Como nueva',
  muy_bueno: 'Muy buena',
  bueno: 'Buena',
  aceptable: 'Aceptable',
}

const STATUS_LABELS = {
  disponible: 'Disponible',
  reservado: 'Reservado',
  intercambiado: 'Intercambiado',
  vendido: 'Vendido',
  cancelado: 'Cancelado',
}

const PRICE_FORMAT = new Intl.NumberFormat('es-EC', {
  style: 'currency',
  currency: 'USD',
})

export default function ExchangeList({
  token,
  exchanges,
  onDeleted,
  onUpdated,
  onEdit,
}) {
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function handleComplete(exchangeId) {
    if (!window.confirm('¿Confirmas que este intercambio se ha completado?')) {
      return
    }

    setError('')
    setSuccess('')
    setBusyId(exchangeId)

    try {
      const updated = await exchangeService.complete(token, exchangeId)

      try {
        await onUpdated(updated)
        setSuccess('Intercambio finalizado correctamente.')
      } catch {
        setError(
          'El intercambio se completó correctamente, pero no se pudo actualizar el historial. ' +
          'Utiliza "Actualizar solicitudes" para consultar su estado.'
        )
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }
  async function handleDelete(exchangeId) {
    if (!window.confirm('¿Deseas eliminar esta publicación?')) return

    setError('')
    setSuccess('')
    setBusyId(exchangeId)

    try {
      await exchangeService.remove(token, exchangeId)

      try {
        await onDeleted(exchangeId)
        setSuccess('Publicación eliminada correctamente.')
      } catch {
        setError(
          'La publicación fue eliminada, pero no se pudo actualizar el historial. ' +
          'Utiliza "Actualizar solicitudes" para consultar su estado.'
        )
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section>
      <h2>Mis publicaciones</h2>

      <FeedbackMessage type="error" message={error} />
      <FeedbackMessage type="success" message={success} />

      {exchanges.length === 0 ? (
        <p>No tienes prendas publicadas.</p>
      ) : (
        <ul className="exchange-photo-grid">
          {exchanges.map((exchange) => (
            <li key={exchange.id} className="exchange-photo-card">
              <ClothingImage
                image={exchange.image_data}
                name={exchange.title}
                category={exchange.clothing_category}
              />

              <div className="exchange-photo-details">
                {exchange.clothing_category && (
                  <span className="clothing-category-label">
                    {exchange.clothing_category}
                  </span>
                )}
              <button
                type="button"
                disabled={busyId !== null || exchange.status !== 'disponible'}
                title={
                  exchange.status !== 'disponible'
                    ? 'Solo se pueden editar publicaciones disponibles'
                    : 'Editar publicación'
                }
                onClick={() => onEdit(exchange)}
              >
                Editar publicación
              </button>
              <strong>{exchange.title}</strong>
              <p>{exchange.description}</p>

              <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-3">
                <p>
                  <strong>Modalidad: </strong>
                  {MODE_LABELS[exchange.mode || 'intercambio']}
                </p>

                <p>
                  <strong>Condición: </strong>
                  {CONDITION_LABELS[exchange.condition || 'bueno']}
                </p>

                {['venta', 'ambos'].includes(exchange.mode) &&
                  Number.isInteger(exchange.price_cents) && (
                    <p className="text-lg font-bold text-emerald-800">
                      {PRICE_FORMAT.format(exchange.price_cents / 100)}
                    </p>
                  )}
              </div>



              <p className="text-sm text-stone-600">
                Estado: {
                  STATUS_LABELS[exchange.status] ||
                  exchange.status
                }
              </p>

              {exchange.status === 'reservado' &&
                ['intercambio', 'ambos'].includes(
                  exchange.mode || 'intercambio'
                ) && (
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => handleComplete(exchange.id)}
                  className="rounded-lg bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {busyId === exchange.id
                    ? 'Finalizando...'
                    : 'Marcar como intercambiado'}
                </button>
              )}
              <button
                type="button"

                onClick={() => handleDelete(exchange.id)}
                disabled={busyId !== null || exchange.status !== 'disponible'}
                title={
                  exchange.status !== 'disponible'
                    ? 'Solo se pueden eliminar publicaciones disponibles'
                    : 'Eliminar publicación'
                }
              >
                {busyId === exchange.id
                  ? 'Procesando...'
                  : 'Eliminar publicación'}
              </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
