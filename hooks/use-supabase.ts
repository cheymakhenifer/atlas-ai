'use client';

import { useMemo } from 'react';

import { createClient } from '@/lib/supabase/client';

/** Client Supabase navigateur, stable sur la durée de vie du composant. */
export function useSupabase() {
  return useMemo(() => createClient(), []);
}
