import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export type AppId = 'super-admin' | 'plumbing' | 'electrical' | 'steel'
export type OrgSlug = 'plumbing' | 'electrical' | 'steel'

export class MissingEnvError extends Error {
  constructor(app: AppId) {
    super(
      `Supabase is not configured for the ${app} app. Copy apps/${app}/.env.example to apps/${app}/.env ` +
        'and set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (Supabase Dashboard -> Project Settings -> API).',
    )
    this.name = 'MissingEnvError'
  }
}

/**
 * One Supabase client per app. Each app keeps its session under its own storage key, so
 * signing in to one system never signs you in to another (they also run on different origins).
 * Every request carries x-source-system so the database can record which system made a change.
 */
export function createEpneClient(app: AppId, url: string | undefined, anonKey: string | undefined): SupabaseClient {
  const cleanUrl = (url ?? '').trim()
  const cleanKey = (anonKey ?? '').trim()
  if (!cleanUrl || !cleanKey || cleanUrl.includes('YOUR-PROJECT-REF') || cleanKey.includes('YOUR-ANON')) {
    throw new MissingEnvError(app)
  }
  const client = createClient(cleanUrl, cleanKey, {
    auth: {
      storageKey: `epne-${app}-auth`,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      // Email links come back as ?code=... (not #tokens), which also works with hash-based routers.
      flowType: 'pkce',
    },
    global: { headers: { 'x-source-system': app } },
    realtime: { params: { eventsPerSecond: 10 } },
  })
  // Remember a password-reset link visit right away, before any screen has mounted.
  client.auth.onAuthStateChange((event) => {
    if (event !== 'PASSWORD_RECOVERY') return
    try {
      sessionStorage.setItem(recoveryFlag(app), '1')
    } catch {
      /* storage disabled: the event below still opens the form */
    }
    window.dispatchEvent(new CustomEvent(RECOVERY_EVENT, { detail: app }))
  })
  return client
}

export const RECOVERY_EVENT = 'epne-password-recovery'
export const recoveryFlag = (app: AppId) => `epne-${app}-password-recovery`
