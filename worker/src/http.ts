export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly retryable = false,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

function baseHeaders(contentType?: string): Headers {
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  if (contentType) headers.set('Content-Type', contentType);
  return headers;
}

export function json(value: unknown, status = 200, extraHeaders?: HeadersInit): Response {
  const headers = baseHeaders('application/json; charset=utf-8');
  new Headers(extraHeaders).forEach((value, key) => headers.set(key, value));
  return new Response(JSON.stringify(value), { status, headers });
}

export function rawJson(text: string, status = 200): Response {
  return new Response(text, {
    status,
    headers: baseHeaders('application/json; charset=utf-8'),
  });
}

export function secureAssetResponse(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'no-referrer');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export function requireMutationOrigin(request: Request, appOrigin: string): void {
  const expected = new URL(appOrigin).origin;
  const actual = request.headers.get('Origin');
  const fetchSite = request.headers.get('Sec-Fetch-Site');
  if (actual !== expected || fetchSite !== 'same-origin') {
    throw new HttpError(403, 'Forbidden request origin');
  }
}

export function assertTrustedHost(request: Request, appOrigin: string): void {
  const requestOrigin = new URL(request.url).origin;
  if (requestOrigin !== new URL(appOrigin).origin) {
    throw new HttpError(403, 'Untrusted host');
  }
}

export function errorResponse(error: unknown): Response {
  if (error instanceof HttpError) {
    const headers = error.retryable ? { 'Retry-After': '1' } : undefined;
    return json({ error: error.message }, error.status, headers);
  }
  console.error('Unhandled Worker request failure', error instanceof Error ? error.name : 'Error');
  return json({ error: 'Internal server error' }, 500);
}
