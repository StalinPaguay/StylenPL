import { useEffect, useState } from 'react';

import {
  listAdminOrders,
  listAdminPayments,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  PAYMENT_METHODS,
} from '../services/adminCommerceService';

import './AdminCommercePage.css';

const PAGE_SIZE = 20;

const LABELS = Object.freeze({
  pendiente: 'Pendiente',
  confirmado: 'Confirmado',
  preparando: 'Preparando',
  enviado: 'Enviado',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
  rechazado: 'Rechazado',
  reembolsado: 'Reembolsado',
  tarjeta_simulada: 'Tarjeta simulada',
  transferencia_simulada: 'Transferencia simulada',
  efectivo_simulado: 'Efectivo simulado',
});

const currencyFormatter = new Intl.NumberFormat('es-EC', {
  style: 'currency',
  currency: 'USD',
});

const dateFormatter = new Intl.DateTimeFormat('es-EC', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Guayaquil',
});

const numberFormatter = new Intl.NumberFormat('es-EC');

function formatMoney(cents) {
  return Number.isSafeInteger(cents)
    ? currencyFormatter.format(cents / 100)
    : 'No disponible';
}

function formatDate(value) {
  if (!value) return 'No disponible';

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? 'No disponible'
    : dateFormatter.format(date);
}

function StatusBadge({ value }) {
  return (
    <span className={`ac-status ac-status-${value}`}>
      {LABELS[value] || 'No disponible'}
    </span>
  );
}

function Identifier({ value }) {
  if (typeof value !== 'string' || !value) {
    return <span>No disponible</span>;
  }

  return (
    <span className="ac-identifier" title={value}>
      {value}
    </span>
  );
}

function FilterSelect({
  id,
  label,
  value,
  options,
  onChange,
}) {
  return (
    <div className="ac-filter">
      <label htmlFor={id}>{label}</label>

      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Todos</option>

        {options.map((option) => (
          <option key={option} value={option}>
            {LABELS[option]}
          </option>
        ))}
      </select>
    </div>
  );
}

