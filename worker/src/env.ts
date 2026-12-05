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
  /** Adresse Gmail d'envoi du briefing par mail (secret : elle n'a pas à être dans le dépôt). */
  GMAIL_ADRESSE?: string;
  /** Mot de passe d'application Google (16 lettres), pas le mot de passe du compte. */
  GMAIL_MOT_DE_PASSE?: string;
  /** Nom affiché de l'expéditeur (variable non secrète, facultative). */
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
