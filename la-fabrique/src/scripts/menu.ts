// Carte : onglets WAI-ARIA (flèches, Début/Fin), onglet du moment en cours au chargement,
// puis rafraîchissement depuis Supabase si configuré (en cas d'erreur, la version statique reste).
import { defaultMoment } from '../lib/hours';
import { renderMenu, fromRow, type MenuRow } from '../lib/menu-render';
import type { Moment } from '../lib/menu';

export function initMenuTabs(root: HTMLElement): void {
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const panelOf = (t: HTMLElement) => document.getElementById(t.getAttribute('aria-controls') ?? '');

  const select = (tab: HTMLButtonElement, focus = false) => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      const panel = panelOf(t);
      if (panel) panel.hidden = !on;
    }
    if (focus) tab.focus();
  };

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', (e) => {
      const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      select(tabs[(next + tabs.length) % tabs.length], true);
    });
  });

  const initial = tabs.find((t) => t.dataset.moment === defaultMoment(new Date()));
  if (initial) select(initial);
}

export async function refreshMenu(root: HTMLElement): Promise<void> {
  const url = import.meta.env.PUBLIC_SUPABASE_URL as string | undefined;
  const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY as string | undefined;
  if (!url || !key) return;
  try {
    // Lecture REST directe (pas de client supabase-js : 43 Ko de moins sur la page d'accueil).
    const query = new URLSearchParams({
      select: 'category,name,description,price_cents,moments,signature,vegetarian,homemade',
      visible: 'eq.true',
      order: 'category.asc,position.asc',
    });
    const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/menu_items?${query}`, {
      headers: { apikey: key, authorization: `Bearer ${key}` },
    });
    if (!res.ok) throw new Error(`menu_items : HTTP ${res.status}`);
    const data = (await res.json()) as MenuRow[];
    if (!Array.isArray(data) || !data.length) return; // base vide : on garde la carte statique
    const items = data.map(fromRow);
    for (const panel of root.querySelectorAll<HTMLElement>('[role="tabpanel"]')) {
      panel.innerHTML = renderMenu(items, panel.dataset.moment as Moment);
    }
  } catch (err) {
    console.warn('Carte : rafraîchissement impossible, version statique conservée.', err);
  }
}
