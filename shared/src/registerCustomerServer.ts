import { createClient } from '@supabase/supabase-js'

export type RegisterCustomerEnv = Record<string, string | undefined>

type NodeReq = {
  method?: string
  url?: string
  [Symbol.asyncIterator](): AsyncIterableIterator<Uint8Array | string>
}

type NodeRes = {
  statusCode: number
  headersSent: boolean
  setHeader(name: string, value: string): unknown
  end(chunk?: string): unknown
}

type RegisterBody = {
  email?: string
  password?: string
  full_name?: string
  mobile?: string
  org_slug?: string
}

function json(res: NodeRes, status: number, body: Record<string, unknown>) {
  if (res.headersSent) return
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}

async function readJsonBody(req: NodeReq): Promise<RegisterBody> {
  const decoder = new TextDecoder()
  let raw = ''
  for await (const chunk of req) {
    raw += typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true })
  }
  raw += decoder.decode()
  const trimmed = raw.trim()
  if (!trimmed) return {}
  return JSON.parse(trimmed) as RegisterBody
}

export async function handleRegisterCustomerRequest(
  req: NodeReq,
  res: NodeRes,
  env: RegisterCustomerEnv,
): Promise<boolean> {
  if (!req.url?.startsWith('/api/register-customer')) return false

  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return true
  }
  if (req.method !== 'POST') {
    json(res, 405, { ok: false, error: 'Method not allowed' })
    return true
  }

  try {
    const body = await readJsonBody(req)
    const email = (body.email ?? '').trim().toLowerCase()
    const password = body.password ?? ''
    const fullName = (body.full_name ?? '').trim()
    const mobile = (body.mobile ?? '').trim()
    const orgSlug = (body.org_slug ?? '').trim()

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      json(res, 400, { ok: false, error: 'Please enter a valid email address.' })
      return true
    }
    if (password.length < 8) {
      json(res, 400, { ok: false, error: 'Password must be at least 8 characters.' })
      return true
    }
    if (!orgSlug) {
      json(res, 400, { ok: false, error: 'Missing organization identifier.' })
      return true
    }

    const sbUrl = (env.VITE_SUPABASE_URL ?? env.SUPABASE_URL ?? '').trim()
    const sbSecret = (env.SUPABASE_SECRET_KEY ?? '').trim()

    if (!sbUrl || !sbSecret) {
      json(res, 500, {
        ok: false,
        error: 'Missing Supabase server credentials (VITE_SUPABASE_URL / SUPABASE_SECRET_KEY).',
      })
      return true
    }

    const admin = createClient(sbUrl, sbSecret, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const created = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        mobile,
        org_slug: orgSlug,
      },
    })

    if (created.error || !created.data.user) {
      const msg = created.error?.message || 'Could not create customer account.'
      if (/already|registered|exists/i.test(msg)) {
        json(res, 409, {
          ok: false,
          error: 'An account with this email already exists. Please sign in or contact an administrator.',
        })
        return true
      }
      json(res, 400, { ok: false, error: msg })
      return true
    }

    const userId = created.data.user.id

    // Ensure profile exists with customer role
    await admin.from('profiles').upsert(
      {
        id: userId,
        email,
        full_name: fullName || email,
        mobile: mobile || null,
        role: 'customer',
        is_active: true,
      },
      { onConflict: 'id' },
    )

    // Create or set customer membership as Pending so an admin must approve before login
    const { data: org, error: orgErr } = await admin
      .from('organizations')
      .select('id')
      .eq('slug', orgSlug)
      .maybeSingle()

    if (orgErr || !org) {
      json(res, 500, { ok: false, error: orgErr?.message || `Organization "${orgSlug}" not found.` })
      return true
    }

    const { data: existingCustomer } = await admin
      .from('customers')
      .select('id')
      .eq('org_id', org.id)
      .eq('user_id', userId)
      .maybeSingle()

    if (existingCustomer) {
      const { error: updErr } = await admin
        .from('customers')
        .update({
          name: fullName || email,
          email,
          mobile: mobile || null,
          status: 'Pending',
        })
        .eq('id', existingCustomer.id)
      if (updErr) {
        json(res, 500, { ok: false, error: updErr.message })
        return true
      }
    } else {
      const { error: insErr } = await admin.from('customers').insert({
        org_id: org.id,
        user_id: userId,
        name: fullName || email,
        email,
        mobile: mobile || null,
        status: 'Pending',
      })
      if (insErr) {
        json(res, 500, { ok: false, error: insErr.message })
        return true
      }
    }

    json(res, 200, { ok: true, userId, status: 'Pending' })
    return true
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected registration error'
    json(res, 500, { ok: false, error: message })
    return true
  }
}
