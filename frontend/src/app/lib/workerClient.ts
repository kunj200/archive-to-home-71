export const AUTH_REQUIRED_EVENT = 'karni-sweetbox:auth-required';

export class WorkerApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly retryable = false,
  ) {
    super(message);
    this.name = 'WorkerApiError';
  }
}

/** Same-origin only: Auth.js's secure HttpOnly cookie is never exposed to JavaScript. */
export async function workerFetch(
  path: string,
  init: RequestInit = {},
  notifyAuthRequired = true,
): Promise<Response> {
  if (!path.startsWith('/api/')) throw new Error('Only same-origin Worker API paths are allowed');
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  const response = await fetch(path, {
    ...init,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (response.status === 401 && notifyAuthRequired) {
    window.dispatchEvent(new Event(AUTH_REQUIRED_EVENT));
  }
  return response;
}

export async function responseError(response: Response): Promise<WorkerApiError> {
  let message = `Request failed (${response.status})`;
  try {
    const body = await response.json() as { error?: unknown };
    if (typeof body.error === 'string' && body.error.length > 0) message = body.error;
  } catch {
    // Keep the generic status message when a proxy returns a non-JSON error.
  }
  return new WorkerApiError(
    message,
    response.status,
    response.status === 409 || response.status === 429 || response.status >= 500,
  );
}

export async function apiJson<T>(
  path: string,
  init: RequestInit = {},
  notifyAuthRequired = true,
): Promise<T> {
  const response = await workerFetch(path, init, notifyAuthRequired);
  if (!response.ok) throw await responseError(response);
  return await response.json() as T;
}

export async function csrfToken(): Promise<string> {
  const body = await apiJson<{ csrfToken?: unknown }>('/api/auth/csrf', {}, false);
  if (typeof body.csrfToken !== 'string' || !body.csrfToken) {
    throw new Error('The authentication service did not return a CSRF token');
  }
  return body.csrfToken;
}
