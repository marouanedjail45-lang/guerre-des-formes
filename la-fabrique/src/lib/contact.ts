// Coordonnées du restaurant. Tant que le gérant ne les a pas fournies, les valeurs valent
// « TODO_GERANT » : les liens correspondants ne sont simplement pas affichés.
import raw from '../data/contact.json';

export const isFilled = (v: string | undefined | null): v is string => !!v && !v.startsWith('TODO_GERANT');

/** '04 77 12 34 56' -> 'tel:+33477123456' */
export function telHref(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  return `tel:${digits.startsWith('+') ? digits : `+33${digits.replace(/^0/, '')}`}`;
}

const phone = isFilled(raw.phone) ? raw.phone : null;
const instagram = isFilled(raw.instagram) ? raw.instagram.replace(/^@/, '') : null;

export const contact = {
  phone: phone ? { href: telHref(phone), label: isFilled(raw.phoneDisplay) ? raw.phoneDisplay : phone } : null,
  instagram: instagram ? { href: `https://www.instagram.com/${instagram}/`, label: `@${instagram}` } : null,
  email: isFilled(raw.email) ? { href: `mailto:${raw.email}`, label: raw.email } : null,
};
