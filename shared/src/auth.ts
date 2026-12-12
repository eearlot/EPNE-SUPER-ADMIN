import type { Session, SupabaseClient } from '@supabase/supabase-js'
import type { AppId, OrgSlug } from './supabase'

export type Role = 'super_admin' | 'org_admin' | 'staff' | 'customer'

export type Profile = {
  id: string
  org_id: string | null
  role: Role
  job_title: string
  full_name: string
  email: string
  mobile: string
  staff_code: string | null
  username: string | null
  is_active: boolean
  must_change_password: boolean
  last_login_at: string | null
  last_logout_at: string | null
  preferences: Record<string, unknown>
}

export type Organization = {
  id: string
  slug: OrgSlug
  name: string
  code: string
  description: string
  address: string
  contact_email: string
  contact_phone: string
  is_active: boolean
  settings: Record<string, unknown>
}

export type CustomerMembership = {
  id: string
  org_id: string
  customer_code: string
  name: string
  email: string
  mobile: string
  address: string
  city: string
  status: string
}

/** Who is signed in to this app, after the access check. */
export type AppAccess = {
  session: Session
  profile: Profile
  /** The org this app belongs to (null in the Super Admin app). */
  org: Organization | null
  /** Set when a customer is signed in to an org storefront. */
  customer: CustomerMembership | null
  kind: 'super_admin' | 'staff' | 'customer'
}

export const ACCESS_DENIED_MESSAGE = 'You do not have access to this system.'

export class AccessDeniedError extends Error {
  constructor(message = ACCESS_DENIED_MESSAGE) {
    super(message)
    this.name = 'AccessDeniedError'
  }
}

type AccessOptions = {
  app: AppId
  /** Org apps: allow customer accounts (storefronts). Ignored in the Super Admin app. */
  allowCustomers?: boolean
  /** Org apps: limit to staff/admin or to customers (e.g. separate staff and customer login forms). */
  expect?: 'staff' | 'customer' | 'any'
}

const orgSlugOf = (app: AppId): OrgSlug | null => (app === 'super-admin' ? null : app)

/** Friendly text for Supabase auth errors. */
export function authErrorMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error ?? '')
  if (/invalid login credentials/i.test(msg)) return 'Incorrect email or password.'
  if (/email not confirmed/i.test(msg)) return 'Please confirm your email address first (check your inbox).'
  if (/user is banned|banned/i.test(msg)) return 'This account has been deactivated. Contact your administrator.'
  if (/rate limit|too many/i.test(msg)) return 'Too many attempts. Please wait a minute and try again.'
  if (/fetch|network|failed to load/i.test(msg)) return 'Cannot reach the server. Check your internet connection and try again.'
  return msg || 'Something went wrong. Please try again.'
}

/** Decides whether the signed-in user may use this app. Throws AccessDeniedError if not. */
export async function resolveAccess(client: SupabaseClient, session: Session, opts: AccessOptions): Promise<AppAccess> {
  const { data: profile, error } = await client.from('profiles').select('*').eq('id', session.user.id).maybeSingle()
  if (error) throw error
  if (!profile) throw new AccessDeniedError()
  const p = profile as Profile
  if (!p.is_active) throw new AccessDeniedError('This account has been deactivated. Contact your administrator.')

  const slug = orgSlugOf(opts.app)
  if (slug === null) {
    if (p.role !== 'super_admin') throw new AccessDeniedError()
    return { session, profile: p, org: null, customer: null, kind: 'super_admin' }
  }

  if (p.role === 'super_admin') {
    if (opts.expect === 'customer') throw new AccessDeniedError('Super Admin accounts must sign in as staff.')
    const { data: org, error: orgErr } = await client.from('organizations').select('*').eq('slug', slug).maybeSingle()
    if (orgErr) throw orgErr
    if (!org) throw new AccessDeniedError()
    return { session, profile: p, org: org as Organization, customer: null, kind: 'staff' }
  }

  if (p.role === 'org_admin' || p.role === 'staff') {
    if (opts.expect === 'customer') throw new AccessDeniedError('Staff accounts must use the staff sign-in.')
    const { data: org, error: orgErr } = await client.from('organizations').select('*').eq('id', p.org_id ?? '').maybeSingle()
    if (orgErr) throw orgErr
    if (!org || (org as Organization).slug !== slug) throw new AccessDeniedError()
    if (!(org as Organization).is_active) throw new AccessDeniedError('This organization is currently inactive.')
    return { session, profile: p, org: org as Organization, customer: null, kind: 'staff' }
  }

  if (p.role === 'customer' && opts.allowCustomers) {
    if (opts.expect === 'staff') throw new AccessDeniedError()
    // An EPNE customer account joins this store on first sign-in.
    const { data: mine, error: memErr } = await client.from('customers').select('*').eq('user_id', session.user.id)
    if (memErr) throw memErr
    const { data: storeOrg } = await client.from('v_public_org').select('*').eq('slug', slug).maybeSingle()
    if (!storeOrg) throw new AccessDeniedError('This store is currently unavailable.')
    let membership = (mine ?? []).find((m) => (m as CustomerMembership).org_id === (storeOrg as Organization).id) as
      | CustomerMembership
      | undefined
    if (!membership) {
      const { data: joined, error: joinErr } = await client.rpc('register_customer_membership', { p_org_slug: slug })
      if (joinErr) throw joinErr
      membership = joined as CustomerMembership
    }
    const status = (membership.status ?? '').trim()
    if (status === 'Pending') {
      throw new AccessDeniedError(
        'Your account is pending admin approval. Please wait for an administrator to approve your account.',
      )
    }
    if (status === 'Deactivated' || status === 'Inactive') {
      throw new AccessDeniedError('Your account has been deactivated. Please contact an administrator.')
    }
    const { data: org } = await client.from('organizations').select('*').eq('id', membership.org_id).maybeSingle()
    return { session, profile: p, org: (org ?? storeOrg) as Organization, customer: membership, kind: 'customer' }
  }

  // Other orgs' users are not allowed in an org system
  throw new AccessDeniedError()
}

