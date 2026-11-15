const relatif = new Intl.RelativeTimeFormat('fr', { numeric: 'auto', style: 'short' });
const heure = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
const jour = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });
const jourCourt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' });
const cleJour = new Intl.DateTimeFormat('fr-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Paris' });

/** « il y a 5 min », « il y a 3 h », « hier », « 12 nov. » */
export function depuis(iso: string | null | undefined, maintenant = Date.now()): string {
  if (!iso) return 'jamais';
  const ecart = (new Date(iso).getTime() - maintenant) / 1000;
  const abs = Math.abs(ecart);
  if (abs < 60) return 'à l’instant';
  if (abs < 3600) return relatif.format(Math.round(ecart / 60), 'minute');
  if (abs < 86_400) return relatif.format(Math.round(ecart / 3600), 'hour');
  if (abs < 7 * 86_400) return relatif.format(Math.round(ecart / 86_400), 'day');
  return jourCourt.format(new Date(iso));
}

/** Jours entiers écoulés depuis une date : 0 le premier jour, 1 entre 24 et 48 h… */
export const joursDepuis = (iso: string, maintenant = Date.now()) => Math.max(0, Math.floor((maintenant - new Date(iso).getTime()) / 86_400_000));

export const heureDe = (iso: string) => heure.format(new Date(iso));

export const cleDuJour = (iso: string | Date) => cleJour.format(typeof iso === 'string' ? new Date(iso) : iso);

/** « Aujourd’hui », « Hier », « mercredi 12 novembre » */
export function libelleJour(iso: string, maintenant = new Date()): string {
  const cle = cleDuJour(iso);
  if (cle === cleDuJour(maintenant)) return 'Aujourd’hui';
  if (cle === cleDuJour(new Date(maintenant.getTime() - 86_400_000))) return 'Hier';
  const texte = jour.format(new Date(iso));
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

/** « 2026-11-14 » → « samedi 14 novembre » */
export function libelleDate(date: string): string {
  const texte = jour.format(new Date(`${date}T12:00:00Z`));
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Date d'un jalon à sa précision : « 2018 », « février 2022 », « 24 février 2022 ». */
export function libelleDateJalon(date: string): string {
  const [annee, mois, jourDuMois] = date.split('-');
  if (!mois) return annee ?? date;
  const nomMois = MOIS[Number(mois) - 1] ?? mois;
  return jourDuMois ? `${Number(jourDuMois) === 1 ? '1er' : Number(jourDuMois)} ${nomMois} ${annee}` : `${nomMois} ${annee}`;
}
