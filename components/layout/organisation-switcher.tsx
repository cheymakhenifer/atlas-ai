'use client';

import { useTransition } from 'react';

import { switchOrganisation } from '@/lib/actions/organisation';
import { useOrganisation } from '@/hooks/use-organisation';

/** Sélecteur d'organisation. Le changement est appliqué côté serveur. */
export function OrganisationSwitcher() {
  const { organisation, organisations } = useOrganisation();
  const [isPending, startTransition] = useTransition();

  return (
    <div className="org-switch">
      <label htmlFor="organisation">Organisation</label>
      <select
        id="organisation"
        name="organisation"
        value={organisation.id}
        disabled={isPending || organisations.length < 2}
        onChange={(event) => {
          const nextId = event.target.value;
          startTransition(() => {
            void switchOrganisation(nextId);
          });
        }}
      >
        {organisations.map(({ organisation: item }) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </select>
    </div>
  );
}
