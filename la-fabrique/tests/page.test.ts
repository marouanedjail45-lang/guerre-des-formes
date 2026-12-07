// Tests sur les pages construites (dist/) : sections, carte complète, pas de fuite de TODO_GERANT.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import menu from '../src/data/menu.json';

const distDir = fileURLToPath(new URL('../dist/', import.meta.url));
const read = (p: string) => readFileSync(join(distDir, p), 'utf8');
const html = read('index.html');
const esc = (s: string) => s.replace(/&/g, '&amp;');

const htmlFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? htmlFiles(p) : f.endsWith('.html') ? [p] : [];
  });

describe('page d’accueil : sections', () => {
  it('toutes les sections existent, dans l’ordre', () => {
    const ids = ['accueil', 'pancakes', 'moments', 'carte', 'fait-maison', 'galerie', 'infos', 'reserver'];
    const pos = ids.map((id) => html.search(new RegExp(`<section[^>]*id="${id}"`)));
    pos.forEach((p, i) => expect(p, ids[i]).toBeGreaterThan(-1));
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
  });

  it('accroche, CTA et ligne pancakes', () => {
    expect(html).toContain('Pancakes japonais fluffy &amp; fait maison');
    expect(html).toContain('Réserver une table');
    expect(html).toContain('Cuits à la commande, soufflés et tremblotants — comptez une vingtaine de minutes.');
    expect(html).toMatch(/data-status/);
  });

  it('chaque plat de menu.json apparaît', () => {
    for (const item of menu) expect(html, item.name).toContain(esc(item.name));
  });

  it('onglets de carte accessibles', () => {
    expect(html).toMatch(/role="tablist"/);
    expect(html).not.toMatch(/carte-brunch|>\s*Brunch\s*</);
    for (const m of ['coffee', 'soir']) {
      expect(html).toMatch(new RegExp(`role="tab"[^>]*aria-controls="carte-${m}"|aria-controls="carte-${m}"[^>]*role="tab"`));
      expect(html).toMatch(new RegExp(`id="carte-${m}"[^>]*role="tabpanel"|role="tabpanel"[^>]*id="carte-${m}"`));
    }
    expect(html.match(/aria-selected="true"/g)).toHaveLength(1);
  });

  it('6 visuels de galerie', () => {
    const galerie = html.slice(html.indexOf('id="galerie"'), html.indexOf('id="infos"'));
    expect(galerie.match(/<figure/g)).toHaveLength(6);
  });

  it('infos : carte OpenStreetMap et itinéraire', () => {
    expect(html).toMatch(/<iframe[^>]*src="https:\/\/www\.openstreetmap\.org\/export\/embed\.html[^"]*marker=45\.44297/);
    expect(html).toMatch(/<iframe[^>]*loading="lazy"/);
    expect(html).toMatch(/<iframe[^>]*title="/);
    expect(html).toContain('href="https://www.openstreetmap.org/directions?to=45.44297%2C4.38423"');
    expect(html).toContain('15 rue Honoré de Balzac');
  });

  it('pied de page : mentions, confidentialité, espace gérant', () => {
    expect(html).toContain('href="/mentions-legales"');
    expect(html).toContain('href="/confidentialite"');
    expect(html).toContain('href="/gerant"');
  });
});

describe('pages légales', () => {
  it('sont construites', () => {
    expect(existsSync(join(distDir, 'mentions-legales/index.html'))).toBe(true);
    expect(existsSync(join(distDir, 'confidentialite/index.html'))).toBe(true);
  });
  it('la confidentialité annonce la durée de conservation et l’absence de traceurs', () => {
    const p = read('confidentialite/index.html');
    expect(p).toContain('12 mois');
    expect(p).toMatch(/aucun cookie/i);
  });
  it('mentions légales complètes : société, SIRET, RCS, TVA, éditeur, hébergeur, sans champ à compléter', () => {
    const m = read('mentions-legales/index.html');
    for (const t of ['La Fabrique des Délices', 'SAS', 'capital de 2 000 €', '09 70 93 83 53', 'lafabriquedu42000@gmail.com', '999 608 268 00010', 'RCS Saint-Étienne', 'FR73 999 608 268', 'Marouane Djail', 'Netlify, Inc., 101 2nd Street', 'tel:+33970938353']) {
      expect(m, t).toContain(t);
    }
    expect(m).not.toContain('[à compléter]');
    expect(read('confidentialite/index.html')).not.toContain('[à compléter]');
  });
});

describe('aucune valeur provisoire du gérant ne fuit', () => {
  it('pas de TODO_GERANT ni de lien tel: cassé', () => {
    for (const f of htmlFiles(distDir)) {
      const c = readFileSync(f, 'utf8');
      expect(c, f).not.toContain('TODO_GERANT');
      expect(c, f).not.toMatch(/href="tel:(?!\+?\d)/);
    }
  });
});

describe('attribut hidden', () => {
  it('une règle globale [hidden]{display:none !important} est livrée', () => {
    const cssDir = join(distDir, '_astro');
    const css = readdirSync(cssDir)
      .filter((f) => f.endsWith('.css'))
      .map((f) => readFileSync(join(cssDir, f), 'utf8'))
      .join('\n');
    expect(css).toMatch(/\[hidden\]\{display:none\s*!important\}/);
  });
});

describe('réservation sans configuration Supabase (build par défaut)', () => {
  const resa = html.slice(html.search(/<section[^>]*id="reserver"/), html.indexOf('</section>', html.search(/<section[^>]*id="reserver"/)));
  it('affiche l’invitation à venir / appeler, pas de formulaire cassé', () => {
    expect(resa).toContain('Réserver une table');
    expect(resa).toContain('La réservation en ligne arrive très bientôt');
    expect(resa).toContain('href="tel:+33970938353"'); // téléphone renseigné : on invite à appeler
    expect(resa).not.toContain('data-resa');
    expect(resa).not.toContain('name="email"');
  });
});

describe('page d’annulation', () => {
  const p = read('annulation/index.html');
  it('est construite, non indexée, hors sitemap', () => {
    expect(p).toContain('Annuler ma réservation\u00a0?');
    expect(p).toMatch(/<meta name="robots" content="noindex/);
    expect(read('sitemap-0.xml')).not.toContain('/annulation');
  });
  it('prévoit les états confirmé / déjà annulé / lien invalide', () => {
    for (const e of ['confirmer', 'annulee', 'deja', 'invalide', 'indisponible']) expect(p).toContain(`data-etat="${e}"`);
  });
});

describe('espace gérant', () => {
  const p = read('gerant/index.html');
  it('est construit, non indexé, hors sitemap', () => {
    expect(p).toContain('<title>Espace gérant · La Fabrique</title>');
    expect(p).toMatch(/<meta name="robots" content="noindex/);
    expect(read('sitemap-0.xml')).not.toContain('/gerant');
  });
  it('prévoit le message « non configuré », la connexion et les six rubriques', () => {
    expect(p).toContain('Espace gérant non configuré');
    expect(p).toContain('data-connexion');
    for (const o of ['jour', 'avenir', 'ajouter', 'fermetures', 'carte', 'reglages']) expect(p).toContain(`data-onglet="${o}"`);
  });
});
