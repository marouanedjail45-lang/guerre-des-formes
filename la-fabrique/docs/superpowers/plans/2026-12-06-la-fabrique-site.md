# La Fabrique — Site + réservations — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One-page site for La Fabrique (coffee shop, Saint-Étienne) with menu, live open status, a capacity-safe reservation system and a private manager space.

**Architecture:** Astro static site (all code in `la-fabrique/`). Supabase Postgres holds reservations, closures, settings and menu; booking rules live in SQL functions (atomic capacity check under an advisory lock). Two Supabase Edge Functions (`reserve`, `cancel`) call those SQL functions with the service role and send e-mails through Resend. The manager space is a client-side page using Supabase Auth + RLS.

**Tech Stack:** Node 22, Astro 7, TypeScript, Vitest 5, PGlite 0.6 (runs the real SQL migrations in tests), @supabase/supabase-js 2, Fontsource (Mochiy Pop One, Nunito), Playwright (preinstalled), Deno for Edge Functions, Resend, Netlify.

**Spec:** `la-fabrique/docs/superpowers/specs/2026-12-06-la-fabrique-site-design.md`

## Global Constraints

- All user-facing copy in French. Timezone for every date/time computation: `Europe/Paris`.
- Address: 15 rue Honoré de Balzac, 42000 Saint-Étienne.
- Hours: Mon closed · Tue–Fri coffee shop 16:00–19:00, soir 19:00–22:30 · Sat–Sun brunch 11:00–15:00, soir 17:00–23:00.
- Bookable services: `brunch`, `soir` only. Coffee shop: walk-in.
- Slots every 30 min; last slot = closing − 60 min (brunch 14:00, soir weekday 21:30, soir weekend 22:00).
- Occupancy: brunch 90 min, soir 120 min.
- Capacity: concurrent covers ≤ `settings.online_capacity` (default 18). Party size 1..`settings.max_party` (default 8).
- Booking window: ≥ 2 h before slot, ≤ 60 days ahead.
- No paid service beyond the domain; no third-party tracking; fonts self-hosted.
- Palette tokens (CSS custom properties): `--creme #FFF8EE`, `--sakura #F6B8C8`, `--sakura-fonce #E07A98`, `--calico #F4A26B`, `--encre #2B2420`, `--ciel #CFE8FA`. Text on colored backgrounds must reach WCAG AA.
- Animations disabled under `prefers-reduced-motion: reduce`.
- Starter menu = spec §8 verbatim (names, prices, which moment).

## Review Focus

1. Two guests booking the last seats at the same instant → exactly one succeeds (test in Task 2: two sequential `create_reservation` calls whose sum exceeds capacity; the lock guarantees ordering in production).
2. A reservation whose occupancy overlaps a later booking only partially (e.g. 19:00×10 then 20:30×10 at soir) → 20:30 refused if 19:00 still occupies until 21:00 (Task 2 test).
3. Booking on a closed day/service, a Monday, or 15:30 on Saturday → refused with a clear French message (Task 2 + Task 1 tests).
4. Cancel link opened twice or with a forged token → idempotent / "lien invalide", never cancels another booking (Task 2 test).
5. Open-status around boundaries and timezone (Sunday 23:05 Paris, DST change night) → "Fermé · Ouvre mardi à 16h" (Task 1 tests).

---

## File Structure

```
la-fabrique/
  package.json, astro.config.mjs, tsconfig.json, vitest.config.ts, .env.example
  src/lib/schedule.ts         # hours, services, slots, open status (pure)
  src/lib/supabase.ts         # browser client factory
  src/lib/booking-client.ts   # calls availability + reserve/cancel endpoints
  src/data/menu.json          # starter menu (seed + build-time fallback)
  src/components/*.astro      # Header, Hero, Pancakes, Moments, Menu, FaitMaison, Galerie, Infos, Reservation, Footer, Chat (mascot)
  src/layouts/Base.astro      # <head>, SEO, JSON-LD, fonts
  src/styles/global.css
  src/scripts/{status,menu,reservation,petales}.ts
  src/pages/index.astro, annulation.astro, mentions-legales.astro, confidentialite.astro, gerant.astro
  src/admin/*.ts              # manager space modules
  public/ (favicon.svg, logo.png, og.jpg, robots.txt)
  supabase/migrations/0001_schema.sql, 0002_booking.sql, 0003_admin.sql
  supabase/seed.sql           # generated from menu.json
  supabase/functions/_shared/{emails.ts,cors.ts}, reserve/index.ts, cancel/index.ts
  scripts/gen-seed.ts
  tests/*.test.ts, e2e/*.spec.ts
```

