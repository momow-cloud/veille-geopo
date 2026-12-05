import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => {
  const migrations = await readD1Migrations('./migrations');
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.jsonc' },
        // La liaison `AI` est toujours distante : sans ça, les tests ouvrent une session
        // Cloudflare, ce qui échoue en CI (pas de CLOUDFLARE_API_TOKEN). Les tests n'appellent pas l'IA.
        remoteBindings: false,
        miniflare: {
          // Secrets factices, uniquement pour les tests.
          bindings: {
            TEST_MIGRATIONS: migrations,
            APP_PASSPHRASE: 'phrase de passe de test',
            SESSION_SECRET: 'secret-de-session-de-test-0123456789',
            INGEST_TOKEN: 'jeton-ingestion-de-test',
            MCP_TOKEN: 'jeton-mcp-de-test-0123',
            GEMINI_API_KEY: 'cle-gemini-factice',
            GMAIL_ADRESSE: 'veille@exemple.fr',
            GMAIL_MOT_DE_PASSE: 'abcd efgh ijkl mnop',
          },
        },
      }),
    ],
    test: { setupFiles: ['./test/preparation.ts'] },
  };
});
