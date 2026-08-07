import type { AgentStatus, TagTone, TaskStatus } from '@/types';

const currencyFormatters = new Map<string, Intl.NumberFormat>();

/** Formate un montant stocké en centimes. */
export function formatAmount(amountCents: number, currency = 'EUR'): string {
  let formatter = currencyFormatters.get(currency);
  if (!formatter) {
    formatter = new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    });
    currencyFormatters.set(currency, formatter);
  }
  return formatter.format(amountCents / 100);
}

/** « Il y a 12 min », « Il y a 3 h », « Il y a 2 j ». */
export function formatRelativeTime(isoDate: string, now: Date = new Date()): string {
  const diffMs = now.getTime() - new Date(isoDate).getTime();
  const minutes = Math.round(diffMs / 60_000);

  if (minutes < 1) return "À l'instant";
  if (minutes < 60) return `Il y a ${minutes} min`;

  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Il y a ${hours} h`;

  const days = Math.round(hours / 24);
  return `Il y a ${days} j`;
}

/** « Jeudi 6 août ». */
export function formatLongDate(date: Date = new Date()): string {
  const formatted = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

/** « 10h30 ». */
export function formatTime(isoDate: string): string {
  return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' })
    .format(new Date(isoDate))
    .replace(':', 'h');
}

/** Classe CSS du tag correspondant à une tonalité stockée en base. */
export function tagClassName(tone: TagTone): string {
  switch (tone) {
    case 'red':
      return 'tag tag-red';
    case 'amber':
      return 'tag tag-amber';
    case 'green':
      return 'tag tag-green';
    case 'blue':
      return 'tag tag-blue';
    default:
      return 'tag';
  }
}

/** Couleur de la pastille du flux d'activité. */
export function toneColor(tone: TagTone): string {
  switch (tone) {
    case 'red':
      return 'var(--red)';
    case 'amber':
      return 'var(--amber)';
    case 'green':
      return 'var(--green)';
    case 'blue':
      return 'var(--accent)';
    default:
      return 'var(--text-faint)';
  }
}

/** Classe CSS du badge de statut d'un agent. */
export function agentBadgeClassName(status: AgentStatus): string {
  switch (status) {
    case 'active':
      return 'badge badge-live';
    case 'attention':
      return 'badge badge-attn';
    default:
      return 'badge badge-idle';
  }
}

/** Libellé par défaut du badge de statut d'un agent. */
export function agentStatusLabel(status: AgentStatus): string {
  switch (status) {
    case 'active':
      return 'Actif';
    case 'attention':
      return 'Attention';
    default:
      return 'Inactif';
  }
}

/** Pastille de la barre latérale : verte si l'agent tourne, grise sinon. */
export function navDotClassName(status: AgentStatus): string {
  return status === 'idle' ? 'nav-dot dot-idle' : 'nav-dot dot-live';
}

/** Libellé lisible du statut d'une tâche. */
export function taskStatusLabel(status: TaskStatus): string {
  switch (status) {
    case 'todo':
      return 'À faire';
    case 'in_progress':
      return 'En cours';
    case 'waiting_validation':
      return 'À valider';
    case 'done':
      return 'Terminée';
    case 'failed':
      return 'Échec';
    case 'cancelled':
      return 'Refusée';
  }
}

/** Tonalité associée au statut d'une tâche. */
export function taskStatusTone(status: TaskStatus): TagTone {
  switch (status) {
    case 'waiting_validation':
      return 'amber';
    case 'done':
      return 'green';
    case 'failed':
      return 'red';
    case 'in_progress':
      return 'blue';
    default:
      return 'neutral';
  }
}

/** Coût en dollars, avec la précision utile aux petits montants. */
export function formatUsd(amount: number): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: amount > 0 && amount < 1 ? 3 : 2,
    maximumFractionDigits: amount > 0 && amount < 1 ? 3 : 2,
  }).format(amount);
}

/** Grands nombres abrégés : « 1,2 M », « 348 k ». */
export function formatCompact(value: number): string {
  return new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 }).format(
    value,
  );
}
