// Éditeur de la carte : chaque plat se déplie en formulaire (nom, description, prix en euros,
// catégorie, moments, pastilles, visible) ; ajout par catégorie ; ordre ↑ / ↓ ; suppression confirmée.
import type { SupabaseClient } from '@supabase/supabase-js';
import { CATEGORY_ORDER, formatPrice, type Category, type Moment } from '../lib/menu';
import { CATEGORY_LABELS } from '../lib/menu-render';
import { eurosField, parseEuros } from './price';
import { reorder, sortMenu } from './menu-order';
import { busy, confirmer, el, errorMessage, toast } from './dom';

export interface AdminMenuItem {
  id: number;
  category: Category;
  name: string;
  description: string | null;
  price_cents: number;
  moments: Moment[];
  signature: boolean;
  vegetarian: boolean;
  homemade: boolean;
  visible: boolean;
  position: number;
}

const MOMENTS: { key: Moment; label: string }[] = [
  { key: 'brunch', label: 'Brunch' },
  { key: 'coffee', label: 'Coffee shop' },
  { key: 'soir', label: 'Le soir' },
];
const FLAGS: { key: 'signature' | 'vegetarian' | 'homemade'; label: string }[] = [
  { key: 'signature', label: 'Signature' },
  { key: 'vegetarian', label: 'Végétarien' },
  { key: 'homemade', label: 'Fait maison' },
];
const COLUMNS = 'id, category, name, description, price_cents, moments, signature, vegetarian, homemade, visible, position';

let uid = 0;

