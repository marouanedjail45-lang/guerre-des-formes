// En-têtes de netlify.toml appliqués aux pages comme le fera Netlify : la CSP de l'espace
// gérant ne doit rien casser (scripts Astro, styles, appels Supabase) et doit bien s'appliquer.
import { test, expect, type Page } from '@playwright/test';
import { NOW, collectErrors, mockSupabase, netlifyHeaders, withNetlifyHeaders } from './helpers';

const TOKEN = '0b6c4f2e-1d7a-4c55-9a43-3f1e2d9c8b7a';

async function recordViolations(page: Page) {
  await page.addInitScript(() => {
    (window as any).__csp = [];
    document.addEventListener('securitypolicyviolation', (e) =>
      (window as any).__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
    );
  });
  return () => page.evaluate(() => (window as any).__csp as string[]);
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test('netlify.toml : /gerant et /annulation protégés', () => {
  for (const path of ['/gerant', '/gerant/', '/annulation', '/annulation/']) {
    const h = netlifyHeaders(path);
    expect(h['X-Frame-Options'], path).toBe('DENY');
    expect(h['Referrer-Policy'], path).toBe('no-referrer');
  }
  const csp = netlifyHeaders('/gerant/')['Content-Security-Policy'];
  expect(csp).toContain("script-src 'self'");
  expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
  expect(csp).toContain('connect-src \'self\' https://*.supabase.co');
  expect(csp).toContain("frame-ancestors 'none'");
  expect(netlifyHeaders('/')).toEqual({});
});

test('espace gérant sous CSP : la page fonctionne et parle à Supabase', async ({ page }) => {
  const errors = collectErrors(page);
  const violations = await recordViolations(page);
  await withNetlifyHeaders(page);
  await page.route('**/auth/v1/token*', (r) =>
    r.fulfill({
      status: 400,
      contentType: 'application/json',
      body: JSON.stringify({ code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }),
    }),
  );

  const res = await page.goto('/gerant/');
  expect(res?.headers()['content-security-policy']).toContain("default-src 'self'");
  expect(res?.headers()['x-frame-options']).toBe('DENY');

  // Le script Astro a tourné : l'écran de connexion remplace « Chargement… ».
  const form = page.locator('[data-connexion]');
  await expect(form).toBeVisible();
  await form.locator('input[name=email]').fill('gerant@example.fr');
  await form.locator('input[name=password]').fill('mauvais');
  await form.locator('[type=submit]').click();
  // La requête vers https://demo.supabase.co est autorisée par connect-src (sinon : erreur réseau).
  await expect(page.locator('[data-connexion-erreur]')).toHaveText('E-mail ou mot de passe incorrect.');

  // Contrôle : la CSP est bien active (un appel hors Supabase est bloqué).
  await page.evaluate(() => fetch('https://example.com/').catch(() => null));
  await expect.poll(violations).toEqual(['connect-src https://example.com/']);
  expect(errors.filter((e) => !/400|example\.com|Content Security Policy/.test(e))).toEqual([]);
});

test('annulation sous les en-têtes Netlify : annule sans erreur', async ({ page }) => {
  const errors = collectErrors(page);
  const violations = await recordViolations(page);
  await withNetlifyHeaders(page);
  await mockSupabase(page);
  await page.route('**/functions/v1/cancel', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, already: false }) }),
  );
  const res = await page.goto(`/annulation/?t=${TOKEN}`);
  expect(res?.headers()['referrer-policy']).toBe('no-referrer');
  await page.locator('[data-annuler]').click();
  await expect(page.locator('[data-etat="annulee"]')).toBeVisible();
  expect(await violations()).toEqual([]);
  expect(errors).toEqual([]);
});