function OrdersTable({ items }) {
  return (
    <table className="ac-table">
      <caption className="ac-sr-only">
        Registro administrativo de pedidos
      </caption>

      <thead>
        <tr>
          <th scope="col">Pedido</th>
          <th scope="col">Comprador</th>
          <th scope="col">Vendedor</th>
          <th scope="col">Estado</th>
          <th scope="col">Pago</th>
          <th scope="col">Total USD</th>
          <th scope="col">Fecha</th>
        </tr>
      </thead>

      <tbody>
        {items.map((order) => (
          <tr key={order.id}>
            <th scope="row">
              <Identifier value={order.id} />
            </th>

            <td>
              <Identifier value={order.buyer_id} />
            </td>

            <td>
              <Identifier value={order.seller_id} />
            </td>

            <td>
              <StatusBadge value={order.status} />
            </td>

            <td>
              <StatusBadge value={order.payment_status} />
            </td>

            <td className="ac-money">
              {formatMoney(order.total_cents)}
            </td>

            <td>{formatDate(order.created_at)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function PaymentsTable({ items }) {
  return (
    <table className="ac-table">
      <caption className="ac-sr-only">
        Registro administrativo de pagos simulados
      </caption>

      <thead>
        <tr>
          <th scope="col">Pago</th>
          <th scope="col">Pedido</th>
          <th scope="col">Referencia</th>
          <th scope="col">Método</th>
          <th scope="col">Estado</th>
          <th scope="col">Importe USD</th>
          <th scope="col">Fecha</th>
        </tr>
      </thead>

      <tbody>
        {items.map((payment) => (
          <tr key={payment.id}>
            <th scope="row">
              <Identifier value={payment.id} />
            </th>

            <td>
              <Identifier value={payment.order_id} />
            </td>

            <td>
              <Identifier value={payment.reference} />
            </td>

            <td>
              {LABELS[payment.method] || 'No disponible'}
            </td>

            <td>
              <StatusBadge value={payment.status} />
            </td>

            <td className="ac-money">
              {formatMoney(payment.amount_cents)}
            </td>

            <td>{formatDate(payment.created_at)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function CommerceWorkspace({ token, onBack }) {
  const [mode, setMode] = useState('orders');
  const [status, setStatus] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [method, setMethod] = useState('');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);

  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const queryKey = JSON.stringify([
    mode,
    status,
    paymentStatus,
    method,
    page,
    revision,
  ]);

  const current = result?.key === queryKey
    ? result.data
    : null;

  const currentError = error?.key === queryKey
    ? error.message
    : '';

  const loading = !current && !currentError;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      try {
        const options = {
          page,
          pageSize: PAGE_SIZE,
          status,
          paymentStatus,
          method,
        };

        const data = mode === 'orders'
          ? await listAdminOrders(
              token,
              options,
              controller.signal
            )
          : await listAdminPayments(
              token,
              options,
              controller.signal
            );

        if (!active || controller.signal.aborted) return;

        const lastPage = Math.max(
          1,
          Math.min(data.total_pages, 10000)
        );

        if (page > lastPage) {
          setPage(lastPage);
          return;
        }

        setResult({
          key: queryKey,
          data,
        });

        setError('');

      } catch (requestError) {
        if (!active || controller.signal.aborted) return;

        setError({
          key: queryKey,
          message: requestError instanceof Error
            ? requestError.message
            : 'No se pudo consultar el registro comercial.',
        });
      }
    }

    load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    token,
    mode,
    status,
    paymentStatus,
    method,
    page,
    revision,
    queryKey,
  ]);

  function changeMode(nextMode) {
    if (nextMode === mode) return;

    setMode(nextMode);
    setStatus('');
    setPaymentStatus('');
    setMethod('');
    setPage(1);
  }

  function changeFilter(setter, value) {
    setter(value);
    setPage(1);
  }

  function resetFilters() {
    setStatus('');
    setPaymentStatus('');
    setMethod('');
    setPage(1);
  }

  function refresh() {
    setRevision((previous) => previous + 1);
  }

  return (
    <main className="ac-page">
      <header className="ac-header">
        <div>
          <p className="ac-eyebrow">
            STYLENPL / ADMINISTRACIÓN
          </p>

          <h1>Administración comercial</h1>

          <p>
            Supervisa los pedidos y pagos registrados
            en la comunidad StylenPL.
          </p>
        </div>

        <button
          type="button"
          className="ac-button ac-button-secondary"
          onClick={onBack}
        >
          Volver al panel
        </button>
      </header>

      <section
        className="ac-banner"
        aria-label="Información comercial"
      >
        <strong>Entorno comercial simulado</strong>

        <p>
          Los importes corresponden a operaciones
          simuladas. No representan cobros bancarios
          ni movimientos de dinero real.
        </p>

        <span className="ac-readonly">
          Supervisión de solo lectura
        </span>
      </section>

      <section className="ac-panel">
        <div
          className="ac-tabs"
          role="group"
          aria-label="Tipo de registro comercial"
        >
          <button
            type="button"
            aria-pressed={mode === 'orders'}
            className={
              mode === 'orders' ? 'ac-tab-active' : ''
            }
            onClick={() => changeMode('orders')}
          >
            Pedidos
          </button>

          <button
            type="button"
            aria-pressed={mode === 'payments'}
            className={
              mode === 'payments' ? 'ac-tab-active' : ''
            }
            onClick={() => changeMode('payments')}
          >
            Pagos simulados
          </button>
        </div>

        <div className="ac-filters">
          <FilterSelect
            id="ac-status-filter"
            label="Estado"
            value={status}
            options={
              mode === 'orders'
                ? ORDER_STATUSES
                : PAYMENT_STATUSES
            }
            onChange={(value) => changeFilter(
              setStatus,
              value
            )}
          />

          {mode === 'orders' ? (
            <FilterSelect
              id="ac-payment-status-filter"
              label="Estado del pago"
              value={paymentStatus}
              options={PAYMENT_STATUSES}
              onChange={(value) => changeFilter(
                setPaymentStatus,
                value
              )}
            />
          ) : (
            <FilterSelect
              id="ac-method-filter"
              label="Método de pago"
              value={method}
              options={PAYMENT_METHODS}
              onChange={(value) => changeFilter(
                setMethod,
                value
              )}
            />
          )}

          <button
            type="button"
            className="ac-button ac-button-secondary"
            onClick={resetFilters}
          >
            Limpiar filtros
          </button>
        </div>
      </section>

      <section
        className="ac-panel"
        aria-labelledby="ac-results-title"
        aria-busy={loading}
      >
        <div className="ac-results-header">
          <div>
            <h2 id="ac-results-title">
              {mode === 'orders'
                ? 'Registro de pedidos'
                : 'Registro de pagos'}
            </h2>

            {current && (
              <p role="status">
                {numberFormatter.format(current.total)}
                {' registros encontrados'}
              </p>
            )}
          </div>

          <button
            type="button"
            className="ac-button"
            onClick={refresh}
            disabled={loading}
          >
            Actualizar
          </button>
        </div>

        {loading && (
          <div className="ac-feedback" role="status">
            Consultando registros comerciales...
          </div>
        )}

        {currentError && (
          <div className="ac-feedback ac-error" role="alert">
            <p>{currentError}</p>

            <button
              type="button"
              className="ac-button"
              onClick={refresh}
            >
              Reintentar consulta
            </button>
          </div>
        )}

        {current && current.items.length === 0 && (
          <div className="ac-feedback">
            <strong>No hay registros disponibles</strong>
            <p>
              No existen operaciones que coincidan
              con los filtros seleccionados.
            </p>
          </div>
        )}

        {current && current.items.length > 0 && (
          <div
            className="ac-table-wrapper"
            role="region"
            aria-label="Tabla de registros comerciales"
            tabIndex={0}
          >
            {mode === 'orders' ? (
              <OrdersTable items={current.items} />
            ) : (
              <PaymentsTable items={current.items} />
            )}
          </div>
        )}

        {current && (
          <nav
            className="ac-pagination"
            aria-label="Paginación comercial"
          >
            <button
              type="button"
              className="ac-button ac-button-secondary"
              disabled={!current.has_previous}
              onClick={() => setPage(
                (previous) => Math.max(1, previous - 1)
              )}
            >
              Anterior
            </button>

            <span>
              Página {page} de{' '}
              {Math.max(1, current.total_pages)}
            </span>

            <button
              type="button"
              className="ac-button ac-button-secondary"
              disabled={!current.has_next || page >= 10000}
              onClick={() => setPage(
                (previous) => Math.min(10000, previous + 1)
              )}
            >
              Siguiente
            </button>
          </nav>
        )}

        {current && current.total_pages > 10000 && (
          <p className="ac-note">
            Utiliza los filtros para consultar registros
            fuera del límite de paginación.
          </p>
        )}
      </section>

      <footer className="ac-note">
        Horario de Ecuador continental. Importes expresados
        en USD. La administración comercial no modifica
        pedidos ni pagos.
      </footer>
    </main>
  );
}

export default function AdminCommercePage({
  token,
  onBack,
}) {
  return (
    <CommerceWorkspace
      key={token}
      token={token}
      onBack={onBack}
    />
  );
}
