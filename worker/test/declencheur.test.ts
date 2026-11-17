import { describe, expect, it } from 'vitest';
import { declencherWorkflow, WORKFLOWS_PAR_CRON } from '../src/declencheur.ts';
import config from '../wrangler.jsonc?raw';

const env = { GITHUB_DISPATCH_TOKEN: 'jeton-factice', GITHUB_DEPOT: 'proprio/depot' };

describe('cron du Worker', () => {
  it('lance le bon workflow sur la branche main', async () => {
    const appels: { url: string; init: RequestInit }[] = [];
    const faux: typeof fetch = async (url, init) => {
      appels.push({ url: String(url), init: init as RequestInit });
      return new Response(null, { status: 204 });
    };
    expect(await declencherWorkflow(env, '20 5 * * *', faux)).toEqual({ lance: true, workflow: 'briefing.yml' });
    expect(await declencherWorkflow(env, '17 */2 * * *', faux)).toEqual({ lance: true, workflow: 'collecte.yml' });
    expect(appels[0]?.url).toBe('https://api.github.com/repos/proprio/depot/actions/workflows/briefing.yml/dispatches');
    expect(JSON.parse(String(appels[0]?.init.body))).toEqual({ ref: 'main' });
    expect((appels[0]?.init.headers as Record<string, string>).authorization).toBe('Bearer jeton-factice');
  });

  it('ne lance rien sans jeton, ni pour un cron inconnu, et rapporte un refus de GitHub', async () => {
    const jamais: typeof fetch = async () => {
      throw new Error('ne devrait pas être appelé');
    };
    expect((await declencherWorkflow({ GITHUB_DEPOT: 'proprio/depot' }, '20 5 * * *', jamais)).lance).toBe(false);
    expect((await declencherWorkflow(env, '0 0 * * *', jamais)).lance).toBe(false);
    const refus: typeof fetch = async () => new Response('{"message":"Bad credentials"}', { status: 401 });
    expect(await declencherWorkflow(env, '20 5 * * *', refus)).toMatchObject({ lance: false, raison: expect.stringContaining('HTTP 401') });
  });

  it('chaque cron de wrangler.jsonc a son workflow', () => {
    const crons = JSON.parse(config.replace(/^\s*\/\/.*$/gm, '')).triggers.crons as string[];
    expect(crons.sort()).toEqual(Object.keys(WORKFLOWS_PAR_CRON).sort());
  });
});
