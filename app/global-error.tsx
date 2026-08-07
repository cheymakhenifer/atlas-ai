'use client';

/**
 * Dernier filet : erreur survenue dans le layout racine.
 *
 * À ce niveau, `app/error.tsx` ne s'applique plus et aucun style de
 * l'application n'est chargé — le composant doit donc porter son propre
 * `<html>` et ses propres styles en ligne. Sans lui, l'utilisateur verrait
 * l'écran d'erreur brut de Next.js.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="fr">
      <body
        style={{
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
          display: 'flex',
          minHeight: '100vh',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          background: '#FBFBFC',
          color: '#16161A',
        }}
      >
        <div style={{ maxWidth: 380, textAlign: 'center' }}>
          <h1 style={{ fontSize: 21, fontWeight: 650 }}>Atlas est momentanément indisponible</h1>
          <p style={{ color: '#6B6B74', fontSize: 13, marginTop: 8 }}>
            Réessayez dans un instant. Si le problème persiste, contactez le support.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: 18,
              background: '#5A57E0',
              color: '#fff',
              border: 'none',
              borderRadius: 8,
              padding: '9px 14px',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Réessayer
          </button>
          {error.digest ? (
            <p style={{ color: '#A0A0A8', fontSize: 11, marginTop: 12 }}>
              Référence : {error.digest}
            </p>
          ) : null}
        </div>
      </body>
    </html>
  );
}
