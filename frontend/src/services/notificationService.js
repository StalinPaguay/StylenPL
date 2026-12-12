import { apiRequest } from './api';

/**
 * Private notification API for authenticated USER sessions.
 */

const BASE_PATH = '/notifications';
const ID_PATTERN = /^[a-f0-9]{24}$/;
const MAX_PAGE_SIZE = 50;
const MAX_PAGE = 10000;

function requireToken(token) {
  if (typeof token !== 'string' || !token.trim()) {
    throw new Error('Se requiere una sesi\u00f3n activa.');
  }

  return token;
}

function requireId(value) {
  if (typeof value !== 'string' || !ID_PATTERN.test(value)) {
    throw new Error('Identificador de notificaci\u00f3n inv\u00e1lido.');
  }

  return value;
}

function requireInteger(value, minimum, maximum) {
  if (
    !Number.isSafeInteger(value) ||
    value < minimum ||
    value > maximum
  ) {
    throw new Error('Par\u00e1metros de paginaci\u00f3n inv\u00e1lidos.');
  }

  return value;
}

function requireObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Respuesta de notificaciones inv\u00e1lida.');
  }

  return value;
}

function requireFields(value, fields) {
  const result = requireObject(value);

  if (fields.some((field) => !Object.hasOwn(result, field))) {
    throw new Error('Respuesta de notificaciones incompleta.');
  }

  return result;
}

const RESPONSE_FIELDS = {
  notification: ["created_at", "id", "is_read", "read_at"],
  page: ["has_next", "has_previous", "items", "page", "page_size", "total", "total_pages", "unread_count", "unread_only"],
  unread: ["unread_count"],
  readAll: ["unread_count", "updated_count"],
};

function validateNotification(value) {
  const result = requireFields(
    value,
    RESPONSE_FIELDS.notification
  );

  requireId(result.id);

  return result;
}

function validatePage(value) {
  const result = requireFields(value, RESPONSE_FIELDS.page);

  if (!Array.isArray(result.items)) {
    throw new Error('Historial de notificaciones inv\u00e1lido.');
  }

  const items = result.items.map(validateNotification);
  const ids = new Set(items.map((item) => item.id));

  if (ids.size !== items.length || items.length > MAX_PAGE_SIZE) {
    throw new Error('Historial de notificaciones inconsistente.');
  }

  requireInteger(result.page, 1, MAX_PAGE);
  requireInteger(result.page_size, 1, MAX_PAGE_SIZE);
  requireInteger(result.total, 0, Number.MAX_SAFE_INTEGER);

  if (items.length > result.page_size || items.length > result.total) {
    throw new Error('Paginaci\u00f3n de notificaciones inconsistente.');
  }

  return {
    ...result,
    items,
  };
}

function validateCounters(value, fields) {
  const result = requireFields(value, fields);

  for (const field of fields) {
    if (
      field.includes('count') ||
      field.includes('total') ||
      field === 'modified' ||
      field === 'updated' ||
      field === 'marked'
    ) {
      requireInteger(
        result[field],
        0,
        Number.MAX_SAFE_INTEGER
      );
    }
  }

  return result;
}

export async function listNotifications(
  token,
  options = {},
  signal
) {
  requireToken(token);

  const page = requireInteger(
    options.page ?? 1,
    1,
    MAX_PAGE
  );

  const pageSize = requireInteger(
    options.pageSize ?? 20,
    1,
    MAX_PAGE_SIZE
  );

  const unreadOnly = options.unreadOnly ?? false;

  if (typeof unreadOnly !== 'boolean') {
    throw new Error('Filtro de lectura inv\u00e1lido.');
  }

  const query = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
    unread_only: String(unreadOnly),
  });

  const response = await apiRequest(
    `${BASE_PATH}/?${query.toString()}`,
    {
      method: 'GET',
      token,
      signal,
    }
  );

  return validatePage(response);
}

export async function getUnreadCount(token, signal) {
  requireToken(token);

  const response = await apiRequest(
    `${BASE_PATH}/unread-count`,
    {
      method: 'GET',
      token,
      signal,
    }
  );

  return validateCounters(
    response,
    RESPONSE_FIELDS.unread
  );
}

export async function getNotification(
  token,
  notificationId,
  signal
) {
  requireToken(token);
  requireId(notificationId);

  const response = await apiRequest(
    `${BASE_PATH}/${notificationId}`,
    {
      method: 'GET',
      token,
      signal,
    }
  );

  const result = validateNotification(response);

  if (result.id !== notificationId) {
    throw new Error('Identidad de notificaci\u00f3n inconsistente.');
  }

  return result;
}

export async function markAsRead(
  token,
  notificationId,
  signal
) {
  requireToken(token);
  requireId(notificationId);

  const response = await apiRequest(
    `${BASE_PATH}/${notificationId}/read`,
    {
      method: 'PATCH',
      token,
      signal,
    }
  );

  const result = validateNotification(response);

  if (result.id !== notificationId) {
    throw new Error('Identidad de notificaci\u00f3n inconsistente.');
  }

  return result;
}

export async function markAllAsRead(token, signal) {
  requireToken(token);

  const response = await apiRequest(
    `${BASE_PATH}/read-all`,
    {
      method: 'PATCH',
      token,
      signal,
    }
  );

  return validateCounters(
    response,
    RESPONSE_FIELDS.readAll
  );
}

const notificationService = Object.freeze({
  listNotifications,
  getUnreadCount,
  getNotification,
  markAsRead,
  markAllAsRead,
});

export default notificationService;
