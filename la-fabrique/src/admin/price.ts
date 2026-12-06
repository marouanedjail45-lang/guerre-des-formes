// Prix saisis par le gérant : « 11,50 » (virgule ou point, € et espaces tolérés) <-> centimes.

const MAX_CENTS = 999_999; // 9 999,99 €

/** '11,50' -> 1150 ; null si la saisie n'est pas un prix valable. */
export function parseEuros(input: string): number | null {
  const s = input.replace(/[\s  €]/g, '');
  const m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return cents <= MAX_CENTS ? cents : null;
}

/** 1150 -> '11,50' (valeur du champ de saisie, sans symbole). */
export const eurosField = (cents: number): string => `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')}`;
