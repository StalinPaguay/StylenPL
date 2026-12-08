import { useState } from 'react'

const categoryIcons = {
  camiseta: '\u{1F455}',
  pantalon: '\u{1F456}',
  vestido: '\u{1F457}',
  chaqueta: '\u{1F9E5}',
  calzado: '\u{1F45F}',
  accesorio: '\u{1F45C}',
  otro: '\u267B',
}

export default function ClothingImage({ image, name, category }) {
  const [failedImage, setFailedImage] = useState(null)

  const validImage =
    typeof image === 'string' &&
    /^data:image\/(jpeg|png|webp);base64,/.test(image)

  const showImage = validImage && failedImage !== image

  return (
    <div className="clothing-card-image">
      {showImage ? (
        <img
          src={image}
          alt={name || 'Fotografia de la prenda'}
          loading="lazy"
          decoding="async"
          onError={() => setFailedImage(image)}
        />
      ) : (
        <div className="clothing-card-placeholder">
          <span aria-hidden="true">
            {categoryIcons[category] || categoryIcons.otro}
          </span>
          <small>Sin fotografía</small>
        </div>
      )}
    </div>
  )
}
