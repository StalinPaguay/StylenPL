import './OrderReceipt.css';
import {
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  formatOrderDate,
  getOrderStatusLabel,
  getPaymentStatusLabel,
  getPaymentMethodLabel,
} from '../services/orderService';

import {
  formatCheckoutPrice,
} from '../services/checkoutService';

const OBJECT_ID = /^[a-fA-F0-9]{24}$/;

const PAYMENT_REFERENCE =
  /^SIM-STYLENPL-[A-F0-9]{32}$/;

const PAYMENT_METHODS = new Set([
  'tarjeta_simulada',
  'transferencia_simulada',
  'efectivo_simulado',
]);

const PAYMENT_STATUSES = new Set([
  'pendiente',
  'confirmado',
  'rechazado',
  'reembolsado',
]);

const ORDER_STATUSES = new Set([
  'pendiente',
  'confirmado',
  'preparando',
  'enviado',
  'entregado',
  'cancelado',
]);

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
    value <= 50000000
  );
}

function validDate(value) {
  return (
    typeof value === 'string' &&
    Number.isFinite(Date.parse(value))
  );
}

function validateReceipt(order, payment, userId) {
  if (
    !order ||
    !payment ||
    !validId(userId) ||
    !validId(order.id) ||
    !validId(order.checkout_id) ||
    !validId(order.buyer_id) ||
    !validId(order.seller_id) ||
    sameId(order.buyer_id, order.seller_id) ||
    !validId(payment.id) ||
    !sameId(payment.order_id, order.id)
  ) {
    return false;
  }

  const isParticipant = (
    sameId(userId, order.buyer_id) ||
    sameId(userId, order.seller_id)
  );

  if (!isParticipant) {
    return false;
  }

  if (
    payment.simulated !== true ||
    payment.currency !== 'USD' ||
    order.currency !== 'USD' ||
    !PAYMENT_METHODS.has(payment.method) ||
    !PAYMENT_STATUSES.has(payment.status) ||
    !ORDER_STATUSES.has(order.status) ||
    payment.status !== order.payment_status ||
    typeof payment.reference !== 'string' ||
    !PAYMENT_REFERENCE.test(payment.reference) ||
    !validDate(payment.created_at) ||
    !validDate(order.created_at)
  ) {
    return false;
  }

  if (
    !validMoney(order.subtotal_cents) ||
    !validMoney(order.shipping_cents) ||
    !validMoney(order.total_cents) ||
    !validMoney(payment.amount_cents) ||
    order.total_cents <= 0 ||
    order.total_cents !== (
      order.subtotal_cents +
      order.shipping_cents
    ) ||
    payment.amount_cents !== order.total_cents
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

  const publications = new Set();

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
      item.price_cents > 1000000
    ) {
      return false;
    }

    const publicationId =
      item.publication_id.toLowerCase();

    if (publications.has(publicationId)) {
      return false;
    }

    publications.add(publicationId);

    subtotal += item.price_cents;
  }

  return subtotal === order.subtotal_cents;
}

function ReceiptHeader() {
  return (
    <header className="order-receipt-header">
      <span
        className="order-receipt-brand-icon"
        aria-hidden="true"
      >
        {'\u{1F331}'}
      </span>

      <span className="order-receipt-brand">
        STYLENPL
      </span>

      <p className="order-receipt-tagline">
        Moda circular y consumo responsable
      </p>

      <h2>Comprobante de pago simulado</h2>

      <span className="order-receipt-simulation">
        DOCUMENTO DEMOSTRATIVO
      </span>
    </header>
  );
}

function ReceiptMetadata({
  order,
  payment,
  userId,
}) {
  const isBuyer = sameId(
    userId,
    order.buyer_id
  );

  return (
    <dl className="order-receipt-metadata">
      <div>
        <dt>Identificador del pedido</dt>
        <dd>{order.id}</dd>
      </div>

      <div>
        <dt>Identificador del pago</dt>
        <dd>{payment.id}</dd>
      </div>

      <div>
        <dt>Fecha del registro</dt>
        <dd>{formatOrderDate(payment.created_at)}</dd>
      </div>

      <div>
        <dt>Participación</dt>
        <dd>{isBuyer ? 'Compra' : 'Venta'}</dd>
      </div>

      <div>
        <dt>Estado del pedido</dt>

        <dd>
          {getOrderStatusLabel(order.status)}
        </dd>
      </div>

      <div>
        <dt>Método de pago</dt>

        <dd>
          {getPaymentMethodLabel(payment.method)}
        </dd>
      </div>

      <div>
        <dt>Estado del pago</dt>

        <dd
          className="order-receipt-status"
          data-status={payment.status}
        >
          {getPaymentStatusLabel(payment.status)}
        </dd>
      </div>

      <div>
        <dt>Moneda</dt>
        <dd>USD</dd>
      </div>
    </dl>
  );
}

