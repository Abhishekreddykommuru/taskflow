// The ONLY place that talks to the backend. Every page uses window.api.
// - sends/receives JSON
// - the auth cookie is sent automatically (same origin, HttpOnly)
// - turns error responses into ApiError so callers can show messages
// - on 401 (not logged in / session expired) sends the user to the login page
(function () {
  'use strict';

  class ApiError extends Error {
    constructor(message, status, details, code) {
      super(message);
      this.status = status;
      this.details = details || {};
      this.code = code;
    }
  }

  function goToLogin(code) {
    const next = encodeURIComponent(location.pathname + location.search);
    const expired = code === 'TOKEN_EXPIRED' ? 'expired=1&' : '';
    location.replace(`/login?${expired}next=${next}`);
  }

  async function request(method, path, { body, query, redirectOn401 = true } = {}) {
    let url = `/api${path}`;
    if (query) {
      const params = new URLSearchParams();
      Object.entries(query).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') params.set(key, value);
      });
      const qs = params.toString();
      if (qs) url += `?${qs}`;
    }

    let response;
    try {
      response = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (networkError) {
      // fetch only rejects on network failure (server down, offline, CORS)
      throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
    }

    if (response.status === 204) return null;

    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null; // empty or non-JSON body
    }

    if (!response.ok) {
      const err = data && data.error ? data.error : {};
      if (response.status === 401 && redirectOn401) {
        goToLogin(err.code);
        return new Promise(() => {}); // page is navigating away; never resolve
      }
      throw new ApiError(err.message || `Request failed (${response.status})`, response.status, err.details, err.code);
    }
    return data;
  }

  window.ApiError = ApiError;
  window.api = {
    get: (path, options) => request('GET', path, options),
    post: (path, body, options) => request('POST', path, { ...options, body }),
    put: (path, body, options) => request('PUT', path, { ...options, body }),
    patch: (path, body, options) => request('PATCH', path, { ...options, body }),
    delete: (path, body, options) => request('DELETE', path, { ...options, body }),
  };
})();
