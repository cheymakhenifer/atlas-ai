/**
 * Champ de recherche de l'en-tête. Visuel uniquement pour l'instant :
 * la recherche globale sera branchée avec les workflows.
 */
export function SearchField() {
  return (
    <div className="search">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
        <circle cx="11" cy="11" r="7" />
        <path d="M21 21l-4-4" />
      </svg>
      Rechercher…
    </div>
  );
}
