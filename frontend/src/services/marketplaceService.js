import { apiRequest } from './api';

export function dollarsToCents(value) {
  if (
    value === undefined ||
    value === null ||
    String(value).trim() === ''
  ) {
    return undefined;
  }

  const normalized = String(value)
    .trim()
    .replace(',', '.');

  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    throw new Error(
      'Introduce un precio valido con hasta dos decimales.'
    );
  }

  const [whole, fraction = ''] = normalized.split('.');

  const cents =
    Number(whole) * 100 +
    Number(fraction.padEnd(2, '0'));

  if (
    !Number.isSafeInteger(cents) ||
    cents < 0 ||
    cents > 1000000
  ) {
    throw new Error(
      'El precio debe estar entre 0 y 10000 USD.'
    );
  }

  return cents;
}

export function formatMarketplacePrice(cents) {
  if (
    cents === null ||
    cents === undefined ||
    !Number.isSafeInteger(cents) ||
    cents < 0
  ) {
    return 'Sin precio';
  }

  return new Intl.NumberFormat('es-EC', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

function buildMarketplaceQuery(filters = {}) {
  const params = new URLSearchParams();

  const minPrice = dollarsToCents(
    filters.minPrice
  );

  const maxPrice = dollarsToCents(
    filters.maxPrice
  );

  if (
    minPrice !== undefined &&
    maxPrice !== undefined &&
    minPrice > maxPrice
  ) {
    throw new Error(
      'El precio minimo no puede superar al maximo.'
    );
  }

  const values = {
    search: filters.search,
    mode: filters.mode,
    category: filters.category,
    size: filters.size,
    color: filters.color,
    condition: filters.condition,
    min_price_cents: minPrice,
    max_price_cents: maxPrice,
    sort: filters.sort || 'recientes',
    page: filters.page ?? 1,
    page_size: filters.pageSize ?? 20,
  };

  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === null) {
      continue;
    }

    const normalized = String(value).trim();

    if (normalized !== '') {
      params.set(key, normalized);
    }
  }

  return params.toString();
}

export const marketplaceService = {
  async search(filters = {}, signal) {
    const query = buildMarketplaceQuery(filters);

    return apiRequest(
      `/marketplace/?${query}`,
      {
        method: 'GET',
        signal,
      }
    );
  },

  async getOptions(signal) {
    return apiRequest(
      '/marketplace/options',
      {
        method: 'GET',
        signal,
      }
    );
  },
};
