import { NextResponse } from 'next/server';

import { env } from '@/lib/env';
import { isEngineConfigured } from '@/lib/env.server';

/**
 * Sonde de disponibilité, pour la supervision externe.
 *
 * Vérifie que l'application répond ET que la base est joignable — un serveur
 * qui répond mais dont la base est tombée n'est pas « en bonne santé ».
 *
 * N'expose aucun secret ni aucune donnée client : uniquement des booléens.
 * Volontairement non authentifiée, comme l'exigent les outils de supervision.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const startedAt = Date.now();

  let databaseOk = false;
  try {
    // Vraie requête de table plutôt que la racine de l'API : celle-ci répond
    // 401 même quand tout va bien, ce qui produisait un faux négatif. Une
    // lecture sur `organisations` traverse toute la chaîne — PostgREST,
    // Postgres, RLS — et renvoie une liste vide pour un appelant anonyme.
    const response = await fetch(`${env.supabaseUrl}/rest/v1/organisations?select=id&limit=1`, {
      headers: {
        apikey: env.supabaseAnonKey,
        Authorization: `Bearer ${env.supabaseAnonKey}`,
      },
      signal: AbortSignal.timeout(5000),
    });
    databaseOk = response.ok;
  } catch {
    databaseOk = false;
  }

  const healthy = databaseOk;

  return NextResponse.json(
    {
      status: healthy ? 'ok' : 'degraded',
      database: databaseOk,
      engine_configured: isEngineConfigured(),
      latency_ms: Date.now() - startedAt,
      checked_at: new Date().toISOString(),
    },
    { status: healthy ? 200 : 503 },
  );
}
