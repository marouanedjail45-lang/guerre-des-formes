// Contenu des e-mails (client et restaurant). HTML simple, styles en ligne, texte brut en parallèle.
import { frDate, frParty, frTime } from './format.ts';
import { RESTAURANT } from './restaurant.ts';

export interface ReservationInfo {
  day: string;
  slot: string;
  party: number;
  name: string;
  email: string;
  phone?: string | null;
  note?: string | null;
}

export interface Email {
  subject: string;
  html: string;
  text: string;
}

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const address = `${RESTAURANT.streetAddress}, ${RESTAURANT.postalCode} ${RESTAURANT.addressLocality}`;
const when = (r: ReservationInfo) => `${frDate(r.day)} à ${frTime(r.slot)}`;

function layout(title: string, inner: string): string {
  return `<!doctype html><html lang="fr"><body style="margin:0;padding:24px;background:#fff8ee;color:#2b2420;font-family:Nunito,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.55">
<div style="max-width:520px;margin:0 auto;background:#fffdf8;border:3px solid #2b2420;border-radius:18px;padding:24px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.25">${esc(title)}</h1>
${inner}
<p style="margin:24px 0 0;color:#5a4d45;font-size:14px">${esc(RESTAURANT.name)} · ${esc(address)}</p>
</div></body></html>`;
}

function recapHtml(r: ReservationInfo): string {
  const row = (k: string, v: string) =>
    `<tr><td style="padding:4px 16px 4px 0;color:#5a4d45">${k}</td><td style="padding:4px 0;font-weight:700">${esc(v)}</td></tr>`;
  return `<table role="presentation" style="border-collapse:collapse;margin:0 0 16px">
${row('Date', frDate(r.day))}${row('Heure', frTime(r.slot))}${row('Couverts', frParty(r.party))}${row('Adresse', address)}
</table>`;
}

const recapText = (r: ReservationInfo) =>
  `Date : ${frDate(r.day)}\nHeure : ${frTime(r.slot)}\nCouverts : ${frParty(r.party)}\nAdresse : ${address}`;

export function confirmationEmail(r: ReservationInfo, cancelUrl: string): Email {
  const hello = `Bonjour ${r.name},`;
  return {
    subject: `Votre table est réservée · ${RESTAURANT.name}`,
    html: layout(
      'Votre table est réservée',
      `<p style="margin:0 0 12px">${esc(hello)}</p>
<p style="margin:0 0 16px">C’est noté, on vous attend ${esc(when(r))}.</p>
${recapHtml(r)}
${r.note ? `<p style="margin:0 0 16px">Votre message : <em style="white-space:pre-wrap">${esc(r.note)}</em></p>` : ''}
<p style="margin:0 0 16px">Les pancakes japonais sont cuits à la commande : comptez une vingtaine de minutes.</p>
<p style="margin:0">Un empêchement ? <a href="${esc(cancelUrl)}" style="color:#2b2420;font-weight:700">Annuler ma réservation</a>, la table sera libérée pour quelqu’un d’autre.</p>`,
    ),
    text: `${hello}

C’est noté, on vous attend ${when(r)}.

${recapText(r)}${r.note ? `\nVotre message : ${r.note}` : ''}

Les pancakes japonais sont cuits à la commande : comptez une vingtaine de minutes.

Un empêchement ? Annulez ici, la table sera libérée pour quelqu’un d’autre :
${cancelUrl}

${RESTAURANT.name}`,
  };
}

export function restaurantNotice(r: ReservationInfo): Email {
  const lines: [string, string][] = [
    ['Nom', r.name],
    ['E-mail', r.email],
    ...(r.phone ? [['Téléphone', r.phone] as [string, string]] : []),
    ...(r.note ? [['Note', r.note] as [string, string]] : []),
  ];
  const title = `Nouvelle réservation : ${when(r)}, ${frParty(r.party)}`;
  return {
    subject: title,
    html: layout(
      title,
      `${recapHtml(r)}<table role="presentation" style="border-collapse:collapse">${lines
        .map(([k, v]) => `<tr><td style="padding:4px 16px 4px 0;color:#5a4d45;vertical-align:top">${k}</td><td style="padding:4px 0;font-weight:700;white-space:pre-wrap">${esc(v)}</td></tr>`)
        .join('')}</table>`,
    ),
    text: `${title}\n\n${recapText(r)}\n\n${lines.map(([k, v]) => `${k} : ${v}`).join('\n')}`,
  };
}

export function cancellationEmail(r: ReservationInfo): Email {
  const hello = `Bonjour ${r.name},`;
  return {
    subject: `Votre réservation est annulée · ${RESTAURANT.name}`,
    html: layout(
      'Votre réservation est annulée',
      `<p style="margin:0 0 12px">${esc(hello)}</p>
<p style="margin:0 0 16px">Votre réservation du ${esc(when(r))} (${esc(frParty(r.party))}) est bien annulée. Merci de nous avoir prévenus !</p>
<p style="margin:0">À bientôt pour un pancake, peut-être.</p>`,
    ),
    text: `${hello}

Votre réservation du ${when(r)} (${frParty(r.party)}) est bien annulée. Merci de nous avoir prévenus !

À bientôt pour un pancake, peut-être.

${RESTAURANT.name} · ${address}`,
  };
}

/** Annulation faite par le client depuis son lien : prévient le restaurant. */
export function restaurantCancelNotice(r: ReservationInfo): Email {
  const lines: [string, string][] = [
    ['Nom', r.name],
    ...(r.email ? [['E-mail', r.email] as [string, string]] : []),
    ...(r.phone ? [['Téléphone', r.phone] as [string, string]] : []),
  ];
  const title = `Annulation · ${frDate(r.day)} ${frTime(r.slot)} · ${frParty(r.party)} · ${r.name}`;
  return {
    subject: title,
    html: layout(
      title,
      `<p style="margin:0 0 16px">Cette réservation vient d’être annulée par le client : la table est de nouveau libre en ligne.</p>
${recapHtml(r)}<table role="presentation" style="border-collapse:collapse">${lines
        .map(([k, v]) => `<tr><td style="padding:4px 16px 4px 0;color:#5a4d45;vertical-align:top">${k}</td><td style="padding:4px 0;font-weight:700">${esc(v)}</td></tr>`)
        .join('')}</table>`,
    ),
    text: `${title}\n\nCette réservation vient d’être annulée par le client : la table est de nouveau libre en ligne.\n\n${recapText(r)}\n\n${lines.map(([k, v]) => `${k} : ${v}`).join('\n')}`,
  };
}
