
import { useEffect, useState } from 'react';

import './MarketplacePage.css';
import './FavoritesPage.css';

import MarketplaceCard from '../components/MarketplaceCard';
import MarketplaceDetails from '../components/MarketplaceDetails';

import {
  exchangeService,
} from '../services/exchangeService';

const dateFormatter = new Intl.DateTimeFormat(
  'es-EC',
  {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Guayaquil',
  }
);

function formatSavedDate(value) {
  const date = new Date(value);

  return Number.isFinite(date.getTime())
    ? dateFormatter.format(date)
    : 'Fecha no disponible';
}

function emptyDetails() {
  return {
    items: null,
    revision: -1,
    entries: [],
  };
}

async function loadPublication(
  favorite,
  signal
) {
  try {
    const publication = await exchangeService
      .getById(
        favorite.publication_id,
        signal
      );

    return {
      favorite,
      publication,
      status: publication.status === 'disponible'
        ? 'available'
        : 'unavailable',
    };

  } catch (error) {
    if (signal.aborted) {
      throw error;
    }

    return {
      favorite,
      publication: null,
      status: error?.status === 404
        ? 'missing'
        : 'error',
    };
  }
}

async function loadPublications(
  items,
  signal
) {
  const entries = [];

  const concurrency = 4;

  for (
    let index = 0;
    index < items.length;
    index += concurrency
  ) {
    if (signal.aborted) {
      return [];
    }

    const batch = items.slice(
      index,
      index + concurrency
    );

    const results = await Promise.all(
      batch.map((favorite) =>
        loadPublication(favorite, signal)
      )
    );

    entries.push(...results);
  }

  return entries;
}

function FavoriteFallback({
  entry,
  busy,
  onRemove,
  onRetry,
}) {
  const missing = entry.status === 'missing';

  return (
    <article
      className="favorites-fallback"
      aria-label="Publicación guardada"
    >
      <div
        className="favorites-fallback-icon"
        aria-hidden="true"
      >
        {missing ? '♡' : '↻'}
      </div>

      <h3>
        {missing
          ? 'Publicación no encontrada'
          : 'Información no disponible'}
      </h3>

      <p>
        {missing
          ? 'Esta publicación ya no se encuentra en el catálogo.'
          : 'No pudimos consultar esta prenda. Puedes volver a intentarlo.'}
      </p>

      <p className="favorites-saved-date">
        Guardada el{' '}
        {formatSavedDate(
          entry.favorite.created_at
        )}
      </p>

      <div className="favorites-fallback-actions">
        {!missing && (
          <button
            type="button"
            disabled={busy}
            onClick={onRetry}
          >
            Reintentar consulta
          </button>
        )}

        <button
          type="button"
          className="favorites-remove-button"
          disabled={busy || !onRemove}
          onClick={() =>
            onRemove?.(
              entry.favorite.publication_id
            )
          }
        >
          Quitar de favoritos
        </button>
      </div>
    </article>
  );
}

