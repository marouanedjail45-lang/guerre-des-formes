// CORS : seul le site (SITE_URL) et le développement local sont autorisés.
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export function corsHeaders(origin: string | null, siteUrl: string): Record<string, string> {
  const site = siteUrl.replace(/\/$/, '');
  const allowed = origin && (origin === site || LOCAL.test(origin)) ? origin : site;
  return {
    'access-control-allow-origin': allowed,
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
    'access-control-max-age': '86400',
    vary: 'Origin',
  };
}