---

### Task 1: Scaffold + schedule logic

**Files:** Create project config files; `src/lib/schedule.ts`; Test `tests/schedule.test.ts`

**Interfaces — Produces:**
```ts
export type Service = 'brunch' | 'coffee' | 'soir';
export interface ServiceWindow { service: Service; open: string; close: string } // 'HH:MM'
export const OCCUPANCY_MIN: Record<'brunch'|'soir', number>; // {brunch:90, soir:120}
export function windowsFor(date: string /* YYYY-MM-DD */): ServiceWindow[];
export function slotsFor(date: string, service: 'brunch'|'soir'): string[]; // ['11:00',…,'14:00']
export function parisNow(d?: Date): { date: string; time: string }; // Intl, Europe/Paris
export function openStatus(d: Date): { open: boolean; label: string };
```

- [ ] **Step 1:** `npm create astro@latest` (minimal, TS strict) in `la-fabrique/`; add `vitest`, `@electric-sql/pglite`, `@supabase/supabase-js`, `@fontsource/mochiy-pop-one`, `@fontsource-variable/nunito`, `tsx`. Scripts: `dev`, `build`, `preview`, `test` (`vitest run`), `e2e` (`playwright test --trace off`), `seed` (`tsx scripts/gen-seed.ts`).
- [ ] **Step 2: Failing tests** in `tests/schedule.test.ts`:
  - `windowsFor('2026-12-07')` (Monday) → `[]`
  - `windowsFor('2026-12-08')` → `[{coffee,'16:00','19:00'},{soir,'19:00','22:30'}]`
  - `windowsFor('2026-12-12')` → `[{brunch,'11:00','15:00'},{soir,'17:00','23:00'}]`
  - `slotsFor('2026-12-12','brunch')` → `['11:00','11:30','12:00','12:30','13:00','13:30','14:00']`
  - `slotsFor('2026-12-08','soir')` last `'21:30'`; `slotsFor('2026-12-13','soir')` first `'17:00'` last `'22:00'`; `slotsFor('2026-12-08','brunch')` → `[]`
  - `openStatus(new Date('2026-12-08T16:30:00+01:00'))` → `{open:true,label:'Ouvert · Coffee shop jusqu’à 19h'}`
  - `openStatus(new Date('2026-12-13T22:05:00Z'))` (Sun 23:05 Paris) → `{open:false,label:'Fermé · Ouvre mardi à 16h'}`
  - `openStatus(new Date('2026-12-12T14:10:00Z'))` (Sat 15:10) → `label:'Fermé · Réouvre à 17h'`
  - `openStatus(new Date('2026-12-12T10:00:00Z'))` (Sat 11:00) → `label:'Ouvert · Brunch jusqu’à 15h'`
  - DST: `parisNow(new Date('2027-03-28T01:30:00Z')).time === '03:30'`
- [ ] **Step 3:** Run `npm test` → FAIL (module missing).
- [ ] **Step 4:** Implement. Hours label format: `16h`, `22h30`. Day names in French; "demain" when next opening is tomorrow, otherwise weekday name.
- [ ] **Step 5:** `npm test` → PASS. Commit `feat(la-fabrique): scaffold + horaires`.

### Task 2: Database schema + booking functions (tested with PGlite)

**Files:** `supabase/migrations/0001_schema.sql`, `0002_booking.sql`; Test `tests/db.test.ts` with helper `tests/pg.ts` (`makeDb(): Promise<PGlite>` that stubs `auth` schema — `auth.uid()` returning a settable GUC `test.uid` — and `anon`/`authenticated`/`service_role` roles, then applies migrations in order).