function ReceiptItems({ items }) {
  return (
    <section className="order-receipt-items">
      <h3>Detalle de prendas</h3>

      <div className="order-receipt-table-wrapper">
        <table className="order-receipt-table">
          <caption>
            Prendas registradas en el pedido
          </caption>

          <thead>
            <tr>
              <th scope="col">Prenda</th>
              <th scope="col">Cantidad</th>
              <th scope="col">Importe</th>
            </tr>
          </thead>

          <tbody>
            {items.map((item) => (
              <tr key={item.publication_id}>
                <td>{item.title}</td>
                <td>1</td>

                <td>
                  {formatCheckoutPrice(
                    item.price_cents
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ReceiptTotals({ order, payment }) {
  return (
    <dl className="order-receipt-totals">
      <div>
        <dt>Subtotal</dt>

        <dd>
          {formatCheckoutPrice(
            order.subtotal_cents
          )}
        </dd>
      </div>

      <div>
        <dt>Envío simulado</dt>

        <dd>
          {formatCheckoutPrice(
            order.shipping_cents
          )}
        </dd>
      </div>

      <div className="order-receipt-total">
        <dt>Total del pedido</dt>

        <dd>
          {formatCheckoutPrice(
            order.total_cents
          )}
        </dd>
      </div>

      <div>
        <dt>Importe del registro de pago</dt>

        <dd>
          {formatCheckoutPrice(
            payment.amount_cents
          )}
        </dd>
      </div>
    </dl>
  );
}

function ReceiptDocument({
  order,
  payment,
  userId,
}) {
  return (
    <article className="order-receipt-document">
      <ReceiptHeader />

      <ReceiptMetadata
        order={order}
        payment={payment}
        userId={userId}
      />

      <ReceiptItems items={order.items} />

      <ReceiptTotals
        order={order}
        payment={payment}
      />

      <section className="order-receipt-reference">
        <h3>Referencia de operación</h3>

        <p>{payment.reference}</p>
      </section>

      <footer className="order-receipt-disclaimer">
        <strong>
          Comprobante exclusivamente demostrativo
        </strong>

        <p>
          Este documento no tiene validez fiscal
          ni bancaria. No acredita ningún cobro
          real ni transferencia de dinero.
        </p>

        <p>
          StylenPL - Plataforma de moda circular.
        </p>
      </footer>
    </article>
  );
}

export default function OrderReceipt({
  order = null,
  payment = null,
  userId = null,
  loading = false,
  error = '',
  onRetry,
  onClose,
}) {
  const [feedback, setFeedback] = useState(null);

  const documentRef = useRef(null);

  const actionLock = useRef(false);

  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  const valid = validateReceipt(
    order,
    payment,
    userId
  );

  const receiptId = valid
    ? payment.id
    : null;

  const visibleFeedback = (
    feedback?.receiptId === receiptId
  )
    ? feedback
    : null;

  function notify(message, type = 'notice') {
    if (mountedRef.current) {
      setFeedback({
        receiptId,
        message,
        type,
      });
    }
  }

  async function handleCopyReference() {
    if (
      !valid ||
      loading ||
      error ||
      actionLock.current
    ) {
      return;
    }

    actionLock.current = true;

    try {
      if (
        !globalThis.navigator?.clipboard?.writeText
      ) {
        throw new Error(
          'Portapapeles no disponible.'
        );
      }

      await globalThis.navigator.clipboard.writeText(
        payment.reference
      );

      notify('Referencia copiada.');
    } catch {
      notify(
        'No se pudo copiar automáticamente. ' +
        'Puedes seleccionar la referencia manualmente.',
        'error'
      );
    } finally {
      actionLock.current = false;
    }
  }

  function handlePrint() {
    if (
      !valid ||
      loading ||
      error ||
      !documentRef.current ||
      actionLock.current
    ) {
      return;
    }

    actionLock.current = true;

    try {
      if (typeof globalThis.print !== 'function') {
        throw new Error(
          'Impresión no disponible.'
        );
      }

      globalThis.print();
    } catch {
      notify(
        'No se pudo abrir el diálogo de impresión.',
        'error'
      );
    } finally {
      actionLock.current = false;
    }
  }

  return (
    <section
      className="order-receipt"
      aria-label="Comprobante de pago simulado"
      aria-busy={loading}
    >
      {loading && (
        <div
          className="order-receipt-loading"
          role="status"
        >
          Consultando comprobante...
        </div>
      )}

      {!loading && error && (
        <div
          className="order-receipt-error"
          role="alert"
        >
          {error}

          {typeof onRetry === 'function' && (
            <button
              type="button"
              className="order-receipt-secondary-button"
              onClick={onRetry}
            >
              Reintentar
            </button>
          )}
        </div>
      )}

      {!loading && !error && !valid && (
        <div
          className="order-receipt-empty"
          role="alert"
        >
          <h2>Comprobante no disponible</h2>

          <p>
            No se pudo verificar la información
            comercial de este documento.
          </p>

          {typeof onRetry === 'function' && (
            <button
              type="button"
              className="order-receipt-secondary-button"
              onClick={onRetry}
            >
              Consultar nuevamente
            </button>
          )}
        </div>
      )}

      {!loading && !error && valid && (
        <>
          <div
            ref={documentRef}
            className="order-receipt-print-area"
          >
            <ReceiptDocument
              order={order}
              payment={payment}
              userId={userId}
            />
          </div>

          {visibleFeedback && (
            <div
              className={
                visibleFeedback.type === 'error'
                  ? 'order-receipt-error'
                  : 'order-receipt-notice'
              }
              role={
                visibleFeedback.type === 'error'
                  ? 'alert'
                  : 'status'
              }
            >
              {visibleFeedback.message}
            </div>
          )}

          <div className="order-receipt-actions">
            <button
              type="button"
              className="order-receipt-primary-button"
              onClick={handlePrint}
            >
              Imprimir / Guardar PDF
            </button>

            <button
              type="button"
              className="order-receipt-secondary-button"
              onClick={handleCopyReference}
            >
              Copiar referencia
            </button>
          </div>
        </>
      )}

      {typeof onClose === 'function' && (
        <div className="order-receipt-close">
          <button
            type="button"
            className="order-receipt-secondary-button"
            onClick={onClose}
          >
            Cerrar comprobante
          </button>
        </div>
      )}
    </section>
  );
}
