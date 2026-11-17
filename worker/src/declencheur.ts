/**
 * Horloge de la collecte et du briefing : les cron de GitHub Actions sautent ou retardent souvent
 * leurs passages (briefing du 17/11/2026 jamais parti, collectes de la nuit sautées). Les cron
 * du Worker, eux, sont tenus : à chaque déclenchement, il demande à GitHub de lancer le workflow
 * (`workflow_dispatch`). Il faut le secret `GITHUB_DISPATCH_TOKEN` (jeton à portée fine, ce seul
 * dépôt, permission « Actions : lecture et écriture ») ; sans lui, rien n'est lancé.
 */
import type { Env } from './env.ts';

/** Expression cron (identique à `triggers.crons` de wrangler.jsonc) → workflow à lancer. */
export const WORKFLOWS_PAR_CRON: Record<string, string> = {
  '17 */2 * * *': 'collecte.yml',
  '20 5 * * *': 'briefing.yml',
};

export type ResultatDeclenchement =
  | { lance: true; workflow: string }
  | { lance: false; raison: string };

export async function declencherWorkflow(
  env: Pick<Env, 'GITHUB_DISPATCH_TOKEN' | 'GITHUB_DEPOT'>,
  cron: string,
  faireFetch: typeof fetch = fetch,
): Promise<ResultatDeclenchement> {
  const workflow = WORKFLOWS_PAR_CRON[cron];
  if (!workflow) return { lance: false, raison: `cron inconnu : ${cron}` };
  if (!env.GITHUB_DISPATCH_TOKEN || !env.GITHUB_DEPOT) return { lance: false, raison: 'GITHUB_DISPATCH_TOKEN ou GITHUB_DEPOT absent' };
  const reponse = await faireFetch(`https://api.github.com/repos/${env.GITHUB_DEPOT}/actions/workflows/${workflow}/dispatches`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.GITHUB_DISPATCH_TOKEN}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'veille-geopo-worker',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ ref: 'main' }),
  });
  if (reponse.status !== 204) {
    const texte = (await reponse.text().catch(() => '')).slice(0, 200);
    return { lance: false, raison: `GitHub HTTP ${reponse.status} ${texte}`.trim() };
  }
  return { lance: true, workflow };
}
