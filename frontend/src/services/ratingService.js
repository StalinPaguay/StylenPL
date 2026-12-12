import { apiRequest } from './api';

const OBJECT_ID = /^[a-f0-9]{24}$/;

const RESOURCE_TYPES = new Set([
  'order',
  'exchange',
]);

const RATING_STATUSES = new Set([
  'publicada',
  'oculta',
]);

const PARTICIPANT_ROLES = {
  order: new Set([
    'comprador',
    'vendedor',
  ]),
  exchange: new Set([
    'propietario',
    'solicitante',
  ]),
};

const DISTRIBUTION_KEYS = [
  'one',
  'two',
  'three',
  'four',
  'five',
];

export const RATING_MIN = 1;
export const RATING_MAX = 5;
export const RATING_COMMENT_MAX = 500;

function requireObject(value, label) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    throw new Error(`Respuesta inv\u00e1lida: ${label}.`);
  }

  return value;
}

function requireId(value) {
  if (
    typeof value !== 'string' ||
    !OBJECT_ID.test(value)
  ) {
    throw new Error('Identificador inv\u00e1lido.');
  }

  return value;
}

function requireToken(token) {
  if (
    typeof token !== 'string' ||
    !token.trim()
  ) {
    throw new Error('Debes iniciar sesi\u00f3n.');
  }

  return token;
}

function requireResourceType(value) {
  if (!RESOURCE_TYPES.has(value)) {
    throw new Error('Tipo de operaci\u00f3n inv\u00e1lido.');
  }

  return value;
}

function requireInteger(value, min, max) {
  if (
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  ) {
    throw new Error('Valor num\u00e9rico inv\u00e1lido.');
  }

  return value;
}

function requireBoolean(value) {
  if (typeof value !== 'boolean') {
    throw new Error('Indicador inv\u00e1lido.');
  }

  return value;
}

function requireDate(value) {
  if (
    typeof value !== 'string' ||
    !Number.isFinite(Date.parse(value))
  ) {
    throw new Error('Fecha inv\u00e1lida.');
  }

  return value;
}

function requireScore(value) {
  return requireInteger(
    value,
    RATING_MIN,
    RATING_MAX,
  );
}

function requireComment(value) {
  if (
    typeof value !== 'string' ||
    Array.from(value).length > RATING_COMMENT_MAX
  ) {
    throw new Error('Comentario inv\u00e1lido.');
  }

  return value;
}

function requireStatus(value) {
  if (!RATING_STATUSES.has(value)) {
    throw new Error('Estado de calificaci\u00f3n inv\u00e1lido.');
  }

  return value;
}

function normalizePagination(options = {}) {
  const page = requireInteger(
    options.page ?? 1,
    1,
    10000,
  );

  const pageSize = requireInteger(
    options.pageSize ?? 20,
    1,
    50,
  );

  return {
    page,
    pageSize,
    query: new URLSearchParams({
      page: String(page),
      page_size: String(pageSize),
    }).toString(),
  };
}

export function validatePublicRating(value) {
  const rating = requireObject(
    value,
    'calificaci\u00f3n p\u00fablica',
  );

  return {
    id: requireId(rating.id),
    score: requireScore(rating.score),
    comment: requireComment(rating.comment),
    resource_type: requireResourceType(
      rating.resource_type,
    ),
    created_at: requireDate(rating.created_at),
  };
}

export function validateRating(value) {
  const rating = requireObject(
    value,
    'calificaci\u00f3n',
  );

  const base = validatePublicRating(rating);

  const authorId = requireId(rating.author_id);
  const recipientId = requireId(rating.recipient_id);

  if (authorId === recipientId) {
    throw new Error('Participantes inconsistentes.');
  }

  if (
    !PARTICIPANT_ROLES[
      base.resource_type
    ].has(rating.author_role)
  ) {
    throw new Error('Rol de participante inv\u00e1lido.');
  }

  return {
    ...base,
    author_id: authorId,
    recipient_id: recipientId,
    resource_id: requireId(rating.resource_id),
    author_role: rating.author_role,
    status: requireStatus(rating.status),
  };
}

