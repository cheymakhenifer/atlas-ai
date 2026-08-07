'use client';

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="page-title">Une erreur est survenue</div>
        <div className="page-sub">{error.message}</div>
        <div style={{ marginTop: 18 }}>
          <button type="button" className="btn btn-primary" onClick={reset}>
            Réessayer
          </button>
        </div>
      </div>
    </div>
  );
}
