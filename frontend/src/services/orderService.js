import { apiRequest } from './api';

import {
  PAYMENT_METHODS,
  formatCheckoutPrice,
} from './checkoutService';

const OBJECT_ID = /^[a-fA-F0-9]{24}$/;

const MAX_ITEMS = 50;

const MAX_PRICE_CENTS = 1000000;

const MAX_TOTAL_CENTS = 50000000;

export const ORDER_STATUS_LABELS = Object.freeze({
  pendiente: 'Pendiente',
  confirmado: 'Confirmado',
  preparando: 'En preparaci\u00f3n',
  enviado: 'Enviado',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
});

export const PAYMENT_STATUS_LABELS = Object.freeze({
  pendiente: 'Pendiente',
  confirmado: 'Confirmado',
  rechazado: 'Rechazado',
  reembolsado: 'Reembolsado',
});

const ALLOWED_UPDATES = new Set([
  'preparando',
  'enviado',
  'entregado',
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

function isOrderStatus(value) {
  return Object.hasOwn(
    ORDER_STATUS_LABELS,
    value
  );
}

function isPaymentStatus(value) {
  return Object.hasOwn(
    PAYMENT_STATUS_LABELS,
    value
  );
}

function invalidResponse() {
  throw new Error(
    'La informaci\u00f3n comercial recibida no es consistente.'
  );
}

export function formatOrderPrice(cents) {
  return formatCheckoutPrice(cents);
}

export function formatOrderDate(value) {
  if (!isDate(value)) {
    return 'Fecha no disponible';
  }

  return new Intl.DateTimeFormat('es-EC', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Guayaquil',
  }).format(new Date(value));
}

export function getOrderStatusLabel(value) {
  return isOrderStatus(value)
    ? ORDER_STATUS_LABELS[value]
    : 'Estado desconocido';
}

export function getPaymentStatusLabel(value) {
  return isPaymentStatus(value)
    ? PAYMENT_STATUS_LABELS[value]
    : 'Estado desconocido';
}

export function getPaymentMethodLabel(value) {
  return (
    PAYMENT_METHODS.find(
      (method) => method.value === value
    )?.label || 'M\u00e9todo desconocido'
  );
}

export function validateOrderResponse(order) {
  if (!order || typeof order !== 'object') {
    invalidResponse();
  }

  normalizeId(order.id);
  normalizeId(order.checkout_id);

  const buyerId = normalizeId(
    order.buyer_id
  );

  const sellerId = normalizeId(
    order.seller_id
  );

  if (
    buyerId === sellerId ||
    order.currency !== 'USD' ||
    !isOrderStatus(order.status) ||
    !isPaymentStatus(order.payment_status) ||
    !isDate(order.created_at) ||
    (
      order.updated_at != null &&
      !isDate(order.updated_at)
    ) ||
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
    invalidResponse();
  }

  const seen = new Set();

  let subtotal = 0;

  for (const item of order.items) {
    if (!item) {
      invalidResponse();
    }

    const publicationId = normalizeId(
      item.publication_id
    );

    normalizeId(item.clothing_id);

    if (
      seen.has(publicationId) ||
      normalizeId(item.seller_id) !== sellerId ||
      typeof item.title !== 'string' ||
      !item.title.trim() ||
      !isMoney(
        item.price_cents,
        MAX_PRICE_CENTS
      )
    ) {
      invalidResponse();
    }

    seen.add(publicationId);

    subtotal += item.price_cents;
  }

  if (
    subtotal !== order.subtotal_cents ||
    order.total_cents !==
      subtotal + order.shipping_cents
  ) {
    invalidResponse();
  }

  return order;
}

export function validatePaymentResponse(payment) {
  if (!payment || typeof payment !== 'object') {
    invalidResponse();
  }

  normalizeId(payment.id);
  normalizeId(payment.order_id);

  if (
    payment.simulated !== true ||
    payment.currency !== 'USD' ||
    !isPaymentStatus(payment.status) ||
    !isMoney(
      payment.amount_cents,
      MAX_TOTAL_CENTS
    ) ||
    !isDate(payment.created_at) ||
    typeof payment.reference !== 'string' ||
    !payment.reference.startsWith('SIM-STYLENPL-') ||
    !PAYMENT_METHODS.some(
      (method) => method.value === payment.method
    )
  ) {
    invalidResponse();
  }

  return payment;
}

function validateHistoryOptions(options = {}) {
  const {
    page = 1,
    pageSize = 20,
    status = '',
  } = options;

  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 10000 ||
    !Number.isSafeInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > 50
  ) {
    throw new Error(
      'Paginaci\u00f3n comercial inv\u00e1lida.'
    );
  }

  if (
    status !== '' &&
    !isOrderStatus(status)
  ) {
    throw new Error(
      'Filtro de estado inv\u00e1lido.'
    );
  }

  return {
    page,
    pageSize,
    status,
  };
}

