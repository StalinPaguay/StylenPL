import { useEffect, useRef } from 'react';
import MarketplaceCard from './MarketplaceCard';

const STATUS_LABELS = {
  disponible: 'Disponible',
  reservado: 'Reservado',
  intercambiado: 'Intercambiado',
  vendido: 'Vendido',
};

const dateFormatter = new Intl.DateTimeFormat(
  'es-EC',
  {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }
);

function formatPublicationDate(value) {
  if (!value) {
    return 'No registrada';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'No registrada';
  }

  return dateFormatter.format(date);
}

export default function MarketplaceDetails({
  publication,
  currentUserId = null,
  isFavorite = false,
  inCart = false,
  busy = false,
  onClose,
  onAddToCart,
  onExchange,
  onToggleFavorite,
  onTryOn,
}) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);

  const isOpen = Boolean(publication);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog || !isOpen) {
      return;
    }

    const previousFocus = document.activeElement;
    const previousOverflow =
      document.body.style.overflow;

    if (!dialog.open) {
      dialog.showModal();
    }

    document.body.style.overflow = 'hidden';

    closeRef.current?.focus();

    return () => {
      if (dialog.open) {
        dialog.close();
      }

      document.body.style.overflow =
        previousOverflow;

      if (
        previousFocus instanceof HTMLElement &&
        previousFocus.isConnected
      ) {
        previousFocus.focus();
      }
    };
  }, [isOpen]);

  if (!publication) {
    return null;
  }

  const available =
    publication.status === 'disponible';

  const isOwner =
    currentUserId !== null &&
    String(publication.owner_id) ===
      String(currentUserId);

  function handleCancel(event) {
    event.preventDefault();
    onClose?.();
  }

  function handleBackdrop(event) {
    if (event.target !== event.currentTarget) {
      return;
    }

    const bounds =
      event.currentTarget.getBoundingClientRect();

    const outside =
      event.clientX < bounds.left ||
      event.clientX > bounds.right ||
      event.clientY < bounds.top ||
      event.clientY > bounds.bottom;

    if (outside) {
      onClose?.();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="marketplace-details-dialog"
      aria-labelledby="marketplace-details-title"
      onCancel={handleCancel}
      onClick={handleBackdrop}
    >
      <div className="marketplace-details-container">
        <header className="marketplace-details-header">
          <div>
            <span className="marketplace-details-brand">
              STYLENPL MARKETPLACE
            </span>

            <h2 id="marketplace-details-title">
              Detalles de la prenda
            </h2>
          </div>

          <button
            ref={closeRef}
            type="button"
            className="marketplace-details-close"
            aria-label="Cerrar detalles"
            onClick={onClose}
          >
            <span aria-hidden="true">
              {'×'}
            </span>
          </button>
        </header>

        <div className="marketplace-details-body">
          <MarketplaceCard
            publication={publication}
            currentUserId={currentUserId}
            isFavorite={isFavorite}
            inCart={inCart}
            busy={busy}
            onAddToCart={onAddToCart}
            onExchange={onExchange}
            onToggleFavorite={onToggleFavorite}
            onTryOn={onTryOn}
          />

          <section
            className="marketplace-details-information"
            aria-label="Información adicional"
          >
            <h3>Información adicional</h3>

            <dl className="marketplace-details-data">
              <div>
                <dt>Disponibilidad</dt>

                <dd
                  className={
                    available
                      ? 'marketplace-status available'
                      : 'marketplace-status unavailable'
                  }
                >
                  {STATUS_LABELS[publication.status] ??
                    'No disponible'}
                </dd>
              </div>

              <div>
                <dt>Fecha de publicación</dt>

                <dd>
                  {formatPublicationDate(
                    publication.created_at
                  )}
                </dd>
              </div>

              <div>
                <dt>Moneda</dt>
                <dd>Dólares estadounidenses (USD)</dd>
              </div>

              <div>
                <dt>Tipo de publicación</dt>

                <dd>
                  {isOwner
                    ? 'Publicación propia'
                    : 'Publicación del Marketplace'}
                </dd>
              </div>
            </dl>
          </section>

          <aside className="marketplace-details-notice">
            <h3>Consumo responsable</h3>

            <p>
              Comprar o intercambiar prendas de segunda
              mano ayuda a prolongar su vida útil.
            </p>

            <p>
              La disponibilidad se confirmará al
              realizar cada operación.
            </p>

            {['venta', 'ambos'].includes(
              publication.mode
            ) && (
              <p>
                Los pagos de StylenPL son simulados.
                No se realizarán cobros reales.
              </p>
            )}
          </aside>
        </div>

        <footer className="marketplace-details-footer">
          <button
            type="button"
            className="marketplace-details-return"
            onClick={onClose}
          >
            Volver al Marketplace
          </button>
        </footer>
      </div>
    </dialog>
  );
}