export function initMenu(sb: SupabaseClient, root: HTMLElement) {
  const list = root.querySelector<HTMLElement>('[data-carte-liste]')!;
  let items: AdminMenuItem[] = [];
  /** Plat ouvert (id) ou brouillon d'ajout ('new:<catégorie>'). */
  let open: string | null = null;

  const check = (name: string, label: string, checked: boolean, value = 'on') =>
    el('label', { className: 'case' }, el('input', { type: 'checkbox', name, value, checked }), el('span', {}, label));

  /** Formulaire d'un plat existant (item) ou nouveau (category seule). */
  function editor(item: AdminMenuItem | null, category: Category) {
    const id = `plat-${++uid}`;
    const field = (label: string, input: HTMLElement, hint?: string) =>
      el('label', { className: 'champ' }, el('span', { className: 'champ__label' }, label), input, hint ? el('span', { className: 'champ__aide' }, hint) : null);

    const form = el(
      'form',
      { className: 'plat-form', noValidate: true, 'aria-label': item ? `Modifier ${item.name}` : 'Nouveau plat' },
      field('Nom', el('input', { name: 'name', value: item?.name ?? '', required: true, maxLength: 80, autocomplete: 'off', id: `${id}-nom` })),
      field('Description', el('textarea', { name: 'description', rows: 2, maxLength: 300, value: item?.description ?? '' }), 'Facultatif'),
      el(
        'div',
        { className: 'plat-form__ligne' },
        field(
          'Prix (€)',
          el('input', { name: 'price', value: item ? eurosField(item.price_cents) : '', inputMode: 'decimal', placeholder: '11,50', autocomplete: 'off', className: 'champ--prix' }),
        ),
        field(
          'Catégorie',
          el('select', { name: 'category' }, ...CATEGORY_ORDER.map((c) => el('option', { value: c, selected: c === category }, CATEGORY_LABELS[c]))),
        ),
      ),
      el('fieldset', { className: 'cases' }, el('legend', {}, 'Servi au'), ...MOMENTS.map((m) => check('moments', m.label, item ? item.moments.includes(m.key) : true, m.key))),
      el('fieldset', { className: 'cases' }, el('legend', {}, 'Pastilles'), ...FLAGS.map((f) => check(f.key, f.label, item?.[f.key] ?? false))),
      el(
        'label',
        { className: 'interrupteur' },
        el('input', { type: 'checkbox', name: 'visible', checked: item?.visible ?? true, role: 'switch' }),
        el('span', {}, 'Visible sur le site'),
      ),
      el('p', { className: 'erreur', role: 'alert', hidden: true }),
      el(
        'div',
        { className: 'plat-form__actions' },
        el('button', { type: 'submit', className: 'bouton bouton--principal' }, item ? 'Enregistrer' : 'Ajouter à la carte'),
        el('button', { type: 'button', className: 'bouton bouton--discret', 'data-fermer': true }, 'Fermer sans enregistrer'),
        item ? el('button', { type: 'button', className: 'bouton bouton--danger', 'data-supprimer': true }, 'Supprimer ce plat') : null,
      ),
    );

    const err = form.querySelector<HTMLElement>('.erreur')!;
    const fail = (message: string, name?: string) => {
      err.textContent = message;
      err.hidden = false;
      const input = name ? (form.elements.namedItem(name) as HTMLElement | null) : null;
      if (input instanceof HTMLElement) {
        input.setAttribute('aria-invalid', 'true');
        input.focus();
      }
    };
    form.addEventListener('input', (e) => {
      err.hidden = true;
      (e.target as HTMLElement).removeAttribute('aria-invalid');
    });

    form.querySelector('[data-fermer]')!.addEventListener('click', () => {
      open = null;
      render();
    });

    const del = form.querySelector<HTMLButtonElement>('[data-supprimer]');
    del?.addEventListener('click', async () => {
      if (!item) return;
      const ok = await confirmer(
        `Supprimer « ${item.name} » de la carte ?`,
        'Le plat disparaît définitivement. Pour le retirer juste un temps, décochez plutôt « Visible sur le site ».',
        'Oui, supprimer',
      );
      if (!ok) return;
      await busy(del!, async () => {
        const { error } = await sb.from('menu_items').delete().eq('id', item.id);
        if (error) return fail(errorMessage(error));
        items = items.filter((i) => i.id !== item.id);
        open = null;
        render();
        toast(`« ${item.name} » supprimé`);
      });
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const name = String(fd.get('name') ?? '').trim().replace(/\s+/g, ' ');
      const description = String(fd.get('description') ?? '').trim() || null;
      const price = parseEuros(String(fd.get('price') ?? ''));
      const cat = String(fd.get('category')) as Category;
      const moments = fd.getAll('moments').map(String) as Moment[];
      if (!name) return fail('Indiquez le nom du plat.', 'name');
      if (price === null) return fail('Prix non reconnu : écrivez par exemple 11,50', 'price');
      if (!moments.length) return fail('Cochez au moins un moment, sinon le plat n’apparaît nulle part.');
      const row = {
        name,
        description,
        price_cents: price,
        category: cat,
        moments,
        signature: fd.has('signature'),
        vegetarian: fd.has('vegetarian'),
        homemade: fd.has('homemade'),
        visible: fd.has('visible'),
      };
      const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
      await busy(submit, async () => {
        const moved = item && item.category !== cat;
        const position =
          !item || moved ? Math.max(-1, ...items.filter((i) => i.category === cat).map((i) => i.position)) + 1 : item.position;
        const q = item
          ? sb.from('menu_items').update({ ...row, position }).eq('id', item.id).select(COLUMNS)
          : sb.from('menu_items').insert({ ...row, position }).select(COLUMNS);
        const { data, error } = await q;
        if (error || !data?.length) return fail(errorMessage(error, 'Pas enregistré. Réessayez.'));
        const saved = data[0] as AdminMenuItem;
        items = item ? items.map((i) => (i.id === saved.id ? saved : i)) : [...items, saved];
        open = null;
        render();
        toast(item ? `« ${saved.name} » enregistré` : `« ${saved.name} » ajouté à la carte`);
        list.querySelector<HTMLElement>(`[data-plat="${saved.id}"] .plat__ouvrir`)?.focus();
      });
    });

    return form;
  }

  async function move(item: AdminMenuItem, dir: -1 | 1) {
    const changes = reorder(items, item.id, dir);
    if (!changes.length) return;
    const before = items.map((i) => ({ ...i }));
    for (const c of changes) items.find((i) => i.id === c.id)!.position = c.position;
    render();
    list.querySelector<HTMLButtonElement>(`[data-plat="${item.id}"] [data-dir="${dir}"]`)?.focus();
    const results = await Promise.all(changes.map((c) => sb.from('menu_items').update({ position: c.position }).eq('id', c.id)));
    if (results.some((r) => r.error)) {
      items = before;
      render();
      toast('L’ordre n’a pas été enregistré. Réessayez.', 'erreur');
    }
  }

  function row(item: AdminMenuItem, index: number, count: number) {
    const isOpen = open === String(item.id);
    const opener = el(
      'button',
      { type: 'button', className: 'plat__ouvrir', 'aria-expanded': String(isOpen) },
      el('span', { className: 'plat__nom' }, item.name),
      el('span', { className: 'plat__prix' }, formatPrice(item.price_cents)),
      item.visible ? null : el('span', { className: 'pastille pastille--masque' }, 'Masqué'),
    );
    opener.addEventListener('click', () => {
      open = isOpen ? null : String(item.id);
      render();
      if (!isOpen) list.querySelector<HTMLInputElement>(`[data-plat="${item.id}"] input[name="name"]`)?.focus();
    });
    const arrow = (dir: -1 | 1) => {
      const b = el(
        'button',
        { type: 'button', className: 'bouton bouton--fleche', 'data-dir': dir, 'aria-label': `${dir < 0 ? 'Monter' : 'Descendre'} ${item.name}`, disabled: dir < 0 ? index === 0 : index === count - 1 },
        dir < 0 ? '↑' : '↓',
      );
      b.addEventListener('click', () => void move(item, dir));
      return b;
    };
    return el(
      'li',
      { className: `plat${item.visible ? '' : ' plat--masque'}${isOpen ? ' plat--ouvert' : ''}`, 'data-plat': item.id },
      el('div', { className: 'plat__ligne' }, opener, arrow(-1), arrow(1)),
      isOpen ? editor(item, item.category) : null,
    );
  }

  function render() {
    const sorted = sortMenu(items);
    list.replaceChildren(
      ...CATEGORY_ORDER.map((cat) => {
        const inCat = sorted.filter((i) => i.category === cat);
        const draft = open === `new:${cat}`;
        const add = el('button', { type: 'button', className: 'bouton bouton--ajout' }, `Ajouter un plat (${CATEGORY_LABELS[cat]})`);
        add.addEventListener('click', () => {
          open = `new:${cat}`;
          render();
          list.querySelector<HTMLInputElement>(`[data-brouillon="${cat}"] input[name="name"]`)?.focus();
        });
        return el(
          'section',
          { className: 'categorie', 'aria-labelledby': `cat-${cat}` },
          el('h2', { id: `cat-${cat}` }, CATEGORY_LABELS[cat]),
          inCat.length ? el('ul', { className: 'plats', role: 'list' }, ...inCat.map((i, n) => row(i, n, inCat.length))) : null,
          draft ? el('div', { className: 'plat plat--ouvert plat--nouveau', 'data-brouillon': cat }, el('h3', {}, 'Nouveau plat'), editor(null, cat)) : add,
        );
      }),
    );
  }

  return {
    async show() {
      const { data, error } = await sb.from('menu_items').select(COLUMNS);
      if (error) {
        list.replaceChildren(el('p', { className: 'vide' }, 'Impossible de charger la carte. Vérifiez le réseau.'));
        return;
      }
      items = data as AdminMenuItem[];
      render();
    },
  };
}