**Interfaces — Produces (SQL):**
- Tables: `settings(id int pk check id=1, online_capacity int default 18, max_party int default 8)`; `closures(id, day date, service text null check in ('brunch','soir'), reason text)`; `reservations(id uuid pk, day date, slot time, service text, party int, name, email, phone, note, status text default 'confirmed' check in ('confirmed','cancelled','arrived','no_show'), cancel_token uuid default gen_random_uuid() unique, source text default 'web', created_at timestamptz)`; `menu_items(id, category text check in ('boissons','sucre','entrees','plats','desserts'), name, description, price_cents int, moments text[], signature bool, vegetarian bool, homemade bool, visible bool default true, position int)`; `admins(user_id uuid pk)`.
- `service_slots(p_day date, p_service text) returns setof time` — mirrors `slotsFor`.
- `get_availability(p_day date, p_party int) returns table(service text, slot time, remaining int)` — only slots with remaining ≥ p_party, not closed, within window rules.
- `create_reservation(p_day date, p_slot time, p_party int, p_name text, p_email text, p_phone text, p_note text, p_source text default 'web') returns table(id uuid, cancel_token uuid)` — takes `pg_advisory_xact_lock(hashtext(p_day::text))`, validates, raises with SQLSTATE `P0001` and French message on failure.
- `cancel_reservation(p_token uuid) returns table(id uuid, day date, slot time, already boolean)` — raises `P0001 'Lien d’annulation invalide.'` if unknown.
- `now_paris()` wrapper so tests can override with GUC `test.now`.

Peak-occupancy algorithm (in `create_reservation` and `get_availability`): for candidate interval `[s, s+dur)`, check points = `s` plus every existing confirmed/arrived start in `(s, s+dur)`; at each point, sum parties of reservations whose `[start, start+their_dur)` contains it; max + p_party ≤ capacity. `dur` from service (90/120).

- [ ] **Step 1: Failing tests** `tests/db.test.ts`:
  - `service_slots` for a Saturday brunch equals `slotsFor(...)` from Task 1 for every service of 14 consecutive days (proves TS/SQL agree).
  - Booking 18 at Sat 12:00 brunch succeeds; then 1 at 12:30 → error `Plus assez de places à cette heure.`; 1 at 13:30 → succeeds (12:00 occupies until 13:30).
  - Soir: 10 at 19:00 then 10 at 20:30 → refused; 10 at 21:00 → OK.
  - Party 9 → `Au-delà de 8 personnes, appelez-nous.`; Monday → `Nous sommes fermés ce jour-là.`; 15:30 Saturday → `Créneau indisponible.`; closure row for that day+service → `Nous sommes fermés ce jour-là.`; slot within 2 h of `test.now` → `Réservation possible jusqu’à 2h avant.`; 61 days ahead → `Réservation possible jusqu’à 60 jours à l’avance.`
  - `online_capacity=14` → booking 15 refused.
  - `get_availability` after a booking of 18 at 12:00 omits 11:00…13:00 for party 1 and shows 13:30.
  - Cancel: valid token → status cancelled, seats freed; same token again → `already=true`; random uuid → error `Lien d’annulation invalide.`
  - RLS: as `anon`, `select * from reservations` returns 0 rows; `select from menu_items` returns visible rows only; insert into reservations denied.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Write migrations (RLS enabled on all tables; booking functions `security definer`, `set search_path = public`, `grant execute` on `get_availability` to `anon`; `create_reservation`/`cancel_reservation` granted to `service_role` only). **Step 4:** Run → PASS. **Step 5:** Commit `feat(la-fabrique): base de données et règles de réservation`.

### Task 3: Menu data + seed

**Files:** `src/data/menu.json`, `scripts/gen-seed.ts`, `supabase/seed.sql` (generated); Test `tests/menu.test.ts`

**Interfaces — Produces:** `MenuItem` type in `src/lib/menu.ts` (`{category, name, description, price_cents, moments: ('brunch'|'coffee'|'soir')[], signature, vegetarian, homemade}`), `formatPrice(cents): string` → `'11,50 €'`, `groupMenu(items, moment?)`.

- [ ] **Step 1: Failing tests:** menu.json has 4 mocktails at 650, 4 cafés gourmands at 550, 3 signature pancakes priced 1150–1250, 3 Korean toasts at 950, Bœuf bourguignon 1850; every item has ≥1 moment; `formatPrice(1150)==='11,50 €'`; `gen-seed` output loaded into PGlite (after migrations) yields the same item count.
- [ ] **Step 2–4:** Write menu.json from spec §8 (descriptions short, appetizing, French), implement, pass. **Step 5:** Commit.

