import type { CSSProperties, ReactNode } from 'react';

export type BadgeVariant = 'live' | 'idle' | 'attention';

const VARIANT_CLASS: Record<BadgeVariant, string> = {
  live: 'badge badge-live',
  idle: 'badge badge-idle',
  attention: 'badge badge-attn',
};

interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
  style?: CSSProperties;
}

export function Badge({ variant = 'live', children, style }: BadgeProps) {
  return (
    <span className={VARIANT_CLASS[variant]} style={style}>
      {children}
    </span>
  );
}
