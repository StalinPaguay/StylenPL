import './OrderCard.css';
import { useState } from 'react';

import {
  formatOrderDate,
  getOrderStatusLabel,
  getPaymentStatusLabel,
} from '../services/orderService';

import {
  formatCheckoutPrice,
} from '../services/checkoutService';

const OBJECT_ID = /^[a-fA-F0-9]{24}$/;

const ORDER_STATUSES = new Set([
  'pendiente',
  'confirmado',
  'preparando',
  'enviado',
  'entregado',
  'cancelado',
]);

const PAYMENT_STATUSES = new Set([
  'pendiente',
  'confirmado',
  'rechazado',
  'reembolsado',
]);

const TRACKING_STEPS = [
  'confirmado',
  'preparando',
  'enviado',
  'entregado',
];

const MAX_TOTAL_CENTS = 50000000;

const MAX_ITEM_PRICE_CENTS = 1000000;

const MAX_VISIBLE_ITEMS = 3;

function validId(value) {
  return (
    typeof value === 'string' &&
    OBJECT_ID.test(value)
  );
}

function sameId(first, second) {
  return (
    validId(first) &&
    validId(second) &&
    first.toLowerCase() === second.toLowerCase()
  );
}

function validMoney(value) {
  return (
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= MAX_TOTAL_CENTS
  );
}

function validDate(value) {
  return (
    typeof value === 'string' &&
    Number.isFinite(Date.parse(value))
  );
}

function getParticipant(order, userId) {
  if (!order || !validId(userId)) {
    return null;
  }

  if (sameId(order.buyer_id, order.seller_id)) {
    return null;
  }

  if (sameId(order.buyer_id, userId)) {
    return 'buyer';
  }

  if (sameId(order.seller_id, userId)) {
    return 'seller';
  }

  return null;
}

function validateOrder(order, userId) {
  if (
    !order ||
    !validId(order.id) ||
    !validId(order.checkout_id) ||
    !validId(order.buyer_id) ||
    !validId(order.seller_id) ||
    !getParticipant(order, userId)
  ) {
    return false;
  }

  if (
    order.currency !== 'USD' ||
    !ORDER_STATUSES.has(order.status) ||
    !PAYMENT_STATUSES.has(order.payment_status) ||
    !validDate(order.created_at)
  ) {
    return false;
  }

  if (
    order.updated_at != null &&
    !validDate(order.updated_at)
  ) {
    return false;
  }

  if (
    !validMoney(order.subtotal_cents) ||
    !validMoney(order.shipping_cents) ||
    !validMoney(order.total_cents) ||
    order.total_cents <= 0 ||
    order.total_cents !== (
      order.subtotal_cents +
      order.shipping_cents
    )
  ) {
    return false;
  }

  if (
    !Array.isArray(order.items) ||
    order.items.length < 1 ||
    order.items.length > 50
  ) {
    return false;
  }

  const publicationIds = new Set();

  let subtotal = 0;

  for (const item of order.items) {
    if (
      !item ||
      !validId(item.publication_id) ||
      !validId(item.clothing_id) ||
      !sameId(item.seller_id, order.seller_id) ||
      typeof item.title !== 'string' ||
      !item.title.trim() ||
      !validMoney(item.price_cents) ||
      item.price_cents <= 0 ||
      item.price_cents > MAX_ITEM_PRICE_CENTS
    ) {
      return false;
    }

    const publicationId =
      item.publication_id.toLowerCase();

    if (publicationIds.has(publicationId)) {
      return false;
    }

    publicationIds.add(publicationId);

    subtotal += item.price_cents;
  }

  return subtotal === order.subtotal_cents;
}

function getAvailableAction(order, participant) {
  if (order.payment_status !== 'confirmado') {
    return null;
  }

  if (
    participant === 'seller' &&
    order.status === 'confirmado'
  ) {
    return {
      status: 'preparando',
      label: 'Preparar pedido',
      confirmation:
        'Confirma que comenzarás a preparar este pedido.',
    };
  }

  if (
    participant === 'seller' &&
    order.status === 'preparando'
  ) {
    return {
      status: 'enviado',
      label: 'Marcar como enviado',
      confirmation:
        'Confirma que las prendas fueron enviadas.',
    };
  }

  if (
    participant === 'buyer' &&
    order.status === 'enviado'
  ) {
    return {
      status: 'entregado',
      label: 'Confirmar recepción',
      confirmation:
        'Confirma solamente si recibiste las prendas.',
    };
  }

  return null;
}

