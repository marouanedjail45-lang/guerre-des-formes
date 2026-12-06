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
  // Sans configuration, on ne charge même pas le client Supabase (bundle plus léger).
  if (!import.meta.env.PUBLIC_SUPABASE_URL || !import.meta.env.PUBLIC_SUPABASE_ANON_KEY) return;
  try {
    const { getSupabase } = await import('../lib/supabase');
    const supabase = getSupabase();
    if (!supabase) return;
    const { data, error } = await supabase
      .from('menu_items')
      .select('category, name, description, price_cents, moments, signature, vegetarian, homemade')
      .eq('visible', true)
      .order('category')
      .order('position');
    if (error) throw error;
    if (!data?.length) return; // base vide ou pas encore remplie : on garde la carte statique
    const items = (data as MenuRow[]).map(fromRow);
    for (const panel of root.querySelectorAll<HTMLElement>('[role="tabpanel"]')) {
      panel.innerHTML = renderMenu(items, panel.dataset.moment as Moment);
    }
  } catch (err) {
    console.warn('Carte : rafraîchissement impossible, version statique conservée.', err);
  }
}
