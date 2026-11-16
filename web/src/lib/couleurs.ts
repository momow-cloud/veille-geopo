/** Petits calculs de couleur (la carte teinte les pays à partir des jetons CSS). */

/** Mélange deux couleurs hexadécimales (#rgb ou #rrggbb) ; t = 0 → a, t = 1 → b. */
export function melanger(a: string, b: string, t: number): string {
  const rgb = (h: string) => {
    const x = h.replace('#', '');
    const p = x.length === 3 ? [...x].map((c) => c + c) : [x.slice(0, 2), x.slice(2, 4), x.slice(4, 6)];
    return p.map((c) => parseInt(c, 16));
  };
  const [ca, cb] = [rgb(a), rgb(b)];
  if (ca.some(Number.isNaN) || cb.some(Number.isNaN)) return b;
  return `#${ca.map((v, i) => Math.round(v + (cb[i]! - v) * t).toString(16).padStart(2, '0')).join('')}`;
}
