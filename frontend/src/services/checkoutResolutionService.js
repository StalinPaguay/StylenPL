/**
 * Checkout reconciliation API.
 *
 * Never discard an unresolved purchase solely because
 * of an HTTP error or a network failure.
 */

import { apiRequest } from './api';

import {
  buildCheckoutPayload,
  validateCheckoutResponse,
} from './checkoutService';

import {
  createProtocolError,
} from './apiError';

export const CHECKOUT_RESOLUTION_ACTIONS = Object.freeze({
  CONSULT: 'consultar',
  CANCEL: 'anular',
});

export const CHECKOUT_RESOLUTION_STATUSES = Object.freeze({
  CONFIRMED: 'confirmado',
  UNRESOLVED: 'no_resuelto',
  CANCELLED: 'anulado',
});

const OBJECT_ID_PATTERN = /^[a-fA-F0-9]{24}$/;
const KEY_PATTERN = /^[a-zA-Z0-9_-]{16,100}$/;
const FINGERPRINT_PATTERN = /^[a-f0-9]{64}$/;

function protocolError(message) {
  return createProtocolError(new Error(message));
}

function normalizeBuyerId(buyerId) {
  if (
    typeof buyerId !== 'string' ||
    !OBJECT_ID_PATTERN.test(buyerId)
  ) {
    throw new Error(
      'Identificador del comprador inválido.',
    );
  }

  return buyerId.toLowerCase();
}

function validateToken(token) {
  if (
    typeof token !== 'string' ||
    !token.trim()
  ) {
    throw new Error(
      'La sesión no está disponible.',
    );
  }
}

function isRecord(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value)
  );
}

export function normalizeResolutionPayload(payload) {
  if (
    !isRecord(payload) ||
    typeof payload.idempotency_key !== 'string' ||
    !KEY_PATTERN.test(payload.idempotency_key) ||
    !Array.isArray(payload.items)
  ) {
    throw new Error(
      'Solicitud comercial inválida.',
    );
  }

  const items = payload.items.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.publication_id !== 'string' ||
      !OBJECT_ID_PATTERN.test(item.publication_id) ||
      !Number.isSafeInteger(item.expected_price_cents)
    ) {
      throw new Error(
        'Prenda de la solicitud inválida.',
      );
    }

    return {
      publication_id: item.publication_id.toLowerCase(),
      price_cents: item.expected_price_cents,
      available: true,
    };
  });

  const cart = {
    currency: 'USD',
    items,
    subtotal_cents: payload.expected_total_cents,
  };

  const canonical = buildCheckoutPayload(
    cart,
    payload.payment_method,
    payload.idempotency_key,
  );

  if (
    canonical.expected_total_cents !==
      payload.expected_total_cents ||
    canonical.items.length !== payload.items.length
  ) {
    throw new Error(
      'Los datos comerciales no coinciden.',
    );
  }

  return canonical;
}

export function buildResolutionRequest(
  payload,
  action = CHECKOUT_RESOLUTION_ACTIONS.CONSULT,
) {
  if (
    !Object.values(
      CHECKOUT_RESOLUTION_ACTIONS,
    ).includes(action)
  ) {
    throw new Error(
      'Acción de resolución inválida.',
    );
  }

  return {
    checkout: normalizeResolutionPayload(payload),
    action,
  };
}

export async function buildResolutionFingerprint(payload) {
  const canonical = normalizeResolutionPayload(payload);

  if (
    !globalThis.crypto?.subtle ||
    typeof TextEncoder !== 'function'
  ) {
    throw new Error(
      'El navegador no permite verificar la operación.',
    );
  }

  // Match the backend canonical JSON field ordering.
  const fingerprintData = {
    expected_total_cents: canonical.expected_total_cents,
    items: canonical.items
      .map((item) => ({
        expected_price_cents: item.expected_price_cents,
        publication_id: item.publication_id.toLowerCase(),
      }))
      .sort((left, right) => {
        if (left.publication_id < right.publication_id) {
          return -1;
        }

        if (left.publication_id > right.publication_id) {
          return 1;
        }

        return 0;
      }),
    payment_method: canonical.payment_method,
  };

  const encoded = new TextEncoder().encode(
    JSON.stringify(fingerprintData),
  );

  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    encoded,
  );

  return Array.from(
    new Uint8Array(digest),
    (byte) => byte.toString(16).padStart(2, '0'),
  ).join('');
}

