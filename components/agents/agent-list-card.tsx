import type { ReactNode } from 'react';

import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { SectionHead } from '@/components/ui/section-head';

interface AgentListCardProps {
  title: string;
  aside?: ReactNode;
  /** Message d'état vide : dit quoi faire, pas seulement qu'il n'y a rien. */
  emptyMessage: string;
  isEmpty: boolean;
  children: ReactNode;
}

/** Carte « liste » partagée par les pages agent. */
export function AgentListCard({
  title,
  aside,
  emptyMessage,
  isEmpty,
  children,
}: AgentListCardProps) {
  return (
    <Card>
      <SectionHead title={title} aside={aside} />
      {isEmpty ? <EmptyState message={emptyMessage} /> : children}
    </Card>
  );
}
