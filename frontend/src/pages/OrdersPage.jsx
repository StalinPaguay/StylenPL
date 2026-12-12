import './OrdersPage.css';
import {
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import OrderCard from '../components/OrderCard';
import OrderDetails from '../components/OrderDetails';
import OrderReceipt from '../components/OrderReceipt';

import useOrders from '../hooks/useOrders';

import {
  getOrderStatusLabel,
} from '../services/orderService';

const OBJECT_ID = /^[a-fA-F0-9]{24}$/;

const STATUS_OPTIONS = [
  'pendiente',
  'confirmado',
  'preparando',
  'enviado',
  'entregado',
  'cancelado',
];

function validId(value) {
  return (
    typeof value === 'string' &&
    OBJECT_ID.test(value)
  );
}

function OrdersHeader({
  onContinueShopping,
}) {
  return (
    <header className="orders-page-header">
      <div className="orders-page-heading">
        <span className="orders-page-eyebrow">
          STYLENPL
        </span>

        <h1>Mis pedidos</h1>

        <p>
          Consulta tus compras, gestiona tus ventas
          y realiza el seguimiento de tus prendas.
        </p>
      </div>

      {typeof onContinueShopping === 'function' && (
        <button
          type="button"
          className="orders-page-secondary-button"
          onClick={onContinueShopping}
        >
          Explorar marketplace
        </button>
      )}
    </header>
  );
}

function OrdersModeSelector({
  mode,
  disabled,
  onChange,
}) {
  return (
    <div
      className="orders-page-modes"
      role="group"
      aria-label="Tipo de historial comercial"
    >
      <button
        type="button"
        className="orders-page-mode"
        aria-pressed={mode === 'purchases'}
        disabled={disabled}
        onClick={() => onChange('purchases')}
      >
        <span
          className="orders-page-mode-icon"
          aria-hidden="true"
        >
          {'\u{1F6CD}'}
        </span>

        <span>
          <strong>Mis compras</strong>
          <small>Prendas adquiridas</small>
        </span>
      </button>

      <button
        type="button"
        className="orders-page-mode"
        aria-pressed={mode === 'sales'}
        disabled={disabled}
        onClick={() => onChange('sales')}
      >
        <span
          className="orders-page-mode-icon"
          aria-hidden="true"
        >
          {'\u{1F4E6}'}
        </span>

        <span>
          <strong>Mis ventas</strong>
          <small>Prendas vendidas</small>
        </span>
      </button>
    </div>
  );
}

function OrdersFilters({
  status,
  busy,
  loading,
  onChange,
  onRefresh,
}) {
  const filterId = useId();

  return (
    <section
      className="orders-page-filters"
      aria-label="Filtros de pedidos"
    >
      <div className="orders-page-filter-field">
        <label htmlFor={filterId}>
          Estado del pedido
        </label>

        <select
          id={filterId}
          value={status}
          disabled={busy}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        >
          <option value="">
            Todos los estados
          </option>

          {STATUS_OPTIONS.map((value) => (
            <option key={value} value={value}>
              {getOrderStatusLabel(value)}
            </option>
          ))}
        </select>
      </div>

      <button
        type="button"
        className="orders-page-secondary-button"
        disabled={busy || loading}
        onClick={onRefresh}
      >
        {loading
          ? 'Consultando...'
          : 'Actualizar historial'}
      </button>
    </section>
  );
}

function OrdersPagination({
  page,
  totalPages,
  hasNext,
  hasPrevious,
  disabled,
  onChange,
}) {
  if (totalPages <= 1) {
    return null;
  }

  return (
    <nav
      className="orders-page-pagination"
      aria-label="Paginación de pedidos"
    >
      <button
        type="button"
        className="orders-page-secondary-button"
        disabled={disabled || !hasPrevious}
        onClick={() => onChange(page - 1)}
      >
        Anterior
      </button>

      <span aria-live="polite">
        Página {page} de {totalPages}
      </span>

      <button
        type="button"
        className="orders-page-secondary-button"
        disabled={
          disabled ||
          !hasNext ||
          page >= 10000
        }
        onClick={() => onChange(page + 1)}
      >
        Siguiente
      </button>
    </nav>
  );
}

function OrdersEmpty({
  mode,
  filtered,
  onClearFilter,
  onContinueShopping,
}) {
  return (
    <section className="orders-page-empty">
      <span
        className="orders-page-empty-icon"
        aria-hidden="true"
      >
        {'\u{1F4E6}'}
      </span>

      <h2>
        {filtered
          ? 'No hay pedidos con este estado'
          : mode === 'purchases'
            ? 'Todavía no tienes compras'
            : 'Todavía no tienes ventas'}
      </h2>

      <p>
        {filtered
          ? 'Prueba seleccionando otro estado.'
          : mode === 'purchases'
            ? 'Tus compras aparecerán aquí.'
            : 'Tus ventas aparecerán aquí.'}
      </p>

      {filtered ? (
        <button
          type="button"
          className="orders-page-primary-button"
          onClick={onClearFilter}
        >
          Mostrar todos los pedidos
        </button>
      ) : (
        mode === 'purchases' &&
        typeof onContinueShopping === 'function' && (
          <button
            type="button"
            className="orders-page-primary-button"
            onClick={onContinueShopping}
          >
            Explorar prendas
          </button>
        )
      )}
    </section>
  );
}

function OrderDialog({
  children,
  busy,
  onClose,
}) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return undefined;
    }

    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;

    if (!dialog.open) {
      dialog.showModal();
    }

    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    return () => {
      if (dialog.open) {
        dialog.close();
      }

      document.body.style.overflow = previousOverflow;

      if (
        previousFocus instanceof HTMLElement &&
        previousFocus.isConnected
      ) {
        previousFocus.focus();
      }
    };
  }, []);

  function handleCancel(event) {
    event.preventDefault();

    if (!busy) {
      onClose();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="orders-page-dialog"
      aria-labelledby={titleId}
      onCancel={handleCancel}
    >
      <div className="orders-page-dialog-toolbar">
        <h2 id={titleId}>
          Información comercial
        </h2>

        <button
          ref={closeRef}
          type="button"
          className="orders-page-dialog-close"
          aria-label="Cerrar ventana"
          disabled={busy}
          onClick={onClose}
        >
          {'×'}
        </button>
      </div>

      <div className="orders-page-dialog-content">
        {children}
      </div>
    </dialog>
  );
}

