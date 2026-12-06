// Identité du restaurant pour les e-mails. Doit rester alignée avec BUSINESS (src/lib/seo.ts) :
// vérifié par tests/emails.test.ts (les fonctions Deno ne peuvent pas importer src/).
export const RESTAURANT = {
  name: 'La Fabrique',
  streetAddress: '15 rue Honoré de Balzac',
  postalCode: '42000',
  addressLocality: 'Saint-Étienne',
};
