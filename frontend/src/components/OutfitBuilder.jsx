import { useState } from 'react'
import ClothingImage from './ClothingImage'
import { outfitService } from '../services/outfitService'
import {
  CATEGORIES,
  OCCASIONS,
  canCombine,
  generateOutfit,
} from '../utils/outfitEngine'
import './VirtualWardrobe.css'

export default function OutfitBuilder({
  token,
  clothes,
  editingOutfit,
  onSaved,
  onCancel,
}) {
  const [selectedIds, setSelectedIds] = useState(
    editingOutfit?.clothing_ids || []
  )
  const [fixedIds, setFixedIds] = useState(
    editingOutfit?.clothing_ids || []
  )

  const [name, setName] = useState(editingOutfit?.name || '')
  const [occasion, setOccasion] = useState(
    editingOutfit?.occasion || 'casual'
  )
  const [description, setDescription] = useState(
    editingOutfit?.description || ''
  )
  const [plannedDate, setPlannedDate] = useState(
    editingOutfit?.planned_date || ''
  )
  const [favorite, setFavorite] = useState(
    editingOutfit?.favorite || false
  )
  const [category, setCategory] = useState('todas')
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const selected = selectedIds
    .map(id => clothes.find(item => item.id === id))
    .filter(Boolean)

  const missingCount = selectedIds.length - selected.length

  const filtered = clothes.filter(item => {
    const text = `${item.name} ${item.color} ${item.category}`
      .toLowerCase()

    return (
      (category === 'todas' || item.category === category) &&
      text.includes(search.trim().toLowerCase())
    )
  })

  function toggleClothing(clothing) {
    setError('')

    if (selectedIds.includes(clothing.id)) {
      setFixedIds(current =>
        current.filter(id => id !== clothing.id)
      )

      setSelectedIds(current =>
        current.filter(id => id !== clothing.id)
      )
      return
    }

    if (!canCombine(selected, clothing)) {
      setError(
        'Esta prenda no es compatible con la seleccion actual. Retira primero la prenda de la misma categoria.'
      )
      return
    }

    setFixedIds(current => [...current, clothing.id])

    setSelectedIds(current => [
      ...current.filter(id => clothes.some(item => item.id === id)),
      clothing.id,
    ])
  }

  function handleGenerate() {
    const suggestion = generateOutfit(clothes, occasion, fixedIds)

    if (suggestion.length < 2) {
      setError(
        'Necesitas mas prendas compatibles para generar un conjunto.'
      )
      return
    }

    setSelectedIds(suggestion.map(item => item.id))
    setError('')

    if (!name.trim()) {
      setName(`Outfit ${OCCASIONS[occasion]}`)
    }
  }

  async function handleSave(event) {
    event.preventDefault()
    setError('')

    if (name.trim().length < 2) {
      setError('Escribe un nombre para tu conjunto.')
      return
    }

    if (selected.length < 2) {
      setError('Selecciona al menos dos prendas.')
      return
    }

    setSaving(true)

    const payload = {
      name: name.trim(),
      clothing_ids: selected.map(item => item.id),
      occasion,
      description: description.trim(),
      favorite,
      planned_date: plannedDate || null,
    }

    try {
      const result = editingOutfit
        ? await outfitService.update(token, editingOutfit.id, payload)
        : await outfitService.create(token, payload)

      onSaved(result)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="vw-builder">
      <div className="vw-section-heading">
        <span className="vw-kicker">ESTUDIO DE ESTILO PERSONAL</span>
        <h2>{editingOutfit ? 'Editar conjunto' : 'Crea tu outfit'}</h2>
        <p>
          Combina las prendas de tu armario y descubre nuevas formas
          de utilizar tu ropa.
        </p>
      </div>

      {error && (
        <div className="vw-error" role="alert">{error}</div>
      )}

      <fieldset disabled={saving} className="vw-fieldset">
        <div className="vw-builder-grid">
          <section className="vw-panel">
            <div className="vw-panel-heading">
              <h3>Tu coleccion</h3>
              <span>{clothes.length} prendas</span>
            </div>

            <div className="vw-filters">
              <input
                type="search"
                aria-label="Buscar prendas"
                placeholder="Buscar por nombre o color"
                value={search}
                onChange={event => setSearch(event.target.value)}
              />

              <select
                aria-label="Filtrar categoria"
                value={category}
                onChange={event => setCategory(event.target.value)}
              >
                <option value="todas">Todas las categorias</option>
                {Object.entries(CATEGORIES).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            </div>

            <div className="vw-catalog">
              {filtered.map(clothing => {
                const active = selectedIds.includes(clothing.id)

                return (
                  <button
                    type="button"
                    key={clothing.id}
                    className={`vw-garment ${active ? 'vw-selected' : ''}`}
                    aria-pressed={active}
                    onClick={() => toggleClothing(clothing)}
                  >
                    <ClothingImage
                      image={clothing.image_data}
                      name={clothing.name}
                      category={clothing.category}
                    />
                    <strong>{clothing.name}</strong>
                    <small>{clothing.color}</small>
                    <span className="vw-select-label">
                      {active
                        ? fixedIds.includes(clothing.id)
                          ? 'Elegida por ti'
                          : 'Sugerida'
                        : '+ Combinar'}
                    </span>
                  </button>
                )
              })}

              {filtered.length === 0 && (
                <p className="vw-empty">
                  No hay prendas para mostrar.
                </p>
              )}
            </div>
          </section>

          <section className="vw-panel">
            <div className="vw-panel-heading">
              <h3>Vista de tu conjunto</h3>
              <span>{selected.length}/10 prendas</span>
            </div>

            <div className="vw-canvas">
              {selected.length === 0 ? (
                <div className="vw-empty-canvas">
                  <span aria-hidden="true">{'\u2727'}</span>
                  <h3>Tu estilo comienza aqui</h3>
                  <p>Selecciona prendas o genera una combinacion.</p>
                </div>
              ) : (
                <div className="vw-flatlay">
                  {Object.entries(CATEGORIES).map(([key, label]) => {
                    const items = selected.filter(
                      item => item.category === key
                    )

                    if (!items.length) return null

                    return (
                      <div key={key} className={`vw-slot vw-slot-${key}`}>
                        <small>{label}</small>
                        {items.map(item => (
                          <div className="vw-preview-item" key={item.id}>
                            <ClothingImage
                              image={item.image_data}
                              name={item.name}
                              category={item.category}
                            />
                            <strong>{item.name}</strong>
                            <small className={
                              fixedIds.includes(item.id)
                                ? 'vw-origin vw-origin-fixed'
                                : 'vw-origin vw-origin-suggested'
                            }>
                              {fixedIds.includes(item.id)
                                ? 'Elegida por ti'
                                : 'Sugerida'}
                            </small>
                            {!fixedIds.includes(item.id) && (
                              <button
                                type="button"
                                className="vw-secondary"
                                onClick={() => setFixedIds(current =>
                                  [...new Set([...current, item.id])]
                                )}
                              >
                                Fijar prenda
                              </button>
                            )}
                            <button
                              type="button"
                              className="vw-remove"
                              aria-label={`Retirar ${item.name}`}
                              onClick={() => toggleClothing(item)}
                            >
                              &times;
                            </button>
                          </div>
                        ))}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {missingCount > 0 && (
              <p className="vw-warning">
                Hay {missingCount} prendas que ya no estan disponibles.
                Se excluiran al guardar.
              </p>
            )}

            <div className="vw-actions">
              <button
                type="button"
                className="vw-primary"
                onClick={handleGenerate}
              >
                {fixedIds.length
                  ? 'Completar combinacion'
                  : 'Generar combinacion'}
              </button>
              <button
                type="button"
                className="vw-secondary"
                onClick={() => {
                  setSelectedIds([])
                  setFixedIds([])
                  setError('')
                }}
              >
                Limpiar
              </button>
            </div>

            <form className="vw-form" onSubmit={handleSave}>
              <label>
                Nombre del outfit
                <input
                  value={name}
                  maxLength={100}
                  minLength={2}
                  required
                  placeholder="Ej. Mi conjunto casual"
                  onChange={event => setName(event.target.value)}
                />
              </label>

              <label>
                Ocasion
                <select
                  value={occasion}
                  onChange={event => setOccasion(event.target.value)}
                >
                  {Object.entries(OCCASIONS).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
              </label>

              <label>
                Fecha planificada (opcional)
                <input
                  type="date"
                  value={plannedDate}
                  onChange={event => setPlannedDate(event.target.value)}
                />
              </label>

              <label>
                Notas del conjunto
                <textarea
                  rows={3}
                  maxLength={500}
                  value={description}
                  placeholder="Agrega una descripcion..."
                  onChange={event => setDescription(event.target.value)}
                />
              </label>

              <label className="vw-checkbox">
                <input
                  type="checkbox"
                  checked={favorite}
                  onChange={event => setFavorite(event.target.checked)}
                />
                Guardar como favorito
              </label>

              <div className="vw-actions">
                <button
                  type="submit"
                  className="vw-primary"
                  disabled={saving || selected.length < 2}
                >
                  {saving ? 'Guardando...' : 'Guardar outfit'}
                </button>

                {editingOutfit && (
                  <button
                    type="button"
                    className="vw-secondary"
                    onClick={onCancel}
                  >
                    Cancelar edicion
                  </button>
                )}
              </div>
            </form>
          </section>
        </div>
      </fieldset>
    </section>
  )
}