export function validateRatingPage(
  value,
  pagination,
  publicOnly = false,
) {
  const result = requireObject(
    value,
    'historial de calificaciones',
  );

  if (!Array.isArray(result.items)) {
    throw new Error('Historial inv\u00e1lido.');
  }

  const total = requireInteger(
    result.total,
    0,
    Number.MAX_SAFE_INTEGER,
  );

  const page = requireInteger(
    result.page,
    1,
    10000,
  );

  const pageSize = requireInteger(
    result.page_size,
    1,
    50,
  );

  const totalPages = requireInteger(
    result.total_pages,
    0,
    Number.MAX_SAFE_INTEGER,
  );

  if (
    page !== pagination.page ||
    pageSize !== pagination.pageSize
  ) {
    throw new Error('P\u00e1gina recibida inconsistente.');
  }

  if (
    totalPages !== Math.ceil(total / pageSize) ||
    result.items.length > pageSize ||
    result.items.length > total
  ) {
    throw new Error('Paginaci\u00f3n inconsistente.');
  }

  const hasNext = requireBoolean(result.has_next);

  const hasPrevious = requireBoolean(
    result.has_previous,
  );

  if (
    hasNext !== (page < totalPages) ||
    hasPrevious !== (page > 1)
  ) {
    throw new Error('Navegaci\u00f3n inconsistente.');
  }

  const serializer = publicOnly
    ? validatePublicRating
    : validateRating;

  const items = result.items.map(serializer);

  const ids = new Set(
    items.map((item) => item.id),
  );

  if (ids.size !== items.length) {
    throw new Error('Calificaciones duplicadas.');
  }

  return {
    items,
    total,
    page,
    page_size: pageSize,
    total_pages: totalPages,
    has_next: hasNext,
    has_previous: hasPrevious,
  };
}

export function validateEligibility(
  value,
  resourceType,
  resourceId,
) {
  const result = requireObject(
    value,
    'elegibilidad',
  );

  if (
    result.resource_type !== resourceType ||
    result.resource_id !== resourceId
  ) {
    throw new Error('Operaci\u00f3n inconsistente.');
  }

  const eligible = requireBoolean(result.eligible);

  const alreadyRated = requireBoolean(
    result.already_rated,
  );

  const recipientId = result.recipient_id === null
    ? null
    : requireId(result.recipient_id);

  if (
    typeof result.reason !== 'string' ||
    Array.from(result.reason).length > 300
  ) {
    throw new Error('Motivo inv\u00e1lido.');
  }

  if (
    eligible &&
    (alreadyRated || !recipientId)
  ) {
    throw new Error('Elegibilidad inconsistente.');
  }

  if (!eligible && !result.reason.trim()) {
    throw new Error('Motivo de elegibilidad faltante.');
  }

  return {
    resource_type: resourceType,
    resource_id: resourceId,
    eligible,
    already_rated: alreadyRated,
    recipient_id: recipientId,
    reason: result.reason,
  };
}

export function validateReputation(
  value,
  userId,
) {
  const result = requireObject(
    value,
    'reputaci\u00f3n',
  );

  if (result.user_id !== userId) {
    throw new Error('Usuario inconsistente.');
  }

  const total = requireInteger(
    result.total_ratings,
    0,
    Number.MAX_SAFE_INTEGER,
  );

  const rawDistribution = requireObject(
    result.distribution,
    'distribuci\u00f3n de estrellas',
  );

  const distribution = {};

  let counted = 0;
  let weighted = 0;

  DISTRIBUTION_KEYS.forEach((key, index) => {
    const count = requireInteger(
      rawDistribution[key],
      0,
      Number.MAX_SAFE_INTEGER,
    );

    distribution[key] = count;
    counted += count;
    weighted += count * (index + 1);
  });

  if (
    !Number.isSafeInteger(counted) ||
    !Number.isSafeInteger(weighted) ||
    counted !== total
  ) {
    throw new Error('Distribuci\u00f3n inconsistente.');
  }

  const average = result.average_score;

  if (total === 0) {
    if (average !== null) {
      throw new Error('Promedio sin calificaciones.');
    }
  } else {
    if (
      typeof average !== 'number' ||
      !Number.isFinite(average) ||
      average < 1 ||
      average > 5 ||
      Math.abs(
        average - weighted / total
      ) > 0.005000001
    ) {
      throw new Error('Promedio inconsistente.');
    }
  }

  return {
    user_id: userId,
    total_ratings: total,
    average_score: average,
    distribution,
  };
}

