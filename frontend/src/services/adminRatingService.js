import { apiRequest } from './api';

import {
  validateRating,
  validateRatingPage,
} from './ratingService';

const ID_PATTERN = /^[a-f0-9]{24}$/;

const VALID_STATUSES = new Set([
  'publicada',
  'oculta',
]);

const VALID_RESOURCES = new Set([
  'order',
  'exchange',
]);

export const ADMIN_RATING_PAGE_SIZE = 20;

function requireToken(token) {
  if (
    typeof token !== 'string' ||
    !token.trim()
  ) {
    throw new Error(
      'Se requiere una sesion administrativa.'
    );
  }
}

function requireRatingId(ratingId) {
  if (
    typeof ratingId !== 'string' ||
    !ID_PATTERN.test(ratingId)
  ) {
    throw new Error(
      'Identificador de calificacion invalido.'
    );
  }
}

function requireInteger(value, min, max, label) {
  if (
    !Number.isInteger(value) ||
    value < min ||
    value > max
  ) {
    throw new Error(`${label}: valor invalido.`);
  }

  return value;
}

export function buildAdminRatingQuery(
  options = {}
) {
  const {
    page = 1,
    pageSize = ADMIN_RATING_PAGE_SIZE,
    status = '',
    resourceType = '',
    score = '',
  } = options;

  const query = new URLSearchParams();

  query.set(
    'page',
    String(requireInteger(page, 1, 10000, 'Pagina'))
  );

  query.set(
    'page_size',
    String(
      requireInteger(pageSize, 1, 50, 'Limite')
    )
  );

  if (status !== '') {
    if (!VALID_STATUSES.has(status)) {
      throw new Error('Estado invalido.');
    }

    query.set('status', status);
  }

  if (resourceType !== '') {
    if (!VALID_RESOURCES.has(resourceType)) {
      throw new Error('Tipo de operacion invalido.');
    }

    query.set('resource_type', resourceType);
  }

  if (score !== '') {
    query.set(
      'score',
      String(
        requireInteger(score, 1, 5, 'Puntuacion')
      )
    );
  }

  return query.toString();
}

export function buildRatingModerationPayload(
  status,
  reason
) {
  if (!VALID_STATUSES.has(status)) {
    throw new Error(
      'Estado de moderacion invalido.'
    );
  }

  if (typeof reason !== 'string') {
    throw new Error(
      'El motivo de moderacion es obligatorio.'
    );
  }

  const normalized = reason.trim();
  const length = Array.from(normalized).length;

  if (length < 5 || length > 300) {
    throw new Error(
      'El motivo debe contener entre 5 y 300 caracteres.'
    );
  }

  if (
    Array.from(normalized).some(
      (character) => character.charCodeAt(0) <= 31
    )
  ) {
    throw new Error(
      'El motivo contiene caracteres no permitidos.'
    );
  }

  return {
    status,
    reason: normalized,
  };
}

export async function listAdminRatings(
  token,
  options = {},
  signal
) {
  requireToken(token);

  const query = buildAdminRatingQuery(options);

  const response = await apiRequest(
    `/admin/ratings?${query}`,
    {
      method: 'GET',
      token,
      signal,
    }
  );

  return validateRatingPage(response, {
    page: options.page ?? 1,
    pageSize: options.pageSize ?? ADMIN_RATING_PAGE_SIZE,
  });
}

export async function moderateAdminRating(
  token,
  ratingId,
  status,
  reason,
  signal
) {
  requireToken(token);
  requireRatingId(ratingId);

  const payload = buildRatingModerationPayload(
    status,
    reason
  );

  const response = await apiRequest(
    `/admin/ratings/${ratingId}/moderation`,
    {
      method: 'PATCH',
      token,
      body: JSON.stringify(payload),
      signal,
    }
  );

  const rating = validateRating(response);

  if (
    rating.id !== ratingId ||
    rating.status !== status
  ) {
    throw new Error(
      'Resultado de moderacion no confirmado. Actualice el listado.'
    );
  }

  return rating;
}

export default {
  listAdminRatings,
  moderateAdminRating,
};
