import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="page-title">Page introuvable</div>
        <div className="page-sub">Cette page n&apos;existe pas ou a été déplacée.</div>
        <div style={{ marginTop: 18 }}>
          <Link href="/dashboard" className="btn btn-primary">
            Retour au tableau de bord
          </Link>
        </div>
      </div>
    </div>
  );
}
