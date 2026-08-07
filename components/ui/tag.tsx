import type { ReactNode } from 'react';

import { tagClassName } from '@/lib/format';
import type { TagTone } from '@/types';

interface TagProps {
  tone: TagTone;
  children: ReactNode;
}

/** Pastille de statut (`.tag`). La tonalité est portée par la donnée. */
export function Tag({ tone, children }: TagProps) {
  return <span className={tagClassName(tone)}>{children}</span>;
}
