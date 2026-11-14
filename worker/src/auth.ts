import { Auth, type AuthConfig } from '@auth/core';
import Google from '@auth/core/providers/google';
import { getToken, type JWT } from '@auth/core/jwt';
import type { Account, Profile, Session } from '@auth/core/types';
import type { Env } from './env';
import { assertTrustedHost, HttpError } from './http';

const SESSION_MAX_AGE = 7 * 24 * 60 * 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export interface AuthUser {
  id: string;
  sessionVersion: number;
}

interface AuthUserRow {
  id: string;
  session_version: number;
  disabled_at: string | null;
}

function cookieName(request: Request): string {
  return new URL(request.url).protocol === 'https:'
    ? '__Secure-authjs.session-token'
    : 'authjs.session-token';
}

function requireAuthSettings(env: Env): void {
  if (
    !env.AUTH_SECRET || env.AUTH_SECRET.length < 32 ||
    !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET
  ) {
    throw new HttpError(503, 'Authentication is not configured');
  }
}

export async function resolveGoogleIdentity(
  env: Env,
  account: Account | null | undefined,
  profile: Profile | undefined,
): Promise<AuthUser | null> {
  const subject = profile?.sub;
  if (
    account?.provider !== 'google' ||
    typeof account.providerAccountId !== 'string' ||
    typeof subject !== 'string' ||
    account.providerAccountId !== subject ||
    profile?.email_verified !== true
  ) {
    return null;
  }
  const row = await env.DB.prepare(
    `SELECT u.id, u.session_version
     FROM auth_identity_map m
     JOIN auth_users u ON u.id = m.user_id
     WHERE m.provider = 'google' AND m.provider_subject = ?
       AND u.disabled_at IS NULL`,
  ).bind(subject).first<AuthUserRow>();
  if (!row || !UUID.test(row.id)) return null;
  return { id: row.id, sessionVersion: row.session_version };
}

async function validTokenUser(env: Env, token: JWT | null): Promise<AuthUser | null> {
  if (!token?.sub || !UUID.test(token.sub)) return null;
  if (!Number.isSafeInteger(token.sweetboxSessionVersion)) return null;
  const row = await env.DB.prepare(
    'SELECT id, session_version, disabled_at FROM auth_users WHERE id = ?',
  ).bind(token.sub).first<AuthUserRow>();
  if (!row || row.disabled_at !== null || row.session_version !== token.sweetboxSessionVersion) return null;
  return { id: row.id, sessionVersion: row.session_version };
}

export function createAuthConfig(env: Env): AuthConfig {
  requireAuthSettings(env);
  return {
    basePath: '/api/auth',
    secret: env.AUTH_SECRET,
    // The outer route rejects every request whose origin differs from APP_ORIGIN.
    trustHost: true,
    useSecureCookies: new URL(env.APP_ORIGIN).protocol === 'https:',
    providers: [
      Google({
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        authorization: { params: { scope: 'openid email profile' } },
      }),
    ],
    session: { strategy: 'jwt', maxAge: SESSION_MAX_AGE, updateAge: 0 },
    jwt: { maxAge: SESSION_MAX_AGE },
    callbacks: {
      async signIn({ account, profile }) {
        return (await resolveGoogleIdentity(env, account, profile)) !== null;
      },
      async jwt({ token, account, profile }) {
        let identity: AuthUser | null;
        if (account || profile) {
          identity = await resolveGoogleIdentity(env, account, profile);
        } else {
          identity = await validTokenUser(env, token);
        }
        if (!identity) return null;
        token.sub = identity.id;
        token.sweetboxSessionVersion = identity.sessionVersion;
        delete token.name;
        delete token.email;
        delete token.picture;
        return token;
      },
      async session({ session, token }) {
        const identity = await validTokenUser(env, token);
        if (!identity) return { expires: session.expires };
        const safeSession: Session = { expires: session.expires, user: { id: identity.id } };
        return safeSession;
      },
      async redirect({ url }) {
        const appOrigin = new URL(env.APP_ORIGIN).origin;
        try {
          const target = new URL(url, appOrigin);
          return target.origin === appOrigin ? target.toString() : appOrigin;
        } catch {
          return appOrigin;
        }
      },
    },
    logger: {
      error() { /* Do not log OAuth responses, cookies, profiles, or secrets. */ },
      warn() { /* Keep authentication responses free of diagnostic details. */ },
      debug() { /* Debug logging is deliberately disabled. */ },
    },
  };
}

export async function handleAuth(request: Request, env: Env): Promise<Response> {
  assertTrustedHost(request, env.APP_ORIGIN);
  const response = await Auth(request, createAuthConfig(env));
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'no-referrer');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function requireUser(request: Request, env: Env): Promise<AuthUser> {
  requireAuthSettings(env);
  if (request.headers.has('Authorization')) throw new HttpError(401, 'Unauthenticated');
  const name = cookieName(request);
  let token: JWT | null;
  try {
    token = await getToken({
      req: request,
      secret: env.AUTH_SECRET,
      secureCookie: new URL(request.url).protocol === 'https:',
      cookieName: name,
      salt: name,
    });
  } catch {
    throw new HttpError(401, 'Unauthenticated');
  }
  const identity = await validTokenUser(env, token);
  if (!identity) throw new HttpError(401, 'Unauthenticated');
  return identity;
}

