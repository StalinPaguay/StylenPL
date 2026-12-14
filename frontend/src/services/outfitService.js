import { apiRequest } from './api'

export const outfitService = {
  list: (token) =>
    apiRequest('/outfits/', { token }),

  get: (token, id) =>
    apiRequest(`/outfits/${id}`, { token }),

  create: (token, data) =>
    apiRequest('/outfits/', {
      method: 'POST',
      token,
      body: JSON.stringify(data),
    }),

  update: (token, id, data) =>
    apiRequest(`/outfits/${id}`, {
      method: 'PUT',
      token,
      body: JSON.stringify(data),
    }),

  toggleFavorite: (token, id) =>
    apiRequest(`/outfits/${id}/favorite`, {
      method: 'PATCH',
      token,
    }),

  remove: (token, id) =>
    apiRequest(`/outfits/${id}`, {
      method: 'DELETE',
      token,
    }),
}
