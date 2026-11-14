import { handleAuth, requireUser } from './auth';
import { getChanges, getDocument, listDocuments } from './documents';
import type { Env } from './env';
import { errorResponse, HttpError, json, rawJson, requireMutationOrigin, secureAssetResponse } from './http';
import { applyMutation } from './mutations';

function decoded(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    throw new HttpError(400, 'Invalid URL path');
  }
}

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path === '/api/health') {
    if (request.method !== 'GET') throw new HttpError(405, 'Method not allowed');
    return json({ ok: true });
  }

  if (path === '/api/auth' || path.startsWith('/api/auth/')) {
    return handleAuth(request, env);
  }

  if (path === '/api/documents/apply') {
    if (request.method !== 'POST') throw new HttpError(405, 'Method not allowed');
    requireMutationOrigin(request, env.APP_ORIGIN);
    const user = await requireUser(request, env);
    return applyMutation(request, env, user);
  }

  const documentPath = /^\/api\/documents\/([^/]+)(?:\/([^/]+))?$/.exec(path);
  if (documentPath) {
    if (request.method !== 'GET') throw new HttpError(405, 'Method not allowed');
    const user = await requireUser(request, env);
    const collection = decoded(documentPath[1]!);
    const id = documentPath[2] === undefined ? undefined : decoded(documentPath[2]);
    return id === undefined
      ? listDocuments(env, user, collection)
      : getDocument(env, user, collection, id);
  }

  const changePath = /^\/api\/changes\/([^/]+)$/.exec(path);
  if (changePath) {
    if (request.method !== 'GET') throw new HttpError(405, 'Method not allowed');
    const user = await requireUser(request, env);
    return getChanges(request, env, user, decoded(changePath[1]!));
  }

  if (path.startsWith('/api/')) throw new HttpError(404, 'API route not found');

  // The approved existing frontend build is served here unchanged in the later
  // integration phase. No frontend source or design is rewritten by this Worker.
  const asset = await env.ASSETS.fetch(request);
  if (asset.status === 404) return rawJson('{"error":"Not found"}', 404);
  return secureAssetResponse(asset);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return await route(request, env);
    } catch (error) {
      return errorResponse(error);
    }
  },
} satisfies ExportedHandler<Env>;
