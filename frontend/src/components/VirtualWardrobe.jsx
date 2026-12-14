import { useEffect, useState } from 'react'
import ClothingImage from './ClothingImage'
import OutfitBuilder from './OutfitBuilder'
import { outfitService } from '../services/outfitService'
import { OCCASIONS } from '../utils/outfitEngine'
import './VirtualWardrobe.css'

function OutfitCard({
  outfit,
  clothes,
  onEdit,
  onFavorite,
  onDelete,
  busy,
}) {
  const garments = outfit.clothing_ids
    .map(id => clothes.find(item => item.id === id))
    .filter(Boolean)

  const missing = outfit.clothing_ids.length - garments.length

  return (
    <article className="vw-outfit-card">
      <div className="vw-outfit-images">
        {garments.map(item => (
          <ClothingImage
            key={item.id}
            image={item.image_data}
            name={item.name}
            category={item.category}
          />
        ))}

        {garments.length === 0 && (
          <p className="vw-empty">Prendas no disponibles</p>
        )}
      </div>

      <div className="vw-outfit-details">
        <div className="vw-outfit-title">
          <h3>{outfit.name}</h3>

          <button
            type="button"
            className={`vw-heart ${outfit.favorite ? 'vw-heart-active' : ''}`}
            aria-label={outfit.favorite ? 'Quitar favorito' : 'Marcar favorito'}
            aria-pressed={outfit.favorite}
            disabled={busy}
            onClick={() => onFavorite(outfit.id)}
          >
            {outfit.favorite ? '\u2665' : '\u2661'}
          </button>
        </div>

        <div className="vw-tags">
          <span>{OCCASIONS[outfit.occasion] || outfit.occasion}</span>
          <span>{garments.length} prendas</span>
        </div>

        {outfit.description && <p>{outfit.description}</p>}

        {outfit.planned_date && (
          <p className="vw-planned">
            Planificado: {outfit.planned_date}
          </p>
        )}

        {missing > 0 && (
          <p className="vw-warning">
            {missing} prendas no disponibles. Edita el conjunto.
          </p>
        )}

        <div className="vw-actions">
          <button
            type="button"
            className="vw-secondary"
            disabled={busy}
            onClick={() => onEdit(outfit)}
          >
            Editar
          </button>

          <button
            type="button"
            className="vw-danger"
            disabled={busy}
            onClick={() => onDelete(outfit.id)}
          >
            Eliminar
          </button>
        </div>
      </div>
    </article>
  )
}

function Calendar({ outfits, onEdit }) {
  const [month, setMonth] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })

  const year = month.getFullYear()
  const monthIndex = month.getMonth()

  const firstDay = (new Date(year, monthIndex, 1).getDay() + 6) % 7
  const totalDays = new Date(year, monthIndex + 1, 0).getDate()

  const monthLabel = month.toLocaleDateString('es-EC', {
    month: 'long',
    year: 'numeric',
  })

  const dateKey = day =>
    `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`

  const cellCount = Math.ceil((firstDay + totalDays) / 7) * 7

  return (
    <section className="vw-calendar">
      <div className="vw-calendar-header">
        <button
          type="button"
          className="vw-secondary"
          aria-label="Mes anterior"
          onClick={() => setMonth(new Date(year, monthIndex - 1, 1))}
        >
          &larr;
        </button>

        <h3>{monthLabel}</h3>

        <button
          type="button"
          className="vw-secondary"
          aria-label="Mes siguiente"
          onClick={() => setMonth(new Date(year, monthIndex + 1, 1))}
        >
          &rarr;
        </button>
      </div>

      <div className="vw-calendar-scroll">
        <div className="vw-calendar-grid">
          {['Lun', 'Mar', 'Mie', 'Jue', 'Vie', 'Sab', 'Dom'].map(day => (
            <div className="vw-weekday" key={day}>{day}</div>
          ))}

          {Array.from({ length: cellCount }, (_, index) => {
            const day = index - firstDay + 1

            if (day < 1 || day > totalDays) {
              return <div className="vw-day vw-day-empty" key={index} />
            }

            const planned = outfits.filter(
              outfit => outfit.planned_date === dateKey(day)
            )

            return (
              <div className="vw-day" key={index}>
                <strong>{day}</strong>

                {planned.map(outfit => (
                  <button
                    type="button"
                    key={outfit.id}
                    className="vw-calendar-event"
                    onClick={() => onEdit(outfit)}
                    title={outfit.name}
                  >
                    {outfit.name}
                  </button>
                ))}
              </div>
            )
          })}
        </div>
      </div>

      <p className="vw-calendar-help">
        Asigna una fecha al crear o editar un outfit para verlo aqui.
        Selecciona un conjunto del calendario para modificarlo.
      </p>
    </section>
  )
}

