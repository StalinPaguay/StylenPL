import './CheckoutPage.css';
import CheckoutRecovery from '../components/checkout/CheckoutRecovery';
import { useState } from 'react';

import {
  PAYMENT_METHODS,
  formatCheckoutPrice,
} from '../services/checkoutService';

const EMPTY_CART = Object.freeze({
  items: [],
  subtotal_cents: 0,
  currency: 'USD',
});

const PAYMENT_ICONS = Object.freeze({
  tarjeta_simulada: '\u{1F4B3}',
  transferencia_simulada: '\u{1F3E6}',
  efectivo_simulado: '\u{1F4B5}',
});

function CheckoutProgress() {
  return (
    <nav
      className="checkout-progress"
      aria-label="Progreso de compra"
    >
      <ol>
        <li className="checkout-progress-complete">
          <span aria-hidden="true">{'✓'}</span>
          Carrito
        </li>

        <li aria-current="step">
          <span>2</span>
          Pago
        </li>

        <li>
          <span>3</span>
          Confirmación
        </li>
      </ol>
    </nav>
  );
}

function CheckoutItemImage({ item }) {
  const [failed, setFailed] = useState(false);

  const validImage = (
    typeof item.image_data === 'string' &&
    /^data:image\/(?:jpeg|png|webp);base64,/i.test(
      item.image_data
    )
  );

  if (!validImage || failed) {
    return (
      <div
        className="checkout-item-placeholder"
        aria-hidden="true"
      >
        {'\u{1F455}'}
      </div>
    );
  }

  return (
    <img
      className="checkout-item-image"
      src={item.image_data}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}

function CheckoutItem({ item }) {
  return (
    <li className="checkout-item">
      <CheckoutItemImage item={item} />

      <div className="checkout-item-information">
        <h3>{item.title}</h3>

        <span>
          {item.available
            ? 'Disponible'
            : 'No disponible'}
        </span>
      </div>

      <strong>
        {formatCheckoutPrice(item.price_cents)}
      </strong>
    </li>
  );
}

function PaymentMethodSelector({
  value,
  onChange,
  disabled,
}) {
  return (
    <fieldset
      className="checkout-payment-methods"
      disabled={disabled}
    >
      <legend>Método de pago</legend>

      <p className="checkout-section-description">
        Selecciona una modalidad exclusivamente
        simulada.
      </p>

      <div className="checkout-payment-options">
        {PAYMENT_METHODS.map((method) => (
          <label
            key={method.value}
            className={
              'checkout-payment-option' +
              (
                value === method.value
                  ? ' is-selected'
                  : ''
              )
            }
          >
            <span
              className="checkout-payment-icon"
              aria-hidden="true"
            >
              {PAYMENT_ICONS[method.value]}
            </span>

            <span className="checkout-payment-text">
              <strong>{method.label}</strong>

              <small>{method.description}</small>
            </span>

            <input
              type="radio"
              name="checkout-payment-method"
              value={method.value}
              checked={value === method.value}
              onChange={() => onChange(method.value)}
              required
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function CheckoutSummary({
  cart,
  busy,
  canSubmit,
  pending,
  onBack,
}) {
  return (
    <aside
      className="checkout-summary"
      aria-labelledby="checkout-summary-title"
    >
      <h2 id="checkout-summary-title">
        Resumen de compra
      </h2>

      <dl className="checkout-summary-values">
        <div>
          <dt>Prendas</dt>
          <dd>{cart.items.length}</dd>
        </div>

        <div>
          <dt>Subtotal</dt>
          <dd>
            {formatCheckoutPrice(cart.subtotal_cents)}
          </dd>
        </div>

        <div>
          <dt>Envío simulado</dt>
          <dd>{formatCheckoutPrice(0)}</dd>
        </div>

        <div className="checkout-summary-total">
          <dt>Total simulado</dt>

          <dd>
            {formatCheckoutPrice(cart.subtotal_cents)}
          </dd>
        </div>
      </dl>

      <div className="checkout-security-notice">
        <span aria-hidden="true">
          {'\u{1F6E1}'}
        </span>

        <div>
          <strong>Compra demostrativa</strong>

          <p>
            No se solicitarán datos bancarios
            ni se realizarán cobros reales.
          </p>
        </div>
      </div>

      <button
        type="submit"
        className="checkout-primary-button"
        disabled={!canSubmit || busy}
      >
        {busy
          ? 'Procesando compra...'
          : pending
            ? 'Reintentar la misma compra'
            : 'Confirmar compra simulada'}
      </button>

      <button
        type="button"
        className="checkout-secondary-button"
        disabled={busy || pending || !onBack}
        onClick={onBack}
      >
        Volver al carrito
      </button>
    </aside>
  );
}

function isValidCart(cart) {
  if (
    !cart ||
    cart.currency !== 'USD' ||
    !Array.isArray(cart.items) ||
    cart.items.length < 1 ||
    cart.items.length > 50
  ) {
    return false;
  }

  const ids = new Set();

  let total = 0;

  for (const item of cart.items) {
    if (
      !item ||
      typeof item.publication_id !== 'string' ||
      !/^[a-fA-F0-9]{24}$/.test(
        item.publication_id
      ) ||
      item.available !== true ||
      !Number.isSafeInteger(item.price_cents) ||
      item.price_cents < 1 ||
      item.price_cents > 1000000
    ) {
      return false;
    }

    const id = item.publication_id.toLowerCase();

    if (ids.has(id)) {
      return false;
    }

    ids.add(id);

    total += item.price_cents;
  }

  return (
    total === cart.subtotal_cents &&
    total <= 50000000
  );
}

export default function CheckoutPage({
  cart = EMPTY_CART,
  loading = false,
  busy = false,
  pending = false,
  pendingPaymentMethod = null,
  pendingCart = null,
  canCancelPending = false,
  storageBlocked = false,
  onConsult,
  onCancel,
  onReload,
  error = '',
  notice = '',
  onConfirm,
  onBack,
  onRefresh,
}) {
  const [paymentMethod, setPaymentMethod] = useState('');

  const [accepted, setAccepted] = useState(false);

  const displayCart = (
    pending && pendingCart
      ? pendingCart
      : cart
  );

  const safeCart = (
    displayCart &&
    Array.isArray(displayCart.items)
      ? displayCart
      : EMPTY_CART
  );

  const effectiveMethod = pending
    ? pendingPaymentMethod
    : paymentMethod;

  const validCart = isValidCart(safeCart);

  const validMethod = PAYMENT_METHODS.some(
    (method) => method.value === effectiveMethod
  );

  const recoveryRequired = pending || storageBlocked;

  const canSubmit = (
    !recoveryRequired &&
    !loading &&
    !busy &&
    validMethod &&
    typeof onConfirm === 'function' &&
    validCart &&
    accepted &&
    !error
  );

  function handleSubmit(event) {
    event.preventDefault();

    if (!canSubmit) {
      return;
    }

    onConfirm(effectiveMethod);
  }

  return (
    <main
      className="checkout-page"
      aria-busy={busy || (!recoveryRequired && loading)}
    >
      <header className="checkout-header">
        <span className="checkout-eyebrow">
          STYLENPL / COMPRA SEGURA
        </span>

        <h1>Finaliza tu compra</h1>

        <p>
          Revisa tus prendas y selecciona un
          método de pago simulado.
        </p>
      </header>

      <CheckoutProgress />

      {recoveryRequired && (
        <CheckoutRecovery
          pending={pending}
          busy={busy}
          canCancelPending={canCancelPending}
          paymentMethod={pendingPaymentMethod}
          cart={pendingCart}
          error={error}
          notice={notice}
          storageBlocked={storageBlocked}
          onConsult={onConsult}
          onCancel={onCancel}
          onReload={onReload}
        />
      )}

      {!recoveryRequired && error && (
        <div
          className="checkout-alert checkout-alert-error"
          role="alert"
        >
          <p>{error}</p>

          {!pending && onRefresh && (
            <button
              type="button"
              disabled={busy || loading}
              onClick={onRefresh}
            >
              Actualizar carrito
            </button>
          )}
        </div>
      )}

      {!recoveryRequired && notice && (
        <div
          className="checkout-alert checkout-alert-notice"
          role="status"
        >
          {notice}
        </div>
      )}


      {!recoveryRequired && loading && (
        <div
          className="checkout-loading"
          role="status"
        >
          Verificando información comercial...
        </div>
      )}

      {!recoveryRequired &&
        !loading &&
        safeCart.items.length === 0 && (
          <section className="checkout-empty">
            <span aria-hidden="true">
              {'\u{1F6D2}'}
            </span>

            <h2>No hay prendas para comprar</h2>

            <p>
              Agrega prendas disponibles al carrito
              antes de continuar.
            </p>

            <button
              type="button"
              className="checkout-secondary-button"
              onClick={onBack}
              disabled={!onBack || busy}
            >
              Volver al carrito
            </button>
          </section>
        )}

      {!recoveryRequired && safeCart.items.length > 0 && (
        <form
          className="checkout-layout"
          onSubmit={handleSubmit}
        >
          <div className="checkout-main-column">
            <section
              className="checkout-panel"
              aria-labelledby="checkout-items-title"
            >
              <h2 id="checkout-items-title">
                Prendas seleccionadas
              </h2>

              <p className="checkout-section-description">
                Revisa los productos incluidos
                en esta operación.
              </p>

              <ul className="checkout-items">
                {safeCart.items.map((item) => (
                  <CheckoutItem
                    key={item.publication_id}
                    item={item}
                  />
                ))}
              </ul>

              {!validCart && !pending && (
                <div
                  className="checkout-alert checkout-alert-warning"
                  role="alert"
                >
                  El carrito contiene prendas o
                  importes no disponibles.
                  Actualiza el carrito antes de comprar.
                </div>
              )}
            </section>

            <section className="checkout-panel">
              <PaymentMethodSelector
                value={effectiveMethod}
                onChange={setPaymentMethod}
                disabled={busy || loading || pending}
              />
            </section>

            <section
              className="checkout-panel checkout-terms"
              aria-labelledby="checkout-terms-title"
            >
              <h2 id="checkout-terms-title">
                Confirmación de compra
              </h2>

              <label className="checkout-consent">
                <input
                  type="checkbox"
                  checked={pending || accepted}
                  disabled={busy || loading || pending}
                  onChange={(event) =>
                    setAccepted(event.target.checked)
                  }
                  required
                />

                <span>
                  Entiendo que esta compra es
                  exclusivamente simulada y no
                  representa un pago real.
                </span>
              </label>

              <p>
                La disponibilidad y los precios
                se verificarán nuevamente en el
                servidor al confirmar la compra.
              </p>
            </section>
          </div>

          <CheckoutSummary
            cart={safeCart}
            busy={busy}
            pending={pending}
            canSubmit={canSubmit}
            onBack={onBack}
          />
        </form>
      )}
    </main>
  );
}
