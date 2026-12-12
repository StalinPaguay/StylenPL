import { useRef, useState } from 'react'
import FeedbackMessage from './FeedbackMessage'
import { exchangeService, exchangeEditService } from '../services/exchangeService'

export default function ExchangeForm(props) {
  const { editingExchange } = props

  return (
    <ExchangeFormFields
      key={editingExchange?.id ?? 'new'}
      {...props}
    />
  )
}

function ExchangeFormFields({
  token,
  clothes,
  myExchanges = [],
  onCreated,
  onUpdated,
  editingExchange,
  onCancelEdit,
}) {
  const publishedClothingIds = new Set(
    myExchanges
      .filter((exchange) =>
        ['disponible', 'reservado', 'vendido'].includes(exchange.status)
      )
      .map((exchange) => exchange.clothing_id)
  )

  const availableClothes = clothes.filter(
    (clothing) =>
      clothing.id === editingExchange?.clothing_id ||
      !publishedClothingIds.has(clothing.id)
  )

  const [form, setForm] = useState(() => ({
    clothing_id: editingExchange?.clothing_id ?? '',
    title: editingExchange?.title ?? '',
    description: editingExchange?.description ?? '',
    mode: editingExchange?.mode ?? 'intercambio',
    condition: editingExchange?.condition ?? 'bueno',
    price: Number.isInteger(editingExchange?.price_cents)
      ? (editingExchange.price_cents / 100).toFixed(2)
      : '',
  }))
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)
  const submitting = useRef(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting.current) return
    setError('')
    setSuccess('')

    const title = form.title.trim()
    const description = form.description.trim()

    if (!form.clothing_id) {
      setError('Selecciona una prenda.')
      return
    }

    if (title.length < 5) {
      setError('El título debe tener al menos 5 caracteres.')
      return
    }

    if (title.length > 120) {
      setError('El título no puede superar los 120 caracteres.')
      return
    }

    if (description.length < 10) {
      setError('La descripción debe tener al menos 10 caracteres.')
      return
    }

    if (description.length > 500) {
      setError('La descripción no puede superar los 500 caracteres.')
      return
    }


    if (!['venta', 'intercambio', 'ambos'].includes(form.mode)) {
      setError('Selecciona una modalidad válida.')
      return
    }

    if (![
      'nuevo',
      'como_nuevo',
      'muy_bueno',
      'bueno',
      'aceptable',
    ].includes(form.condition)) {
      setError('Selecciona una condición válida.')
      return
    }

    let priceCents = null

    if (form.mode !== 'intercambio') {
      const rawPrice = form.price.trim().replace(',', '.')

      if (!/^\d{1,5}(\.\d{1,2})?$/.test(rawPrice)) {
        setError('Ingresa un precio con hasta dos decimales.')
        return
      }

      const [whole, fraction = ''] = rawPrice.split('.')

      priceCents =
        Number(whole) * 100 +
        Number(fraction.padEnd(2, '0'))

      if (
        !Number.isSafeInteger(priceCents) ||
        priceCents < 1 ||
        priceCents > 1000000
      ) {
        setError('El precio debe estar entre $0.01 y $10,000.00.')
        return
      }
    }

    const commercialData = {
      title,
      description,
      mode: form.mode,
      condition: form.condition,
      price_cents: priceCents,
    }

    submitting.current = true

    setLoading(true)

    try {
      if (editingExchange) {
        const updated = await exchangeEditService.update(
          token,
          editingExchange.id,
          commercialData
        )
        onUpdated(updated)
        onCancelEdit()
        return
      }

      const exchange = await exchangeService.create(token, {
        clothing_id: form.clothing_id,
        ...commercialData,
      })
      onCreated(exchange)
      setForm({
        clothing_id: '',
        title: '',
        description: '',
        mode: 'intercambio',
        condition: 'bueno',
        price: '',
      })
      setSuccess('Prenda publicada correctamente.')
    } catch (err) {
      setError(err.message)
    } finally {
      submitting.current = false
      setLoading(false)
    }
  }

  function handleChange(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  return (
    <section>
      <h2>{editingExchange ? 'Editar publicación' : 'Publicar prenda'}</h2>

      <FeedbackMessage type="error" message={error} />
      <FeedbackMessage type="success" message={success} />

      <form onSubmit={handleSubmit}>
        <label htmlFor="exchange-clothing">Prenda</label>
        <select
          id="exchange-clothing"
          name="clothing_id"
          value={form.clothing_id}
          onChange={handleChange}
          disabled={loading || Boolean(editingExchange)}
          required
        >
          <option value="">Selecciona una prenda</option>
          {availableClothes.map((clothing) => (
            <option key={clothing.id} value={clothing.id}>
              {clothing.name}
            </option>
          ))}
        </select>

        <label htmlFor="exchange-title">Título</label>
        <input
          id="exchange-title"
          name="title"
          minLength={5}
          maxLength={120}
          value={form.title}
          onChange={handleChange}
          disabled={loading}
          required
        />
        <small>{form.title.length}/120 caracteres</small>

        <label htmlFor="exchange-description">Descripción</label>
        <textarea
          id="exchange-description"
          name="description"
          minLength={10}
          required
          maxLength={500}
          value={form.description}
          onChange={handleChange}
          disabled={loading}
        />
        <small>{form.description.length}/500 caracteres</small>


        <label htmlFor="exchange-mode">
          Modalidad de publicación
        </label>

        <select
          id="exchange-mode"
          name="mode"
          value={form.mode}
          onChange={handleChange}
          disabled={loading}
          required
        >
          <option value="intercambio">
            Solo intercambio
          </option>
          <option value="venta">
            Solo venta
          </option>
          <option value="ambos">
            Venta e intercambio
          </option>
        </select>

        <label htmlFor="exchange-condition">
          Condición de la prenda
        </label>

        <select
          id="exchange-condition"
          name="condition"
          value={form.condition}
          onChange={handleChange}
          disabled={loading}
          required
        >
          <option value="nuevo">Nueva</option>
          <option value="como_nuevo">Como nueva</option>
          <option value="muy_bueno">Muy buena</option>
          <option value="bueno">Buena</option>
          <option value="aceptable">Aceptable</option>
        </select>

        {form.mode !== 'intercambio' ? (
          <>
            <label htmlFor="exchange-price">
              Precio de venta (USD)
            </label>

            <input
              id="exchange-price"
              name="price"
              type="text"
              inputMode="decimal"
              maxLength={8}
              placeholder="15.00"
              value={form.price}
              onChange={handleChange}
              disabled={loading}
              aria-describedby="exchange-price-help"
              required
            />

            <small id="exchange-price-help">
              Precio entre $0.01 y $10,000.00.
              Los pagos son simulados.
            </small>
          </>
        ) : (
          <p>
            Esta publicación admite intercambios sin precio
            de venta.
          </p>
        )}

        <button type="submit" disabled={loading || (!editingExchange && availableClothes.length === 0)}>
          {loading ? 'Guardando...' : editingExchange ? 'Guardar cambios' : 'Publicar prenda'}
        </button>
        {editingExchange && (
          <button
            type="button"
            onClick={onCancelEdit}
            disabled={loading}
          >
            Cancelar edición
          </button>
        )}
      </form>

      {clothes.length === 0 && (
        <FeedbackMessage
          type="info"
          message="Agrega una prenda a tu armario antes de publicar."
        />
      )}
    </section>
  )
}
