import {
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  listAdminRatings,
  moderateAdminRating,
  buildRatingModerationPayload,
} from '../services/adminRatingService';

import './AdminRatingsPage.css';

const PAGE_SIZE = 20;

const STATUS_LABELS = {
  publicada: 'Publicada',
  oculta: 'Oculta',
};

const RESOURCE_LABELS = {
  order: 'Compra / venta',
  exchange: 'Intercambio',
};

const DATE_FORMAT = new Intl.DateTimeFormat('es-EC', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Guayaquil',
});

function formatDate(value) {
  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? 'Fecha no disponible'
    : DATE_FORMAT.format(date);
}

function errorMessage(error) {
  return typeof error?.message === 'string'
    ? error.message
    : 'No fue posible completar la operación.';
}

export default function AdminRatingsPage({
  token,
  onBack,
  onBusyChange,
}) {
  return (
    <AdminRatingsWorkspace
      key={token}
      token={token}
      onBack={onBack}
      onBusyChange={onBusyChange}
    />
  );
}

function AdminRatingsWorkspace({
  token,
  onBack,
  onBusyChange,
}) {
  const [filters, setFilters] = useState({
    status: '',
    resourceType: '',
    score: '',
    page: 1,
  });

  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [selected, setSelected] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [mutationError, setMutationError] = useState('');
  const [uncertain, setUncertain] = useState(false);

  const lockRef = useRef(false);
  const mountedRef = useRef(false);
  const dialogRef = useRef(null);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    listAdminRatings(
      token,
      {
        ...filters,
        pageSize: PAGE_SIZE,
        score: filters.score === ''
          ? ''
          : Number(filters.score),
      },
      controller.signal
    )
      .then((data) => {
        if (!active) return;

        if (
          filters.page > 1 &&
          data.items.length === 0
        ) {
          setFilters((previous) => ({
            ...previous,
            page: Math.max(1, previous.page - 1),
          }));
          return;
        }

        setResult(data);
        setError('');
        setLoading(false);
        setUncertain(false);
      })
      .catch((failure) => {
        if (!active || controller.signal.aborted) {
          return;
        }

        setResult(null);
        setError(errorMessage(failure));
        setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [token, filters, revision]);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!selected || !dialog) return undefined;

    const previousFocus = document.activeElement;

    if (!dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog.open) dialog.close();

      if (
        previousFocus instanceof HTMLElement &&
        previousFocus.isConnected
      ) {
        previousFocus.focus();
      }
    };
  }, [selected]);

  function changeFilter(name, value) {
    if (lockRef.current) return;

    setLoading(true);
    setResult(null);
    setError('');
    setNotice('');

    setFilters((previous) => ({
      ...previous,
      [name]: value,
      page: 1,
    }));
  }

  function changePage(page) {
    if (
      lockRef.current ||
      loading ||
      page < 1 ||
      page === filters.page
    ) {
      return;
    }

    setLoading(true);
    setResult(null);
    setError('');

    setFilters((previous) => ({
      ...previous,
      page,
    }));
  }

  function refresh() {
    if (lockRef.current) return;

    setLoading(true);
    setResult(null);
    setError('');
    setRevision((previous) => previous + 1);
  }

  function openModeration(rating) {
    if (
      lockRef.current ||
      loading ||
      uncertain
    ) {
      return;
    }

    setSelected(rating);
    setReason('');
    setMutationError('');
    setNotice('');
  }

  function closeModeration() {
    if (lockRef.current) return;

    setSelected(null);
    setReason('');
    setMutationError('');
  }

  const targetStatus = selected?.status === 'publicada'
    ? 'oculta'
    : 'publicada';

  const reasonLength = Array.from(reason.trim()).length;

  async function handleModeration(event) {
    event.preventDefault();

    if (
      !selected ||
      lockRef.current ||
      uncertain
    ) {
      return;
    }

    let payload;

    try {
      payload = buildRatingModerationPayload(
        targetStatus,
        reason
      );
    } catch (failure) {
      setMutationError(errorMessage(failure));
      return;
    }

    lockRef.current = true;
    setBusy(true);
    onBusyChange?.(true);
    setMutationError('');

    try {
      await moderateAdminRating(
        token,
        selected.id,
        payload.status,
        payload.reason
      );

      if (!mountedRef.current) return;

      setSelected(null);
      setReason('');

      setNotice(
        payload.status === 'oculta'
          ? 'Calificación ocultada correctamente.'
          : 'Calificación restaurada correctamente.'
      );

      setResult(null);
      setLoading(true);
      setRevision((previous) => previous + 1);

    } catch (failure) {
      if (!mountedRef.current) return;

      setSelected(null);
      setResult(null);
      setUncertain(true);

      setError(
        errorMessage(failure) +
        ' Actualice el listado antes de repetir la acción.'
      );

    } finally {
      lockRef.current = false;
      onBusyChange?.(false);

      if (mountedRef.current) {
        setBusy(false);
      }
    }
  }

  return (
    <main
      className="admin-ratings"
      aria-busy={loading || busy}
    >
      <header className="ar-header">
        <div>
          <span className="ar-eyebrow">
            STYLENPL / ADMINISTRACIÓN
          </span>

          <h1>Moderación de calificaciones</h1>

          <p>
            Gestiona la confianza de la comunidad
            mediante acciones reversibles y auditadas.
          </p>
        </div>

        <div className="ar-actions">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              disabled={busy}
            >
              Volver al panel
            </button>
          )}

          <button
            type="button"
            onClick={refresh}
            disabled={busy || loading}
          >
            Actualizar
          </button>
        </div>
      </header>

      <section
        className="ar-summary"
        aria-label="Resumen del listado"
      >
        <div>
          <span>Resultados encontrados</span>
          <strong>{result?.total ?? '--'}</strong>
        </div>

        <div>
          <span>Página actual</span>
          <strong>{filters.page}</strong>
        </div>

        <div>
          <span>Politica de moderación</span>
          <strong>Reversible</strong>
        </div>
      </section>

      <section
        className="ar-panel"
        aria-labelledby="ar-filters-title"
      >
        <h2 id="ar-filters-title">Filtros</h2>

        <div className="ar-filters">
          <label>
            Estado
            <select
              value={filters.status}
              disabled={busy}
              onChange={(event) =>
                changeFilter('status', event.target.value)
              }
            >
              <option value="">Todos</option>
              <option value="publicada">Publicadas</option>
              <option value="oculta">Ocultas</option>
            </select>
          </label>

          <label>
            Operación
            <select
              value={filters.resourceType}
              disabled={busy}
              onChange={(event) =>
                changeFilter(
                  'resourceType',
                  event.target.value
                )
              }
            >
              <option value="">Todas</option>
              <option value="order">Compra / venta</option>
              <option value="exchange">Intercambio</option>
            </select>
          </label>

          <label>
            Puntuación
            <select
              value={filters.score}
              disabled={busy}
              onChange={(event) =>
                changeFilter('score', event.target.value)
              }
            >
              <option value="">Todas</option>

              {[5, 4, 3, 2, 1].map((score) => (
                <option key={score} value={score}>
                  {score} / 5
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {notice && (
        <p className="ar-feedback ar-success" role="status">
          {notice}
        </p>
      )}

      {error && (
        <div className="ar-feedback ar-error" role="alert">
          <p>{error}</p>

          <button
            type="button"
            onClick={refresh}
            disabled={busy || loading}
          >
            Consultar nuevamente
          </button>
        </div>
      )}

      {loading && (
        <p className="ar-feedback" role="status">
          Consultando calificaciones...
        </p>
      )}

      {!loading && !error && result?.items.length === 0 && (
        <p className="ar-feedback" role="status">
          No existen calificaciones para estos filtros.
        </p>
      )}

      {!loading && !error && result?.items.length > 0 && (
        <section
          className="ar-panel"
          aria-labelledby="ar-history-title"
        >
          <h2 id="ar-history-title">
            Historial de calificaciones
          </h2>

          <div
            className="ar-table-wrapper"
            tabIndex={0}
            role="region"
            aria-label="Tabla de calificaciones"
          >
            <table className="ar-table">
              <caption className="ar-visually-hidden">
                Calificaciones comerciales registradas
              </caption>

              <thead>
                <tr>
                  <th scope="col">Calificación</th>
                  <th scope="col">Operación</th>
                  <th scope="col">Participantes</th>
                  <th scope="col">Comentario</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Fecha</th>
                  <th scope="col">Acción</th>
                </tr>
              </thead>

              <tbody>
                {result.items.map((rating) => (
                  <tr key={rating.id}>
                    <td>
                      <strong className="ar-stars"
                        aria-label={`${rating.score} de 5`}>
                        {'\u2605'.repeat(rating.score)}
                        {'\u2606'.repeat(5 - rating.score)}
                      </strong>

                      <span>{rating.score}/5</span>
                    </td>

                    <td>
                      {RESOURCE_LABELS[rating.resource_type]
                        || rating.resource_type}

                      <small className="ar-id">
                        {rating.resource_id}
                      </small>
                    </td>

                    <td>
                      <small>Autor</small>
                      <span className="ar-id">
                        {rating.author_id}
                      </span>

                      <small>Destinatario</small>
                      <span className="ar-id">
                        {rating.recipient_id}
                      </span>
                    </td>

                    <td className="ar-comment">
                      {rating.comment || 'Sin comentario'}
                    </td>

                    <td>
                      <span
                        className={
                          rating.status === 'oculta'
                            ? 'ar-status ar-hidden'
                            : 'ar-status ar-published'
                        }
                      >
                        {STATUS_LABELS[rating.status]}
                      </span>

                      {rating.moderation_reason && (
                        <small className="ar-moderation-reason">
                          {rating.moderation_reason}
                        </small>
                      )}
                    </td>

                    <td>{formatDate(rating.created_at)}</td>

                    <td>
                      <button
                        type="button"
                        disabled={busy || uncertain}
                        onClick={() => openModeration(rating)}
                      >
                        {rating.status === 'publicada'
                          ? 'Ocultar'
                          : 'Restaurar'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <nav
            className="ar-pagination"
            aria-label="Paginación de calificaciones"
          >
            <button
              type="button"
              disabled={busy || filters.page <= 1}
              onClick={() => changePage(filters.page - 1)}
            >
              Anterior
            </button>

            <span>
              Página {filters.page} de {result.total_pages}
            </span>

            <button
              type="button"
              disabled={busy || !result.has_next}
              onClick={() => changePage(filters.page + 1)}
            >
              Siguiente
            </button>
          </nav>
        </section>
      )}

      <section className="ar-panel ar-policy">
        <h2>Politica de moderación</h2>

        <p>
          Las calificaciones ocultas se excluyen de la
          reputación publica. La moderación conserva
          el registro original y requiere un motivo.
          Las acciones se registran en la auditoría.
        </p>
      </section>

      {selected && (
        <dialog
          ref={dialogRef}
          className="ar-dialog"
          aria-labelledby="ar-dialog-title"
          onCancel={(event) => {
            event.preventDefault();
            closeModeration();
          }}
        >
          <form onSubmit={handleModeration}>
            <h2 id="ar-dialog-title">
              {targetStatus === 'oculta'
                ? 'Ocultar calificación'
                : 'Restaurar calificación'}
            </h2>

            <p>
              Calificación: {selected.score}/5
            </p>

            <p className="ar-comment">
              {selected.comment || 'Sin comentario'}
            </p>

            <p>
              Esta acción modificará la visibilidad
              pública y quedará registrada en auditoría.
            </p>

            <label htmlFor="ar-reason">
              Motivo obligatorio
            </label>

            <textarea
              id="ar-reason"
              value={reason}
              disabled={busy}
              rows={5}
              required
              aria-describedby="ar-reason-help"
              onChange={(event) => {
                const value = event.target.value;

                if (Array.from(value).length <= 300) {
                  setReason(value);
                  setMutationError('');
                }
              }}
            />

            <small id="ar-reason-help">
              Entre 5 y 300 caracteres.
              {` ${reasonLength}/300`}
            </small>

            {mutationError && (
              <p className="ar-feedback ar-error" role="alert">
                {mutationError}
              </p>
            )}

            <div className="ar-actions">
              <button
                type="button"
                disabled={busy}
                onClick={closeModeration}
              >
                Cancelar
              </button>

              <button
                type="submit"
                className="ar-primary"
                disabled={
                  busy ||
                  reasonLength < 5 ||
                  reasonLength > 300
                }
              >
                {busy
                  ? 'Registrando...'
                  : 'Confirmar moderación'}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </main>
  );
}
