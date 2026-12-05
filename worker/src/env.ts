export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  /** Cloudflare Workers AI : secours quand Gemini est saturé. */
  AI?: Ai;
  /** Modèles Gemini à essayer dans l'ordre, séparés par des virgules. */
  GEMINI_MODELS?: string;
  RETENTION_JOURS?: string;

  // Secrets (wrangler secret put …, ou .dev.vars en local)
  /** Phrase de passe de connexion à l'app. */
  APP_PASSPHRASE: string;
  /** Clé de signature des cookies de session (longue chaîne aléatoire). */
  SESSION_SECRET: string;
  /** Jeton du collecteur GitHub Actions. */
  INGEST_TOKEN: string;
  /** Jeton des clients MCP (Claude, Hermes…). */
  MCP_TOKEN: string;
  GEMINI_API_KEY?: string;
  /** Jeton GitHub à portée fine (Actions : écriture, ce dépôt seul) : le cron du Worker lance les workflows. */
  GITHUB_DISPATCH_TOKEN?: string;
  /** Dépôt des workflows, « propriétaire/nom » (variable non secrète). */
  GITHUB_DEPOT?: string;
  /** Clé d'API Brevo : briefing par mail (voir src/courriel.ts). */
  BREVO_API_KEY?: string;
  /** Adresse d'envoi des mails, validée dans Brevo (variable non secrète). */
  COURRIEL_EXPEDITEUR?: string;
  /** Nom affiché de l'expéditeur. */
  COURRIEL_NOM?: string;
}

export type Role = 'admin' | 'membre' | 'visiteur';

export interface Compte {
  id: string;
  nom: string;
  role: Role;
}

export interface Variables {
  /** Défini par le middleware d'authentification. */
  authentifie: boolean;
  /** Compte connecté (défini par exigerSession). */
  compte: Compte;
}

export type Contexte = { Bindings: Env; Variables: Variables };
