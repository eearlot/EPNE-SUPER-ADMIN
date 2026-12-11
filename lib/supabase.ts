import { createEpneClient } from '@epne/shared'

/** The Super Admin's Supabase client (anon key only; access is decided by RLS). */
export const supabase = createEpneClient('super-admin', import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)
