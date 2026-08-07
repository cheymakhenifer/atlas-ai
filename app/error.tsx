'use client';

import { useEffect } from 'react';

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * Écran d'erreur d'une page.
 *
 * En production, Next.js REMPLACE le message des erreurs serveur par un texte
 * générique et ne transmet qu'un `digest` — afficher `error.message` donnait
 * donc un encart vide. On affiche un message utile, et le digest, qui est la
 * seule chose permettant de retrouver la trace correspondante dans les logs.
 */
export default function ErrorPage({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    console.error('[atlas] erreur de rendu', { digest: error.digest, message: error.message });
  }, [error]);

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="page-title">Une erreur est survenue</div>
        <div className="page-sub">
          Cette page n’a pas pu s’afficher. Vos données ne sont pas affectées.
        </div>

        <div style={{ marginTop: 18, display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-primary" onClick={reset}>
            Réessayer
          </button>
          <a className="btn" href="/dashboard">
            Tableau de bord
          </a>
        </div>

        {error.digest ? (
          <div className="muted-note">
            Référence à communiquer au support : <code>{error.digest}</code>
          </div>
        ) : null}
      </div>
    </div>
  );
}
