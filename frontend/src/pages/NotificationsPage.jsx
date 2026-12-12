import './NotificationsPage.css';

const EVENT_TYPES = Object.freeze({
  exchange_request_received: {
    icon: '\u{1F4E9}',
    label: 'Solicitud recibida',
    category: 'exchange',
  },
  exchange_request_accepted: {
    icon: '\u{2705}',
    label: 'Solicitud aceptada',
    category: 'exchange',
  },
  exchange_request_rejected: {
    icon: '\u{1F4CB}',
    label: 'Solicitud rechazada',
    category: 'exchange',
  },
  exchange_request_cancelled: {
    icon: '\u{1F4CB}',
    label: 'Solicitud cancelada',
    category: 'exchange',
  },
  exchange_completed: {
    icon: '\u{1F91D}',
    label: 'Intercambio completado',
    category: 'exchange',
  },
  purchase_confirmed: {
    icon: '\u{1F6CD}',
    label: 'Compra confirmada',
    category: 'commerce',
  },
  sale_confirmed: {
    icon: '\u{1F4B5}',
    label: 'Venta confirmada',
    category: 'commerce',
  },
  order_preparing: {
    icon: '\u{1F4E6}',
    label: 'Pedido en preparación',
    category: 'commerce',
  },
  order_shipped: {
    icon: '\u{1F69A}',
    label: 'Pedido enviado',
    category: 'commerce',
  },
  order_delivered: {
    icon: '\u{2705}',
    label: 'Pedido entregado',
    category: 'commerce',
  },
  rating_received: {
    icon: '\u{2B50}',
    label: 'Nueva calificación',
    category: 'rating',
  },
});

const DESTINATIONS = Object.freeze({
  exchanges: 'Ver intercambios',
  orders: 'Ver pedidos',
  profile: 'Ver perfil',
});

const dateFormatter = new Intl.DateTimeFormat(
  'es-EC',
  {
    dateStyle: 'medium',
    timeStyle: 'short',
  }
);

function formatDate(value) {
  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? 'Fecha no disponible'
    : dateFormatter.format(date);
}

