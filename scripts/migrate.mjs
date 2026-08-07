#!/usr/bin/env node
/**
 * Lanceur de migrations Atlas.
 *
 * Applique les fichiers de `supabase/migrations/` dans l'ordre, une seule fois
 * chacun, chacun dans sa propre transaction. Un fichier qui échoue est
 * intégralement annulé : la base ne reste jamais à moitié migrée.
 *
 * L'historique est tenu dans `_atlas_migrations`, avec l'empreinte du fichier :
 * si une migration déjà appliquée est modifiée, l'outil le signale au lieu de
 * laisser deux environnements diverger en silence.
 *
 * Prérequis dans .env.local :
 *   SUPABASE_DB_URL=postgresql://postgres.<ref>:<mot-de-passe>@<hôte>:5432/postgres
 *   (Supabase → Project Settings → Database → Connection string → URI)
 *
 * Usage :
 *   node scripts/migrate.mjs           applique les migrations en attente
 *   node scripts/migrate.mjs --status  liste sans rien appliquer
 *   node scripts/migrate.mjs --dry-run vérifie la connexion et le plan
 */

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const MIGRATIONS_DIR = 'supabase/migrations';

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const DIM = '\x1b[2m';
const OFF = '\x1b[0m';

function loadEnvFile(file) {
  try {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
      if (match && !process.env[match[1]]) {
        process.env[match[1]] = match[2].trim().replace(/^["']|["']$/g, '');
      }
    }
  } catch {
    /* absent : on se rabat sur l'environnement */
  }
}

loadEnvFile('.env.local');

const DB_URL = process.env.SUPABASE_DB_URL;

if (!DB_URL) {
  console.error(`
  ${RED}SUPABASE_DB_URL manquant.${OFF}

  Où le trouver :
    Supabase → votre projet → Project Settings → Database
    → Connection string → onglet URI

  Puis, dans .env.local :
    SUPABASE_DB_URL=postgresql://postgres.<ref>:<mot-de-passe>@<hôte>:5432/postgres

  Le mot de passe est celui de la base, pas votre mot de passe de compte.
  Si vous l'avez perdu, la même page permet de le réinitialiser.
`);
  process.exit(2);
}

const statusOnly = process.argv.includes('--status');
const dryRun = process.argv.includes('--dry-run');

/**
 * Adoption d'une base existante.
 *
 * Quand des migrations ont été appliquées à la main avant la mise en place de
 * cet outil, les rejouer serait au mieux inutile, au pire risqué. `--mark-applied`
 * les enregistre comme faites SANS les exécuter. C'est l'opération standard
 * d'adoption d'un schéma préexistant.
 *
 *   node scripts/migrate.mjs --mark-applied 0001_x.sql 0002_y.sql
 */
const markIndex = process.argv.indexOf('--mark-applied');
const markAsApplied =
  markIndex === -1
    ? []
    : process.argv.slice(markIndex + 1).filter((arg) => !arg.startsWith('--'));

function fingerprint(content) {
  return createHash('sha256').update(content, 'utf8').digest('hex').slice(0, 16);
}

const files = readdirSync(MIGRATIONS_DIR)
  .filter((name) => name.endsWith('.sql'))
  .sort();

// Supabase impose TLS. `rejectUnauthorized: false` accepte la chaîne de
// certificats gérée par Supabase, comme le fait leur propre CLI.
const client = new pg.Client({ connectionString: DB_URL, ssl: { rejectUnauthorized: false } });

let applied = 0;
let failed = 0;

try {
  await client.connect();
} catch (error) {
  console.error(`\n  ${RED}Connexion impossible.${OFF} ${error.message}\n`);
  console.error(`  ${DIM}Vérifiez l'hôte, le port et le mot de passe de SUPABASE_DB_URL.${OFF}\n`);
  process.exit(2);
}

try {
  await client.query(`
    create table if not exists public._atlas_migrations (
      name text primary key,
      fingerprint text not null,
      applied_at timestamptz not null default now()
    );
  `);

  const { rows } = await client.query('select name, fingerprint from public._atlas_migrations');
  const history = new Map(rows.map((row) => [row.name, row.fingerprint]));

  console.log(`\n  Migrations Atlas ${DIM}(${files.length} fichier(s))${OFF}\n`);

  for (const name of files) {
    const sql = readFileSync(path.join(MIGRATIONS_DIR, name), 'utf8');
    const hash = fingerprint(sql);
    const known = history.get(name);

    if (known === hash) {
      console.log(`  ${DIM}·${OFF} ${name} ${DIM}déjà appliquée${OFF}`);
      continue;
    }

    if (known && known !== hash) {
      console.log(
        `  ${YELLOW}!${OFF} ${name} ${YELLOW}modifiée après application${OFF}\n` +
          `      ${DIM}Le fichier a changé depuis son exécution. Créez une nouvelle\n` +
          `      migration plutôt que de modifier celle-ci — sinon les environnements\n` +
          `      divergent en silence. Ignorée.${OFF}`,
      );
      continue;
    }

    if (markAsApplied.includes(name)) {
      await client.query(
        'insert into public._atlas_migrations (name, fingerprint) values ($1, $2) on conflict (name) do update set fingerprint = excluded.fingerprint',
        [name, hash],
      );
      console.log(`  ${YELLOW}=${OFF} ${name} ${DIM}marquée appliquée (non exécutée)${OFF}`);
      continue;
    }

    if (statusOnly || dryRun) {
      console.log(`  ${YELLOW}→${OFF} ${name} ${DIM}en attente${OFF}`);
      continue;
    }

    // Chaque migration dans sa propre transaction : un échec n'en laisse
    // aucune à moitié appliquée.
    try {
      await client.query('begin');
      await client.query(sql);
      await client.query(
        'insert into public._atlas_migrations (name, fingerprint) values ($1, $2)',
        [name, hash],
      );
      await client.query('commit');
      applied++;
      console.log(`  ${GREEN}✓${OFF} ${name}`);
    } catch (error) {
      await client.query('rollback');
      failed++;
      console.log(`  ${RED}✗${OFF} ${name}`);
      console.log(`      ${RED}${error.message}${OFF}`);
      if (error.position) {
        const upto = sql.slice(0, Number(error.position));
        console.log(`      ${DIM}ligne ${upto.split('\n').length}${OFF}`);
      }
      break; // on n'enchaîne pas sur une base dans un état inattendu
    }
  }

  if (!statusOnly && !dryRun) {
    console.log(
      `\n  ${applied} appliquée(s), ${failed} en échec.\n`,
    );
  } else {
    console.log('');
  }
} finally {
  await client.end();
}

process.exit(failed === 0 ? 0 : 1);
