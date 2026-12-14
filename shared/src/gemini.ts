/**
 * Client minimal de l'API Gemini (REST), utilisable dans Node comme dans un Worker.
 *
 * Les quotas du palier gratuit ne sont pas publiés et changent souvent : on
 * essaie donc une liste de modèles dans l'ordre, et on passe au suivant si
 * l'un est saturé (429), indisponible (5xx) ou retiré (404). Si tous échouent, un
 * fournisseur de secours (Cloudflare Workers AI, quota séparé) peut prendre le relais ;
 * le collecteur peut ensuite demander un second tour après une pause (pics de 503 passagers).
 */

/** Ce qu'on transmet au fournisseur de secours (pas de fichier joint : texte seulement). */
export interface DemandeSecours {
  systeme: string;
  message: string;
  temperature?: number | undefined;
  maxSortie?: number | undefined;
  json?: boolean | undefined;
}

/** Fournisseur de secours : rend le texte et le nom du modèle, ou lève une erreur. */
export type Secours = (d: DemandeSecours) => Promise<{ texte: string; modele: string }>;

/** Modèle de secours sur Cloudflare Workers AI (offre gratuite : 10 000 neurones par jour). */
export const MODELE_SECOURS = '@cf/mistralai/mistral-small-3.1-24b-instruct';

export interface OptionsGemini {
  cle: string;
  /** Modèles à essayer dans l'ordre, ex. ["gemini-3.8-flash", "gemini-3.5-flash-lite"]. */
  modeles: string[];
  systeme: string;
  message: string;
  /** Fichiers joints au message (PDF…), en base64, placés avant le texte. */
  fichiers?: { mimeType: string; donnees: string }[];
  temperature?: number;
  maxSortie?: number;
  /** Demande une réponse JSON brute (sans bloc de code autour). */
  json?: boolean;
  /**
   * Second tour sur toute la liste après cette pause (ms) si tous les modèles ont échoué
   * pour une cause passagère (429, 5xx, réseau, réponse vide). Pour le collecteur
   * (Actions) seulement : dans le Worker, l'utilisateur attend la réponse.
   */
  secondTourApresMs?: number;
  /**
   * Essayé quand tous les modèles Gemini ont échoué au premier tour, avant le second tour.
   * Ignoré s'il y a des fichiers joints.
   */
  secours?: Secours | undefined;
  /**
   * Délai maximal d'un appel à un modèle (ms), réponse lue comprise. Au-delà, le modèle est écarté
   * comme sur une erreur passagère. Le 21/11, un « fetch failed » a traîné 5 min 32 s.
   */
  delaiMs?: number;
  /**
   * Temps total accordé à Gemini (ms), tous modèles et second tour compris. Une fois épuisé, plus aucun
   * modèle n'est essayé : on passe au secours, puis à l'erreur. Borne un cumul d'appels lents (le 14/12,
   * « sujets » a attendu plus de 9 min et le job a été coupé).
   */
  budgetMs?: number;
  /** Injection de fetch pour les tests. */
  fetch?: typeof fetch;
  /** Injection de l'attente pour les tests. */
  attendre?: (ms: number) => Promise<void>;
}