function FavoritesWorkspace({
  user,
  favorites,
  cartIds = [],
  cartBusy = false,
  cartError = '',
  cartNotice = '',
  cartCount = 0,
  onOpenMarketplace,
  onOpenCart,
  onAddToCart,
  onExchange,
  onTryOn,
}) {
  const {
    items,
    total,
    page,
    totalPages,
    hasNext,
    hasPrevious,
    loading,
    busy,
    error,
    mutationError,
    membershipError,
    notice,
    refreshFavorites,
    setPage,
    removeFavorite,
  } = favorites;

  const [details, setDetails] = useState(
    emptyDetails
  );

  const [revision, setRevision] = useState(0);

  const [
    selectedPublicationId,
    setSelectedPublicationId,
  ] = useState(null);

  const [detailsError, setDetailsError] =
    useState(null);

  useEffect(() => {
    const controller = new AbortController();

    if (!loading && !error) {
      loadPublications(
        items,
        controller.signal
      )
        .then((entries) => {
          if (!controller.signal.aborted) {
            setDetails({
              items,
              revision,
              entries,
            });

            setDetailsError(null);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setDetailsError({
              items,
              revision,
              message:
                'No se pudieron cargar las prendas guardadas.',
            });
          }
        });
    }

    return () => controller.abort();

  }, [
    items,
    revision,
    loading,
    error,
  ]);

  const currentDetails =
    details.items === items &&
    details.revision === revision;

  const currentDetailsError =
    detailsError?.items === items &&
    detailsError?.revision === revision
      ? detailsError.message
      : '';

  const entries = currentDetails
    ? details.entries
    : [];

  const detailsLoading =
    !loading &&
    !error &&
    !currentDetails &&
    !currentDetailsError &&
    items.length > 0;

  const working =
    loading || detailsLoading || busy;

  const actionsDisabled =
    working || cartBusy || Boolean(error);

  const availableCount = entries.filter(
    (entry) => entry.status === 'available'
  ).length;

  const unavailableCount = entries.filter(
    (entry) =>
      entry.status === 'unavailable' ||
      entry.status === 'missing'
  ).length;

  const unresolvedCount = entries.filter(
    (entry) => entry.status === 'error'
  ).length;

  const selectedPublication =
    entries.find(
      (entry) =>
        entry.publication?.id ===
        selectedPublicationId
    )?.publication ?? null;

  function refreshDetails() {
    setSelectedPublicationId(null);
    setRevision((previous) => previous + 1);
  }

  function refreshAll() {
    if (working) {
      return;
    }

    refreshDetails();
    void refreshFavorites();
  }

  function changePage(nextPage) {
    if (
      working ||
      nextPage < 1 ||
      nextPage > Math.max(1, totalPages)
    ) {
      return;
    }

    setSelectedPublicationId(null);
    void setPage(nextPage);
  }

  async function handleRemove(publicationId) {
    if (actionsDisabled) {
      return;
    }

    setSelectedPublicationId(null);

    await removeFavorite(publicationId);
  }

  function getCardProps(publication) {
    return {
      publication,
      currentUserId: user.id,
      isFavorite: true,
      inCart: cartIds.includes(publication.id),
      busy: actionsDisabled,
      onAddToCart,
      onExchange,
      onTryOn,
      onToggleFavorite: (item) =>
        handleRemove(item.id),
    };
  }

  return (
    <section
      className="favorites-page marketplace-page"
      aria-labelledby="favorites-page-title"
    >
      <header className="favorites-hero">
        <div className="favorites-hero-content">
          <span className="favorites-eyebrow">
            STYLENPL COLLECTION
          </span>

          <h1 id="favorites-page-title">
            Mis favoritos
          </h1>

          <p>
            Guarda las prendas que te gustan y
            vuelve a descubrirlas cuando quieras.
          </p>

          <p className="favorites-hero-note">
            Guardar una prenda no significa
            reservarla ni comprarla.
          </p>
        </div>

        <span
          className="favorites-hero-icon"
          aria-hidden="true"
        >
          {'♡'}
        </span>
      </header>

      <div className="favorites-toolbar">
        {onOpenMarketplace && (
          <button
            type="button"
            className="favorites-primary-button"
            disabled={busy || cartBusy}
            onClick={onOpenMarketplace}
          >
            Explorar Marketplace
          </button>
        )}

        {onOpenCart && (
          <button
            type="button"
            className="favorites-secondary-button"
            disabled={busy || cartBusy}
            onClick={onOpenCart}
          >
            Mi carrito ({cartCount})
          </button>
        )}

        <button
          type="button"
          className="favorites-secondary-button"
          disabled={working}
          onClick={refreshAll}
        >
          Actualizar favoritos
        </button>
      </div>

      <dl
        className="favorites-metrics"
        aria-label="Resumen de favoritos"
      >
        <div className="favorites-metric">
          <dt>Total guardados</dt>
          <dd>{error ? '-' : total}</dd>
        </div>

        <div className="favorites-metric">
          <dt>Disponibles en esta página</dt>
          <dd>
            {currentDetails && !error && !loading
              ? availableCount
              : '-'}
          </dd>
        </div>

        <div className="favorites-metric">
          <dt>No disponibles en esta página</dt>
          <dd>
            {currentDetails && !error && !loading
              ? unavailableCount
              : '-'}
          </dd>
        </div>

        <div className="favorites-metric">
          <dt>Sin confirmar en esta página</dt>
          <dd>
            {currentDetails && !error && !loading
              ? unresolvedCount
              : '-'}
          </dd>
        </div>
      </dl>

      {notice && (
        <p
          className="favorites-notice"
          role="status"
        >
          {notice}
        </p>
      )}

      {cartNotice && (
        <p
          className="favorites-notice"
          role="status"
        >
          {cartNotice}
        </p>
      )}

      {mutationError && (
        <p
          className="favorites-error"
          role="alert"
        >
          {mutationError}
        </p>
      )}

      {membershipError && (
        <p
          className="favorites-error"
          role="alert"
        >
          {membershipError}
        </p>
      )}

      {cartError && (
        <p
          className="favorites-error"
          role="alert"
        >
          {cartError}
        </p>
      )}

      <section
        className="favorites-results"
        aria-label="Prendas guardadas"
        aria-busy={working}
      >
        <header className="favorites-results-header">
          <h2>Tu colección personal</h2>

          <p aria-live="polite">
            {working
              ? 'Actualizando tu colección...'
              : error
                ? 'Consulta no disponible'
                : `${total} ${
                    total === 1
                      ? 'favorito guardado'
                      : 'favoritos guardados'
                  }`}
          </p>
        </header>

        {loading || detailsLoading ? (
          <div
            className="favorites-loading"
            role="status"
          >
            <span
              className="marketplace-spinner"
              aria-hidden="true"
            />

            <p>Cargando tus prendas favoritas...</p>
          </div>

        ) : error || currentDetailsError ? (
          <div
            className="favorites-error-state"
            role="alert"
          >
            <h3>No se pudo cargar tu colección</h3>

            <p>{error || currentDetailsError}</p>

            <button
              type="button"
              disabled={busy}
              onClick={refreshAll}
            >
              Intentar nuevamente
            </button>
          </div>

        ) : items.length === 0 ? (
          <div className="favorites-empty">
            <span aria-hidden="true">
              {'♡'}
            </span>

            <h3>
              {total === 0
                ? 'Aún no tienes favoritos'
                : 'No hay prendas en esta página'}
            </h3>

            <p>
              {total === 0
                ? 'Explora el Marketplace y guarda las prendas que más te gusten.'
                : 'Actualiza la colección para consultar los registros disponibles.'}
            </p>

            {total === 0 && onOpenMarketplace && (
              <button
                type="button"
                disabled={busy || cartBusy}
                onClick={onOpenMarketplace}
              >
                Descubrir prendas
              </button>
            )}

            {total > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={refreshAll}
              >
                Actualizar colección
              </button>
            )}
          </div>

        ) : (
          <div className="favorites-grid">
            {entries.map((entry) => (
              <div
                key={entry.favorite.id}
                className="favorites-entry"
              >
                {entry.publication ? (
                  <>
                    <MarketplaceCard
                      {...getCardProps(
                        entry.publication
                      )}
                      onDetails={(publication) =>
                        setSelectedPublicationId(
                          publication.id
                        )
                      }
                    />

                    <footer className="favorites-entry-footer">
                      <p className="favorites-saved-date">
                        Guardada el{' '}
                        {formatSavedDate(
                          entry.favorite.created_at
                        )}
                      </p>

                      <button
                        type="button"
                        className="favorites-remove-button"
                        disabled={actionsDisabled}
                        aria-label={
                          `Quitar ${entry.publication.title} de favoritos`
                        }
                        onClick={() =>
                          handleRemove(
                            entry.favorite.publication_id
                          )
                        }
                      >
                        Quitar de favoritos
                      </button>
                    </footer>
                  </>
                ) : (
                  <FavoriteFallback
                    entry={entry}
                    busy={actionsDisabled}
                    onRemove={handleRemove}
                    onRetry={refreshDetails}
                  />
                )}
              </div>
            ))}
          </div>
        )}

        {!error && (
          totalPages > 1 || hasPrevious
        ) && (
          <nav
            className="favorites-pagination"
            aria-label="Paginación de favoritos"
          >
            <button
              type="button"
              disabled={working || !hasPrevious}
              onClick={() => changePage(page - 1)}
            >
              Anterior
            </button>

            <span aria-live="polite">
              Página {page} de{' '}
              {Math.max(1, totalPages)}
            </span>

            <button
              type="button"
              disabled={working || !hasNext}
              onClick={() => changePage(page + 1)}
            >
              Siguiente
            </button>
          </nav>
        )}
      </section>

      <MarketplaceDetails
        {...(
          selectedPublication
            ? getCardProps(selectedPublication)
            : { publication: null }
        )}
        onClose={() =>
          setSelectedPublicationId(null)
        }
      />
    </section>
  );
}

export default function FavoritesPage(props) {
  const { user, favorites } = props;

  const validUser =
    typeof user?.id === 'string' &&
    /^[a-f0-9]{24}$/i.test(user.id);

  const validFavorites =
    favorites &&
    Array.isArray(favorites.items) &&
    typeof favorites.refreshFavorites === 'function' &&
    typeof favorites.removeFavorite === 'function' &&
    typeof favorites.setPage === 'function';

  if (!validUser || !validFavorites) {
    return (
      <section
        className="favorites-page"
        aria-label="Mis favoritos"
      >
        <p role="alert">
          No se encuentra disponible tu
          colección de favoritos.
        </p>
      </section>
    );
  }

  return (
    <FavoritesWorkspace
      key={user.id}
      {...props}
    />
  );
}
