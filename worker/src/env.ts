export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  APP_ORIGIN: string;
  AUTH_SECRET: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
}

export const COLLECTIONS = new Set([
  'materials',
  'purchases',
  'products',
  'boms',
  'production_batches',
  'sales',
  'customers',
  'customer_payments',
  'suppliers',
  'supplier_payments',
  'workers',
  'wages',
  'expenses',
  'stock_ledger',
  'business_profile',
]);

export function primarySession(env: Env): D1DatabaseSession {
  return env.DB.withSession('first-primary');
}
