import { apiRequest } from './api'

export const exchangeService = {

  getById: async (exchangeId, signal) => {
    if (
      typeof exchangeId !== 'string' ||
      !/^[a-f0-9]{24}$/i.test(exchangeId)
    ) {
      throw new TypeError('Identificador inv\u00e1lido.');
    }

    const id = exchangeId.toLowerCase();

    const publication = await apiRequest(
      `/exchanges/${id}`,
      {
        method: 'GET',
        signal,
      }
    );

    if (
      !publication ||
      typeof publication !== 'object' ||
      Array.isArray(publication) ||
      publication.id !== id ||
      typeof publication.owner_id !== 'string' ||
      !/^[a-f0-9]{24}$/i.test(publication.owner_id) ||
      typeof publication.title !== 'string' ||
      !publication.title.trim() ||
      typeof publication.description !== 'string' ||
      ![
        'disponible',
        'reservado',
        'intercambiado',
        'vendido',
      ].includes(publication.status) ||
      ![
        'venta',
        'intercambio',
        'ambos',
      ].includes(publication.mode) ||
      publication.currency !== 'USD'
    ) {
      throw new Error(
        'Respuesta de publicaci\u00f3n inv\u00e1lida.'
      );
    }

    if (
      ['venta', 'ambos'].includes(publication.mode) &&
      (
        !Number.isSafeInteger(publication.price_cents) ||
        publication.price_cents < 1 ||
        publication.price_cents > 1000000
      )
    ) {
      throw new Error(
        'Precio de publicaci\u00f3n inv\u00e1lido.'
      );
    }

    return publication;
  },


  complete: completeExchange,
  list: () => apiRequest('/exchanges/'),

  mine: (token) => apiRequest('/exchanges/mine', { token }),

  create: (token, data) => apiRequest('/exchanges/', {
    method: 'POST',
    token,
    body: JSON.stringify(data),
  }),

  remove: (token, exchangeId) => apiRequest(`/exchanges/${exchangeId}`, {
    method: 'DELETE',
    token,
  }),

  updateStatus: (exchangeId, status, token) =>
    apiRequest(`/exchanges/${exchangeId}/status`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ status }),
    }),
}

export const exchangeEditService = {
  update: (token, exchangeId, data) =>
    apiRequest(`/exchanges/${exchangeId}`, {
      method: 'PATCH',
      token,
      body: JSON.stringify(data),
    }),
}

export async function completeExchange(token, exchangeId) {
  return apiRequest(`/exchanges/${exchangeId}/status`, {
    method: 'PATCH',
    token,
    body: JSON.stringify({ status: 'intercambiado' }),
  })
}
