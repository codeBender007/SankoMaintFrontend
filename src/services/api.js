// Base API helper using the browser's built-in fetch API
import { AUTH_TOKEN_KEY, getToken } from '../utils/storage';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000'
).replace(/\/+$/, '');

export { AUTH_TOKEN_KEY };

// Core fetch wrapper used by GET, POST, PUT, PATCH, and DELETE helpers
const request = async (
  endpoint,
  { method = 'GET', body, headers = {}, token, signal } = {}
) => {
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${API_BASE_URL}${cleanEndpoint}`;

  const requestHeaders = { ...headers };

  // Attach JSON Content-Type header when sending a JSON request body
  const hasJsonBody = body !== undefined && !(body instanceof FormData);
  if (hasJsonBody && !requestHeaders['Content-Type']) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  // Attach Bearer token from explicit option, localStorage, or sessionStorage
  const activeToken = token || getToken();
  if (activeToken && !requestHeaders.Authorization) {
    requestHeaders.Authorization = `Bearer ${activeToken}`;
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: hasJsonBody ? JSON.stringify(body) : body,
      ...(signal ? { signal } : {}),
    });
  } catch (err) {
    if (err?.name === 'AbortError' || signal?.aborted) {
      const abortError = new Error('Request was cancelled.');
      abortError.name = 'AbortError';
      abortError.isAborted = true;
      throw abortError;
    }
    const networkError = new Error(
      'Unable to connect to the server. Please make sure the backend is running.'
    );
    networkError.statusCode = 0;
    throw networkError;
  }

  // Parse JSON response when available
  const contentType = response.headers.get('content-type') || '';
  let data = null;

  if (contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  // Throw structured error with backend message when status is not 2xx
  if (!response.ok) {
    const apiError = new Error(
      data?.message || `Request failed with status ${response.status}.`
    );
    apiError.statusCode = response.status;
    apiError.data = data;
    throw apiError;
  }

  return data;
};

export const apiClient = {
  baseUrl: API_BASE_URL,
  request,
  get: (endpoint, options = {}) =>
    request(endpoint, { ...options, method: 'GET' }),
  post: (endpoint, body, options = {}) =>
    request(endpoint, { ...options, method: 'POST', body }),
  put: (endpoint, body, options = {}) =>
    request(endpoint, { ...options, method: 'PUT', body }),
  patch: (endpoint, body, options = {}) =>
    request(endpoint, { ...options, method: 'PATCH', body }),
  delete: (endpoint, options = {}) =>
    request(endpoint, { ...options, method: 'DELETE' }),
};

export default apiClient;
