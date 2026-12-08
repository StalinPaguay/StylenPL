import './OrderDetails.css';
import { useId, useRef } from 'react';

import {
  validateOrderResponse,
  formatOrderPrice,
  formatOrderDate,
  getOrderStatusLabel,
  getPaymentStatusLabel,
} from '../services/orderService';

const OBJECT_ID = /^[a-fA-F0-9]{24}$/;

const TRACKING_STEPS = [
  'confirmado',
  'preparando',
  'enviado',
  'entregado',
];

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

function getParticipant(order, userId) {
  if (
    !order ||
    !validId(userId) ||
    sameId(order.buyer_id, order.seller_id)
  ) {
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

function verifyOrder(order, userId) {
  if (!order || !validId(userId)) {
    return null;
  }

  try {
    const result = validateOrderResponse(order);

    if (result === false) {
      return null;
    }

    const participant = getParticipant(
      order,
      userId
    );

    if (!participant) {
      return null;
    }

    return {
      order,
      participant,
    };
  } catch {
    return null;
  }
}

function getStatusAction(order, participant) {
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
        'Confirma que comenzarás a preparar el pedido.',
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

function DetailsHeader({
  order,
  participant,
  headingId,
}) {
  return (
    <header className="order-details-header">
      <div className="order-details-heading">
        <span className="order-details-eyebrow">
          STYLENPL
        </span>

        <p className="order-details-participant">
          {participant === 'buyer'
            ? 'Detalle de compra'
            : 'Detalle de venta'}
        </p>

        <h2 id={headingId}>
          Pedido #{order.id.slice(-8).toUpperCase()}
        </h2>

        <p className="order-details-date">
          {formatOrderDate(order.created_at)}
        </p>
      </div>

      <span
        className="order-details-status"
        data-status={order.status}
      >
        {getOrderStatusLabel(order.status)}
      </span>
    </header>
  );
}

function DetailsInformation({
  order,
  participant,
}) {
  return (
    <section
      className="order-details-information"
      aria-label="Información comercial"
    >
      <h3>Información del pedido</h3>

      <dl className="order-details-information-grid">
        <div>
          <dt>Identificador del pedido</dt>
          <dd className="order-details-reference">
            {order.id}
          </dd>
        </div>

        <div>
          <dt>Identificador de compra</dt>
          <dd className="order-details-reference">
            {order.checkout_id}
          </dd>
        </div>

        <div>
          <dt>Participación</dt>
          <dd>
            {participant === 'buyer'
              ? 'Comprador'
              : 'Vendedor'}
          </dd>
        </div>

        <div>
          <dt>Moneda</dt>
          <dd>USD</dd>
        </div>

        <div>
          <dt>Fecha de creación</dt>
          <dd>
            {formatOrderDate(order.created_at)}
          </dd>
        </div>

        <div>
          <dt>Última actualización</dt>
          <dd>
            {formatOrderDate(
              order.updated_at || order.created_at
            )}
          </dd>
        </div>

        <div>
          <dt>Modalidad comercial</dt>
          <dd>Operación simulada</dd>
        </div>

        <div>
          <dt>Cantidad de prendas</dt>
          <dd>{order.items.length}</dd>
        </div>
      </dl>
    </section>
  );
}

function DetailsTracking({ status }) {
  if (
    status === 'pendiente' ||
    status === 'cancelado'
  ) {
    return (
      <section className="order-details-tracking">
        <h3>Seguimiento del pedido</h3>

        <p
          className="order-details-tracking-message"
          data-status={status}
        >
          {status === 'pendiente'
            ? 'El pedido está pendiente de confirmación.'
            : 'El pedido fue cancelado.'}
        </p>
      </section>
    );
  }

  const currentIndex = TRACKING_STEPS.indexOf(
    status
  );

  return (
    <section
      className="order-details-tracking"
      aria-label="Seguimiento comercial"
    >
      <h3>Seguimiento del pedido</h3>

      <ol className="order-details-tracking-list">
        {TRACKING_STEPS.map((step, index) => {
          const current = index === currentIndex;
          const completed = index < currentIndex;

          return (
            <li
              key={step}
              className="order-details-tracking-step"
              data-state={
                current
                  ? 'current'
                  : completed
                    ? 'completed'
                    : 'pending'
              }
              aria-current={
                current ? 'step' : undefined
              }
            >
              <span
                className="order-details-tracking-icon"
                aria-hidden="true"
              >
                {completed || current
                  ? '✓'
                  : index + 1}
              </span>

              <div>
                <strong>
                  {getOrderStatusLabel(step)}
                </strong>

                <small>
                  {current
                    ? 'Estado actual'
                    : completed
                      ? 'Completado'
                      : 'Pendiente'}
                </small>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function DetailsItems({ items }) {
  return (
    <section
      className="order-details-items"
      aria-label="Prendas del pedido"
    >
      <h3>Prendas del pedido ({items.length})</h3>

      <ul className="order-details-item-list">
        {items.map((item, index) => (
          <li
            key={item.publication_id}
            className="order-details-item"
          >
            <span
              className="order-details-item-icon"
              aria-hidden="true"
            >
              {'\u{1F455}'}
            </span>

            <div className="order-details-item-info">
              <small>Prenda {index + 1}</small>

              <strong>
                {item.title}
              </strong>

              <span
                className="order-details-item-reference"
              >
                Publicación: {item.publication_id}
              </span>
            </div>

            <strong
              className="order-details-item-price"
            >
              {formatOrderPrice(item.price_cents)}
            </strong>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DetailsTotals({ order }) {
  return (
    <section
      className="order-details-totals"
      aria-label="Resumen monetario"
    >
      <h3>Resumen comercial</h3>

      <dl className="order-details-amounts">
        <div>
          <dt>Subtotal</dt>
          <dd>
            {formatOrderPrice(order.subtotal_cents)}
          </dd>
        </div>

        <div>
          <dt>Envío simulado</dt>
          <dd>
            {formatOrderPrice(order.shipping_cents)}
          </dd>
        </div>

        <div className="order-details-total">
          <dt>Total simulado</dt>
          <dd>
            {formatOrderPrice(order.total_cents)}
          </dd>
        </div>
      </dl>

      <div className="order-details-payment">
        <div>
          <span>Estado del pago</span>

          <strong
            className="order-details-payment-status"
            data-status={order.payment_status}
          >
            {getPaymentStatusLabel(
              order.payment_status
            )}
          </strong>
        </div>

        <p>
          Esta operación es demostrativa.
          No se ha realizado ningún cobro real.
        </p>
      </div>
    </section>
  );
}

function DetailsActions({
  order,
  participant,
  busy,
  onViewReceipt,
  onUpdateStatus,
  onClose,
}) {
  const actionLock = useRef(false);

  const action = getStatusAction(
    order,
    participant
  );

  async function handleUpdate() {
    if (
      busy ||
      actionLock.current ||
      !action ||
      typeof onUpdateStatus !== 'function'
    ) {
      return;
    }

    const accepted = window.confirm(
      action.confirmation
    );

    if (!accepted) {
      return;
    }

    actionLock.current = true;

    try {
      await onUpdateStatus(
        order.id,
        action.status
      );
    } finally {
      actionLock.current = false;
    }
  }

  return (
    <footer className="order-details-actions">
      {action &&
        typeof onUpdateStatus === 'function' && (
          <button
            type="button"
            className="order-details-primary-button"
            disabled={busy}
            onClick={handleUpdate}
          >
            {action.label}
          </button>
        )}

      {typeof onViewReceipt === 'function' && (
        <button
          type="button"
          className="order-details-secondary-button"
          disabled={busy}
          onClick={() => onViewReceipt(order.id)}
        >
          Consultar comprobante
        </button>
      )}

      {typeof onClose === 'function' && (
        <button
          type="button"
          className="order-details-secondary-button"
          disabled={busy}
          onClick={onClose}
        >
          Volver al historial
        </button>
      )}
    </footer>
  );
}

function DetailsFeedback({
  loading,
  busy,
  error,
  notice,
}) {
  return (
    <>
      {error && (
        <div
          className="order-details-error"
          role="alert"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          className="order-details-notice"
          role="status"
        >
          {notice}
        </div>
      )}

      {(loading || busy) && (
        <p
          className="order-details-loading"
          role="status"
        >
          {loading
            ? 'Consultando pedido...'
            : 'Actualizando pedido...'}
        </p>
      )}
    </>
  );
}

export default function OrderDetails({
  order = null,
  userId = null,
  loading = false,
  busy = false,
  error = '',
  notice = '',
  onRetry,
  onClose,
  onViewReceipt,
  onUpdateStatus,
}) {
  const headingId = useId();

  const verified = verifyOrder(
    order,
    userId
  );

  if (!verified || loading) {
    return (
      <section
        className="order-details order-details-empty"
        aria-labelledby={headingId}
        aria-busy={loading || busy}
      >
        <h2 id={headingId}>
          Detalles del pedido
        </h2>

        <DetailsFeedback
          loading={loading}
          busy={busy}
          error={error}
          notice={notice}
        />

        {!loading && !error && (
          <p role="status">
            No se pudo verificar el pedido solicitado.
          </p>
        )}

        <div className="order-details-actions">
          {!loading &&
            typeof onRetry === 'function' && (
              <button
                type="button"
                className="order-details-primary-button"
                disabled={busy}
                onClick={onRetry}
              >
                Reintentar consulta
              </button>
            )}

          {typeof onClose === 'function' && (
            <button
              type="button"
              className="order-details-secondary-button"
              disabled={busy}
              onClick={onClose}
            >
              Volver al historial
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <article
      className="order-details"
      aria-labelledby={headingId}
      aria-busy={busy}
    >
      <DetailsHeader
        order={verified.order}
        participant={verified.participant}
        headingId={headingId}
      />

      <DetailsFeedback
        loading={false}
        busy={busy}
        error={error}
        notice={notice}
      />

      <DetailsInformation
        order={verified.order}
        participant={verified.participant}
      />

      <DetailsTracking
        status={verified.order.status}
      />

      <DetailsItems
        items={verified.order.items}
      />

      <DetailsTotals
        order={verified.order}
      />

      <aside className="order-details-sustainability">
        <h3>Moda circular</h3>

        <p>
          La reutilización de prendas contribuye
          a prolongar su vida útil.
        </p>
      </aside>

      <DetailsActions
        key={
          `${userId}:${verified.order.id}:${verified.order.status}`
        }
        order={verified.order}
        participant={verified.participant}
        busy={busy}
        onViewReceipt={onViewReceipt}
        onUpdateStatus={onUpdateStatus}
        onClose={onClose}
      />
    </article>
  );
}