export interface ReponseGemini {
  texte: string;
  modele: string;
  /** finishReason de Gemini : MAX_TOKENS signale une réponse tronquée. */
  fin?: string;
  /** Tokens comptés par Gemini (usageMetadata), pour suivre la marge sur le quota. */
  jetons?: { entree: number; sortie: number };
  /**
   * Les modèles abandonnés avant celui qui a répondu, avec la cause (« gemini-3.8-flash : HTTP 429 … »).
   * Absent quand le premier modèle a répondu. Sert à comprendre un repli silencieux sur un modèle léger.
   */
  echecs?: string[];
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
  const tentatives: string[] = [];
  const avecEchecs = (r: ReponseGemini): ReponseGemini => (tentatives.length ? { ...r, echecs: [...tentatives] } : r);
  const echeance = options.budgetMs != null ? Date.now() + options.budgetMs : Infinity;
  const premier = await unTour(options, tentatives, '', echeance);
  if (premier.reponse) return avecEchecs(premier.reponse);
  if (options.secours && !options.fichiers?.length) {
    try {
      const { systeme, message, temperature, maxSortie, json } = options;
      const r = await options.secours({ systeme, message, ...(temperature != null ? { temperature } : {}), ...(maxSortie != null ? { maxSortie } : {}), ...(json != null ? { json } : {}) });
      const texte = r.texte.trim();
      if (texte) return avecEchecs({ texte, modele: r.modele });
      tentatives.push(`secours ${r.modele} : réponse vide`);
    } catch (e) {
      tentatives.push(`secours : ${(e as Error).message}`.slice(0, 300));
    }
  }
  if (!premier.definitif && options.secondTourApresMs != null && Date.now() + options.secondTourApresMs < echeance) {
    const attendre = options.attendre ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    await attendre(options.secondTourApresMs);
    const second = await unTour(options, tentatives, '2e tour, ', echeance);
    if (second.reponse) return avecEchecs(second.reponse);
  }
  throw new ErreurGemini(`Aucun modèle Gemini n'a répondu. ${tentatives.join(' | ')}`, tentatives);
}

/** Un passage sur la liste des modèles. `definitif` : clé invalide ou requête mal formée, inutile de réessayer. */
async function unTour(
  options: OptionsGemini,
  tentatives: string[],
  prefixe: string,
  echeance: number,
): Promise<{ reponse?: ReponseGemini; definitif: boolean }> {
  const faireFetch = options.fetch ?? fetch;
  for (const modele of options.modeles) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modele)}:generateContent`;
    const reste = echeance - Date.now();
    // Moins d'un dixième du budget : le modèle n'aurait pas le temps de répondre.
    if (reste < (options.budgetMs ?? 0) / 10) {
      tentatives.push(`${prefixe}${modele} : pas essayé (temps épuisé)`);
      break;
    }
    const delai = Math.ceil(Math.min(options.delaiMs ?? Infinity, reste));
    const signal = Number.isFinite(delai) ? AbortSignal.timeout(delai) : undefined;
    const depasse = () => `${prefixe}${modele} : délai dépassé (${Math.round(delai / 1000)} s)`;
    let reponse: Response;
    try {
      reponse = await faireFetch(url, {
        ...(signal ? { signal } : {}),
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': options.cle },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: options.systeme }] },
          contents: [
            {
              role: 'user',
              parts: [
                ...(options.fichiers ?? []).map((f) => ({ inlineData: { mimeType: f.mimeType, data: f.donnees } })),
                { text: options.message },
              ],
            },
          ],
          generationConfig: {
            temperature: options.temperature ?? 0.4,
            maxOutputTokens: options.maxSortie ?? 8192,
            ...(options.json ? { responseMimeType: 'application/json' } : {}),
          },
        }),
      });
    } catch (e) {
      tentatives.push(signal?.aborted ? depasse() : `${prefixe}${modele} : réseau (${(e as Error).message})`);
      continue;
    }
    const corps = (await reponse.json().catch(() => ({}))) as CorpsReponse;
    if (signal?.aborted) {
      tentatives.push(depasse());
      continue;
    }
    if (!reponse.ok) {
      tentatives.push(`${prefixe}${modele} : HTTP ${reponse.status} ${corps.error?.message ?? ''}`.trim());
      // Clé invalide ou requête mal formée : inutile d'essayer d'autres modèles.
      if (reponse.status === 400 || reponse.status === 401 || reponse.status === 403) return { definitif: true };
      continue;
    }
    const texte = (corps.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? '')
      .join('')
      .trim();
    if (!texte) {
      tentatives.push(`${prefixe}${modele} : réponse vide (${corps.candidates?.[0]?.finishReason ?? 'inconnu'})`);
      continue;
    }
    const fin = corps.candidates?.[0]?.finishReason;
    const usage = corps.usageMetadata;
    return {
      definitif: false,
      reponse: {
        texte,
        modele,
        ...(fin ? { fin } : {}),
        ...(usage?.promptTokenCount != null
          ? { jetons: { entree: usage.promptTokenCount, sortie: usage.candidatesTokenCount ?? 0 } }
          : {}),
      },
    };
  }
  return { definitif: false };
}

/** Un modèle « léger » (flash-lite…) : rapide et large en quota, mais nettement moins bon en rédaction. */
export const estModeleLeger = (modele: string) => /lite/i.test(modele);

/**
 * Pour les textes qui comptent (le briefing) : les modèles forts ont droit à un second tour
 * après une pause avant qu'on accepte un modèle léger ou le secours. Le 18/11, le briefing est
 * tombé sur flash-lite alors que 3.8-flash et 3.6-flash répondaient à d'autres heures : leurs
 * refus sont souvent passagers (503 « high demand »). Si les forts échouent encore, appel normal
 * sur toute la liste ; les échecs des deux passes sont rendus dans `echecs`.
 */
export async function appelerGeminiExigeant(options: OptionsGemini): Promise<ReponseGemini> {
  const forts = options.modeles.filter((m) => !estModeleLeger(m));
  if (!forts.length || forts.length === options.modeles.length || options.secondTourApresMs == null) return appelerGemini(options);
  const { secours: _secours, ...sansSecours } = options;
  let avant: string[];
  try {
    return await appelerGemini({ ...sansSecours, modeles: forts });
  } catch (e) {
    if (!(e instanceof ErreurGemini)) throw e;
    avant = e.tentatives;
  }
  // Les forts ont déjà eu leurs deux tours : une seule passe sur toute la liste, puis le secours.
  const { secondTourApresMs: _pause, ...unePasse } = options;
  try {
    const r = await appelerGemini(unePasse);
    return { ...r, echecs: [...avant, ...(r.echecs ?? [])] };
  } catch (e) {
    if (!(e instanceof ErreurGemini)) throw e;
    const toutes = [...avant, ...e.tentatives];
    throw new ErreurGemini(`Aucun modèle Gemini n'a répondu. ${toutes.join(' | ')}`, toutes);
  }
}

