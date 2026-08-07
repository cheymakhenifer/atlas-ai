interface EmptyStateProps {
  /** Ce que l'utilisateur peut faire pour remplir cet écran. */
  message: string;
}

/** État vide (`.empty-hint`) — affiché tant que Supabase ne renvoie rien. */
export function EmptyState({ message }: EmptyStateProps) {
  return <div className="empty-hint">{message}</div>;
}
