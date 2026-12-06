/// <reference types="vite/client" />
import { PGlite } from '@electric-sql/pglite';

// Migrations lues par Vite (texte brut), appliquées par ordre de nom de fichier.
const MIGRATIONS = import.meta.glob<string>('../supabase/migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/**
 * Stubs de ce que Supabase fournit déjà (rôles, schéma auth, privilèges par défaut).
 * Uniquement pour les tests : jamais dans les migrations.
 */
const SUPABASE_STUBS = `
  create role anon nologin noinherit;
  create role authenticated nologin noinherit;
  create role service_role nologin noinherit bypassrls;

  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create function auth.uid() returns uuid
    language sql stable
    as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;

  grant usage on schema public to anon, authenticated, service_role;
  -- Comme sur Supabase : tout objet créé dans public est ouvert aux trois rôles,
  -- seules la RLS et les revoke explicites protègent.
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

async function buildDb(): Promise<PGlite> {
  const db = await PGlite.create();
  await db.exec(SUPABASE_STUBS);
  const files = Object.keys(MIGRATIONS).sort();
  if (files.length === 0) throw new Error('Aucune migration trouvée dans supabase/migrations');
  for (const f of files) await db.exec(MIGRATIONS[f]);
  return db;
}

let template: Promise<File | Blob> | undefined;

/**
 * Base neuve avec stubs Supabase + migrations appliquées dans l'ordre.
 * Les migrations ne sont jouées qu'une fois par fichier de test ; chaque appel
 * repart d'une copie de ce répertoire de données.
 */
export async function makeDb(): Promise<PGlite> {
  template ??= buildDb().then(async (db) => {
    const dump = await db.dumpDataDir('none');
    await db.close();
    return dump;
  });
  return PGlite.create({ loadDataDir: await template });
}