function OrdersHistory({
  onRate,
  orders,
  userId,
  openDetails,
  openReceipt,
  onContinueShopping,
}) {
  if (orders.loading) {
    return (
      <section
        className="orders-page-loading"
        role="status"
        aria-busy="true"
      >
        <span
          className="orders-page-spinner"
          aria-hidden="true"
        />

        Consultando historial comercial...
      </section>
    );
  }

  if (orders.error) {
    return (
      <section
        className="orders-page-error"
        role="alert"
      >
        <h2>No se pudo consultar el historial</h2>

        <p>{orders.error}</p>

        <button
          type="button"
          className="orders-page-secondary-button"
          disabled={orders.busy}
          onClick={orders.refresh}
        >
          Reintentar consulta
        </button>
      </section>
    );
  }

  if (!orders.orders.length) {
    return (
      <OrdersEmpty
        mode={orders.filters.mode}
        filtered={Boolean(orders.filters.status)}
        onClearFilter={() => orders.setStatusFilter('')}
        onContinueShopping={onContinueShopping}
      />
    );
  }

  return (
    <section
      className="orders-page-history"
      aria-label="Historial comercial"
      aria-busy={orders.busy}
    >
      <div className="orders-page-results">
        <h2>
          {orders.filters.mode === 'purchases'
            ? 'Historial de compras'
            : 'Historial de ventas'}
        </h2>

        <p role="status">
          {orders.total}{' '}
          {orders.total === 1
            ? 'pedido encontrado'
            : 'pedidos encontrados'}
        </p>
      </div>

      <div className="orders-page-grid">
        {orders.orders.map((order) => (
          <div key={order.id} className="rating-order-entry">
          <OrderCard
              order={order}
              userId={userId}
              busy={orders.busy}
              error={orders.mutationErrors[order.id] || ''}
              onViewDetails={() => openDetails(order.id)}
              onViewReceipt={() => openReceipt(order.id)}
          />

          {order.status === 'entregado' &&
            typeof onRate === 'function' && (
              <button
                type="button"
                className="rating-commercial-button"
                disabled={orders.busy}
                onClick={() =>
                  onRate(
                    'order',
                    order.id,
                    `Pedido ${order.id.slice(-8).toUpperCase()}`
                  )
                }
              >
                {'\u2605'} Calificar experiencia
              </button>
            )}
          </div>
        ))}
      </div>

      <OrdersPagination
        page={orders.page}
        totalPages={orders.totalPages}
        hasNext={orders.hasNext}
        hasPrevious={orders.hasPrevious}
        disabled={orders.busy || orders.loading}
        onChange={orders.setPage}
      />
    </section>
  );
}