export function buildOrderHistoryQuery(options) {
  const validated = validateHistoryOptions(
    options
  );

  const params = new URLSearchParams();

  params.set(
    'page',
    String(validated.page)
  );

  params.set(
    'page_size',
    String(validated.pageSize)
  );

  if (validated.status) {
    params.set(
      'status',
      validated.status
    );
  }

  return params.toString();
}

export function validateOrderHistory(
  response,
  options = {}
) {
  const expected = validateHistoryOptions(
    options
  );

  if (
    !response ||
    !Array.isArray(response.items) ||
    !Number.isSafeInteger(response.total) ||
    response.total < 0 ||
    response.page !== expected.page ||
    response.page_size !== expected.pageSize ||
    response.items.length > expected.pageSize ||
    !Number.isSafeInteger(response.total_pages) ||
    response.total_pages < 0 ||
    response.total_pages !== Math.ceil(
      response.total / response.page_size
    ) ||
    response.has_next !== (
      response.page < response.total_pages
    ) ||
    response.has_previous !== (
      response.page > 1
    )
  ) {
    invalidResponse();
  }

  const seen = new Set();

  for (const item of response.items) {
    const order = validateOrderResponse(
      item
    );

    const id = normalizeId(order.id);

    if (
      seen.has(id) ||
      (
        expected.status &&
        order.status !== expected.status
      )
    ) {
      invalidResponse();
    }

    seen.add(id);
  }

  return response;
}

export function getAvailableOrderActions(
  order,
  userId
) {
  const validated = validateOrderResponse(
    order
  );

  const id = normalizeId(userId);

  if (
    validated.payment_status !== 'confirmado'
  ) {
    return [];
  }

  if (
    normalizeId(validated.seller_id) === id
  ) {
    if (validated.status === 'confirmado') {
      return [
        {
          status: 'preparando',
          label: 'Iniciar preparaci\u00f3n',
        },
      ];
    }

    if (validated.status === 'preparando') {
      return [
        {
          status: 'enviado',
          label: 'Registrar env\u00edo',
        },
      ];
    }
  }

  if (
    normalizeId(validated.buyer_id) === id &&
    validated.status === 'enviado'
  ) {
    return [
      {
        status: 'entregado',
        label: 'Confirmar recepci\u00f3n',
      },
    ];
  }

  return [];
}

async function requestHistory(
  token,
  endpoint,
  options,
  signal
) {
  validateToken(token);

  const query = buildOrderHistoryQuery(
    options
  );

  const response = await apiRequest(
    `${endpoint}?${query}`,
    {
      method: 'GET',
      token,
      signal,
    }
  );

  return validateOrderHistory(
    response,
    options
  );
}

export const orderService = {
  async listPurchases(
    token,
    options = {},
    signal
  ) {
    return requestHistory(
      token,
      '/orders/purchases',
      options,
      signal
    );
  },

  async listSales(
    token,
    options = {},
    signal
  ) {
    return requestHistory(
      token,
      '/orders/sales',
      options,
      signal
    );
  },

  async getOrder(
    token,
    orderId,
    signal
  ) {
    validateToken(token);

    const id = normalizeId(orderId);

    const response = await apiRequest(
      `/orders/${id}`,
      {
        method: 'GET',
        token,
        signal,
      }
    );

    const validated = validateOrderResponse(
      response
    );

    if (normalizeId(validated.id) !== id) {
      invalidResponse();
    }

    return validated;
  },

  async getReceipt(
    token,
    orderId,
    signal
  ) {
    validateToken(token);

    const id = normalizeId(orderId);

    const response = await apiRequest(
      `/orders/${id}/receipt`,
      {
        method: 'GET',
        token,
        signal,
      }
    );

    const validated = validatePaymentResponse(
      response
    );

    if (
      normalizeId(validated.order_id) !== id
    ) {
      invalidResponse();
    }

    return validated;
  },

  async updateStatus(
    token,
    orderId,
    newStatus
  ) {
    validateToken(token);

    const id = normalizeId(orderId);

    if (!ALLOWED_UPDATES.has(newStatus)) {
      throw new Error(
        'Cambio de estado no permitido.'
      );
    }

    const response = await apiRequest(
      `/orders/${id}/status`,
      {
        method: 'PATCH',
        token,
        body: JSON.stringify({
          status: newStatus,
        }),
      }
    );

    const validated = validateOrderResponse(
      response
    );

    if (
      normalizeId(validated.id) !== id ||
      validated.status !== newStatus
    ) {
      invalidResponse();
    }

    return validated;
  },
};

export default orderService;
