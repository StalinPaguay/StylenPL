import './CheckoutSuccessPage.css';
import { useRef, useState } from 'react';

import {
  validateCheckoutResponse,
  formatCheckoutPrice,
} from '../services/checkoutService';

import {
  formatOrderDate,
  getOrderStatusLabel,
  getPaymentStatusLabel,
  getPaymentMethodLabel,
} from '../services/orderService';

function validateResult(result, userId) {
  try {
    const validated = validateCheckoutResponse(
      result
    );

    if (
      typeof userId !== 'string' ||
      validated.buyer_id.toLowerCase() !==
        userId.toLowerCase()
    ) {
      return null;
    }

    return validated;
  } catch {
    return null;
  }
}

function SuccessProgress() {
  return (
    <nav
      className="checkout-success-progress"
      aria-label="Progreso de compra"
    >
      <ol>
        <li>
          <span aria-hidden="true">{'✓'}</span>
          Carrito
        </li>

        <li>
          <span aria-hidden="true">{'✓'}</span>
          Pago
        </li>

        <li aria-current="step">
          <span aria-hidden="true">{'✓'}</span>
          Confirmación
        </li>
      </ol>
    </nav>
  );
}

function SuccessSummary({ result }) {
  const itemCount = result.orders.reduce(
    (total, order) => total + order.items.length,
    0
  );

  const allConfirmed = result.payments.every(
    (payment) => payment.status === 'confirmado'
  );

  return (
    <section
      className="checkout-success-summary"
      aria-label="Resumen de compra"
    >
      <article className="checkout-success-metric">
        <span>Total simulado</span>

        <strong>
          {formatCheckoutPrice(result.total_cents)}
        </strong>
      </article>

      <article className="checkout-success-metric">
        <span>Prendas adquiridas</span>
        <strong>{itemCount}</strong>
      </article>

      <article className="checkout-success-metric">
        <span>Pedidos generados</span>
        <strong>{result.orders.length}</strong>
      </article>

      <article className="checkout-success-metric">
        <span>Estado de pagos</span>

        <strong>
          {allConfirmed
            ? 'Confirmados'
            : 'Consultar detalle'}
        </strong>
      </article>
    </section>
  );
}

function SuccessOrderCard({
  order,
  payment,
  busy,
  onViewReceipt,
}) {
  return (
    <article className="checkout-success-order">
      <header className="checkout-success-order-header">
        <div>
          <span className="checkout-success-label">
            PEDIDO
          </span>

          <h3>
            #{order.id.slice(-8).toUpperCase()}
          </h3>

          <p>
            {formatOrderDate(order.created_at)}
          </p>
        </div>

        <span
          className="checkout-success-order-status"
          data-status={order.status}
        >
          {getOrderStatusLabel(order.status)}
        </span>
      </header>

      <ul className="checkout-success-items">
        {order.items.map((item) => (
          <li key={item.publication_id}>
            <span
              className="checkout-success-item-icon"
              aria-hidden="true"
            >
              {'\u{1F455}'}
            </span>

            <span className="checkout-success-item-title">
              {item.title}
            </span>

            <strong>
              {formatCheckoutPrice(item.price_cents)}
            </strong>
          </li>
        ))}
      </ul>

      <dl className="checkout-success-order-totals">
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

        <div className="checkout-success-order-total">
          <dt>Total del pedido</dt>

          <dd>
            {formatCheckoutPrice(order.total_cents)}
          </dd>
        </div>
      </dl>

      <section
        className="checkout-success-payment"
        aria-label="Informacion del pago simulado"
      >
        <h4>Información del pago</h4>

        <dl>
          <div>
            <dt>Método</dt>

            <dd>
              {getPaymentMethodLabel(payment.method)}
            </dd>
          </div>

          <div>
            <dt>Estado</dt>

            <dd>
              {getPaymentStatusLabel(payment.status)}
            </dd>
          </div>

          <div>
            <dt>Importe</dt>

            <dd>
              {formatCheckoutPrice(payment.amount_cents)}
            </dd>
          </div>

          <div>
            <dt>Referencia</dt>

            <dd className="checkout-success-reference">
              {payment.reference}
            </dd>
          </div>
        </dl>

        <p>
          Comprobante exclusivamente demostrativo.
        </p>

        {typeof onViewReceipt === 'function' && (
          <button
            type="button"
            className="checkout-success-secondary-button"
            disabled={busy}
            onClick={() => onViewReceipt(order.id)}
          >
            Ver comprobante simulado
          </button>
        )}
      </section>
    </article>
  );
}