export default function VirtualWardrobe({ token, clothes }) {
  const [tab, setTab] = useState('combinar')
  const [outfits, setOutfits] = useState([])
  const [editing, setEditing] = useState(null)
  const [builderKey, setBuilderKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [search, setSearch] = useState('')
  const [occasion, setOccasion] = useState('todas')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true

    outfitService.list(token)
      .then(data => {
        if (active) {
          setOutfits(data)
          setError('')
        }
      })
      .catch(err => {
        if (active) setError(err.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [token, reload])

  const favorites = outfits.filter(item => item.favorite)
  const planned = outfits.filter(item => item.planned_date)

  const visible = outfits.filter(item => {
    return (
      (tab !== 'favoritos' || item.favorite) &&
      (occasion === 'todas' || item.occasion === occasion) &&
      item.name.toLowerCase().includes(search.trim().toLowerCase())
    )
  })

  function handleSaved(outfit) {
    setOutfits(current => [
      outfit,
      ...current.filter(item => item.id !== outfit.id),
    ])

    setEditing(null)
    setBuilderKey(current => current + 1)
    setMessage('Conjunto guardado correctamente.')
    setTab('outfits')
  }

  function handleEdit(outfit) {
    setEditing(outfit)
    setBuilderKey(current => current + 1)
    setMessage('')
    setTab('combinar')
  }

  function handleCancel() {
    setEditing(null)
    setBuilderKey(current => current + 1)
    setTab('outfits')
  }

  async function handleFavorite(id) {
    setBusy(true)
    setError('')
    setMessage('')

    try {
      const result = await outfitService.toggleFavorite(token, id)

      setOutfits(current =>
        current.map(item => item.id === id ? result : item)
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Eliminar este outfit? Tus prendas se conservaran.')) {
      return
    }

    setBusy(true)
    setError('')
    setMessage('')

    try {
      await outfitService.remove(token, id)

      setOutfits(current => current.filter(item => item.id !== id))
      setMessage('Conjunto eliminado. Tus prendas siguen en el armario.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const tabs = [
    ['combinar', 'Combinar prendas'],
    ['outfits', 'Mis outfits'],
    ['favoritos', 'Favoritos'],
    ['calendario', 'Calendario'],
  ]

  return (
    <div className="vw-root">
      <div className="vw-overview">
        <div>
          <small>PRENDAS</small>
          <strong>{clothes.length}</strong>
        </div>
        <div>
          <small>OUTFITS</small>
          <strong>{outfits.length}</strong>
        </div>
        <div>
          <small>FAVORITOS</small>
          <strong>{favorites.length}</strong>
        </div>
        <div>
          <small>PLANIFICADOS</small>
          <strong>{planned.length}</strong>
        </div>
      </div>

      <nav className="vw-tabs" aria-label="Funciones del armario virtual">
        {tabs.map(([id, label]) => (
          <button
            type="button"
            key={id}
            className={tab === id ? 'vw-tab-active' : ''}
            aria-pressed={tab === id}
            disabled={busy}
            onClick={() => {
              setTab(id)
              setMessage('')
            }}
          >
            {label}
          </button>
        ))}
      </nav>

      {error && (
        <div className="vw-error" role="alert">
          {error}
          <button
            type="button"
            className="vw-secondary"
            onClick={() => {
              setLoading(true)
              setReload(value => value + 1)
            }}
          >
            Recargar conjuntos
          </button>
        </div>
      )}

      {message && (
        <div className="vw-success" role="status">{message}</div>
      )}

      {loading && <p>Cargando conjuntos...</p>}

      {tab === 'combinar' && !loading && (
        <OutfitBuilder
          key={builderKey}
          token={token}
          clothes={clothes}
          editingOutfit={editing}
          onSaved={handleSaved}
          onCancel={handleCancel}
        />
      )}

      {['outfits', 'favoritos'].includes(tab) && !loading && (
        <div>
          <div className="vw-section-heading">
            <span className="vw-kicker">TU COLECCION PERSONAL</span>
            <h2>{tab === 'favoritos' ? 'Outfits favoritos' : 'Mis outfits'}</h2>
            <p>Consulta y administra tus combinaciones guardadas.</p>
          </div>

          <div className="vw-gallery-filters">
            <input
              type="search"
              aria-label="Buscar outfits"
              placeholder="Buscar conjuntos..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />

            <select
              aria-label="Filtrar outfits por ocasion"
              value={occasion}
              onChange={event => setOccasion(event.target.value)}
            >
              <option value="todas">Todas las ocasiones</option>
              {Object.entries(OCCASIONS).map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>

            <button
              type="button"
              className="vw-primary"
              onClick={() => {
                setEditing(null)
                setBuilderKey(value => value + 1)
                setTab('combinar')
              }}
            >
              + Nuevo outfit
            </button>
          </div>

          {visible.length === 0 ? (
            <div className="vw-empty">
              <h3>No hay conjuntos para mostrar</h3>
              <p>Crea una combinacion con tus prendas favoritas.</p>
            </div>
          ) : (
            <div className="vw-outfits-grid">
              {visible.map(outfit => (
                <OutfitCard
                  key={outfit.id}
                  outfit={outfit}
                  clothes={clothes}
                  busy={busy}
                  onEdit={handleEdit}
                  onFavorite={handleFavorite}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'calendario' && !loading && (
        <div>
          <div className="vw-section-heading">
            <span className="vw-kicker">ORGANIZA TU SEMANA</span>
            <h2>Calendario de vestimenta</h2>
            <p>Planifica tus conjuntos para diferentes ocasiones.</p>
          </div>

          <Calendar outfits={outfits} onEdit={handleEdit} />
        </div>
      )}
    </div>
  )
}
