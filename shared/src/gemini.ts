/**
 * Client minimal de l'API Gemini (REST), utilisable dans Node comme dans un Worker.
 *
 * Les quotas du palier gratuit ne sont pas publiés et changent souvent : on
 * essaie donc une liste de modèles dans l'ordre, et on passe au suivant si
 * l'un est saturé (429), indisponible (5xx) ou retiré (404).
 */

export interface OptionsGemini {
  cle: string;
  /** Modèles à essayer dans l'ordre, ex. ["gemini-3.8-flash", "gemini-3.5-flash-lite"]. */
  modeles: string[];
  systeme: string;
  message: string;
  temperature?: number;
  maxSortie?: number;
  /** Demande une réponse JSON brute (sans bloc de code autour). */
  json?: boolean;
  /** Injection de fetch pour les tests. */
  fetch?: typeof fetch;
}

export interface ReponseGemini {
  texte: string;
  modele: string;
  /** finishReason de Gemini : MAX_TOKENS signale une réponse tronquée. */
  fin?: string;
  /** Tokens comptés par Gemini (usageMetadata), pour suivre la marge sur le quota. */
  jetons?: { entree: number; sortie: number };
}

export class ErreurGemini extends Error {
  readonly tentatives: string[];
  constructor(message: string, tentatives: string[]) {
    super(message);
    this.name = 'ErreurGemini';
    this.tentatives = tentatives;
  }
}

export const MODELES_PAR_DEFAUT = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'];

export function lireModeles(valeur: string | undefined): string[] {
  const liste = (valeur ?? '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  return liste.length ? liste : MODELES_PAR_DEFAUT;
}

interface CorpsReponse {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  error?: { message?: string };
}

export async function appelerGemini(options: OptionsGemini): Promise<ReponseGemini> {
  const faireFetch = options.fetch ?? fetch;
  const tentatives: string[] = [];
  for (const modele of options.modeles) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modele)}:generateContent`;
    let reponse: Response;
    try {
      reponse = await faireFetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': options.cle },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: options.systeme }] },
          contents: [{ role: 'user', parts: [{ text: options.message }] }],
          generationConfig: {
            temperature: options.temperature ?? 0.4,
            maxOutputTokens: options.maxSortie ?? 8192,
            ...(options.json ? { responseMimeType: 'application/json' } : {}),
          },
        }),
      });
    } catch (e) {
      tentatives.push(`${modele} : réseau (${(e as Error).message})`);
      continue;
    }
    const corps = (await reponse.json().catch(() => ({}))) as CorpsReponse;
    if (!reponse.ok) {
      tentatives.push(`${modele} : HTTP ${reponse.status} ${corps.error?.message ?? ''}`.trim());
      // Clé invalide ou requête mal formée : inutile d'essayer d'autres modèles.
      if (reponse.status === 400 || reponse.status === 401 || reponse.status === 403) break;
      continue;
    }
    const texte = (corps.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? '')
      .join('')
      .trim();
    if (!texte) {
      tentatives.push(`${modele} : réponse vide (${corps.candidates?.[0]?.finishReason ?? 'inconnu'})`);
      continue;
    }
    const fin = corps.candidates?.[0]?.finishReason;
    const usage = corps.usageMetadata;
    return {
      texte,
      modele,
      ...(fin ? { fin } : {}),
      ...(usage?.promptTokenCount != null
        ? { jetons: { entree: usage.promptTokenCount, sortie: usage.candidatesTokenCount ?? 0 } }
        : {}),
    };
  }
  throw new ErreurGemini(`Aucun modèle Gemini n'a répondu. ${tentatives.join(' | ')}`, tentatives);
}
