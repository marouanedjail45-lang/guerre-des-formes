import { test, expect } from '@playwright/test';
import { NOW, collectErrors, mockSupabase } from './helpers';

// NOW = mardi 8 décembre 2026, 20h00 à Paris.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test('fermeture de toute la journée : « Fermé aujourd’hui », jour grisé, formulaire sur le jour suivant', async ({ page }) => {
  const errors = collectErrors(page);
  const calls = await mockSupabase(page, { closures: [{ day: '2026-12-08', service: null }] });
  await page.goto('/');
  await expect(page.locator('[data-status-label]')).toHaveText('Fermé aujourd’hui');
  await expect(page.locator('[data-status]')).toHaveAttribute('data-open', 'false');

  const mardi = page.locator('[data-jours] input[value="2026-12-08"]');
  await expect(mardi).toBeDisabled();
  await expect(mardi).toHaveAttribute('aria-label', 'mardi 8 décembre, aujourd’hui, fermé');
  await expect(page.locator('[data-jours] input[value="2026-12-09"]')).toBeChecked();

  // Lecture publique : jour et service seulement, sur 60 jours ; une seule requête pour la page.
  expect(calls.closureUrls).toHaveLength(1);
  const url = new URL(calls.closureUrls[0]);
  expect(url.searchParams.get('select')).toBe('day,service');
  expect(url.searchParams.getAll('day')).toEqual(['gte.2026-12-08', 'lte.2027-02-06']);
  expect(errors).toEqual([]);
});

test('service du soir fermé ce soir : pas « Ouvert », le mardi n’est plus réservable', async ({ page }) => {
  await mockSupabase(page, { closures: [{ day: '2026-12-08', service: 'soir' }, { day: '2026-12-10', service: null }] });
  await page.goto('/');
  await expect(page.locator('[data-status-label]')).toHaveText('Fermé · Ouvre demain à 16h');
  await expect(page.locator('[data-jours] input[value="2026-12-08"]')).toBeDisabled();
  await expect(page.locator('[data-jours] input[value="2026-12-10"]')).toBeDisabled();
  await expect(page.locator('[data-jours] input[value="2026-12-11"]')).toBeEnabled();
  await expect(page.locator('[data-jours] input[value="2026-12-09"]')).toBeChecked();
});