### Task 4: Visual identity + layout

**Files:** `src/styles/global.css`, `src/layouts/Base.astro`, `src/components/Chat.astro`, `src/components/Header.astro`, `public/favicon.svg`, `public/logo.png` (copy of `assets/logo-original.png`, resized ≤1200px, WebP + PNG).

- [ ] Mascot: inline SVG reproducing the logo cat (white head, orange patch left ear, pink inner ears, black outline, `ω` mouth, blush, paws over a line). Props: `pose: 'peek' | 'face'`, `size`. Used peeking over section tops.
- [ ] Base.astro: lang `fr`, title `La Fabrique · Pancakes japonais & fait maison · Saint-Étienne`, meta description, Open Graph (`og.jpg` 1200×630 from logo), JSON-LD `Restaurant` (address, geo, `openingHoursSpecification` matching Global Constraints, `servesCuisine`, `acceptsReservations: true`, `hasMenu: '/#carte'`). Add `@astrojs/sitemap` and `public/robots.txt` (disallow `/gerant`).
- [ ] Header: logo + nav (Carte, Horaires, Réserver) + sticky bottom "Réserver 🐾" bar on mobile (<720px).
- [ ] Verify: `npm run build` passes; a vitest test parses `dist/index.html` and checks the JSON-LD hours equal `windowsFor` for a full week. Commit.

### Task 5: Public page sections

**Files:** `src/components/{Hero,Pancakes,Moments,Menu,FaitMaison,Galerie,Infos,Footer}.astro`, `src/scripts/{status,menu,petales}.ts`, `src/pages/{index,mentions-legales,confidentialite}.astro`

- [ ] Hero: sky gradient, logo, tagline `Pancakes japonais fluffy & fait maison`, live status pill (`status.ts` calls `openStatus(new Date())`, refreshes every minute), CTA `Réserver une table`. Petals: ≤14 CSS-animated petals created by `petales.ts`, none under reduced motion.
- [ ] Pancakes: the 3 signature pancakes from menu.json with photo placeholders (illustrated SVG cards until photos arrive) and the line `Cuits à la commande, soufflés et tremblotants — comptez une vingtaine de minutes.`
- [ ] Moments: 3 cards Brunch / Coffee shop / Le soir with hours from `windowsFor`.
- [ ] Menu (`id="carte"`): build-time render from menu.json grouped by category; tabs Brunch / Coffee shop / Le soir filter by `moments` (`menu.ts`, keyboard-accessible `role="tablist"`); at runtime, if Supabase env is set, fetch `menu_items` (visible, ordered) and re-render — failures keep the static render. Badges: Signature, Végé, Maison.
- [ ] FaitMaison, Galerie (6 placeholder tiles), Infos (hours table, address, OpenStreetMap iframe, phone/Instagram from `src/data/contact.json` with placeholder values flagged `TODO_GERANT`), Footer (legal links, discreet `Espace gérant`).
- [ ] Legal pages with restaurant placeholders; privacy page states data kept for reservations only, deleted 12 months after visit.
- [ ] Verify: vitest test on built HTML — sections `#accueil,#pancakes,#moments,#carte,#fait-maison,#galerie,#infos,#reserver` exist; every menu.json item name appears. Commit.

### Task 6: Reservation flow

**Files:** `src/components/Reservation.astro`, `src/scripts/reservation.ts`, `src/lib/booking-client.ts`, `src/lib/supabase.ts`, `src/pages/annulation.astro`, `supabase/functions/_shared/{emails.ts,cors.ts}`, `supabase/functions/reserve/index.ts`, `supabase/functions/cancel/index.ts`; Tests `tests/emails.test.ts`, `tests/booking-client.test.ts`

