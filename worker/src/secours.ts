/**
 * Secours de Gemini : Cloudflare Workers AI (liaison `AI`), quota séparé de celui de Gemini.
 * Servi aux routes du Worker et, par `/api/ingest/ia`, au collecteur (qui n'a ainsi aucun
 * secret de plus).
 */
import { MODELE_SECOURS, type DemandeSecours, type Secours } from '@veille/shared';
import type { Env } from './env.ts';

const NOM = 'workers-ai/mistral-small-3.1';

export async function demanderSecours(ai: Ai, d: DemandeSecours): Promise<{ texte: string; modele: string }> {
  const r = (await ai.run(MODELE_SECOURS as Parameters<Ai['run']>[0], {
    messages: [
      { role: 'system', content: d.json ? `${d.systeme}\n\nRéponds uniquement par le JSON demandé, sans bloc de code ni texte autour.` : d.systeme },
      { role: 'user', content: d.message },
    ],
    max_tokens: Math.min(d.maxSortie ?? 4096, 8192),
    temperature: d.temperature ?? 0.3,
  } as never)) as { response?: unknown };
  const brut = r?.response;
  const texte = typeof brut === 'string' ? brut : brut != null ? JSON.stringify(brut) : '';
  if (!texte.trim()) throw new Error(`${NOM} : réponse vide`);
  // Certains modèles entourent quand même le JSON d'un bloc de code.
  return { texte: d.json ? texte.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '') : texte, modele: NOM };
}

/** Le secours à passer à `appelerGemini`, ou rien si la liaison manque. */
export function secoursIa(env: Env): Secours | undefined {
  const ai = env.AI;
  return ai ? (d) => demanderSecours(ai, d) : undefined;
}
