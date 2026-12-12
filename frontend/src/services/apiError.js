/**
 * StylenPL - Structured API errors.
 *
 * Preserves HTTP metadata without storing credentials,
 * request bodies or sensitive response information.
 */

const HTTP_MESSAGES = Object.freeze({
  400: 'La solicitud no es válida.',
  401: 'Tu sesión no está autorizada.',
  403: 'No tienes permiso para realizar esta operación.',
  404: 'El recurso solicitado no existe.',
  408: 'La solicitud superó el tiempo de espera.',
  409: 'Existe un conflicto con la operación.',
  422: 'Los datos proporcionados no son válidos.',
  429: 'Demasiadas solicitudes. Intenta nuevamente.',
  500: 'Ocurrió un error interno del servidor.',
  502: 'No se pudo obtener una respuesta del servidor.',
  503: 'El servicio no está disponible temporalmente.',
  504: 'El servidor superó el tiempo de espera.',
});

const ERROR_KINDS = Object.freeze([
  'http',
  'network',
  'protocol',
]);

const CODE_PATTERN = /^[A-Z][A-Z0-9_]{0,63}$/;

const MAX_MESSAGE_LENGTH = 500;

function normalizeStatus(value) {
  if (
    Number.isInteger(value) &&
    value >= 400 &&
    value <= 599
  ) {
    return value;
  }

  return null;
}

function normalizeCode(value) {
  if (
    typeof value === 'string' &&
    CODE_PATTERN.test(value)
  ) {
    return value;
  }

  return null;
}

function normalizeMessage(value, fallback) {
  if (typeof value !== 'string') {
    return fallback;
  }

  const message = value
    .split('')
    .map((character) => {
      const code = character.charCodeAt(0);

      return code <= 31 || code === 127
        ? ' '
        : character;
    })
    .join('')
    .trim();

  if (!message) {
    return fallback;
  }

  return message.slice(0, MAX_MESSAGE_LENGTH);
}

function isObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value)
  );
}

export function getHttpErrorMessage(status) {
  return HTTP_MESSAGES[status] ||
    'No se pudo completar la solicitud.';
}

export class ApiError extends Error {
  constructor(message, options = {}) {
    const {
      status = null,
      code = null,
      kind = 'http',
      cause,
    } = options;

    const normalizedStatus = normalizeStatus(status);

    const normalizedKind = ERROR_KINDS.includes(kind)
      ? kind
      : 'protocol';

    super(
      normalizeMessage(
        message,
        getHttpErrorMessage(normalizedStatus)
      ),
      { cause }
    );

    this.name = 'ApiError';
    this.status = normalizedStatus;
    this.code = normalizeCode(code);
    this.kind = normalizedKind;
  }

  get isUnauthorized() {
    return this.status === 401;
  }

  get isForbidden() {
    return this.status === 403;
  }

  get isNotFound() {
    return this.status === 404;
  }

  get isConflict() {
    return this.status === 409;
  }

  get isValidationError() {
    return (
      this.status === 400 ||
      this.status === 422
    );
  }

  get isRateLimited() {
    return this.status === 429;
  }

  get isServerError() {
    return (
      this.status !== null &&
      this.status >= 500
    );
  }

  get isNetworkError() {
    return this.kind === 'network';
  }

  get isProtocolError() {
    return this.kind === 'protocol';
  }

  get isTransient() {
    return (
      this.isNetworkError ||
      this.isServerError ||
      this.status === 408 ||
      this.status === 429
    );
  }
}

export function isApiError(error) {
  return error instanceof ApiError;
}

export function isAbortError(error) {
  return (
    error !== null &&
    typeof error === 'object' &&
    error.name === 'AbortError'
  );
}

export function createHttpError(status, payload) {
  const normalizedStatus = normalizeStatus(status);

  const fallback = getHttpErrorMessage(
    normalizedStatus
  );

  let message = fallback;
  let code = null;

  if (isObject(payload)) {
    const detail = payload.detail;

    if (typeof detail === 'string') {
      message = normalizeMessage(detail, fallback);
    } else if (isObject(detail)) {
      message = normalizeMessage(
        detail.message,
        fallback
      );

      code = normalizeCode(detail.code);
    }

    if (!code) {
      code = normalizeCode(payload.code);
    }
  }

  // Do not expose internal server error messages.
  if (
    normalizedStatus === null ||
    normalizedStatus >= 500
  ) {
    message = fallback;
    code = null;
  }

  return new ApiError(message, {
    status: normalizedStatus,
    code,
    kind: normalizedStatus === null
      ? 'protocol'
      : 'http',
  });
}

export function createNetworkError(cause) {
  return new ApiError(
    'No se pudo establecer comunicación con el servidor.',
    {
      code: 'NETWORK_ERROR',
      kind: 'network',
      cause,
    }
  );
}

export function createProtocolError(cause) {
  return new ApiError(
    'El servidor devolvió una respuesta inesperada.',
    {
      code: 'INVALID_RESPONSE',
      kind: 'protocol',
      cause,
    }
  );
}

export function getApiErrorMessage(
  error,
  fallback = 'No se pudo completar la operación.'
) {
  if (isApiError(error)) {
    return error.message;
  }

  return normalizeMessage(fallback, fallback);
}

/**
 * A failed request does not establish whether a
 * commercial transaction was committed.
 *
 * Only a verified server-side resolution can authorize
 * discarding a pending checkout.
 */
export function requiresCheckoutReconciliation() {
  return true;
}
