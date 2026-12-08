import { apiRequest } from './api';


const ID_PATTERN = /^[a-f0-9]{24}$/i;

const MAX_PAGE = 10000;
const MAX_PAGE_SIZE = 100;

function normalizeId(value) {
  if (
    typeof value !== 'string' ||
    !ID_PATTERN.test(value)
  ) {
    throw new TypeError('Identificador invalido.');
  }

  return value.toLowerCase();
}

function requireToken(token) {
  if (
    typeof token !== 'string' ||
    !token.trim()
  ) {
    throw new TypeError(
      'Se requiere una sesion autenticada.'
    );
  }
}

function invalidResponse() {
  return new Error(
    'Respuesta de favoritos invalida.'
  );
}

function normalizeIds(values) {
  if (
    !Array.isArray(values) ||
    values.length > MAX_PAGE_SIZE
  ) {
    throw new TypeError(
      'Consulta de favoritos invalida.'
    );
  }

  return [...new Set(
    values.map(normalizeId)
  )].sort();
}

export function validateFavoriteResponse(response) {
  if (
    !response ||
    typeof response !== 'object' ||
    Array.isArray(response) ||
    typeof response.created_at !== 'string' ||
    !Number.isFinite(
      Date.parse(response.created_at)
    )
  ) {
    throw invalidResponse();
  }

  return {
    id: normalizeId(response.id),
    publication_id: normalizeId(
      response.publication_id
    ),
    created_at: response.created_at,
  };
}

export function buildFavoriteHistoryQuery(
  options = {}
) {
  const {
    page = 1,
    pageSize = 20,
  } = options;

  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > MAX_PAGE ||
    !Number.isSafeInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > MAX_PAGE_SIZE
  ) {
    throw new TypeError(
      'Paginacion invalida.'
    );
  }

  const query = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
  });

  return query.toString();
}

export function validateFavoriteHistory(
  response,
  options = {}
) {
  const {
    page = 1,
    pageSize = 20,
  } = options;

  buildFavoriteHistoryQuery(options);

  if (
    !response ||
    typeof response !== 'object' ||
    !Array.isArray(response.items) ||
    response.items.length > pageSize ||
    response.page !== page ||
    response.page_size !== pageSize ||
    !Number.isSafeInteger(response.total) ||
    response.total < 0 ||
    !Number.isSafeInteger(
      response.total_pages
    ) ||
    response.total_pages !== Math.ceil(
      response.total / pageSize
    ) ||
    response.has_next !== (
      page < response.total_pages
    ) ||
    response.has_previous !== (page > 1)
  ) {
    throw invalidResponse();
  }

  const items = response.items.map(
    validateFavoriteResponse
  );

  const favoriteIds = new Set(
    items.map((item) => item.id)
  );

  const publicationIds = new Set(
    items.map((item) => item.publication_id)
  );

  if (
    favoriteIds.size !== items.length ||
    publicationIds.size !== items.length
  ) {
    throw invalidResponse();
  }

  return {
    items,
    total: response.total,
    page,
    page_size: pageSize,
    total_pages: response.total_pages,
    has_next: response.has_next,
    has_previous: response.has_previous,
  };
}

export function validateFavoriteIdsResponse(
  response,
  requestedIds
) {
  const allowed = new Set(
    normalizeIds(requestedIds)
  );

  if (
    !response ||
    !Array.isArray(
      response.publication_ids
    ) ||
    response.publication_ids.length >
      MAX_PAGE_SIZE
  ) {
    throw invalidResponse();
  }

  const ids = response.publication_ids.map(
    normalizeId
  );

  if (
    new Set(ids).size !== ids.length ||
    ids.some((id) => !allowed.has(id))
  ) {
    throw invalidResponse();
  }

  return ids.sort();
}

export function validateFavoriteRemoveResponse(
  response,
  publicationId
) {
  const expectedId = normalizeId(
    publicationId
  );

  if (
    !response ||
    response.favorite !== false ||
    normalizeId(
      response.publication_id
    ) !== expectedId
  ) {
    throw invalidResponse();
  }

  return {
    publication_id: expectedId,
    favorite: false,
  };
}

async function listFavorites(
  token,
  options = {},
  signal
) {
  requireToken(token);

  const query = buildFavoriteHistoryQuery(
    options
  );

  const response = await apiRequest(
    `/favorites/?${query}`,
    {
      method: 'GET',
      token,
      signal,
    }
  );

  return validateFavoriteHistory(
    response,
    options
  );
}

async function getFavoriteIds(
  token,
  publicationIds,
  signal
) {
  requireToken(token);

  const identifiers = normalizeIds(
    publicationIds
  );

  if (identifiers.length === 0) {
    return [];
  }

  const response = await apiRequest(
    '/favorites/ids',
    {
      method: 'POST',
      token,
      signal,
      body: JSON.stringify({
        publication_ids: identifiers,
      }),
    }
  );

  return validateFavoriteIdsResponse(
    response,
    identifiers
  );
}

async function addFavorite(
  token,
  publicationId
) {
  requireToken(token);

  const id = normalizeId(publicationId);

  const response = await apiRequest(
    '/favorites/',
    {
      method: 'POST',
      token,
      body: JSON.stringify({
        publication_id: id,
      }),
    }
  );

  const favorite = validateFavoriteResponse(
    response
  );

  if (favorite.publication_id !== id) {
    throw invalidResponse();
  }

  return favorite;
}

async function removeFavorite(
  token,
  publicationId
) {
  requireToken(token);

  const id = normalizeId(publicationId);

  const response = await apiRequest(
    `/favorites/${id}`,
    {
      method: 'DELETE',
      token,
    }
  );

  return validateFavoriteRemoveResponse(
    response,
    id
  );
}

export const favoriteService = Object.freeze({
  listFavorites,
  getFavoriteIds,
  addFavorite,
  removeFavorite,
});

export default favoriteService;
