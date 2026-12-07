import { test, expect } from '@playwright/test';
import { NOW, collectErrors, mockSupabase } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await mockSupabase(page);
});

test('accueil : hero, pastille, carte du soir, sans erreur ni défilement horizontal', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('[data-status-label]')).toHaveText(/^(Ouvert|Fermé) · /);
  await expect(page.locator('[data-status-label]')).toHaveText(/^Ouvert · /); // mardi 20h

  // Onglet du moment : « Le soir » à 20h. La vérification porte sur le panneau actif.
  const soir = page.getByRole('tab', { name: 'Le soir' });
  await expect(soir).toHaveAttribute('aria-selected', 'true');
  const panneau = page.getByRole('tabpanel', { name: 'Le soir' });
  await expect(panneau.getByText('Bœuf bourguignon')).toBeVisible();
  await expect(panneau.getByText(/Korean Toast/).first()).toBeHidden();
  await expect(page.getByText(/Korean Toast/).first()).toBeHidden();

  // Changer d'onglet bascule le contenu
  await expect(page.getByRole('tab', { name: 'Brunch' })).toHaveCount(0); // retiré jusqu'à janvier
  await page.getByRole('tab', { name: 'Coffee shop' }).click();
  await expect(page.getByText(/Korean Toast/).first()).toBeVisible();
  await expect(page.getByText('Bœuf bourguignon')).toBeHidden();

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('pas de défilement horizontal à 375px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('les sections sont toutes présentes et toutes les images ont un alt', async ({ page }) => {
  await page.goto('/');
  for (const id of ['accueil', 'pancakes', 'moments', 'carte', 'fait-maison', 'galerie', 'infos', 'reserver']) {
    await expect(page.locator(`#${id}`)).toHaveCount(1);
  }
  const sansAlt = await page.$$eval('img', (imgs) => imgs.filter((i) => i.getAttribute('alt') === null).map((i) => i.src));
  expect(sansAlt).toEqual([]);
});

test('le focus clavier est visible', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  const outline = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    const s = getComputedStyle(el);
    return { tag: el.tagName, style: s.outlineStyle, width: parseFloat(s.outlineWidth), shadow: s.boxShadow };
  });
  expect(outline.tag).not.toBe('BODY');
  expect(outline.style !== 'none' && outline.width > 0 || outline.shadow !== 'none').toBe(true);
});

test('barre « Réserver » mobile : mène au formulaire, puis se retire et sort du focus', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'barre mobile uniquement');
  await page.goto('/');
  const bar = page.locator('[data-mobile-cta]');
  const lien = bar.getByRole('link', { name: /Réserver/ });
  await expect(lien).toBeVisible();
  await lien.click();
  await expect(page).toHaveURL(/#reserver$/);
  await expect(page.locator('#reserver')).toBeInViewport();
  // Le formulaire est à l'écran : la barre est masquée et son lien n'est plus atteignable.
  await expect(bar).toHaveClass(/is-hidden/);
  const brut = bar.locator('a.btn'); // getByRole ignore les éléments masqués : on cible le lien brut
  await expect(brut).toBeHidden();
  const focusable = await brut.evaluate((a) => {
    (a as HTMLElement).focus();
    return document.activeElement === a;
  });
  expect(focusable).toBe(false);
});

test('bureau : la navigation mène à la réservation', async ({ page, isMobile }) => {
  test.skip(isMobile, 'bureau uniquement');
  await page.goto('/');
  await page.locator('.site-nav').getByRole('link', { name: 'Réserver' }).click();
  await expect(page).toHaveURL(/#reserver$/);
  await expect(page.locator('#reserver')).toBeInViewport();
});

test('apple-touch-icon carré 180×180', async ({ page, request }) => {
  await page.goto('/');
  const href = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  expect(href).toBe('/apple-touch-icon.png');
  const res = await request.get(href!);
  expect(res.status()).toBe(200);
  const buf = await res.body();
  expect([buf.readUInt32BE(16), buf.readUInt32BE(20)]).toEqual([180, 180]);
});

test('carte : rafraîchie depuis la base par une lecture REST (sans client supabase-js)', async ({ page }) => {
  const calls = await mockSupabase(page, {
    menu: [
      { category: 'desserts', name: 'Cheesecake matcha test', description: 'Ajouté par le gérant.', price_cents: 700,
        moments: ['brunch', 'coffee', 'soir'], signature: false, vegetarian: true, homemade: true },
    ],
  });
  const scripts: string[] = [];
  page.on('request', (r) => { if (r.resourceType() === 'script') scripts.push(r.url()); });
  await page.goto('/');
  await expect(page.locator('#carte')).toContainText('Cheesecake matcha test');
  expect(calls.menuUrls[0]).toContain('visible=eq.true');
  expect(scripts.some((u) => /supabase\.[\w-]+\.js$/.test(u))).toBe(false);
});
