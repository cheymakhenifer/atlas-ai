'use client';

import { useContext } from 'react';

import { OrganisationContext, type OrganisationContextValue } from '@/components/layout/organisation-provider';

/**
 * Organisation active et liste des organisations accessibles, côté client.
 * Les données sont résolues côté serveur puis passées au provider : aucun
 * appel réseau supplémentaire.
 */
export function useOrganisation(): OrganisationContextValue {
  const context = useContext(OrganisationContext);

  if (!context) {
    throw new Error("useOrganisation doit être utilisé à l'intérieur de <OrganisationProvider>.");
  }

  return context;
}
