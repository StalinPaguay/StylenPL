import { apiRequest } from './api';

const OBJECT_ID = /^[a-fA-F0-9]{24}$/;

const IDEMPOTENCY_KEY = /^[a-zA-Z0-9_-]{16,100}$/;

const MAX_ITEMS = 50;

const MAX_PRICE_CENTS = 1000000;

const MAX_TOTAL_CENTS = 50000000;

export const PAYMENT_METHODS = Object.freeze([
  Object.freeze({
    value: 'tarjeta_simulada',
    label: 'Tarjeta simulada',
    description: 'Sin datos bancarios ni cobros reales.',
  }),
  Object.freeze({
    value: 'transferencia_simulada',
    label: 'Transferencia simulada',
    description: 'Confirmaci\u00f3n exclusivamente demostrativa.',
  }),
  Object.freeze({
    value: 'efectivo_simulado',
    label: 'Efectivo simulado',
    description: 'Registro de pago ficticio.',
  }),
]);

const ORDER_STATUSES = new Set([
  'pendiente',
  'confirmado',
  'preparando',
  'enviado',
  'entregado',
  'cancelado',
]);

const PAYMENT_STATUSES = new Set([
  'pendiente',
  'confirmado',
  'rechazado',
  'reembolsado',
]);

function validateToken(token) {
  if (
    typeof token !== 'string' ||
    !token.trim()
  ) {
    throw new Error(
      'Debes iniciar sesi\u00f3n.'
    );
  }
}

function normalizeId(value) {
  if (
    typeof value !== 'string' ||
    !OBJECT_ID.test(value)
  ) {
    throw new Error(
      'Identificador comercial inv\u00e1lido.'
    );
  }

  return value.toLowerCase();
}

function validateKey(value) {
  if (
    typeof value !== 'string' ||
    !IDEMPOTENCY_KEY.test(value)
  ) {
    throw new Error(
      'Clave de compra inv\u00e1lida.'
    );
  }

  return value;
}

function validateMethod(value) {
  if (
    !PAYMENT_METHODS.some(
      (method) => method.value === value
    )
  ) {
    throw new Error(
      'M\u00e9todo de pago no permitido.'
    );
  }

  return value;
}

function isMoney(value, maximum, minimum = 1) {
  return (
    Number.isSafeInteger(value) &&
    value >= minimum &&
    value <= maximum
  );
}

function isDate(value) {
  return (
    typeof value === 'string' &&
    Number.isFinite(Date.parse(value))
  );
}

export function createCheckoutKey() {
  if (
    typeof globalThis.crypto?.randomUUID === 'function'
  ) {
    return globalThis.crypto.randomUUID();
  }

  if (
    typeof globalThis.crypto?.getRandomValues
    !== 'function'
  ) {
    throw new Error(
      'El navegador no permite generar una clave segura.'
    );
  }

  const bytes = new Uint8Array(24);

  globalThis.crypto.getRandomValues(bytes);

  return Array.from(
    bytes,
    (byte) => byte.toString(16).padStart(2, '0')
  ).join('');
}

export function formatCheckoutPrice(cents) {
  if (
    !isMoney(
      cents,
      MAX_TOTAL_CENTS,
      0
    )
  ) {
    return 'Importe no disponible';
  }

  return new Intl.NumberFormat('es-EC', {
    style: 'currency',
    currency: 'USD',
  }).format(cents / 100);
}

export function buildCheckoutPayload(
  cart,
  paymentMethod,
  idempotencyKey
) {
  if (
    !cart ||
    cart.currency !== 'USD' ||
    !Array.isArray(cart.items) ||
    cart.items.length < 1 ||
    cart.items.length > MAX_ITEMS
  ) {
    throw new Error(
      'El carrito no permite realizar la compra.'
    );
  }

  const seen = new Set();

  let total = 0;

  const items = cart.items.map((item) => {
    if (
      item.available !== true ||
      !isMoney(
        item.price_cents,
        MAX_PRICE_CENTS
      )
    ) {
      throw new Error(
        'Existen prendas no disponibles.'
      );
    }

    const publicationId = normalizeId(
      item.publication_id
    );

    if (seen.has(publicationId)) {
      throw new Error(
        'El carrito contiene prendas duplicadas.'
      );
    }

    seen.add(publicationId);

    total += item.price_cents;

    return {
      publication_id: publicationId,
      expected_price_cents: item.price_cents,
    };
  });

  if (
    !isMoney(total, MAX_TOTAL_CENTS) ||
    total !== cart.subtotal_cents
  ) {
    throw new Error(
      'El total del carrito no es consistente.'
    );
  }

  items.sort(
    (first, second) =>
      first.publication_id.localeCompare(
        second.publication_id
      )
  );

  return {
    payment_method: validateMethod(
      paymentMethod
    ),
    idempotency_key: validateKey(
      idempotencyKey
    ),
    items,
    expected_total_cents: total,
  };
}

