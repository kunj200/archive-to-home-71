/// <reference path="../node_modules/@cloudflare/vitest-plugin/types/cloudflare-test.d.ts" />

import type { Env as WorkerEnv } from './env';

declare global {
  namespace Cloudflare {
    interface Env extends WorkerEnv {}
  }
}

