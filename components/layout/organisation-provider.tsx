'use client';

import { createContext, type ReactNode } from 'react';

import type { OrganisationMembership, OrganisationRow, ProfileRow } from '@/types';

export interface OrganisationContextValue {
  organisation: OrganisationRow;
  organisations: OrganisationMembership[];
  profile: ProfileRow | null;
  userId: string;
}

export const OrganisationContext = createContext<OrganisationContextValue | null>(null);

interface OrganisationProviderProps extends OrganisationContextValue {
  children: ReactNode;
}

/**
 * Diffuse le contexte multi-tenant résolu côté serveur aux composants client.
 * Aucune donnée n'est refetchée dans le navigateur.
 */
export function OrganisationProvider({ children, ...value }: OrganisationProviderProps) {
  return <OrganisationContext.Provider value={value}>{children}</OrganisationContext.Provider>;
}
