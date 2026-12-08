import './CartPage.css';
import { useState } from 'react';

import {
  formatCartPrice,
} from '../services/cartService';

const EMPTY_CART = {
  items: [],
  subtotal_cents: 0,
  currency: 'USD',
};

const IMAGE_PATTERN =
  /^data:image\/(?:jpeg|png|webp);base64,/i;

function CartItemImage({ item }) {
  const [failed, setFailed] = useState(false);

  const validImage =
    typeof item.image_data === 'string' &&
    IMAGE_PATTERN.test(item.image_data);

  if (!validImage || failed) {
    return (
      <div
        className="cart-item-placeholder"
        aria-label="Prenda sin imagen"
      >
        <span aria-hidden="true">
          {'\u{1F455}'}
        </span>
      </div>
    );
  }

  return (
    <img
      className="cart-item-image"
      src={item.image_data}
      alt={item.title}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}

function CartItem({
  item,
  busy,
  onRemove,
}) {
  return (
    <article
      className={
        `cart-item ${
          item.available
            ? ''
            : 'cart-item-unavailable'
        }`
      }
    >
      <div className="cart-item-media">
        <CartItemImage
          key={item.image_data || 'empty'}
          item={item}
        />
      </div>

      <div className="cart-item-information">
        <h3>{item.title}</h3>

        <span
          className={
            `cart-item-status ${
              item.available
                ? 'available'
                : 'unavailable'
            }`
          }
        >
          {item.available
            ? 'Disponible'
            : 'No disponible'}
        </span>

        <p className="cart-item-quantity">
          Cantidad: 1 unidad
        </p>

        <strong className="cart-item-price">
          {formatCartPrice(item.price_cents)}
        </strong>

        {!item.available && (
          <p className="cart-item-warning">
            Esta prenda ya no puede comprarse.
          </p>
        )}
      </div>

      <button
        type="button"
        className="cart-remove-button"
        disabled={busy || !onRemove}
        aria-label={
          `Eliminar ${item.title} del carrito`
        }
        onClick={() =>
          onRemove?.(item.publication_id)
        }
      >
        <span aria-hidden="true">
          {'\u{1F5D1}'}
        </span>

        <span>Eliminar</span>
      </button>
    </article>
  );
}

export default function CartPage({
  cart = EMPTY_CART,
  loading = false,
  busy = false,
  error = '',
  notice = '',
  onRefresh,
  onRemove,
  onClear,
  onContinueShopping,
  onCheckout,
}) {
  const [confirmClear, setConfirmClear] =
    useState(false);

  const items = cart.items;

  const availableItems = items.filter(
    (item) => item.available
  );

  const unavailableCount =
    items.length - availableItems.length;

  const hasUnavailable =
    unavailableCount > 0;

  const canCheckout =
    availableItems.length > 0 &&
    !hasUnavailable &&
    !loading &&
    !busy &&
    !error &&
    typeof onCheckout === 'function';

  async function handleClear() {
    if (busy || !onClear) {
      return;
    }

    setConfirmClear(false);

    await onClear();
  }

  return (
    <main
      className="cart-page"
      aria-busy={loading || busy}
    >
      <section className="cart-hero">
        <div className="cart-hero-content">
          <span className="cart-eyebrow">
            STYLENPL MARKETPLACE
          </span>

          <h1>Mi carrito de compras</h1>

          <p>
            Elige prendas con una segunda vida
            y construye un estilo responsable.
          </p>
        </div>

        <div
          className="cart-hero-icon"
          aria-hidden="true"
        >
          {'\u{1F6D2}'}
        </div>
      </section>

      {error && (
        <div
          className="cart-error"
          role="alert"
        >
          <p>{error}</p>

          {onRefresh && (
            <button
              type="button"
              disabled={loading || busy}
              onClick={onRefresh}
            >
              Reintentar
            </button>
          )}
        </div>
      )}

      {notice && (
        <div
          className="cart-notice"
          role="status"
          aria-live="polite"
        >
          {notice}
        </div>
      )}

      {loading && (
        <div
          className="cart-loading"
          role="status"
        >
          <span
            className="cart-spinner"
            aria-hidden="true"
          />

          <p>Cargando tu carrito...</p>
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <section className="cart-empty">
          <span
            className="cart-empty-icon"
            aria-hidden="true"
          >
            {'\u{1F6CD}'}
          </span>

          <h2>Tu carrito est\u00e1 vac\u00edo</h2>

          <p>
            Explora el Marketplace y encuentra
            prendas que quieras incorporar
            a tu armario.
          </p>

          {onContinueShopping && (
            <button
              type="button"
              className="cart-primary-button"
              onClick={onContinueShopping}
            >
              Explorar Marketplace
            </button>
          )}
        </section>
      )}

      {!loading && items.length > 0 && (
        <div className="cart-layout">
          <section className="cart-products">
            <div className="cart-products-header">
              <div>
                <h2>Mis prendas seleccionadas</h2>

                <p>
                  {items.length} de 50 prendas
                </p>
              </div>

              <div className="cart-header-actions">
                {onRefresh && (
                  <button
                    type="button"
                    className="cart-secondary-button"
                    disabled={busy}
                    onClick={onRefresh}
                  >
                    Actualizar
                  </button>
                )}

                {onClear && (
                  <button
                    type="button"
                    className="cart-clear-button"
                    disabled={busy}
                    onClick={() =>
                      setConfirmClear(true)
                    }
                  >
                    Vaciar carrito
                  </button>
                )}
              </div>
            </div>

            {hasUnavailable && (
              <div
                className="cart-availability-warning"
                role="status"
              >
                <strong>
                  Hay {unavailableCount}{' '}
                  {unavailableCount === 1
                    ? 'prenda no disponible'
                    : 'prendas no disponibles'}.
                </strong>

                <p>
                  Elimina los art\u00edculos no
                  disponibles antes de continuar.
                </p>
              </div>
            )}

            <div className="cart-items-list">
              {items.map((item) => (
                <CartItem
                  key={item.publication_id}
                  item={item}
                  busy={busy}
                  onRemove={onRemove}
                />
              ))}
            </div>

            {onContinueShopping && (
              <button
                type="button"
                className="cart-continue-button"
                disabled={busy}
                onClick={onContinueShopping}
              >
                {'\u2190'} Seguir explorando
              </button>
            )}
          </section>

          <aside className="cart-summary">
            <h2>Resumen de compra</h2>

            <div className="cart-summary-row">
              <span>Prendas seleccionadas</span>
              <strong>{items.length}</strong>
            </div>

            <div className="cart-summary-row">
              <span>Prendas disponibles</span>
              <strong>
                {availableItems.length}
              </strong>
            </div>

            <div className="cart-summary-row">
              <span>Subtotal</span>

              <strong>
                {formatCartPrice(
                  cart.subtotal_cents
                )}
              </strong>
            </div>

            <div className="cart-summary-total">
              <span>Total de prendas</span>

              <strong>
                {formatCartPrice(
                  cart.subtotal_cents
                )}
              </strong>
            </div>

            <p className="cart-summary-currency">
              Valores expresados en USD.
            </p>

            {onCheckout ? (
              <button
                type="button"
                className="cart-checkout-button"
                disabled={!canCheckout}
                onClick={() => onCheckout(cart)}
              >
                Continuar al pago simulado
              </button>
            ) : (
              <p className="cart-checkout-pending">
                El proceso de pedidos se encuentra
                en desarrollo.
              </p>
            )}

            <div className="cart-security-notice">
              <strong>
                {'\u{1F6E1}'} Compra simulada
              </strong>

              <p>
                Plataforma acad\u00e9mica.
                No se realizar\u00e1n cobros reales
                ni se solicitar\u00e1n datos bancarios.
              </p>
            </div>

            <p className="cart-reservation-notice">
              Agregar una prenda al carrito no
              garantiza su reserva. El precio y
              la disponibilidad se verificar\u00e1n
              al confirmar el pedido.
            </p>
          </aside>
        </div>
      )}

      {confirmClear && (
        <section
          className="cart-confirmation"
          aria-labelledby="cart-confirmation-title"
        >
          <h2 id="cart-confirmation-title">
            {'\u00bf'}Vaciar tu carrito?
          </h2>

          <p>
            Se eliminar\u00e1n todas las prendas
            seleccionadas de tu carrito.
            Las publicaciones originales
            no se modificar\u00e1n.
          </p>

          <div className="cart-confirmation-actions">
            <button
              type="button"
              className="cart-secondary-button"
              onClick={() =>
                setConfirmClear(false)
              }
            >
              Cancelar
            </button>

            <button
              type="button"
              className="cart-danger-button"
              disabled={busy || !onClear}
              onClick={handleClear}
            >
              Confirmar vaciado
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
