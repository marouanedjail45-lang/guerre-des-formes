// Données structurées (JSON-LD) du restaurant. Les horaires viennent de windowsFor :
// une seule source de vérité pour le site, les réservations et Google.
import { windowsFor } from './schedule';

export const SITE_URL = 'https://lafabrique-saintetienne.fr'; // provisoire, cf. astro.config.mjs

export const BUSINESS = {
  name: 'La Fabrique',
  streetAddress: '15 rue Honoré de Balzac',
  postalCode: '42000',
  addressLocality: 'Saint-Étienne',
  addressCountry: 'FR',
  // Coordonnées approximatives : à vérifier sur place / OpenStreetMap.
  latitude: 45.4397,
  longitude: 4.3872,
};

const DAY_URI = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map(
  (d) => `https://schema.org/${d}`,
);

/** Une semaine type (lundi 7 → dimanche 13 décembre 2026) suffit : les horaires sont hebdomadaires. */
const REFERENCE_WEEK = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'];

export function openingHoursSpecification() {
  return REFERENCE_WEEK.flatMap((date) => {
    const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
    return windowsFor(date).map((w) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: DAY_URI[dow],
      opens: w.open,
      closes: w.close,
    }));
  });
}

export function restaurantJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    name: BUSINESS.name,
    description:
      'Coffee shop et salon de brunch à Saint-Étienne : pancakes japonais soufflés, boissons et plats faits maison.',
    url: `${SITE_URL}/`,
    image: `${SITE_URL}/og.jpg`,
    logo: `${SITE_URL}/logo.png`,
    address: {
      '@type': 'PostalAddress',
      streetAddress: BUSINESS.streetAddress,
      postalCode: BUSINESS.postalCode,
      addressLocality: BUSINESS.addressLocality,
      addressCountry: BUSINESS.addressCountry,
    },
    geo: { '@type': 'GeoCoordinates', latitude: BUSINESS.latitude, longitude: BUSINESS.longitude },
    servesCuisine: ['Pancakes japonais', 'Brunch', 'Café', 'Fait maison'],
    acceptsReservations: true,
    hasMenu: `${SITE_URL}/#carte`,
    openingHoursSpecification: openingHoursSpecification(),
  };
}
