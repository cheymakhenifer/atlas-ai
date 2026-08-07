import { LoginForm } from '@/components/auth/login-form';

interface LoginPageProps {
  searchParams: { redirectTo?: string };
}

export default function LoginPage({ searchParams }: LoginPageProps) {
  const redirectTo = searchParams.redirectTo?.startsWith('/')
    ? searchParams.redirectTo
    : '/dashboard';

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="brand" style={{ padding: '0 0 18px' }}>
          <div className="brand-mark" />
          <div>
            <div className="brand-name">Atlas AI</div>
            <div className="brand-sub">Operating System IA</div>
          </div>
        </div>

        <div className="section-title">Connexion</div>
        <div className="page-sub">Accédez à vos agents et à vos organisations.</div>

        <LoginForm redirectTo={redirectTo} />
      </div>
    </div>
  );
}
