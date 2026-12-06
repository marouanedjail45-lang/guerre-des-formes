// Espace gérant : connexion, onglets, rafraîchissement automatique de « Aujourd’hui ».
import { getSupabase } from '../lib/supabase';
import { currentState, login, logout, type AuthState } from './auth';
import { initClosures } from './closures';
import { initMenu } from './menu';
import { initAdd, initToday, initUpcoming } from './reservations';
import { initSettings, loadSettings } from './settings';
import { busy, errorMessage, toast } from './dom';
import { parisNow } from '../lib/schedule';

const REFRESH_MS = 60_000;
const TAB_KEY = 'gerant-onglet';

export function initAdmin(root: HTMLElement): void {
  const q = <T extends Element>(sel: string) => root.querySelector<T>(sel)!;
  const show = (state: 'indispo' | 'connexion' | 'refuse' | 'app' | 'chargement') => {
    for (const s of root.querySelectorAll<HTMLElement>('[data-ecran]')) s.hidden = s.dataset.ecran !== state;
  };

  const sb = getSupabase();
  if (!sb) return show('indispo');

  const today = initToday(sb, q('[data-panneau="jour"]'));
  const upcoming = initUpcoming(sb, q('[data-panneau="avenir"]'));
  const add = initAdd(sb, q('[data-ajout-form]'), (day) => {
    if (day === parisNow().date) void today.refresh();
  });
  const closures = initClosures(sb, q('[data-panneau="fermetures"]'));
  const menu = initMenu(sb, q('[data-panneau="carte"]'));
  const settingsView = initSettings(sb, q('[data-reglages-form]'), () => today.render());
  const views: Record<string, { show: () => unknown }> = { jour: today, avenir: upcoming, ajouter: add, fermetures: closures, carte: menu, reglages: settingsView };

  // ---------- Onglets ----------
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  let current = 'jour';
  const select = (name: string, focus = false) => {
    if (!views[name]) name = 'jour';
    current = name;
    for (const t of tabs) {
      const on = t.dataset.onglet === name;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
      if (on) t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    for (const p of root.querySelectorAll<HTMLElement>('[data-panneau]')) p.hidden = p.dataset.panneau !== name;
    sessionStorage.setItem(TAB_KEY, name);
    void views[name].show();
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab.dataset.onglet!));
    tab.addEventListener('keydown', (e) => {
      const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      select(tabs[(next + tabs.length) % tabs.length].dataset.onglet!, true);
    });
  });

  // ---------- Rafraîchissement (Aujourd’hui, écran visible) ----------
  let timer: ReturnType<typeof setInterval> | undefined;
  const startRefresh = () => {
    clearInterval(timer);
    timer = setInterval(() => {
      if (document.visibilityState === 'visible' && current === 'jour') void today.refresh();
    }, REFRESH_MS);
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && current === 'jour' && timer) void today.refresh();
  });

  // ---------- Connexion ----------
  const enter = async (state: AuthState) => {
    if (state.status === 'out') return show('connexion');
    if (state.status === 'refused') {
      q('[data-compte-refuse]').textContent = state.email;
      return show('refuse');
    }
    q('[data-compte]').textContent = state.email;
    show('app');
    try {
      await loadSettings(sb);
    } catch {
      /* valeurs par défaut (18 / 8) en attendant */
    }
    select(sessionStorage.getItem(TAB_KEY) ?? 'jour');
    startRefresh();
  };

  const form = q<HTMLFormElement>('[data-connexion]');
  const err = q<HTMLElement>('[data-connexion-erreur]');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hidden = true;
    const fd = new FormData(form);
    await busy(q<HTMLButtonElement>('[data-connexion] [type="submit"]'), async () => {
      const r = await login(sb, String(fd.get('email') ?? ''), String(fd.get('password') ?? ''));
      if (!r.ok) {
        err.textContent = r.message;
        err.hidden = false;
        return;
      }
      (form.elements.namedItem('password') as HTMLInputElement).value = '';
      await enter(r.state);
    });
  });

  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-deconnexion]')) {
    b.addEventListener('click', async () => {
      clearInterval(timer);
      timer = undefined;
      await logout(sb);
      sessionStorage.removeItem(TAB_KEY);
      show('connexion');
    });
  }

  show('chargement');
  currentState(sb)
    .then(enter)
    .catch((e) => {
      show('connexion');
      toast(errorMessage(e, 'Connexion impossible. Vérifiez le réseau.'), 'erreur');
    });
}
