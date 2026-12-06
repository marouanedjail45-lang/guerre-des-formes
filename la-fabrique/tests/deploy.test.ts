// Fichiers de mise en ligne : Netlify, Supabase CLI, package.json.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const pkg = JSON.parse(read('package.json')) as {
  engines?: { node?: string };
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
};

describe('netlify.toml', () => {
  const toml = read('netlify.toml');
  it('construit avec npm run build, publie dist, Node 22', () => {
    expect(toml).toMatch(/\[build\][^[]*command = "npm run build"/);
    expect(toml).toMatch(/\[build\][^[]*publish = "dist"/);
    expect(toml).toMatch(/\[build\.environment\][^[]*NODE_VERSION = "22"/);
  });
});

describe('package.json', () => {
  it('exige Node 22.23.4 au moins', () => expect(pkg.engines?.node).toBe('>=22.23.4'));
  it('PGlite ne sert qu’aux tests', () => {
    expect(pkg.dependencies).not.toHaveProperty('@electric-sql/pglite');
    expect(pkg.devDependencies).toHaveProperty('@electric-sql/pglite');
  });
});

describe('supabase/config.toml', () => {
  it('reserve et cancel acceptent les appels publics (verify_jwt = false)', () => {
    const toml = read('supabase/config.toml');
    expect(toml).toMatch(/\[functions\.reserve\]\s*\nverify_jwt = false/);
    expect(toml).toMatch(/\[functions\.cancel\]\s*\nverify_jwt = false/);
  });
});