function validateConfirmedCheckout(
  checkout,
  payload,
  buyerId,
) {
  let validated;

  try {
    validated = validateCheckoutResponse(checkout);
  } catch {
    throw protocolError(
      'Respuesta comercial inválida.',
    );
  }

  if (
    validated.buyer_id.toLowerCase() !== buyerId ||
    validated.total_cents !== payload.expected_total_cents
  ) {
    throw protocolError(
      'La compra no corresponde a la solicitud.',
    );
  }

  const expectedItems = new Map(
    payload.items.map((item) => [
      item.publication_id.toLowerCase(),
      item.expected_price_cents,
    ]),
  );

  const receivedItems = validated.orders.flatMap(
    (order) => order.items,
  );

  if (receivedItems.length !== expectedItems.size) {
    throw protocolError(
      'Las prendas recuperadas no coinciden.',
    );
  }

  const receivedIds = new Set();

  for (const item of receivedItems) {
    const publicationId = item.publication_id.toLowerCase();

    if (
      receivedIds.has(publicationId) ||
      !expectedItems.has(publicationId) ||
      expectedItems.get(publicationId) !== item.price_cents
    ) {
      throw protocolError(
        'El contenido de la compra no coincide.',
      );
    }

    receivedIds.add(publicationId);
  }

  if (
    validated.payments.some(
      (payment) =>
        payment.method !== payload.payment_method,
    )
  ) {
    throw protocolError(
      'El medio de pago no coincide.',
    );
  }

  return validated;
}

function validateCancellationDate(value) {
  if (
    typeof value !== 'string' ||
    !/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ||
    !Number.isFinite(Date.parse(value))
  ) {
    throw protocolError(
      'Fecha de anulación inválida.',
    );
  }

  return value;
}

export function validateResolutionResponse(
  response,
  payload,
  buyerId,
  expectedFingerprint,
  action = CHECKOUT_RESOLUTION_ACTIONS.CONSULT,
) {
  const normalizedBuyer = normalizeBuyerId(buyerId);
  const canonical = normalizeResolutionPayload(payload);

  if (
    !isRecord(response) ||
    response.idempotency_key !== canonical.idempotency_key ||
    typeof response.request_fingerprint !== 'string' ||
    !FINGERPRINT_PATTERN.test(response.request_fingerprint) ||
    response.request_fingerprint !== expectedFingerprint ||
    !Object.values(
      CHECKOUT_RESOLUTION_STATUSES,
    ).includes(response.status)
  ) {
    throw protocolError(
      'La resolución no corresponde a la solicitud.',
    );
  }

  const result = {
    idempotency_key: response.idempotency_key,
    request_fingerprint: response.request_fingerprint,
    status: response.status,
    checkout: null,
    cancelled_at: null,
  };

  switch (response.status) {
    case CHECKOUT_RESOLUTION_STATUSES.CONFIRMED:
      if (
        !isRecord(response.checkout) ||
        response.cancelled_at != null
      ) {
        throw protocolError(
          'Estado confirmado inconsistente.',
        );
      }

      result.checkout = validateConfirmedCheckout(
        response.checkout,
        canonical,
        normalizedBuyer,
      );

      return result;

    case CHECKOUT_RESOLUTION_STATUSES.CANCELLED:
      if (response.checkout != null) {
        throw protocolError(
          'Estado anulado inconsistente.',
        );
      }

      result.cancelled_at = validateCancellationDate(
        response.cancelled_at,
      );

      return result;

    case CHECKOUT_RESOLUTION_STATUSES.UNRESOLVED:
      if (
        response.checkout != null ||
        response.cancelled_at != null ||
        action === CHECKOUT_RESOLUTION_ACTIONS.CANCEL
      ) {
        throw protocolError(
          'Estado de resolución inconsistente.',
        );
      }

      return result;

    default:
      throw protocolError(
        'Estado de resolución desconocido.',
      );
  }
}

async function resolveCheckout(
  token,
  buyerId,
  payload,
  action,
) {
  validateToken(token);

  const normalizedBuyer = normalizeBuyerId(buyerId);

  const request = buildResolutionRequest(
    payload,
    action,
  );

  const fingerprint = await buildResolutionFingerprint(
    request.checkout,
  );

  const response = await apiRequest(
    '/checkout/resolve',
    {
      method: 'POST',
      token,
      body: JSON.stringify(request),
    },
  );

  return validateResolutionResponse(
    response,
    request.checkout,
    normalizedBuyer,
    fingerprint,
    action,
  );
}

export const checkoutResolutionService = Object.freeze({
  consult(token, buyerId, payload) {
    return resolveCheckout(
      token,
      buyerId,
      payload,
      CHECKOUT_RESOLUTION_ACTIONS.CONSULT,
    );
  },

  cancel(token, buyerId, payload) {
    return resolveCheckout(
      token,
      buyerId,
      payload,
      CHECKOUT_RESOLUTION_ACTIONS.CANCEL,
    );
  },
});

export default checkoutResolutionService;