function NotificationItem({
  item,
  busy,
  onRead,
  onOpen,
}) {
  const event = Object.hasOwn(EVENT_TYPES, item.type)
    ? EVENT_TYPES[item.type]
    : {
        icon: '\u{1F514}',
        label: 'Notificación',
        category: 'general',
      };

  const destination = Object.hasOwn(
    DESTINATIONS,
    item.destination
  )
    ? DESTINATIONS[item.destination]
    : null;

  return (
    <article
      className={
        `notification-item notification-item--${event.category}` +
        (item.is_read ? '' : ' notification-item--unread')
      }
    >
      <div
        className="notification-item-icon"
        aria-hidden="true"
      >
        {event.icon}
      </div>

      <div className="notification-item-content">
        <div className="notification-item-meta">
          <span>{event.label}</span>

          <span
            className={
              item.is_read
                ? 'notification-read-label'
                : 'notification-unread-label'
            }
          >
            {item.is_read ? 'Leída' : 'Nueva'}
          </span>
        </div>

        <h3>{item.title}</h3>

        <p>{item.message}</p>

        <time dateTime={item.created_at}>
          {formatDate(item.created_at)}
        </time>

        <div className="notification-item-actions">
          {destination && (
            <button
              type="button"
              className="notification-button notification-button--primary"
              disabled={busy}
              onClick={() => onOpen(item)}
            >
              {destination}
            </button>
          )}

          {!item.is_read && (
            <button
              type="button"
              className="notification-button"
              disabled={busy}
              onClick={() => onRead(item.id)}
            >
              Marcar como leída
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export default function NotificationsPage({
  notifications,
  onNavigate,
  onBack,
}) {
  if (!notifications) {
    return (
      <main className="notifications-page">
        <p role="alert">
          El servicio de notificaciones no está disponible.
        </p>
      </main>
    );
  }

  const {
    items,
    total,
    unreadCount,
    totalPages,
    page,
    hasNext,
    hasPrevious,
    unreadOnly,
    loading,
    busy,
    error,
    counterError,
    mutationError,
    notice,
    refresh,
    refreshCount,
    setPage,
    setUnreadOnly,
    markAsRead,
    markAllAsRead,
    clearNotice,
  } = notifications;

  const blocked = busy || loading;

  async function handleOpen(item) {
    if (
      blocked ||
      !Object.hasOwn(DESTINATIONS, item.destination) ||
      typeof onNavigate !== 'function'
    ) {
      return;
    }

    if (!item.is_read) {
      const result = await markAsRead(item.id);

      if (!result) {
        return;
      }
    }

    onNavigate(item.destination);
  }

  function handleRefresh() {
    if (blocked) {
      return;
    }

    void refresh();
    void refreshCount();
  }

  function handleReadAll() {
    if (blocked || unreadCount === 0) {
      return;
    }

    void markAllAsRead();
  }

  return (
    <main
      className="notifications-page"
      aria-labelledby="notifications-title"
    >
      <header className="notifications-hero">
        <div>
          <span className="notifications-eyebrow">
            STYLENPL / MI ACTIVIDAD
          </span>

          <h1 id="notifications-title">
            Notificaciones
          </h1>

          <p>
            Mantente al día con tus compras, ventas,
            intercambios y calificaciones.
          </p>
        </div>

        {typeof onBack === 'function' && (
          <button
            type="button"
            className="notification-button notification-button--hero"
            disabled={busy}
            onClick={onBack}
          >
            Volver al inicio
          </button>
        )}
      </header>

      <section
        className="notifications-summary"
        aria-label="Resumen de notificaciones"
      >
        <article className="notifications-summary-card">
          <span>Sin leer</span>
          <strong aria-live="polite">
            {counterError ? '—' : unreadCount}
          </strong>
          <p>Notificaciones pendientes de lectura</p>
        </article>

        <article className="notifications-summary-card">
          <span>
            {unreadOnly ? 'Resultados sin leer' : 'Historial total'}
          </span>
          <strong>{total}</strong>
          <p>Notificaciones del filtro seleccionado</p>
        </article>

        <article className="notifications-summary-card">
          <span>Estado del servicio</span>
          <strong className="notifications-service-state">
            {error || counterError
              ? 'Revisar conexión'
              : blocked
                ? 'Actualizando'
                : 'Disponible'}
          </strong>
          <p>Actualización automática del contador</p>
        </article>
      </section>

      <section
        className="notifications-panel"
        aria-labelledby="notifications-history-title"
        aria-busy={blocked}
      >
        <div className="notifications-toolbar">
          <div>
            <h2 id="notifications-history-title">
              Mi historial
            </h2>
            <p>Actividad reciente de tu cuenta.</p>
          </div>

          <div className="notifications-toolbar-actions">
            <button
              type="button"
              className="notification-button"
              disabled={blocked}
              onClick={handleRefresh}
            >
              Actualizar
            </button>

            <button
              type="button"
              className="notification-button notification-button--primary"
              disabled={blocked || unreadCount === 0}
              onClick={handleReadAll}
            >
              Marcar todas como leídas
            </button>
          </div>
        </div>

        <div
          className="notifications-filters"
          role="group"
          aria-label="Filtrar notificaciones"
        >
          <button
            type="button"
            aria-pressed={!unreadOnly}
            disabled={blocked}
            onClick={() => setUnreadOnly(false)}
          >
            Todas
          </button>

          <button
            type="button"
            aria-pressed={unreadOnly}
            disabled={blocked}
            onClick={() => setUnreadOnly(true)}
          >
            Sin leer
          </button>
        </div>

        {notice && (
          <div
            className="notifications-feedback notifications-feedback--success"
            role="status"
          >
            <span>{notice}</span>

            <button
              type="button"
              className="notification-button"
              onClick={clearNotice}
            >
              Cerrar
            </button>
          </div>
        )}

        {mutationError && (
          <p
            className="notifications-feedback notifications-feedback--error"
            role="alert"
          >
            {mutationError}
          </p>
        )}

        {counterError && (
          <div
            className="notifications-feedback notifications-feedback--error"
            role="alert"
          >
            <span>
              No se pudo actualizar el contador.
            </span>

            <button
              type="button"
              className="notification-button"
              disabled={blocked}
              onClick={() => void refreshCount()}
            >
              Reintentar
            </button>
          </div>
        )}

        {loading ? (
          <div className="notifications-empty" role="status">
            <span
              className="notifications-spinner"
              aria-hidden="true"
            />
            <h3>Cargando notificaciones...</h3>
          </div>
        ) : error ? (
          <div className="notifications-empty" role="alert">
            <h3>No se pudo cargar el historial</h3>
            <p>{error}</p>

            <button
              type="button"
              className="notification-button"
              disabled={busy}
              onClick={handleRefresh}
            >
              Reintentar
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="notifications-empty">
            <span
              className="notifications-empty-icon"
              aria-hidden="true"
            >
              {'\u{1F514}'}
            </span>

            <h3>
              {unreadOnly
                ? 'No tienes notificaciones sin leer'
                : 'Todavía no tienes notificaciones'}
            </h3>

            <p>
              {unreadOnly
                ? 'Puedes consultar tu historial completo.'
                : 'Tu actividad comercial aparecerá aquí.'}
            </p>

            {unreadOnly && (
              <button
                type="button"
                className="notification-button"
                disabled={busy}
                onClick={() => setUnreadOnly(false)}
              >
                Ver todas
              </button>
            )}
          </div>
        ) : (
          <div className="notifications-list">
            {items.map((item) => (
              <NotificationItem
                key={item.id}
                item={item}
                busy={blocked}
                onRead={markAsRead}
                onOpen={handleOpen}
              />
            ))}
          </div>
        )}

        {!error && totalPages > 1 && (
          <nav
            className="notifications-pagination"
            aria-label="Paginación de notificaciones"
          >
            <button
              type="button"
              className="notification-button"
              disabled={blocked || !hasPrevious}
              onClick={() => setPage(page - 1)}
            >
              Anterior
            </button>

            <span aria-live="polite">
              Página {page} de {totalPages}
            </span>

            <button
              type="button"
              className="notification-button"
              disabled={blocked || !hasNext}
              onClick={() => setPage(page + 1)}
            >
              Siguiente
            </button>
          </nav>
        )}
      </section>
    </main>
  );
}