function OrderTracking({ status }) {
  if (status === 'cancelado') {
    return (
      <p
        className="order-card-tracking-message"
        data-status="cancelado"
      >
        Este pedido fue cancelado.
      </p>
    );
  }

  if (status === 'pendiente') {
    return (
      <p
        className="order-card-tracking-message"
        data-status="pendiente"
      >
        El pedido está pendiente de confirmación.
      </p>
    );
  }

  const currentIndex = TRACKING_STEPS.indexOf(status);

  return (
    <section
      className="order-card-tracking"
      aria-label="Seguimiento del pedido"
    >
      <h4>Seguimiento del pedido</h4>

      <ol className="order-card-tracking-list">
        {TRACKING_STEPS.map((step, index) => {
          const completed = index < currentIndex;
          const current = index === currentIndex;

          return (
            <li
              key={step}
              className="order-card-tracking-step"
              data-state={
                current
                  ? 'current'
                  : completed
                    ? 'completed'
                    : 'pending'
              }
              aria-current={current ? 'step' : undefined}
            >
              <span
                className="order-card-tracking-icon"
                aria-hidden="true"
              >
                {completed || current
                  ? '✓'
                  : String(index + 1)}
              </span>

              <span>
                {getOrderStatusLabel(step)}
              </span>

              <span className="order-card-sr-only">
                {current
                  ? 'Estado actual'
                  : completed
                    ? 'Completado'
                    : 'Pendiente'}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function OrderCardHeader({ order, participant }) {
  const itemCount = order.items.length;

  return (
    <header className="order-card-header">
      <div className="order-card-heading">
        <span
          className="order-card-icon"
          aria-hidden="true"
        >
          {'\u{1F4E6}'}
        </span>

        <div>
          <p className="order-card-participant">
            {participant === 'buyer'
              ? 'Compra'
              : 'Venta'}
          </p>

          <h3 title={order.id}>
            Pedido #{order.id.slice(-8).toUpperCase()}
          </h3>

          <p className="order-card-date">
            {formatOrderDate(order.created_at)}
          </p>

          <p className="order-card-item-count">
            {itemCount} {itemCount === 1
              ? 'prenda'
              : 'prendas'}
          </p>
        </div>
      </div>

      <span
        className="order-card-status"
        data-status={order.status}
      >
        {getOrderStatusLabel(order.status)}
      </span>
    </header>
  );
}

function OrderCardItems({ items }) {
  const visibleItems = items.slice(
    0,
    MAX_VISIBLE_ITEMS
  );

  const remaining =
    items.length - visibleItems.length;

  return (
    <section
      className="order-card-items"
      aria-label="Prendas del pedido"
    >
      <ul className="order-card-item-list">
        {visibleItems.map((item) => (
          <li
            key={item.publication_id}
            className="order-card-item"
          >
            <span
              className="order-card-item-icon"
              aria-hidden="true"
            >
              {'\u{1F455}'}
            </span>

            <span className="order-card-item-title">
              {item.title}
            </span>

            <strong className="order-card-item-price">
              {formatCheckoutPrice(item.price_cents)}
            </strong>
          </li>
        ))}
      </ul>

      {remaining > 0 && (
        <p className="order-card-more-items">
          {remaining} {remaining === 1
            ? 'prenda adicional'
            : 'prendas adicionales'}
        </p>
      )}
    </section>
  );
}

function OrderCardTotals({ order }) {
  return (
    <section
      className="order-card-totals"
      aria-label="Resumen comercial"
    >
      <dl className="order-card-amounts">
        <div>
          <dt>Subtotal</dt>
          <dd>
            {formatCheckoutPrice(order.subtotal_cents)}
          </dd>
        </div>

        <div>
          <dt>Envío simulado</dt>
          <dd>
            {formatCheckoutPrice(order.shipping_cents)}
          </dd>
        </div>

        <div className="order-card-total">
          <dt>Total simulado</dt>
          <dd>
            {formatCheckoutPrice(order.total_cents)}
          </dd>
        </div>
      </dl>

      <div className="order-card-payment">
        <span>Estado del pago</span>

        <strong
          className="order-card-payment-status"
          data-status={order.payment_status}
        >
          {getPaymentStatusLabel(order.payment_status)}
        </strong>

        <small>Operación simulada en USD</small>
      </div>
    </section>
  );
}

function OrderCardActions({
  order,
  participant,
  busy,
  onViewDetails,
  onViewReceipt,
  onUpdateStatus,
}) {
  const [confirmation, setConfirmation] = useState(null);

  const action = getAvailableAction(
    order,
    participant
  );

  const actionKey = action
    ? `${order.id}:${order.status}:${action.status}`
    : null;

  const confirming = Boolean(
    actionKey &&
    confirmation === actionKey
  );

  function requestConfirmation() {
    if (
      busy ||
      !action ||
      typeof onUpdateStatus !== 'function'
    ) {
      return;
    }

    setConfirmation(actionKey);
  }

  function confirmAction() {
    if (
      busy ||
      !confirming ||
      !action ||
      typeof onUpdateStatus !== 'function'
    ) {
      return;
    }

    setConfirmation(null);

    onUpdateStatus(
      order.id,
      action.status
    );
  }

  return (
    <footer className="order-card-actions">
      <div className="order-card-action-row">
        {typeof onViewDetails === 'function' && (
          <button
            type="button"
            className="order-card-secondary-button"
            disabled={busy}
            onClick={() => onViewDetails(order.id)}
          >
            Ver detalles
          </button>
        )}

        {typeof onViewReceipt === 'function' && (
          <button
            type="button"
            className="order-card-secondary-button"
            disabled={busy}
            onClick={() => onViewReceipt(order.id)}
          >
            Comprobante
          </button>
        )}

        {action &&
          typeof onUpdateStatus === 'function' &&
          !confirming && (
            <button
              type="button"
              className="order-card-primary-button"
              disabled={busy}
              onClick={requestConfirmation}
            >
              {action.label}
            </button>
          )}
      </div>

      {confirming && (
        <section
          className="order-card-confirmation"
          aria-label="Confirmar cambio de estado"
        >
          <p>{action.confirmation}</p>

          <div className="order-card-action-row">
            <button
              type="button"
              className="order-card-secondary-button"
              disabled={busy}
              onClick={() => setConfirmation(null)}
            >
              Volver
            </button>

            <button
              type="button"
              className="order-card-primary-button"
              disabled={busy}
              onClick={confirmAction}
            >
              Confirmar cambio
            </button>
          </div>
        </section>
      )}

      {busy && (
        <p
          className="order-card-busy"
          role="status"
        >
          Procesando operación...
        </p>
      )}
    </footer>
  );
}

export default function OrderCard({
  order = null,
  userId = null,
  busy = false,
  error = '',
  onViewDetails,
  onViewReceipt,
  onUpdateStatus,
}) {
  if (!validateOrder(order, userId)) {
    return (
      <article
        className="order-card order-card-invalid"
        role="alert"
      >
        <h3>Pedido no disponible</h3>

        <p>
          No se pudo verificar la información
          comercial de este pedido.
        </p>
      </article>
    );
  }

  const participant = getParticipant(
    order,
    userId
  );

  return (
    <article
      className="order-card"
      aria-label={
        `Pedido ${order.id.slice(-8).toUpperCase()}`
      }
      aria-busy={busy}
    >
      <OrderCardHeader
        order={order}
        participant={participant}
      />

      {error && (
        <div
          className="order-card-error"
          role="alert"
        >
          {error}
        </div>
      )}

      <OrderCardItems items={order.items} />

      <OrderTracking status={order.status} />

      <OrderCardTotals order={order} />

      <OrderCardActions
        key={`${userId}:${order.id}:${order.status}`}
        order={order}
        participant={participant}
        busy={busy}
        onViewDetails={onViewDetails}
        onViewReceipt={onViewReceipt}
        onUpdateStatus={onUpdateStatus}
      />
    </article>
  );
}
