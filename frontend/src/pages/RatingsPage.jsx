import './RatingsPage.css';

const DISTRIBUTION = [
  { score: 5, key: 'five' },
  { score: 4, key: 'four' },
  { score: 3, key: 'three' },
  { score: 2, key: 'two' },
  { score: 1, key: 'one' },
];

const RESOURCE_LABELS = {
  order: 'Compra o venta',
  exchange: 'Intercambio',
};

const ROLE_LABELS = {
  comprador: 'Comprador',
  vendedor: 'Vendedor',
  propietario: 'Propietario',
  solicitante: 'Solicitante',
};

const dateFormatter = new Intl.DateTimeFormat(
  'es-EC',
  {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Guayaquil',
  },
);

const numberFormatter = new Intl.NumberFormat(
  'es-EC',
  {
    maximumFractionDigits: 2,
    minimumFractionDigits: 1,
  },
);

function formatDate(value) {
  const date = new Date(value);

  return Number.isFinite(date.getTime())
    ? dateFormatter.format(date)
    : 'Fecha no disponible';
}

export function RatingStars({
  score,
  className = '',
}) {
  const validScore = (
    typeof score === 'number' &&
    Number.isFinite(score) &&
    score >= 0 &&
    score <= 5
  ) ? score : 0;

  return (
    <span
      className={`rating-stars ${className}`}
      role="img"
      aria-label={`${validScore} de 5 estrellas`}
    >
      {Array.from(
        { length: 5 },
        (_, index) => {
          const fill = Math.max(
            0,
            Math.min(
              100,
              (validScore - index) * 100,
            ),
          );

          return (
            <span
              key={index}
              className="rating-star"
              aria-hidden="true"
            >
              <span className="rating-star-base">
                {'★'}
              </span>

              <span
                className="rating-star-fill"
                style={{ width: `${fill}%` }}
              >
                {'★'}
              </span>
            </span>
          );
        },
      )}
    </span>
  );
}

function Feedback({
  message,
  onRetry,
  disabled = false,
}) {
  return (
    <div
      className="ratings-feedback ratings-feedback-error"
      role="alert"
    >
      <p>{message}</p>

      {onRetry && (
        <button
          type="button"
          className="ratings-button ratings-button-secondary"
          onClick={onRetry}
          disabled={disabled}
        >
          Reintentar
        </button>
      )}
    </div>
  );
}

