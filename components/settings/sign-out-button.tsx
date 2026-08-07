import { signOut } from '@/lib/actions/auth';

/** Déconnexion : Server Action, aucun JavaScript client requis. */
export function SignOutButton() {
  return (
    <form action={signOut}>
      <button type="submit" className="btn">
        Se déconnecter
      </button>
    </form>
  );
}