export default function CheckoutSuccessPage({
  result = null,
  userId = null,
  busy = false,
  error = '',
  notice = '',
  onAcknowledge,
  onViewPurchases,
  onContinueShopping,
  onViewReceipt,
  onRecover,
}) {
  const [leaving, setLeaving] = useState(false);

  const [actionError, setActionError] = useState('');

  const actionLock = useRef(false);

  const validated = validateResult(
    result,
    userId
  );

  const disabled = busy || leaving;

  async function handleNavigation(destination) {
    if (
      disabled ||
      actionLock.current ||
      typeof destination !== 'function'
    ) {
      return;
    }

    actionLock.current = true;

    setLeaving(true);

    setActionError('');

    try {
      if (typeof onAcknowledge !== 'function') {
        throw new Error(
          'No se puede cerrar el registro comercial.'
        );
      }

      const acknowledged = await onAcknowledge();

      if (acknowledged !== true) {
        throw new Error(
          'No se pudo cerrar el registro de compra. ' +
          'Intenta nuevamente.'
        );
      }

      destination();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : 'No se pudo continuar.'
      );
    } finally {
      actionLock.current = false;

      setLeaving(false);
    }
  }

  if (!validated) {
    return (
      <main className="checkout-success-page">
        <section className="checkout-success-empty">
          <h1>Confirmación no disponible</h1>

          <p role="alert">
            No se pudo verificar la información
            de esta compra.
          </p>

          {typeof onRecover === 'function' && (
            <button
              type="button"
              className="checkout-success-primary-button"
              disabled={disabled}
              onClick={onRecover}
            >
              Recuperar información
            </button>
          )}

          {typeof onViewPurchases === 'function' && (
            <button
              type="button"
              className="checkout-success-secondary-button"
              disabled={disabled}
              onClick={onViewPurchases}
            >
              Consultar mis compras
            </button>
          )}
        </section>
      </main>
    );
  }

  const payments = new Map(
    validated.payments.map((payment) => [
      payment.order_id.toLowerCase(),
      payment,
    ])
  );

  const allConfirmed = validated.payments.every(
    (payment) => payment.status === 'confirmado'
  );

  return (
    <main
      className="checkout-success-page"
      aria-busy={disabled}
    >
      <SuccessProgress />

      <header className="checkout-success-hero">
        <div
          className="checkout-success-icon"
          aria-hidden="true"
        >
          {allConfirmed ? '✓' : 'ℹ'}
        </div>

        <span className="checkout-success-eyebrow">
          STYLENPL / CONFIRMACIÓN
        </span>

        <h1>
          {allConfirmed
            ? '¡Compra confirmada!'
            : 'Compra registrada'}
        </h1>

        <p>
          {allConfirmed
            ? 'Gracias por darle una nueva oportunidad a cada prenda.'
            : 'Consulta el estado actualizado de tus pedidos y pagos.'}
        </p>

        <span className="checkout-success-date">
          {formatOrderDate(validated.created_at)}
        </span>
      </header>

      {(error || actionError) && (
        <div
          className="checkout-success-alert checkout-success-error"
          role="alert"
        >
          {actionError || error}
        </div>
      )}

      {notice && (
        <div
          className="checkout-success-alert checkout-success-notice"
          role="status"
        >
          {notice}
        </div>
      )}

      <SuccessSummary result={validated} />

      <section
        className="checkout-success-orders"
        aria-labelledby="checkout-success-orders-title"
      >
        <header className="checkout-success-section-header">
          <h2 id="checkout-success-orders-title">
            Tus pedidos
          </h2>

          <p>
            Se ha generado un pedido independiente
            por cada vendedor.
          </p>
        </header>

        <div className="checkout-success-order-grid">
          {validated.orders.map((order) => (
            <SuccessOrderCard
              key={order.id}
              order={order}
              payment={payments.get(
                order.id.toLowerCase()
              )}
              busy={disabled}
              onViewReceipt={onViewReceipt}
            />
          ))}
        </div>
      </section>

      <section
        className="checkout-success-information"
        aria-label="Informacion de la compra"
      >
        <div className="checkout-success-security">
          <span aria-hidden="true">
            {'\u{1F6E1}'}
          </span>

          <div>
            <h2>Compra exclusivamente simulada</h2>

            <p>
              No se ha realizado ningún cobro real.
              No se han solicitado datos bancarios.
            </p>
          </div>
        </div>

        <div className="checkout-success-sustainability">
          <span aria-hidden="true">
            {'\u{1F331}'}
          </span>

          <div>
            <h2>Moda circular</h2>

            <p>
              Reutilizar prendas ayuda a prolongar
              su vida útil y fomenta un consumo
              más responsable.
            </p>
          </div>
        </div>
      </section>

      <footer className="checkout-success-actions">
        <button
          type="button"
          className="checkout-success-primary-button"
          disabled={
            disabled ||
            typeof onViewPurchases !== 'function' ||
            typeof onAcknowledge !== 'function'
          }
          onClick={() =>
            handleNavigation(onViewPurchases)
          }
        >
          {leaving
            ? 'Procesando...'
            : 'Ver mis compras'}
        </button>

        <button
          type="button"
          className="checkout-success-secondary-button"
          disabled={
            disabled ||
            typeof onContinueShopping !== 'function' ||
            typeof onAcknowledge !== 'function'
          }
          onClick={() =>
            handleNavigation(onContinueShopping)
          }
        >
          Continuar explorando
        </button>
      </footer>
    </main>
  );
}
