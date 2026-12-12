import { apiRequest } from './api';

export const ADMIN_COMMERCE_PAGE_SIZE = 20;

export const ORDER_STATUSES = Object.freeze([
  'pendiente',
  'confirmado',
  'preparando',
  'enviado',
  'entregado',
  'cancelado',
]);

export const PAYMENT_STATUSES = Object.freeze([
  'pendiente',
  'confirmado',
  'rechazado',
  'reembolsado',
]);

export const PAYMENT_METHODS = Object.freeze([
  'tarjeta_simulada',
  'transferencia_simulada',
  'efectivo_simulado',
]);

export const PUBLICATION_STATUSES = Object.freeze([
  'disponible',
  'reservado',
  'intercambiado',
  'vendido',
]);

const ID_PATTERN = /^[a-f0-9]{24}$/;

function requireToken(token) {
  if (typeof token !== 'string' || !token.trim()) {
    throw new Error('Se requiere una sesion administrativa.');
  }
}

function requireObject(value, label) {
  if (
    value === null ||
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    throw new Error(`${label}: respuesta invalida.`);
  }

  return value;
}

function requireInteger(value, min, max, label) {
  if (
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  ) {
    throw new Error(`${label}: valor invalido.`);
  }

  return value;
}

function requireCount(value, label) {
  return requireInteger(
    value,
    0,
    Number.MAX_SAFE_INTEGER,
    label
  );
}

function requireEnum(value, allowed, label) {
  if (!allowed.includes(value)) {
    throw new Error(`${label}: valor no reconocido.`);
  }

  return value;
}

function requireId(value) {
  if (
    typeof value !== 'string' ||
    !ID_PATTERN.test(value)
  ) {
    throw new Error('Identificador comercial invalido.');
  }

  return value;
}

function requireCurrency(value) {
  if (value !== 'USD') {
    throw new Error('Moneda comercial no reconocida.');
  }
}

function buildQuery(options, kind) {
  const {
    page = 1,
    pageSize = ADMIN_COMMERCE_PAGE_SIZE,
    status = '',
    paymentStatus = '',
    method = '',
  } = options;

  const query = new URLSearchParams();

  query.set(
    'page',
    String(requireInteger(page, 1, 10000, 'Pagina'))
  );

  query.set(
    'page_size',
    String(requireInteger(pageSize, 1, 50, 'Limite'))
  );

  if (status !== '') {
    query.set(
      'status',
      requireEnum(
        status,
        kind === 'orders'
          ? ORDER_STATUSES
          : PAYMENT_STATUSES,
        'Estado'
      )
    );
  }

  if (kind === 'orders' && paymentStatus !== '') {
    query.set(
      'payment_status',
      requireEnum(
        paymentStatus,
        PAYMENT_STATUSES,
        'Estado del pago'
      )
    );
  }

  if (kind === 'payments' && method !== '') {
    query.set(
      'method',
      requireEnum(method, PAYMENT_METHODS, 'Metodo')
    );
  }

  return query.toString();
}

export function validateAdminOrder(value) {
  const order = requireObject(value, 'Pedido');

  requireId(order.id);
  requireEnum(order.status, ORDER_STATUSES, 'Estado');
  requireEnum(
    order.payment_status,
    PAYMENT_STATUSES,
    'Estado del pago'
  );

  requireCurrency(order.currency);

  requireCount(
    order.total_cents,
    'Importe del pedido'
  );

  return order;
}

export function validateAdminPayment(value) {
  const payment = requireObject(value, 'Pago');

  requireId(payment.id);
  requireId(payment.order_id);

  if (
    typeof payment.reference !== 'string' ||
    !payment.reference.trim()
  ) {
    throw new Error('Referencia de pago invalida.');
  }
  requireEnum(payment.status, PAYMENT_STATUSES, 'Estado');
  requireEnum(payment.method, PAYMENT_METHODS, 'Metodo');
  requireCurrency(payment.currency);

  requireCount(
    payment.amount_cents,
    'Importe del pago'
  );

  if (payment.simulated !== true) {
    throw new Error('El pago debe ser simulado.');
  }

  return payment;
}