function ReputationSummary({
  reputation,
  loading,
  error,
  onRetry,
  busy,
}) {
  if (loading && !reputation) {
    return (
      <section
        className="ratings-panel"
        aria-busy="true"
        role="status"
      >
        Consultando reputación...
      </section>
    );
  }

  if (error) {
    return (
      <Feedback
        message={error}
        onRetry={onRetry}
        disabled={busy || loading}
      />
    );
  }

  if (!reputation) {
    return (
      <section className="ratings-panel">
        <h2>Mi reputación</h2>
        <p>Información todavía no disponible.</p>

        <button
          type="button"
          className="ratings-button ratings-button-secondary"
          onClick={onRetry}
          disabled={busy || loading}
        >
          Consultar reputación
        </button>
      </section>
    );
  }

  const total = reputation.total_ratings;
  const average = reputation.average_score;

  return (
    <section
      className="ratings-reputation"
      aria-labelledby="ratings-reputation-title"
      aria-busy={loading}
    >
      <div className="ratings-panel ratings-score-panel">
        <span className="ratings-eyebrow">
          CONFIANZA EN LA COMUNIDAD
        </span>

        <h2 id="ratings-reputation-title">
          Mi reputación
        </h2>

        {total > 0 && average !== null ? (
          <>
            <div className="ratings-average">
              {numberFormatter.format(average)}
              <span> / 5</span>
            </div>

            <RatingStars score={average} />

            <p>
              {total} {total === 1
                ? 'calificación publicada'
                : 'calificaciones publicadas'}
            </p>
          </>
        ) : (
          <>
            <div className="ratings-average">
              Sin valoraciones
            </div>

            <RatingStars score={0} />

            <p>
              Tu reputación se construirá
              con las calificaciones de operaciones
              completadas.
            </p>
          </>
        )}

        <span className="ratings-verification">
          {'✓'} Operaciones verificadas
        </span>
      </div>

      <div className="ratings-panel ratings-distribution">
        <h2>Distribución de estrellas</h2>

        <p>
          Calificaciones publicadas por participantes
          de operaciones completadas.
        </p>

        {DISTRIBUTION.map(({ score, key }) => {
          const count = reputation.distribution[key];

          const percentage = total > 0
            ? count / total * 100
            : 0;

          return (
            <div
              key={key}
              className="ratings-distribution-row"
            >
              <span className="ratings-distribution-label">
                {score} {'★'}
              </span>

              <div
                className="ratings-distribution-track"
                role="progressbar"
                aria-label={`${score} estrellas`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(percentage)}
                aria-valuetext={`${count} calificaciones`}
              >
                <div
                  className="ratings-distribution-fill"
                  style={{ width: `${percentage}%` }}
                />
              </div>

              <span className="ratings-distribution-count">
                {count}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function RatingCard({ rating, mode }) {
  const hidden = rating.status === 'oculta';

  return (
    <article className="ratings-history-card">
      <div className="ratings-card-header">
        <div>
          <RatingStars score={rating.score} />

          <span className="ratings-card-score">
            {rating.score}/5
          </span>
        </div>

        <span
          className={
            hidden
              ? 'ratings-status ratings-status-hidden'
              : 'ratings-status ratings-status-published'
          }
        >
          {hidden ? 'Oculta' : 'Publicada'}
        </span>
      </div>

      <div className="ratings-card-metadata">
        <span>
          {RESOURCE_LABELS[rating.resource_type]
            || 'Operación'}
        </span>

        <span>
          {mode === 'received'
            ? 'Autor: '
            : 'Mi participación: '}

          {ROLE_LABELS[rating.author_role]
            || 'Participante'}
        </span>
      </div>

      {rating.comment ? (
        <p className="ratings-card-comment">
          {rating.comment}
        </p>
      ) : (
        <p className="ratings-card-no-comment">
          Sin comentario adicional.
        </p>
      )}

      {hidden && (
        <p className="ratings-moderation-note">
          Esta calificación no forma parte
          de la reputación pública.
        </p>
      )}

      <div className="ratings-card-footer">
        <span>
          {'✓'} Operación verificada
        </span>

        <time dateTime={rating.created_at}>
          {formatDate(rating.created_at)}
        </time>
      </div>
    </article>
  );
}

export default function RatingsPage({
  ratings,
  onBack,
  onOpenOrders,
  onOpenExchanges,
}) {
  if (!ratings) {
    return (
      <main className="ratings-page">
        <Feedback
          message="El servicio de calificaciones no está disponible."
        />
      </main>
    );
  }

  const {
    items,
    total,
    totalPages,
    hasNext,
    hasPrevious,
    loading,
    error,
    mode,
    page,
    busy,
    reputation,
    reputationLoading,
    reputationError,
    setMode,
    setPage,
    refresh,
    refreshHistory,
    refreshReputation,
  } = ratings;

  const refreshing = loading || reputationLoading;
  const received = mode === 'received';

  return (
    <main className="ratings-page">
      <header className="ratings-page-header">
        <div>
          <span className="ratings-eyebrow">
            STYLENPL / COMUNIDAD
          </span>

          <h1>Calificaciones y reputación</h1>

          <p>
            Construye confianza mediante compras,
            ventas e intercambios responsables.
          </p>
        </div>

        <div className="ratings-header-actions">
          {onBack && (
            <button
              type="button"
              className="ratings-button ratings-button-secondary"
              onClick={onBack}
              disabled={busy}
            >
              Volver
            </button>
          )}

          <button
            type="button"
            className="ratings-button ratings-button-primary"
            onClick={refresh}
            disabled={busy || refreshing}
          >
            {refreshing
              ? 'Actualizando...'
              : 'Actualizar'}
          </button>
        </div>
      </header>

      <ReputationSummary
        reputation={reputation}
        loading={reputationLoading}
        error={reputationError}
        onRetry={refreshReputation}
        busy={busy}
      />

      <section className="ratings-panel ratings-guide">
        <div>
          <h2>Comparte tu experiencia</h2>

          <p>
            Puedes calificar a otro participante
            cuando un pedido haya sido entregado
            o un intercambio se haya completado.
            Cada participante puede registrar una
            calificación por operación.
          </p>
        </div>

        <div className="ratings-guide-actions">
          {onOpenOrders && (
            <button
              type="button"
              className="ratings-button ratings-button-primary"
              onClick={onOpenOrders}
              disabled={busy}
            >
              Mis pedidos
            </button>
          )}

          {onOpenExchanges && (
            <button
              type="button"
              className="ratings-button ratings-button-secondary"
              onClick={onOpenExchanges}
              disabled={busy}
            >
              Mis intercambios
            </button>
          )}
        </div>
      </section>

      <section
        className="ratings-history"
        aria-labelledby="ratings-history-title"
        aria-busy={loading}
      >
        <div className="ratings-history-header">
          <div>
            <h2 id="ratings-history-title">
              Historial de calificaciones
            </h2>

            <p aria-live="polite">
              {loading
                ? 'Consultando historial...'
                : `${total} resultados`}
            </p>
          </div>

          <div
            className="ratings-tabs"
            role="group"
            aria-label="Tipo de historial"
          >
            <button
              type="button"
              aria-pressed={received}
              className={
                received ? 'ratings-tab-active' : ''
              }
              onClick={() => setMode('received')}
              disabled={busy}
            >
              Recibidas
            </button>

            <button
              type="button"
              aria-pressed={!received}
              className={
                !received ? 'ratings-tab-active' : ''
              }
              onClick={() => setMode('sent')}
              disabled={busy}
            >
              Enviadas
            </button>
          </div>
        </div>

        {error ? (
          <Feedback
            message={error}
            onRetry={refreshHistory}
            disabled={busy || loading}
          />
        ) : loading ? (
          <div
            className="ratings-panel ratings-loading"
            role="status"
          >
            Consultando calificaciones...
          </div>
        ) : items.length === 0 ? (
          <div className="ratings-panel ratings-empty">
            <span
              className="ratings-empty-icon"
              aria-hidden="true"
            >
              {'☆'}
            </span>

            <h3>
              {received
                ? 'Todavía no tienes calificaciones recibidas'
                : 'Todavía no has enviado calificaciones'}
            </h3>

            <p>
              Las calificaciones de operaciones
              verificadas aparecerán aquí.
            </p>
          </div>
        ) : (
          <div className="ratings-history-grid">
            {items.map((rating) => (
              <RatingCard
                key={rating.id}
                rating={rating}
                mode={mode}
              />
            ))}
          </div>
        )}

        {!error && totalPages > 1 && (
          <nav
            className="ratings-pagination"
            aria-label="Paginación de calificaciones"
          >
            <button
              type="button"
              className="ratings-button ratings-button-secondary"
              onClick={() => setPage(page - 1)}
              disabled={
                busy || loading || !hasPrevious
              }
            >
              Anterior
            </button>

            <span aria-live="polite">
              Página {page} de {totalPages}
            </span>

            <button
              type="button"
              className="ratings-button ratings-button-secondary"
              onClick={() => setPage(page + 1)}
              disabled={
                busy || loading || !hasNext
              }
            >
              Siguiente
            </button>
          </nav>
        )}
      </section>

      <aside className="ratings-transparency">
        <h2>Transparencia y confianza</h2>

        <p>
          La reputación se calcula a partir de
          calificaciones publicadas. Las valoraciones
          ocultas por moderación no afectan el
          promedio público.
        </p>
      </aside>
    </main>
  );
}
