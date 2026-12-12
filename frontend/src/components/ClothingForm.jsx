import { useState } from 'react'
import ClothingImagePicker from './ClothingImagePicker'
import { clothingService } from '../services/clothingService'

const initialForm = {
  name: '',
  category: 'camiseta',
  subcategory: null,
  color: '',
  size: '',
  description: '',
  image_data: null,
  image_side: null,
  image_back: null,
}

export default function ClothingForm(props) {
  const { editingClothing } = props
  const formKey = editingClothing?.id ?? 'new'
  return <ClothingFormFields key={formKey} {...props} />
}

function ClothingFormFields({ token, onCreated, editingClothing, onUpdated, onCancelEdit }) {
  const [form, setForm] = useState(() => editingClothing ? { name: editingClothing.name, category: editingClothing.category, subcategory: editingClothing.subcategory ?? null, color: editingClothing.color, size: editingClothing.size, description: editingClothing.description ?? "", image_data: editingClothing.image_data ?? null,
    image_side: editingClothing.image_side ?? null,
    image_back: editingClothing.image_back ?? null } : { ...initialForm })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [processingViews, setProcessingViews] = useState({})
  const imageProcessing = Object.values(processingViews).some(Boolean)

  async function handleSubmit(event) {
    event.preventDefault()
    if (loading || imageProcessing) return
    setError('')
    setLoading(true)

    try {
      if (editingClothing) {
        const clothing = await clothingService.update(token, editingClothing.id, form)
        onUpdated(clothing)
      } else {
        const clothing = await clothingService.create(token, form)
        onCreated(clothing)
        setForm(initialForm)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  function handleChange(event) {
    const { name, value } = event.target
    setForm((current) => ({
      ...current,
      [name]: name === 'subcategory' ? (value || null) : value,
      ...(name === 'category' ? { subcategory: null } : {}),
    }))
  }

  return (
    <form onSubmit={handleSubmit}>
      <h2>{editingClothing ? 'Editar prenda' : 'Agregar prenda'}</h2>

      <label htmlFor="name">Nombre</label>
      <input id="name" name="name" value={form.name} onChange={handleChange} required />

      <label htmlFor="category">Categoría</label>
      <select id="category" name="category" value={form.category} onChange={handleChange}>
        <option value="camiseta">Camiseta</option>
        <option value="pantalon">Pantalón</option>
        <option value="vestido">Vestido</option>
        <option value="chaqueta">Chaqueta</option>
        <option value="calzado">Calzado</option>
        <option value="accesorio">Accesorio</option>
        <option value="otro">Otro</option>
      </select>

      {form.category === 'accesorio' && (
        <>
          <label htmlFor="subcategory">Tipo de accesorio</label>
          <select
            id="subcategory"
            name="subcategory"
            value={form.subcategory ?? ''}
            onChange={handleChange}
            required
          >
            <option value="">Seleccionar accesorio</option>
            <option value="cadenas">Cadena</option>
            <option value="gorras">Gorra</option>
            <option value="relojes">Reloj</option>
            <option value="gafas">Gafas</option>
            <option value="otros">Otro accesorio</option>
          </select>
        </>
      )}

      <label htmlFor="color">Color</label>
      <input id="color" name="color" value={form.color} onChange={handleChange} required />

      <label htmlFor="size">Talla</label>
      <input id="size" name="size" value={form.size} onChange={handleChange} required />

      <label htmlFor="description">Descripción</label>
      <textarea id="description" name="description" value={form.description} onChange={handleChange} />

      <section className="clothing-multiview">
        <h3>Fotografias de la prenda</h3>
        <p>Agrega fotografias de la prenda desde diferentes perspectivas.</p>

        {[
          { field: 'image_data', label: 'Vista frontal (0 grados)' },
          { field: 'image_side', label: 'Vista lateral (90 grados)' },
          { field: 'image_back', label: 'Vista posterior (180 grados)' },
        ].map(({ field, label }) => (
          <div key={field} className="clothing-view-picker">
            <h4>{label}</h4>
            <ClothingImagePicker
              value={form[field]}
              disabled={loading}
              onProcessingChange={(busy) => {
                setProcessingViews((current) => ({
                  ...current,
                  [field]: busy,
                }))
              }}
              onChange={(imageData) => {
                setForm((current) => ({
                  ...current,
                  [field]: imageData,
                }))
              }}
            />
          </div>
        ))}
      </section>

      {error && <p role="alert">{error}</p>}

      <button type="submit" disabled={loading || imageProcessing}>
        {loading ? 'Guardando...' : editingClothing ? 'Guardar cambios' : 'Guardar prenda'}
      </button>
      {editingClothing && (
        <button
          type="button"
          disabled={loading || imageProcessing}
          onClick={onCancelEdit}
        >
          Cancelar edición
        </button>
      )}
    </form>
  )
}