export function validateCheckoutResponse(
  response
) {
  const invalid = () => {
    throw new Error(
      'La respuesta comercial no es consistente.'
    );
  };

  if (
    !response ||
    response.simulated !== true ||
    response.currency !== 'USD' ||
    !isMoney(
      response.total_cents,
      MAX_TOTAL_CENTS
    ) ||
    !isDate(response.created_at) ||
    !Array.isArray(response.orders) ||
    !Array.isArray(response.payments) ||
    response.orders.length < 1 ||
    response.orders.length > MAX_ITEMS ||
    response.orders.length !==
      response.payments.length
  ) {
    invalid();
  }

  const checkoutId = normalizeId(
    response.id
  );

  const buyerId = normalizeId(
    response.buyer_id
  );

  const orders = new Map();

  const sellers = new Set();

  const publications = new Set();

  const paymentIds = new Set();

  const paidOrders = new Set();

  const references = new Set();

  let total = 0;

  for (const order of response.orders) {
    if (!order) {
      invalid();
    }

    const orderId = normalizeId(order.id);

    const sellerId = normalizeId(
      order.seller_id
    );

    if (
      orders.has(orderId) ||
      sellers.has(sellerId) ||
      sellerId === buyerId ||
      normalizeId(order.checkout_id) !== checkoutId ||
      normalizeId(order.buyer_id) !== buyerId ||
      order.currency !== 'USD' ||
      !ORDER_STATUSES.has(order.status) ||
      !PAYMENT_STATUSES.has(order.payment_status) ||
      !isDate(order.created_at) ||
      !Array.isArray(order.items) ||
      order.items.length < 1 ||
      order.items.length > MAX_ITEMS ||
      !isMoney(
        order.subtotal_cents,
        MAX_TOTAL_CENTS
      ) ||
      !isMoney(
        order.shipping_cents,
        MAX_TOTAL_CENTS,
        0
      ) ||
      !isMoney(
        order.total_cents,
        MAX_TOTAL_CENTS
      )
    ) {
      invalid();
    }

    let subtotal = 0;

    for (const item of order.items) {
      if (!item) {
        invalid();
      }

      const publicationId = normalizeId(
        item.publication_id
      );

      normalizeId(item.clothing_id);

      if (
        publications.has(publicationId) ||
        normalizeId(item.seller_id) !== sellerId ||
        typeof item.title !== 'string' ||
        !item.title.trim() ||
        !isMoney(
          item.price_cents,
          MAX_PRICE_CENTS
        )
      ) {
        invalid();
      }

      publications.add(publicationId);

      subtotal += item.price_cents;
    }

    if (
      subtotal !== order.subtotal_cents ||
      order.total_cents !==
        subtotal + order.shipping_cents
    ) {
      invalid();
    }

    sellers.add(sellerId);

    orders.set(orderId, order);

    total += order.total_cents;
  }

  if (
    publications.size > MAX_ITEMS ||
    total !== response.total_cents
  ) {
    invalid();
  }

  for (const payment of response.payments) {
    if (!payment) {
      invalid();
    }

    const paymentId = normalizeId(
      payment.id
    );

    const orderId = normalizeId(
      payment.order_id
    );

    const order = orders.get(orderId);

    validateMethod(payment.method);

    if (
      !order ||
      paymentIds.has(paymentId) ||
      paidOrders.has(orderId) ||
      payment.simulated !== true ||
      payment.currency !== 'USD' ||
      !PAYMENT_STATUSES.has(payment.status) ||
      payment.status !== order.payment_status ||
      !isMoney(
        payment.amount_cents,
        MAX_TOTAL_CENTS
      ) ||
      payment.amount_cents !== order.total_cents ||
      typeof payment.reference !== 'string' ||
      !payment.reference.startsWith('SIM-STYLENPL-') ||
      references.has(payment.reference) ||
      !isDate(payment.created_at)
    ) {
      invalid();
    }

    paymentIds.add(paymentId);

    paidOrders.add(orderId);

    references.add(payment.reference);
  }

  if (paidOrders.size !== orders.size) {
    invalid();
  }

  return response;
}

function validatePayload(payload) {
  if (
    !payload ||
    !Array.isArray(payload.items) ||
    payload.items.length < 1 ||
    payload.items.length > MAX_ITEMS
  ) {
    throw new Error(
      'Solicitud de compra inv\u00e1lida.'
    );
  }

  const cart = {
    currency: 'USD',
    subtotal_cents: payload.expected_total_cents,
    items: payload.items.map((item) => ({
      publication_id: item.publication_id,
      price_cents: item.expected_price_cents,
      available: true,
    })),
  };

  return buildCheckoutPayload(
    cart,
    payload.payment_method,
    payload.idempotency_key
  );
}

function validatePurchaseMatch(response, payload) {
  const expected = new Map(
    payload.items.map((item) => [
      item.publication_id,
      item.expected_price_cents,
    ])
  );

  const purchased = response.orders.flatMap(
    (order) => order.items
  );

  if (
    response.total_cents !==
      payload.expected_total_cents ||
    purchased.length !== expected.size ||
    purchased.some(
      (item) =>
        expected.get(
          normalizeId(item.publication_id)
        ) !== item.price_cents
    ) ||
    response.payments.some(
      (payment) =>
        payment.method !== payload.payment_method
    )
  ) {
    throw new Error(
      'La compra recibida no coincide con la solicitud.'
    );
  }

  return response;
}

export const checkoutService = {
  async checkout(token, payload) {
    validateToken(token);

    const validated = validatePayload(payload);

    const response = await apiRequest(
      '/checkout/',
      {
        method: 'POST',
        token,
        body: JSON.stringify(validated),
      }
    );

    return validatePurchaseMatch(
      validateCheckoutResponse(response),
      validated
    );
  },

  async getCheckout(
    token,
    checkoutId,
    signal
  ) {
    validateToken(token);

    const id = normalizeId(checkoutId);

    const response = await apiRequest(
      `/checkout/${id}`,
      {
        method: 'GET',
        token,
        signal,
      }
    );

    const validated = validateCheckoutResponse(
      response
    );

    if (normalizeId(validated.id) !== id) {
      throw new Error(
        'La compra recibida no coincide con la consulta.'
      );
    }

    return validated;
  },
};

export default checkoutService;
