import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => {
  const migrations = await readD1Migrations('./migrations');
  return {
    define: {
      __D1_MIGRATIONS__: JSON.stringify(migrations),
    },
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.test.jsonc' },
      }),
    ],
    test: {
      include: ['test/**/*.test.ts'],
      testTimeout: 20_000,
    },
  };
});