function OrdersWorkspace({
  onRate,
  token,
  userId,
  initialReceiptId,
  onReturnToCheckout,
  onContinueShopping,
}) {
  const orders = useOrders({
    token,
    userId,
    enabled: true,
  });

  const [dialog, setDialog] = useState(() =>
    validId(initialReceiptId)
      ? {
          type: 'receipt',
          orderId: initialReceiptId.toLowerCase(),
        }
      : null
  );

  const dialogRef = useRef(dialog);

  const openReceiptQuery = orders.openReceipt;

  useEffect(() => {
    if (validId(initialReceiptId)) {
      void openReceiptQuery(initialReceiptId.toLowerCase());
    }
  }, [initialReceiptId, openReceiptQuery]);

  function selectDialog(value) {
    dialogRef.current = value;
    setDialog(value);
  }

  function openDetails(orderId) {
    if (orders.busy || !validId(orderId)) {
      return;
    }

    selectDialog({
      type: 'details',
      orderId,
    });

    void orders.openDetails(orderId);
  }

  function openReceipt(orderId) {
    if (orders.busy || !validId(orderId)) {
      return;
    }

    selectDialog({
      type: 'receipt',
      orderId,
    });

    void orders.openReceipt(orderId);
  }

  function closeDialog() {
    if (orders.busy) {
      return;
    }

    selectDialog(null);
    orders.closeDetails();
  }

  function retryDialog() {
    const current = dialogRef.current;

    if (!current || orders.busy) {
      return;
    }

    if (current.type === 'receipt') {
      void orders.openReceipt(current.orderId);
    } else {
      void orders.openDetails(current.orderId);
    }
  }

  const selectedOrder = (
    dialog &&
    orders.selectedOrder?.id === dialog.orderId
  )
    ? orders.selectedOrder
    : null;

  const selectedReceipt = (
    selectedOrder &&
    orders.receipt?.order_id === selectedOrder.id
  )
    ? orders.receipt
    : null;

  const dialogError = dialog
    ? orders.mutationErrors[dialog.orderId] || ''
    : '';

  return (
    <main className="orders-page">
      <OrdersHeader
        onContinueShopping={
          orders.busy
            ? undefined
            : onContinueShopping
        }
      />

      {typeof onReturnToCheckout === 'function' && (
        <div>
          <button
            type="button"
            className="orders-page-secondary-button"
            disabled={orders.busy}
            onClick={onReturnToCheckout}
          >
            Volver a la confirmación de compra
          </button>
        </div>
      )}

      <aside className="orders-page-simulation">
        <strong>Operaciones comerciales simuladas</strong>

        <p>
          Los pedidos y comprobantes de StylenPL
          son demostrativos. No generan cobros reales.
        </p>
      </aside>

      <OrdersModeSelector
        mode={orders.filters.mode}
        disabled={orders.busy}
        onChange={orders.setMode}
      />

      <OrdersFilters
        status={orders.filters.status}
        busy={orders.busy}
        loading={orders.loading}
        onChange={orders.setStatusFilter}
        onRefresh={orders.refresh}
      />

      {orders.notice && (
        <div
          className="orders-page-notice"
          role="status"
        >
          <p>{orders.notice}</p>

          <button
            type="button"
            className="orders-page-secondary-button"
            onClick={orders.clearNotice}
          >
            Cerrar aviso
          </button>
        </div>
      )}

      <OrdersHistory
        onRate={onRate}
        orders={orders}
        userId={userId}
        openDetails={openDetails}
        openReceipt={openReceipt}
        onContinueShopping={onContinueShopping}
      />

      {dialog && (
        <OrderDialog
          busy={orders.busy}
          onClose={closeDialog}
        >
          {dialog.type === 'receipt' ? (
            <OrderReceipt
              order={selectedOrder}
              payment={selectedReceipt}
              userId={userId}
              loading={
                orders.detailLoading ||
                orders.receiptLoading
              }
              error={
                orders.detailError ||
                orders.receiptError
              }
              onRetry={retryDialog}
              onClose={closeDialog}
            />
          ) : (
            <OrderDetails
              order={selectedOrder}
              userId={userId}
              loading={orders.detailLoading}
              busy={orders.busy}
              error={
                orders.detailError ||
                dialogError
              }
              notice={orders.notice}
              onRetry={retryDialog}
              onClose={closeDialog}
              onViewReceipt={openReceipt}
              onUpdateStatus={orders.updateStatus}
            />
          )}
        </OrderDialog>
      )}
    </main>
  );
}

export default function OrdersPage({
  onRate,
  token = null,
  userId = null,
  initialReceiptId = null,
  onReturnToCheckout,
  onContinueShopping,
}) {
  if (
    typeof token !== 'string' ||
    !token.trim() ||
    !validId(userId)
  ) {
    return (
      <main className="orders-page">
        <section
          className="orders-page-error"
          role="alert"
        >
          <h1>Mis pedidos</h1>

          <p>
            Inicia sesión para consultar
            tu historial comercial.
          </p>
        </section>
      </main>
    );
  }

  return (
    <OrdersWorkspace
      onRate={onRate}
      key={`${userId.toLowerCase()}:${token}:${initialReceiptId || ""}`}
      token={token}
      userId={userId.toLowerCase()}
      initialReceiptId={
        validId(initialReceiptId)
          ? initialReceiptId.toLowerCase()
          : null
      }
      onReturnToCheckout={onReturnToCheckout}
      onContinueShopping={onContinueShopping}
    />
  );
}