/** Pause avant le second tour dans le collecteur : les 503 « high demand » durent souvent moins d'une minute. */
export const SECOND_TOUR_COLLECTEUR_MS = 60_000;

/**
 * Délai d'un appel pour le briefing : une réponse normale prend moins d'une minute (45 s de repli
 * en tout le 22/11) ; 3 minutes laissent la marge d'un long prompt sans attendre 5 minutes un appel mort.
 */
export const DELAI_GEMINI_BRIEFING_MS = 180_000;

/**
 * Délais du regroupement en sujets, mesurés sur 100 collectes (du 06 au 14/12/2026) : 3.8-flash répond aux
 * apports en 110 s en médiane, presque toujours en moins de 180 s, ou jamais (Node abandonne alors au
 * bout de 5 min) ; 3.6-flash prend le relais en 70 s au plus. Le tri prend 2 à 20 s.
 */
export const DELAI_GEMINI_APPORTS_MS = 180_000;
export const BUDGET_GEMINI_APPORTS_MS = 300_000;
export const DELAI_GEMINI_TRI_MS = 60_000;
export const BUDGET_GEMINI_TRI_MS = 120_000;

/** Dans le Worker, quelqu'un attend devant l'écran : mieux vaut passer vite au modèle suivant. */
export const DELAI_GEMINI_WORKER_MS = 90_000;
/** Traduction d'un titre et d'un chapô : quelques secondes en temps normal. */
export const DELAI_GEMINI_TRADUCTION_MS = 20_000;
