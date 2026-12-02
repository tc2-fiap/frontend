// Every backend is reached through this one relative base — the ingress
// puts users/catalog/orders/payments/notifications behind the same host,
// so this app never needs a service-specific port or hostname. See
// instructions.md §7.
//
// Authentication: an HttpOnly, SameSite=Strict cookie set by users-api at login. There is no token in localStorage or
// anywhere else a script can read, so an XSS cannot steal the session.

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  // The session is an HttpOnly cookie the browser attaches by itself: this code never sees the token. A write
  // authenticated by that cookie must also carry this header, which a cross-site page cannot add (CSRF, notes.md 111).
  headers.set('X-Requested-With', 'fiap-web');

  const response = await fetch(path, { ...options, headers, credentials: 'same-origin' });

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  const data = text ? JSON.parse(text) : undefined;

  if (!response.ok) {
    const message = data?.detail ?? data?.title ?? `Request failed with status ${response.status}`;
    throw new ApiError(response.status, message);
  }

  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: 'GET' }),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PUT', body: body ? JSON.stringify(body) : undefined }),
  delete: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'DELETE', body: body ? JSON.stringify(body) : undefined }),
};