**Interfaces:**
- `booking-client.ts`: `getAvailability(day, party): Promise<{service, slot, remaining}[]>` (RPC `get_availability`), `reserve(input: ReserveInput): Promise<{ok:true, id} | {ok:false, message}>` (POST `${SUPABASE_URL}/functions/v1/reserve`), `cancel(token): Promise<{ok, already?, message?}>`.
- `ReserveInput = {day, slot, party, name, email, phone, note, consent: true, website: '' /* honeypot */}`.
- `emails.ts`: `confirmationEmail(r, cancelUrl): {subject, html, text}`, `restaurantNotice(r): {...}`, `cancellationEmail(r)`.
- Edge `reserve`: validates (email regex, phone ≥ 10 digits, consent, honeypot empty, rate limit 5/hour/IP via in-memory map), calls `create_reservation`, sends both e-mails via Resend (`RESEND_API_KEY`, `MAIL_FROM`, `RESTAURANT_EMAIL`, `SITE_URL`), returns `{ok, id}`; SQL `P0001` → 409 `{ok:false, message}`. E-mail failure does not undo the booking (logged).
- Edge `cancel`: calls `cancel_reservation`, sends cancellation e-mail unless `already`.

- [ ] **Step 1: Failing tests:** `confirmationEmail` subject `Votre table est réservée · La Fabrique`, html contains formatted date `samedi 12 décembre`, `12h00`, `2 personnes`, address, cancel URL; `booking-client.reserve` maps a 409 body to `{ok:false,message}` (fetch mocked).
- [ ] **Step 2–4:** Implement. Form UX: steps on one card — party (1–8 stepper + "Plus de 8 ? Appelez-nous"), date (next 60 days, Mondays/closed disabled), slot chips grouped Brunch / Le soir loaded from `getAvailability`, details, consent, submit → success card with the mascot `face` pose and recap. `annulation.astro?t=<token>` asks confirmation then calls `cancel`.
- [ ] **Step 5:** Commit.

### Task 7: Manager space

**Files:** `src/pages/gerant.astro` (`noindex`), `src/admin/{auth,reservations,closures,settings,menu}.ts`, `supabase/migrations/0003_admin.sql`; Test `tests/admin-rls.test.ts`

- [ ] **0003_admin.sql:** `is_admin()` = exists in `admins` for `auth.uid()`; RLS policies giving admins select/insert/update on `reservations`, all on `closures`, `menu_items`, update on `settings`; `admin_add_reservation(...)` wrapper around `create_reservation` with `source='telephone'` and `p_check_window=false` (no 2 h/60 d rule), executable by `authenticated` only when `is_admin()`.
- [ ] **Failing tests:** as authenticated non-admin → 0 reservations visible, menu update denied; as admin → sees all, can cancel, add closure, change price, `admin_add_reservation` still refuses overcapacity.
- [ ] UI (mobile first): login (email+password, Supabase Auth); tabs **Aujourd’hui** (per service: list with time, name, party, phone link, note, buttons Arrivé / Pas venu / Annuler; header `12 / 18 couverts`), **À venir** (14 days grouped by day), **Ajouter** (phone booking), **Fermetures** (add/remove day or service), **Carte** (inline edit name/description/price/moments/visible, add item, reorder up/down), **Réglages** (capacity, max party).
- [ ] Commit.

### Task 8: End-to-end checks + polish

**Files:** `playwright.config.ts`, `e2e/site.spec.ts`, `e2e/reservation.spec.ts`

- [ ] `site.spec.ts` (preview build, iPhone 13 + desktop): hero visible, status pill text matches `/^(Ouvert|Fermé) · /`, menu tab "Le soir" shows Bœuf bourguignon and hides Korean toast, sticky Réserver bar scrolls to `#reserver`, no horizontal scroll at 375px, no console errors.
- [ ] `reservation.spec.ts`: Supabase calls intercepted with `page.route` (availability fixture; reserve → 200 then 409) → success card shows recap; 409 shows the French message and reloads slots.
- [ ] Accessibility: axe-free manual pass — all images have alt, focus visible, contrast of `--encre` on `--sakura` ≥ 4.5 (vitest contrast check on tokens).
- [ ] Screenshots (deviceScaleFactor 2) of mobile + desktop sent to the manager. Commit.

### Task 9: Mise en ligne (needs the manager)

- [ ] Manager: buy domain, create Supabase, Netlify, Resend accounts (or connect via connectors), give phone/Instagram/reception e-mail.
- [ ] Apply migrations + seed (Supabase MCP `apply_migration`), deploy edge functions with secrets, create manager auth user + `admins` row.
- [ ] Netlify site from GitHub, base dir `la-fabrique`, env `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`; DNS + Resend domain verification.
- [ ] Live test: real booking + cancel on the production URL; delete the test booking.
