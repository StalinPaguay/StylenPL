import { useState } from 'react';

const MODE_LABELS = {
  venta: 'Venta',
  intercambio: 'Intercambio',
  ambos: 'Venta e intercambio',
};

const CONDITION_LABELS = {
  nuevo: 'Nuevo',
  como_nuevo: 'Como nuevo',
  muy_bueno: 'Muy bueno',
  bueno: 'Bueno',
  aceptable: 'Aceptable',
};

const CATEGORY_LABELS = {
  camiseta: 'Camiseta',
  pantalon: 'Pantalón',
  vestido: 'Vestido',
  chaqueta: 'Chaqueta',
  calzado: 'Calzado',
  accesorio: 'Accesorio',
  otro: 'Otra prenda',
};

const CATEGORY_ICONS = {
  camiseta: '\u{1F455}',
  pantalon: '\u{1F456}',
  vestido: '\u{1F457}',
  chaqueta: '\u{1F9E5}',
  calzado: '\u{1F45F}',
  accesorio: '\u{1F45C}',
  otro: '\u{1F9FA}',
};

const priceFormatter = new Intl.NumberFormat(
  'es-EC',
  {
    style: 'currency',
    currency: 'USD',
  }
);

function MarketplaceImage({ publication }) {
  const [failed, setFailed] = useState(false);

  const category = publication.clothing_category;

  const validImage =
    typeof publication.image_data === 'string' &&
    /^data:image\/(?:jpeg|png|webp);base64,/i.test(
      publication.image_data
    );

  if (validImage && !failed) {
    return (
      <img
        className="marketplace-card-image"
        src={publication.image_data}
        alt={publication.title}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <div
      className="marketplace-card-placeholder"
      role="img"
      aria-label="Fotografía no disponible"
    >
      <span aria-hidden="true">
        {CATEGORY_ICONS[category] ??
          CATEGORY_ICONS.otro}
      </span>

      <small>Sin fotografía</small>
    </div>
  );
}

export default function MarketplaceCard({
  publication,
  currentUserId = null,
  isFavorite = false,
  inCart = false,
  busy = false,
  onDetails,
  onAddToCart,
  onExchange,
  onToggleFavorite,
  onTryOn,
}) {
  const mode = publication.mode ?? 'intercambio';

  const condition =
    publication.condition ?? 'bueno';

  const available =
    publication.status === 'disponible';

  const isOwner =
    currentUserId !== null &&
    String(publication.owner_id) ===
      String(currentUserId);

  const validPrice =
    Number.isSafeInteger(publication.price_cents) &&
    publication.price_cents > 0;

  const canBuy =
    ['venta', 'ambos'].includes(mode) &&
    validPrice;

  const canExchange =
    ['intercambio', 'ambos'].includes(mode);

  const canInteract =
    available && !isOwner && !busy;

  const category =
    CATEGORY_LABELS[publication.clothing_category] ??
    'Prenda';

  return (
    <article
      className="marketplace-card"
      aria-label={publication.title}
    >
      <div className="marketplace-card-media">
        <MarketplaceImage
          key={publication.image_data ?? publication.id}
          publication={publication}
        />

        <span
          className={
            `marketplace-card-mode mode-${mode}`
          }
        >
          {MODE_LABELS[mode] ?? 'Publicación'}
        </span>

        {onToggleFavorite && !isOwner && (
          <button
            type="button"
            className={
              isFavorite
                ? 'marketplace-favorite active'
                : 'marketplace-favorite'
            }
            aria-pressed={isFavorite}
            aria-label={
              isFavorite
                ? 'Quitar de favoritos'
                : 'Guardar en favoritos'
            }
            disabled={busy}
            onClick={() =>
              onToggleFavorite(publication)
            }
          >
            <span aria-hidden="true">
              {isFavorite ? '♥' : '♡'}
            </span>
          </button>
        )}
      </div>

      <div className="marketplace-card-content">
        <span className="marketplace-card-category">
          {category}
        </span>

        <h3 className="marketplace-card-title">
          {publication.title}
        </h3>

        <div className="marketplace-card-attributes">
          {publication.clothing_size && (
            <span>
              Talla: {publication.clothing_size}
            </span>
          )}

          {publication.clothing_color && (
            <span>
              Color: {publication.clothing_color}
            </span>
          )}
        </div>

        <span className="marketplace-card-condition">
          {CONDITION_LABELS[condition] ??
            'No especificado'}
        </span>

        <p className="marketplace-card-description">
          {publication.description}
        </p>

        <div className="marketplace-card-price">
          {canBuy
            ? priceFormatter.format(
                publication.price_cents / 100
              )
            : canExchange
              ? 'Intercambio'
              : 'Precio no disponible'}
        </div>

        {!available && (
          <p className="marketplace-card-unavailable">
            Prenda no disponible
          </p>
        )}

        {isOwner && (
          <p className="marketplace-card-owner">
            Tu publicación
          </p>
        )}

        <div className="marketplace-card-actions">
          {canBuy && !isOwner && onAddToCart && (
            <button
              type="button"
              className="marketplace-buy-button"
              disabled={!canInteract || inCart}
              onClick={() =>
                onAddToCart(publication)
              }
            >
              {inCart
                ? 'En el carrito'
                : 'Añadir al carrito'}
            </button>
          )}

          {canExchange && !isOwner && onExchange && (
            <button
              type="button"
              className="marketplace-exchange-button"
              disabled={!canInteract}
              onClick={() =>
                onExchange(publication)
              }
            >
              Solicitar intercambio
            </button>
          )}

          {onTryOn && (
            <button
              type="button"
              className="marketplace-studio-button"
              disabled={!available || busy}
              onClick={() =>
                onTryOn(publication)
              }
            >
              Probar en Studio
            </button>
          )}

          {onDetails && (
            <button
              type="button"
              className="marketplace-details-button"
              onClick={() =>
                onDetails(publication)
              }
            >
              Ver detalles
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
