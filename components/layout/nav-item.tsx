'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import type { Route } from 'next';

interface NavItemProps {
  href: string;
  icon: ReactNode;
  label: string;
  /** Pastille de statut affichée à droite (agents). */
  dotClassName?: string;
}

/** Entrée de navigation. L'état actif suit la route courante. */
export function NavItem({ href, icon, label, dotClassName }: NavItemProps) {
  const pathname = usePathname();
  const isActive = pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link href={href as Route} className={isActive ? 'nav-item active' : 'nav-item'}>
      {icon}
      {label}
      {dotClassName ? <span className={dotClassName} /> : null}
    </Link>
  );
}
