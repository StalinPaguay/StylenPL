import { useState } from 'react';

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
};

const CATEGORY_LABELS = {
  camiseta: 'Camisetas',
  pantalon: 'Pantalones',
  vestido: 'Vestidos',
  chaqueta: 'Chaquetas',
  calzado: 'Calzado',
  accesorio: 'Accesorios',
  otro: 'Otros',
};

const CONDITION_LABELS = {
  nuevo: 'Nuevo',
  como_nuevo: 'Como nuevo',
  muy_bueno: 'Muy bueno',
  bueno: 'Bueno',
  aceptable: 'Aceptable',
};

const MODE_LABELS = {
  venta: 'Venta',
  intercambio: 'Intercambio',
  ambos: 'Venta e intercambio',
};

const SORT_LABELS = {
  recientes: 'Más recientes',
  antiguos: 'Más antiguos',
  precio_asc: 'Menor precio',
  precio_desc: 'Mayor precio',
};

function FilterSelect({
  label,
  name,
  value,
  options,
  labels = {},
  placeholder = 'Todos',
  onChange,
  disabled = false,
}) {
  return (
    <label className="marketplace-filter-field">
      <span>{label}</span>

      <select
        name={name}
        value={value}
        disabled={disabled}
        onChange={(event) =>
          onChange(name, event.target.value)
        }
      >
        {placeholder !== null && (
          <option value="">
            {placeholder}
          </option>
        )}

        {options.map((option) => (
          <option key={option} value={option}>
            {labels[option] ?? option}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function MarketplaceFilters({
  options = {},
  initialFilters = {},
  onApply,
  loading = false,
}) {
  const [filters, setFilters] = useState(() => ({
    ...INITIAL_FILTERS,
    ...initialFilters,
  }));

  const [error, setError] = useState('');

  const categories =
    options.categories ?? Object.keys(CATEGORY_LABELS);

  const conditions =
    options.conditions ?? Object.keys(CONDITION_LABELS);

  const modes =
    options.modes ?? Object.keys(MODE_LABELS);

  const sorts =
    options.sort_options ?? Object.keys(SORT_LABELS);

  const exchangeOnly =
    filters.mode === 'intercambio';

  function updateFilter(name, value) {
    setError('');

    setFilters((previous) => {
      const next = {
        ...previous,
        [name]: value,
      };

      if (
        name === 'mode' &&
        value === 'intercambio'
      ) {
        next.minPrice = '';
        next.maxPrice = '';

        if (next.sort.startsWith('precio_')) {
          next.sort = 'recientes';
        }
      }

      return next;
    });
  }

  function handleSubmit(event) {
    event.preventDefault();

    const min = filters.minPrice.trim();
    const max = filters.maxPrice.trim();

    const validPrice = (value) =>
      value === '' ||
      (
        /^\d+(?:[.,]\d{1,2})?$/.test(value) &&
        Number(value.replace(',', '.')) <= 10000
      );

    if (!validPrice(min) || !validPrice(max)) {
      setError(
        'Introduce precios entre 0 y 10000 USD, con hasta dos decimales.'
      );
      return;
    }

    if (
      min !== '' &&
      max !== '' &&
      Number(min.replace(',', '.')) >
        Number(max.replace(',', '.'))
    ) {
      setError(
        'El precio mínimo no puede superar al máximo.'
      );
      return;
    }

    setError('');

    onApply({
      ...filters,
      search: filters.search.trim(),
      page: 1,
    });
  }

  function handleReset() {
    setFilters({ ...INITIAL_FILTERS });
    setError('');

    onApply({
      ...INITIAL_FILTERS,
      page: 1,
    });
  }

  return (
    <form
      className="marketplace-filters"
      onSubmit={handleSubmit}
      aria-label="Filtros del Marketplace"
    >
      <div className="marketplace-filters-heading">
        <h2>Filtros del Marketplace</h2>

        <p>
          Encuentra prendas para comprar o intercambiar.
        </p>
      </div>

      <label className="marketplace-filter-field">
        <span>Buscar prendas</span>

        <input
          type="search"
          name="search"
          maxLength={100}
          value={filters.search}
          placeholder="Nombre o descripción"
          onChange={(event) =>
            updateFilter('search', event.target.value)
          }
        />
      </label>

      <div
        className="marketplace-mode-tabs"
        role="group"
        aria-label="Modalidad comercial"
      >
        {['', ...modes].map((mode) => (
          <button
            key={mode || 'all'}
            type="button"
            aria-pressed={filters.mode === mode}
            className={
              filters.mode === mode
                ? 'marketplace-mode active'
                : 'marketplace-mode'
            }
            onClick={() =>
              updateFilter('mode', mode)
            }
          >
            {MODE_LABELS[mode] ?? 'Todas'}
          </button>
        ))}
      </div>

      <div className="marketplace-filter-grid">
        <FilterSelect
          label="Categoría"
          name="category"
          value={filters.category}
          options={categories}
          labels={CATEGORY_LABELS}
          onChange={updateFilter}
        />

        <FilterSelect
          label="Talla"
          name="size"
          value={filters.size}
          options={options.sizes ?? []}
          onChange={updateFilter}
        />

        <FilterSelect
          label="Color"
          name="color"
          value={filters.color}
          options={options.colors ?? []}
          onChange={updateFilter}
        />

        <FilterSelect
          label="Estado de conservación"
          name="condition"
          value={filters.condition}
          options={conditions}
          labels={CONDITION_LABELS}
          onChange={updateFilter}
        />

        <label className="marketplace-filter-field">
          <span>Precio mínimo (USD)</span>

          <input
            type="text"
            inputMode="decimal"
            maxLength={12}
            value={filters.minPrice}
            disabled={exchangeOnly}
            placeholder="0.00"
            onChange={(event) =>
              updateFilter('minPrice', event.target.value)
            }
          />
        </label>

        <label className="marketplace-filter-field">
          <span>Precio máximo (USD)</span>

          <input
            type="text"
            inputMode="decimal"
            maxLength={12}
            value={filters.maxPrice}
            disabled={exchangeOnly}
            placeholder="100.00"
            onChange={(event) =>
              updateFilter('maxPrice', event.target.value)
            }
          />
        </label>
      </div>

      {exchangeOnly && (
        <p className="marketplace-filter-note">
          Los intercambios no requieren un precio.
        </p>
      )}

      <FilterSelect
        label="Ordenar por"
        name="sort"
        value={filters.sort}
        options={
          exchangeOnly
            ? sorts.filter(
                (sort) => !sort.startsWith('precio_')
              )
            : sorts
        }
        labels={SORT_LABELS}
        placeholder={null}
        onChange={updateFilter}
      />

      {error && (
        <p
          className="marketplace-filter-error"
          role="alert"
        >
          {error}
        </p>
      )}

      <div className="marketplace-filter-actions">
        <button
          type="submit"
          className="marketplace-apply-button"
          disabled={loading}
        >
          {loading
            ? 'Buscando...'
            : 'Aplicar filtros'}
        </button>

        <button
          type="button"
          className="marketplace-reset-button"
          onClick={handleReset}
        >
          Limpiar filtros
        </button>
      </div>
    </form>
  );
}