function validatePage(value, validateItem, options) {
  const data = requireObject(value, 'Listado');

  if (!Array.isArray(data.items)) {
    throw new Error('Listado comercial invalido.');
  }

  requireCount(data.total, 'Total');

  requireInteger(data.page, 1, 10000, 'Pagina');
  requireInteger(data.page_size, 1, 50, 'Limite');
  requireCount(data.total_pages, 'Total de paginas');

  const expectedPages = Math.ceil(
    data.total / data.page_size
  );

  if (
    data.page !== (options.page ?? 1) ||
    data.page_size !== (
      options.pageSize ?? ADMIN_COMMERCE_PAGE_SIZE
    ) ||
    data.total_pages !== expectedPages ||
    data.items.length > data.page_size ||
    data.items.length > data.total ||
    data.has_next !== (data.page < expectedPages) ||
    data.has_previous !== (data.page > 1)
  ) {
    throw new Error('Paginacion comercial inconsistente.');
  }

  const items = data.items.map(validateItem);

  if (
    new Set(items.map((item) => item.id)).size
      !== items.length
  ) {
    throw new Error('Registros comerciales duplicados.');
  }

  return {
    ...data,
    items,
  };
}

function validateDistribution(
  value,
  allowed,
  expectedTotal,
  label
) {
  const data = requireObject(value, label);

  if (Object.keys(data).length !== allowed.length) {
    throw new Error(`${label}: distribucion invalida.`);
  }

  let total = 0;

  for (const key of allowed) {
    total += requireCount(data[key], `${label}: ${key}`);
  }

  if (
    !Number.isSafeInteger(total) ||
    total !== expectedTotal
  ) {
    throw new Error(`${label}: total inconsistente.`);
  }

  return data;
}

export function validateCommerceStatistics(value) {
  const data = requireObject(value, 'Estadisticas');

  requireCurrency(data.currency);

  if (data.simulated !== true) {
    throw new Error('Estadisticas de pagos no reconocidas.');
  }

  requireCount(data.total_orders, 'Pedidos');
  requireCount(data.total_payments, 'Pagos');
  requireCount(data.total_publications, 'Publicaciones');

  requireCount(
    data.confirmed_payment_cents,
    'Importe confirmado'
  );

  requireCount(
    data.refunded_payment_cents,
    'Importe reembolsado'
  );

  validateDistribution(
    data.orders,
    ORDER_STATUSES,
    data.total_orders,
    'Pedidos'
  );

  validateDistribution(
    data.payments,
    PAYMENT_STATUSES,
    data.total_payments,
    'Pagos'
  );

  validateDistribution(
    data.payment_methods,
    PAYMENT_METHODS,
    data.total_payments,
    'Metodos de pago'
  );

  validateDistribution(
    data.publications,
    PUBLICATION_STATUSES,
    data.total_publications,
    'Publicaciones'
  );

  return data;
}

export function validateSustainabilityStatistics(value) {
  const data = requireObject(
    value,
    'Estadisticas de sostenibilidad'
  );

  const fields = [
    'completed_exchanges',
    'delivered_orders',
    'delivered_items',
    'distinct_circulated_garments',
  ];

  for (const field of fields) {
    requireCount(data[field], field);
  }

  if (
    data.methodology !==
    'completed_exchanges_and_delivered_order_items'
  ) {
    throw new Error('Metodologia sostenible no reconocida.');
  }

  return data;
}

export async function listAdminOrders(
  token,
  options = {},
  signal
) {
  requireToken(token);

  const query = buildQuery(options, 'orders');

  const response = await apiRequest(
    `/admin/orders?${query}`,
    {
      method: 'GET',
      token,
      signal,
    }
  );

  return validatePage(
    response,
    validateAdminOrder,
    options
  );
}

export async function listAdminPayments(
  token,
  options = {},
  signal
) {
  requireToken(token);

  const query = buildQuery(options, 'payments');

  const response = await apiRequest(
    `/admin/payments?${query}`,
    {
      method: 'GET',
      token,
      signal,
    }
  );

  return validatePage(
    response,
    validateAdminPayment,
    options
  );
}

export async function getCommerceStatistics(
  token,
  signal
) {
  requireToken(token);

  const response = await apiRequest(
    '/admin/commerce/statistics',
    {
      method: 'GET',
      token,
      signal,
    }
  );

  return validateCommerceStatistics(response);
}

export async function getSustainabilityStatistics(
  token,
  signal
) {
  requireToken(token);

  const response = await apiRequest(
    '/admin/sustainability/statistics',
    {
      method: 'GET',
      token,
      signal,
    }
  );

  return validateSustainabilityStatistics(response);
}

export default {
  listAdminOrders,
  listAdminPayments,
  getCommerceStatistics,
  getSustainabilityStatistics,
};
