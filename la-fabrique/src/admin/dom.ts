// Petits outils DOM de l'espace gérant. Tout texte venant de la base passe par textContent
// (via el()) : jamais d'innerHTML avec des données.

type Child = Node | string | null | undefined | false;
type Props = Record<string, string | number | boolean | undefined>;

/** Crée un élément ; les clés `data-*`, `aria-*` et `for` sont posées comme attributs. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('data-') || k.startsWith('aria-') || k === 'for' || k === 'role') node.setAttribute(k, String(v));
    else (node as unknown as Record<string, unknown>)[k] = v;
  }
  node.append(...children.filter((c): c is Node | string => c !== null && c !== undefined && c !== false));
  return node;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

/** Message bref en bas de l'écran (annoncé aux lecteurs d'écran). */
export function toast(message: string, kind: 'ok' | 'alerte' | 'erreur' = 'ok'): void {
  const box = document.querySelector<HTMLElement>('[data-toast]');
  if (!box) return;
  box.textContent = message;
  box.dataset.kind = kind;
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (box.hidden = true), kind === 'ok' ? 2600 : 7000);
}

/** Boîte de confirmation (dialog natif) : résout true si le gérant confirme. */
export function confirmer(question: string, detail: string, oui: string, non = 'Non, garder'): Promise<boolean> {
  const dialog = document.querySelector<HTMLDialogElement>('[data-confirm]');
  if (!dialog) return Promise.resolve(window.confirm(question));
  dialog.querySelector('[data-confirm-question]')!.textContent = question;
  dialog.querySelector('[data-confirm-detail]')!.textContent = detail;
  const yes = dialog.querySelector<HTMLButtonElement>('[data-confirm-oui]')!;
  const no = dialog.querySelector<HTMLButtonElement>('[data-confirm-non]')!;
  yes.textContent = oui;
  no.textContent = non;
  return new Promise((resolve) => {
    const done = (v: boolean) => {
      yes.onclick = no.onclick = null;
      dialog.onclose = null;
      if (dialog.open) dialog.close();
      resolve(v);
    };
    yes.onclick = () => done(true);
    no.onclick = () => done(false);
    dialog.onclose = () => done(false);
    dialog.showModal();
    no.focus();
  });
}

/** Message d'erreur lisible à partir d'une erreur Supabase / réseau. */
export function errorMessage(e: unknown, fallback = 'Ça n’a pas marché. Vérifiez la connexion et réessayez.'): string {
  const m = (e as { message?: string; code?: string } | null)?.message;
  const code = (e as { code?: string } | null)?.code;
  // Les messages métier (P0001) sont écrits en français pour être affichés tels quels.
  if (code === 'P0001' && m) return m;
  if (m && /fetch|network/i.test(m)) return 'Pas de connexion : vérifiez le réseau puis réessayez.';
  return fallback;
}

/** Bouton qui affiche « … » et se bloque pendant une action asynchrone. */
export async function busy<T>(button: HTMLButtonElement, fn: () => Promise<T>): Promise<T> {
  const label = button.textContent;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  try {
    return await fn();
  } finally {
    button.disabled = false;
    button.removeAttribute('aria-busy');
    button.textContent = label;
  }
}
