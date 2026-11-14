import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => {
  const migrations = await readD1Migrations('./migrations');
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.jsonc' },
        miniflare: {
          // Secrets factices, uniquement pour les tests.
          bindings: {
            TEST_MIGRATIONS: migrations,
            APP_PASSPHRASE: 'phrase de passe de test',
            SESSION_SECRET: 'secret-de-session-de-test-0123456789',
            INGEST_TOKEN: 'jeton-ingestion-de-test',
            MCP_TOKEN: 'jeton-mcp-de-test-0123',
            GEMINI_API_KEY: 'cle-gemini-factice',
          },
        },
      }),
    ],
    test: { setupFiles: ['./test/preparation.ts'] },
  };
});
