import type { SupabaseClient } from '@supabase/supabase-js'

export type AdminUsersRequest =
  | {
      action: 'create_user'
      email: string
      full_name: string
      role: 'super_admin' | 'org_admin' | 'staff'
      org_slug?: string
      job_title?: string
      mobile?: string
      staff_code?: string
      username?: string
      password?: string
    }
  | {
      action: 'update_user'
      user_id: string
      full_name?: string
      mobile?: string
      job_title?: string
      role?: 'super_admin' | 'org_admin' | 'staff'
      org_slug?: string
      is_active?: boolean
      staff_code?: string
      username?: string
    }
  | { action: 'reset_password'; user_id: string }

export type AdminUsersResponse = { ok: true; user_id: string; temporary_password?: string } | { ok: false; error: string }

/** Calls the admin-users Edge Function (service role stays on the server). */
export async function callAdminUsers(client: SupabaseClient, body: AdminUsersRequest): Promise<{ user_id: string; temporary_password?: string }> {
  const { data, error } = await client.functions.invoke<AdminUsersResponse>('admin-users', { body })
  if (error) {
    let message = error.message
    const ctx = (error as { context?: unknown }).context
    if (ctx instanceof Response) {
      try {
        const j = (await ctx.json()) as { error?: string }
        if (j?.error) message = j.error
      } catch {
        /* keep default message */
      }
    }
    if (/Failed to send a request|fetch/i.test(message)) {
      message = 'The admin-users Edge Function is not reachable. Deploy it with `supabase functions deploy admin-users` (see README).'
    }
    throw new Error(message)
  }
  if (!data || data.ok === false) throw new Error((data as { error?: string })?.error ?? 'User management failed')
  return { user_id: data.user_id, temporary_password: data.temporary_password }
}
