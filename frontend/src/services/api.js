import {
  ApiError,
  createHttpError,
  createNetworkError,
  createProtocolError,
  isAbortError,
} from './apiError'

import { sessionService } from './sessionService'

export async function apiRequest(path, options = {}) {
  const { token, headers: customHeaders, ...fetchOptions } = options

  const headers = {
    ...(fetchOptions.body ? { 'Content-Type': 'application/json' } : {}),
    ...customHeaders,
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  let response

  try {
    response = await fetch(
      `${import.meta.env.VITE_API_URL || '/api'}${path}`,
      { ...fetchOptions, headers }
    )
  } catch (error) {
    if (isAbortError(error)) {
      throw error
    }

    throw createNetworkError(error)
  }

  if (response.status === 401 && token) {
    if (sessionService.clearTokenIfMatches(token)) {
      window.dispatchEvent(new Event('stylenpl:session-expired'))
    }
    throw new ApiError(
      'Tu sesión ha expirado. Inicia sesión nuevamente.',
      {
        status: 401,
        code: 'SESSION_UNAUTHORIZED',
        kind: 'http',
      }
    )
  }

  if (
    response.status === 204 ||
    response.status === 205
  ) {
    return null
  }

  let data

  try {
    data = await response.json()
  } catch (error) {
    if (isAbortError(error)) {
      throw error
    }

    if (!response.ok) {
      throw createHttpError(response.status, null)
    }

    if (error instanceof SyntaxError) {
      throw createProtocolError(error)
    }

    throw createNetworkError(error)
  }

  if (!response.ok) {
    throw createHttpError(response.status, data)
  }

  return data
}