async function logEvent(client: SupabaseClient, event: 'login' | 'logout' | 'session_expired' | 'access_denied', app: AppId, detail = '') {
  const { error } = await client.rpc('log_auth_event', { p_event: event, p_source: app, p_detail: detail })
  if (error) console.warn('Could not write the activity log entry:', error.message)
}

const explicitSignOut = new Set<AppId>()

const expiredKey = (app: AppId) => `epne-${app}-session-expired-at`

/**
 * Email + password sign-in with the access check.
 * Users who may not use this app are signed out immediately and get ACCESS_DENIED_MESSAGE.
 */
export async function signInToApp(
  client: SupabaseClient,
  email: string,
  password: string,
  opts: AccessOptions,
): Promise<AppAccess> {
  const cleanEmail = email.trim().toLowerCase()
  const { data, error } = await client.auth.signInWithPassword({ email: cleanEmail, password })
  if (error || !data.session) {
    await client.rpc('log_failed_login', { p_email: cleanEmail, p_source: opts.app })
    throw new Error(authErrorMessage(error))
  }
  try {
    const access = await resolveAccess(client, data.session, opts)
    // A session that ended on its own earlier is recorded as "session expired", not as a logout.
    try {
      const expiredAt = sessionStorage.getItem(expiredKey(opts.app))
      if (expiredAt) {
        await logEvent(client, 'session_expired', opts.app, `Previous session expired at ${expiredAt}`)
        sessionStorage.removeItem(expiredKey(opts.app))
      }
    } catch {
      /* storage unavailable: nothing to report */
    }
    await logEvent(client, 'login', opts.app)
    return access
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e)
    await logEvent(client, 'access_denied', opts.app, `${cleanEmail}: ${detail}`)
    explicitSignOut.add(opts.app)
    await client.auth.signOut({ scope: 'local' })
    throw e instanceof AccessDeniedError ? e : new AccessDeniedError(authErrorMessage(e))
  }
}

/** Explicit logout by the user (logged as "logout"). */
export async function signOutOfApp(client: SupabaseClient, app: AppId): Promise<void> {
  explicitSignOut.add(app)
  await logEvent(client, 'logout', app)
  await client.auth.signOut({ scope: 'local' })
}


/**
 * Restores the session on page load / refresh and watches for expiry.
 * onChange(null) is called when the user is signed out; `expired` tells whether it was not their choice.
 */
export function watchAppSession(
  client: SupabaseClient,
  opts: AccessOptions,
  onChange: (access: AppAccess | null, info: { expired: boolean; error?: string }) => void,
): () => void {
  let active = true
  const check = async (session: Session | null) => {
    if (!active) return
    if (!session) {
      onChange(null, { expired: false })
      return
    }
    try {
      const access = await resolveAccess(client, session, opts)
      if (active) onChange(access, { expired: false })
    } catch (e) {
      explicitSignOut.add(opts.app)
      await client.auth.signOut({ scope: 'local' })
      if (active) onChange(null, { expired: false, error: e instanceof Error ? e.message : ACCESS_DENIED_MESSAGE })
    }
  }
  client.auth.getSession().then(({ data }) => check(data.session))
  const { data: sub } = client.auth.onAuthStateChange((event, session) => {
    if (!active) return
    if (event === 'SIGNED_OUT') {
      const wasExplicit = explicitSignOut.delete(opts.app)
      if (!wasExplicit) {
        try {
          sessionStorage.setItem(expiredKey(opts.app), new Date().toISOString())
        } catch {
          /* ignore */
        }
      }
      onChange(null, { expired: !wasExplicit })
    } else if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
      void check(session)
    }
  })
  return () => {
    active = false
    sub.subscription.unsubscribe()
  }
}
