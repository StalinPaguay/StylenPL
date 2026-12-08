import { apiRequest } from './api';

const PUBLICATION_ID_PATTERN = /^[a-fA-F0-9]{24}$/;

function requireToken(token) {
  if (
    typeof token !== 'string' ||
    !token.trim()
  ) {
    throw new Error(
      'Debes iniciar sesi\u00f3n para utilizar el carrito.'
    );
  }

  return token.trim();
}

function validatePublicationId(publicationId) {
  if (
    typeof publicationId !== 'string' ||
    !PUBLICATION_ID_PATTERN.test(publicationId)
  ) {
    throw new Error(
      'Identificador de publicaci\u00f3n inv\u00e1lido.'
    );
  }

  return publicationId.toLowerCase();
}

export function formatCartPrice(cents) {
  if (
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

export function validateCartResponse(data) {
  if (
    !data ||
    !Array.isArray(data.items) ||
    data.currency !== 'USD' ||
    !Number.isSafeInteger(data.subtotal_cents) ||
    data.subtotal_cents < 0
  ) {
    throw new Error(
      'La respuesta del carrito no es v\u00e1lida.'
    );
  }

  const identifiers = new Set();

  let calculatedSubtotal = 0;

  for (const item of data.items) {
    if (
      !item ||
      typeof item.publication_id !== 'string' ||
      !PUBLICATION_ID_PATTERN.test(
        item.publication_id
      ) ||
      typeof item.title !== 'string' ||
      typeof item.available !== 'boolean'
    ) {
      throw new Error(
        'El carrito contiene una prenda inv\u00e1lida.'
      );
    }

    const identifier =
      item.publication_id.toLowerCase();

    if (identifiers.has(identifier)) {
      throw new Error(
        'El carrito contiene prendas duplicadas.'
      );
    }

    identifiers.add(identifier);

    const price = item.price_cents;

    const validPrice =
      Number.isSafeInteger(price) &&
      price >= 1 &&
      price <= 1000000;

    if (price !== null && !validPrice) {
      throw new Error(
        'El carrito contiene un precio inv\u00e1lido.'
      );
    }

    if (item.available) {
      if (
        !validPrice ||
        typeof item.clothing_id !== 'string' ||
        !PUBLICATION_ID_PATTERN.test(
          item.clothing_id
        ) ||
        typeof item.seller_id !== 'string' ||
        !PUBLICATION_ID_PATTERN.test(
          item.seller_id
        )
      ) {
        throw new Error(
          'Una prenda disponible contiene datos incorrectos.'
        );
      }

      calculatedSubtotal += price;
    }
  }

  if (
    !Number.isSafeInteger(calculatedSubtotal) ||
    calculatedSubtotal !== data.subtotal_cents
  ) {
    throw new Error(
      'El subtotal del carrito no coincide.'
    );
  }

  return data;
}

export const cartService = {
  async getCart(token, signal) {
    const data = await apiRequest(
      '/cart/',
      {
        method: 'GET',
        token: requireToken(token),
        signal,
      }
    );

    return validateCartResponse(data);
  },

  async addItem(token, publicationId) {
    const identifier =
      validatePublicationId(publicationId);

    const data = await apiRequest(
      '/cart/items',
      {
        method: 'POST',
        token: requireToken(token),
        body: JSON.stringify({
          publication_id: identifier,
        }),
      }
    );

    return validateCartResponse(data);
  },

  async removeItem(token, publicationId) {
    const identifier =
      validatePublicationId(publicationId);

    const data = await apiRequest(
      `/cart/items/${identifier}`,
      {
        method: 'DELETE',
        token: requireToken(token),
      }
    );

    return validateCartResponse(data);
  },

  async clearCart(token) {
    const data = await apiRequest(
      '/cart/',
      {
        method: 'DELETE',
        token: requireToken(token),
      }
    );

    return validateCartResponse(data);
  },
};
