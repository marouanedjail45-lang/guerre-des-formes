import { test, expect } from '@playwright/test';
import { NOW, collectErrors, mockSupabase } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

async function remplir(page: import('@playwright/test').Page) {
  await page.goto('/#reserver');
  await page.locator('.creneau').first().waitFor();
  await page.click('[data-party-plus]');
  await page.locator('.creneau', { hasText: '20h00' }).click();
  await page.fill('input[name=name]', 'Camille Martin');
  await page.fill('input[name=email]', 'camille@example.fr');
  await page.fill('input[name=phone]', '06 12 34 56 78');
  await page.check('input[name=consent]');
}

test('réservation : succès avec récapitulatif, puis 409 en français et créneaux rechargés', async ({ page }) => {
  const errors = collectErrors(page);
  const calls = await mockSupabase(page, {
    reserve: (n) =>
      n === 1
        ? { status: 200, body: { ok: true, id: 'abc' } }
        : { status: 409, body: { ok: false, message: 'Plus assez de places à cette heure.' } },
  });
  await remplir(page);
  await page.click('[data-envoyer]');

  const succes = page.locator('[data-succes]');
  await expect(succes).toBeVisible();
  await expect(succes).toContainText('Mardi 8 décembre');
  await expect(succes).toContainText('20h00');
  await expect(succes).toContainText('3 personnes');
  await expect(succes).toContainText('camille@example.fr');
  expect(calls.reserveBodies[0]).toMatchObject({ day: '2026-12-08', slot: '20:00', party: 3, name: 'Camille Martin', email: 'camille@example.fr' });

  // Seconde réservation : le serveur répond 409.
  await page.click('[data-encore]');
  await page.locator('.creneau', { hasText: '19h30' }).click();
  const avant = calls.availability;
  await page.click('[data-envoyer]');
  const erreur = page.locator('[data-erreur]');
  await expect(erreur).toBeVisible();
  await expect(erreur).toContainText('Plus assez de places à cette heure.');
  await expect.poll(() => calls.availability).toBeGreaterThan(avant);

  // Les erreurs réseau attendues (409) sont journalisées par Chromium : on les écarte, le reste doit être vide.
  expect(errors.filter((e) => !/409/.test(e))).toEqual([]);
});

test('réservation : consentement manquant, rien n’est envoyé', async ({ page }) => {
  const calls = await mockSupabase(page);
  await remplir(page);
  await page.uncheck('input[name=consent]');
  await page.click('[data-envoyer]');
  await expect(page.locator('[data-erreur]')).toBeVisible();
  expect(calls.reserve).toBe(0);
});

test('prefers-reduced-motion : aucun défilement animé', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockSupabase(page);
  await page.addInitScript(() => {
    (window as any).__behaviors = [];
    const wrap = (proto: any, name: string) => {
      const orig = proto[name];
      proto[name] = function (arg: any, ...rest: any[]) {
        (window as any).__behaviors.push(typeof arg === 'object' ? arg?.behavior : undefined);
        return orig.call(this, arg, ...rest);
      };
    };
    wrap(Element.prototype, 'scrollIntoView');
    wrap(Element.prototype, 'scrollTo');
    wrap(Element.prototype, 'scrollBy');
  });
  await remplir(page);
  await page.uncheck('input[name=consent]');
  await page.click('[data-envoyer]'); // erreur de validation : scrollIntoView
  await page.locator('[data-jours-suiv]').dispatchEvent('click'); // flèche masquée au tactile
  await expect(page.locator('[data-erreur]')).toBeVisible();
  const behaviors: (string | undefined)[] = await page.evaluate(() => (window as any).__behaviors);
  expect(behaviors.length).toBeGreaterThan(0);
  expect(behaviors).not.toContain('smooth');
});

test('réservation sans e-mail envoyé : le client est prévenu, pas de promesse d’e-mail', async ({ page }) => {
  await mockSupabase(page, { reserve: () => ({ status: 200, body: { ok: true, id: 'abc', emailed: false } }) });
  await remplir(page);
  await page.click('[data-envoyer]');
  await expect(page.locator('[data-succes]')).toBeVisible();
  await expect(page.locator('[data-mail-ko]')).toBeVisible();
  await expect(page.locator('[data-mail-ok]')).toBeHidden();
});

test('réservation avec e-mail envoyé : annonce de l’e-mail', async ({ page }) => {
  await mockSupabase(page);
  await remplir(page);
  await page.click('[data-envoyer]');
  await expect(page.locator('[data-mail-ok]')).toBeVisible();
  await expect(page.locator('[data-mail-ko]')).toBeHidden();
});
