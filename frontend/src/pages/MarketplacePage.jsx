import './MarketplacePage.css';

import {
  useEffect,
  useState,
} from 'react';

import MarketplaceFilters from '../components/MarketplaceFilters';
import MarketplaceCard from '../components/MarketplaceCard';
import MarketplaceDetails from '../components/MarketplaceDetails';

import {
  marketplaceService,
} from '../services/marketplaceService';

const INITIAL_FILTERS = {
  search: '',
  mode: '',
  category: '',
  size: '',
  color: '',
  condition: '',
  minPrice: '',
  maxPrice: '',
  sort: 'recientes',
  page: 1,
  pageSize: 12,
};

const EMPTY_RESULT = {
  items: [],
  total: 0,
  page: 1,
  page_size: 12,
  total_pages: 0,
  has_next: false,
  has_previous: false,
};

export default function MarketplacePage({
  user = null,
  favoriteIds = [],
  favorites = null,
  cartIds = [],
  busyIds = [],
  cartBusy = false,
  cartError = '',
  cartNotice = '',
  cartCount = 0,
  onRefreshCart,
  onOpenCart,
  onAddToCart,
  onExchange,
  onToggleFavorite,
  onTryOn,
}) {
  const [filters, setFilters] = useState({
    ...INITIAL_FILTERS,
  });

  const [options, setOptions] = useState({});
  const [optionsError, setOptionsError] = useState('');

  const [result, setResult] = useState(EMPTY_RESULT);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [revision, setRevision] = useState(0);

  const [
    selectedPublicationId,
    setSelectedPublicationId,
  ] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    marketplaceService
      .getOptions(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setOptions(data);
          setOptionsError('');
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setOptionsError(
            'No se pudieron cargar todas las opciones de filtrado.'
          );
        }
      });

    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadMarketplace() {
      setLoading(true);
      setError('');

      try {
        const data = await marketplaceService.search(
          filters,
          controller.signal
        );

        if (controller.signal.aborted) {
          return;
        }

        if (
          !data ||
          !Array.isArray(data.items) ||
          !Number.isInteger(data.total) ||
          !Number.isInteger(data.total_pages)
        ) {
          throw new Error(
            'La respuesta del Marketplace no es valida.'
          );
        }

        if (
          data.total_pages > 0 &&
          filters.page > data.total_pages
        ) {
          setFilters((previous) => ({
            ...previous,
            page: data.total_pages,
          }));

          return;
        }

        setResult(data);
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setError(
            requestError.message ||
              'No se pudo cargar el Marketplace.'
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadMarketplace();

    return () => controller.abort();
  }, [filters, revision]);


  const checkFavorites = favorites?.checkFavorites;
  const favoritesBusy = Boolean(favorites?.busy);
  const favoritesChecking = Boolean(favorites?.checking);

  const activeFavoriteIds =
    favorites?.favoriteIds ?? favoriteIds;

  const knownFavoriteIds =
    favorites?.knownIds ?? [];

  useEffect(() => {
    if (
      !checkFavorites ||
      loading ||
      error ||
      favoritesBusy
    ) {
      return;
    }

    const ids = result.items
      .map((publication) => publication.id)
      .filter((id) =>
        typeof id === 'string' &&
        /^[a-f0-9]{24}$/i.test(id)
      );

    void checkFavorites(ids);
  }, [
    result.items,
    loading,
    error,
    favoritesBusy,
    checkFavorites,
  ]);

  function handleFavoriteToggle(publication) {
    if (!favorites) {
      onToggleFavorite?.(publication);
      return;
    }

    if (
      favoritesBusy ||
      favoritesChecking ||
      !knownFavoriteIds.includes(publication.id)
    ) {
      return;
    }

    if (activeFavoriteIds.includes(publication.id)) {
      void favorites.removeFavorite(publication.id);
    } else {
      void favorites.addFavorite(publication.id);
    }
  }

  function favoriteAction(publication) {
    if (!favorites) {
      return onToggleFavorite;
    }

    if (
      favoritesBusy ||
      favoritesChecking ||
      !knownFavoriteIds.includes(publication.id)
    ) {
      return undefined;
    }

    return handleFavoriteToggle;
  }

  function applyFilters(nextFilters) {
    setSelectedPublicationId(null);

    setFilters((previous) => ({
      ...previous,
      ...nextFilters,
      page: 1,
    }));
  }

  function changePage(page) {
    if (
      loading ||
      page < 1 ||
      page > result.total_pages
    ) {
      return;
    }

    setSelectedPublicationId(null);

    setFilters((previous) => ({
      ...previous,
      page,
    }));
  }

  function refreshMarketplace() {
    setRevision((previous) => previous + 1);
  }

  const selectedPublication =
    result.items.find(
      (item) => item.id === selectedPublicationId
    ) ?? null;

  function getCardProps(publication) {
    return {
      publication,
      currentUserId: user?.id ?? null,
      isFavorite: activeFavoriteIds.includes(publication.id),
      inCart: cartIds.includes(publication.id),
      busy:
        cartBusy ||
        busyIds.includes(publication.id),
      onAddToCart,
      onExchange,
      onToggleFavorite: favoriteAction(publication),
      onTryOn,
    };
  }

  return (
    <section
      className="marketplace-page"
      aria-labelledby="marketplace-page-title"
    >
      <header className="marketplace-hero">
        <div className="marketplace-hero-content">
          <span className="marketplace-hero-eyebrow">
            STYLENPL MARKETPLACE
          </span>

          <h1 id="marketplace-page-title">
            Dale una segunda vida a la moda.
          </h1>

          <p>
            Descubre, compra e intercambia prendas
            de manera responsable.
          </p>

          <div className="marketplace-hero-tags">
            <span>Moda circular</span>
            <span>Consumo responsable</span>
            <span>Pagos simulados</span>
          </div>
        </div>
      </header>

      {onOpenCart && (
        <div className="marketplace-cart-toolbar">
          <button
            type="button"
            className="marketplace-refresh-button"
            onClick={onOpenCart}
          >
            {'\u{1F6D2}'} Mi carrito ({cartCount})
          </button>
        </div>
      )}

      {cartError && (
        <div
          className="marketplace-error-state"
          role="alert"
        >
          <p>{cartError}</p>

          {onRefreshCart && (
            <button
              type="button"
              disabled={cartBusy}
              onClick={onRefreshCart}
            >
              Actualizar carrito
            </button>
          )}
        </div>
      )}

      {cartNotice && (
        <p
          className="marketplace-cart-notice"
          role="status"
          aria-live="polite"
        >
          {cartNotice}
        </p>
      )}

      <div className="marketplace-layout">
        <aside className="marketplace-sidebar">
          <MarketplaceFilters
            options={options}
            initialFilters={INITIAL_FILTERS}
            onApply={applyFilters}
            loading={loading}
          />

          {optionsError && (
            <p
              className="marketplace-options-warning"
              role="status"
            >
              {optionsError}
            </p>
          )}
        </aside>

        <section
          className="marketplace-results"
          aria-label="Resultados del Marketplace"
          aria-busy={loading}
        >
          <header className="marketplace-results-header">
            <div>
              <h2>Explorar prendas</h2>

              <p aria-live="polite">
                {loading
                  ? 'Buscando publicaciones...'
                  : error
                    ? 'Consulta no disponible'
                    : `${result.total} ${
                        result.total === 1
                          ? 'publicación encontrada'
                          : 'publicaciones encontradas'
                      }`}
              </p>
            </div>

            <button
              type="button"
              className="marketplace-refresh-button"
              disabled={loading}
              onClick={refreshMarketplace}
            >
              Actualizar
            </button>
          </header>

          {loading ? (
            <div
              className="marketplace-loading"
              role="status"
            >
              <span
                className="marketplace-spinner"
                aria-hidden="true"
              />

              <p>Cargando prendas disponibles...</p>
            </div>
          ) : error ? (
            <div
              className="marketplace-error-state"
              role="alert"
            >
              <h3>No se pudo cargar el catálogo</h3>

              <p>{error}</p>

              <button
                type="button"
                onClick={refreshMarketplace}
              >
                Intentar nuevamente
              </button>
            </div>
          ) : result.items.length === 0 ? (
            <div className="marketplace-empty-state">
              <span aria-hidden="true">
                {'\u{1F6CD}'}
              </span>

              <h3>No encontramos prendas</h3>

              <p>
                Prueba con otros filtros o vuelve
                a consultar el catálogo.
              </p>
            </div>
          ) : (
            <>
              <div className="marketplace-products-grid">
                {result.items.map((publication) => (
                  <MarketplaceCard
                    key={publication.id}
                    {...getCardProps(publication)}
                    onDetails={(item) =>
                      setSelectedPublicationId(item.id)
                    }
                  />
                ))}
              </div>

              {result.total_pages > 1 && (
                <nav
                  className="marketplace-pagination"
                  aria-label="Paginación del Marketplace"
                >
                  <button
                    type="button"
                    disabled={!result.has_previous}
                    onClick={() =>
                      changePage(result.page - 1)
                    }
                  >
                    Anterior
                  </button>

                  <span aria-live="polite">
                    Página {result.page} de{' '}
                    {result.total_pages}
                  </span>

                  <button
                    type="button"
                    disabled={!result.has_next}
                    onClick={() =>
                      changePage(result.page + 1)
                    }
                  >
                    Siguiente
                  </button>
                </nav>
              )}
            </>
          )}
        </section>
      </div>


      {favoritesChecking && (
        <p role="status">
          Consultando tus favoritos...
        </p>
      )}

      {favorites?.notice && (
        <p role="status">
          {favorites.notice}
        </p>
      )}

      {favorites?.mutationError && (
        <p role="alert">
          {favorites.mutationError}
        </p>
      )}

      {favorites?.membershipError && (
        <div role="alert">
          <p>{favorites.membershipError}</p>

          <button
            type="button"
            disabled={
              favoritesBusy ||
              favoritesChecking ||
              loading
            }
            onClick={() =>
              checkFavorites?.(
                result.items.map((item) => item.id)
              )
            }
          >
            Reintentar consulta de favoritos
          </button>
        </div>
      )}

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
