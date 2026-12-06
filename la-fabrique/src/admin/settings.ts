// Réglages : capacité en ligne et taille max de groupe (table settings, ligne id = 1).
import type { SupabaseClient } from '@supabase/supabase-js';
import { busy, errorMessage, toast } from './dom';

export interface Settings {
  online_capacity: number;
  max_party: number;
}

/** Réglages courants, partagés par les autres onglets (couverts / 18, taille max…). */
export const settings: Settings = { online_capacity: 18, max_party: 8 };

export async function loadSettings(sb: SupabaseClient): Promise<Settings> {
  const { data, error } = await sb.from('settings').select('online_capacity, max_party').eq('id', 1).single();
  if (error) throw error;
  Object.assign(settings, data);
  return settings;
}

export function initSettings(sb: SupabaseClient, form: HTMLFormElement, onChange: () => void): { show: () => Promise<void> } {
  const capacity = form.elements.namedItem('online_capacity') as HTMLInputElement;
  const maxParty = form.elements.namedItem('max_party') as HTMLInputElement;
  const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!;

  // Boutons − / + autour des champs numériques.
  for (const b of form.querySelectorAll<HTMLButtonElement>('[data-pas]')) {
    b.addEventListener('click', () => {
      const input = form.elements.namedItem(b.dataset.champ!) as HTMLInputElement;
      const next = (Number(input.value) || 0) + Number(b.dataset.pas);
      input.value = String(Math.min(Number(input.max), Math.max(Number(input.min), next)));
    });
  }

  const fill = () => {
    capacity.value = String(settings.online_capacity);
    maxParty.value = String(settings.max_party);
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const c = Number(capacity.value);
    const m = Number(maxParty.value);
    if (!Number.isInteger(c) || c < 0 || c > 200) return toast('Capacité : un nombre entre 0 et 200.', 'erreur');
    if (!Number.isInteger(m) || m < 1 || m > 50) return toast('Taille max : un nombre entre 1 et 50.', 'erreur');
    await busy(submit, async () => {
      const { data, error } = await sb.from('settings').update({ online_capacity: c, max_party: m }).eq('id', 1).select('online_capacity, max_party');
      if (error || !data?.length) return toast(errorMessage(error), 'erreur');
      Object.assign(settings, data[0]);
      fill();
      onChange();
      toast('Réglages enregistrés');
    });
  });

  return {
    async show() {
      try {
        await loadSettings(sb);
      } catch (e) {
        toast(errorMessage(e, 'Impossible de charger les réglages.'), 'erreur');
      }
      fill();
    },
  };
}