export function buildRatingPayload(
  resourceType,
  resourceId,
  score,
  comment = '',
) {
  requireComment(comment);

  const normalized = comment.trim();

  if (
    Array.from(normalized).some(
      (character) =>
        character.charCodeAt(0) < 32 &&
        character !== '\n' &&
        character !== '\t',
    )
  ) {
    throw new Error('Comentario inv\u00e1lido.');
  }

  return {
    resource_type: requireResourceType(resourceType),
    resource_id: requireId(resourceId),
    score: requireScore(score),
    comment: normalized,
  };
}

export async function createRating(
  token,
  payload,
  signal,
) {
  requireToken(token);
  requireObject(payload, 'solicitud');

  const body = buildRatingPayload(
    payload.resource_type,
    payload.resource_id,
    payload.score,
    payload.comment ?? '',
  );

  const response = await apiRequest(
    '/ratings/',
    {
      method: 'POST',
      token,
      body: JSON.stringify(body),
      signal,
    },
  );

  const rating = validateRating(response);

  if (
    rating.resource_type !== body.resource_type ||
    rating.resource_id !== body.resource_id ||
    rating.score !== body.score ||
    rating.comment !== body.comment ||
    rating.status !== 'publicada'
  ) {
    throw new Error(
      'Calificaci\u00f3n registrada inconsistente.',
    );
  }

  return rating;
}

export async function getEligibility(
  token,
  resourceType,
  resourceId,
  signal,
) {
  requireToken(token);
  requireResourceType(resourceType);
  requireId(resourceId);

  const response = await apiRequest(
    `/ratings/eligibility/${resourceType}/${resourceId}`,
    {
      method: 'GET',
      token,
      signal,
    },
  );

  return validateEligibility(
    response,
    resourceType,
    resourceId,
  );
}

export async function listReceived(
  token,
  options = {},
  signal,
) {
  requireToken(token);

  const pagination = normalizePagination(options);

  const response = await apiRequest(
    `/ratings/received?${pagination.query}`,
    {
      method: 'GET',
      token,
      signal,
    },
  );

  const result = validateRatingPage(
    response,
    pagination,
  );

  if (
    result.items.some(
      (rating) => rating.status !== 'publicada',
    )
  ) {
    throw new Error('Historial recibido inconsistente.');
  }

  return result;
}

export async function listSent(
  token,
  options = {},
  signal,
) {
  requireToken(token);

  const pagination = normalizePagination(options);

  const response = await apiRequest(
    `/ratings/sent?${pagination.query}`,
    {
      method: 'GET',
      token,
      signal,
    },
  );

  return validateRatingPage(
    response,
    pagination,
  );
}

export async function listPublic(
  userId,
  options = {},
  signal,
) {
  requireId(userId);

  const pagination = normalizePagination(options);

  const response = await apiRequest(
    `/ratings/public/${userId}?${pagination.query}`,
    {
      method: 'GET',
      signal,
    },
  );

  return validateRatingPage(
    response,
    pagination,
    true,
  );
}

export async function getReputation(
  userId,
  signal,
) {
  requireId(userId);

  const response = await apiRequest(
    `/ratings/reputation/${userId}`,
    {
      method: 'GET',
      signal,
    },
  );

  return validateReputation(
    response,
    userId,
  );
}

const ratingService = {
  createRating,
  getEligibility,
  listReceived,
  listSent,
  listPublic,
  getReputation,
};

export default ratingService;
