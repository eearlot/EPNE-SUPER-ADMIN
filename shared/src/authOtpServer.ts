import { createClient } from '@supabase/supabase-js'

export type AuthOtpEnv = Record<string, string | undefined>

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

type OtpAction = 'signup_send' | 'recovery_send'

type OtpBody = {
  action?: OtpAction
  email?: string
  password?: string
  full_name?: string
  mobile?: string
  org_slug?: string
  app_name?: string
}

function json(res: NodeRes, status: number, body: Record<string, unknown>) {
  if (res.headersSent) return
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}

async function readJsonBody(req: NodeReq): Promise<OtpBody> {
  const decoder = new TextDecoder()
  let raw = ''
  for await (const chunk of req) {
    raw += typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true })
  }
  raw += decoder.decode()
  const trimmed = raw.trim()
  if (!trimmed) return {}
  return JSON.parse(trimmed) as OtpBody
}

function buildEmailHtml(appName: string, title: string, intro: string, otp: string): string {
  const safeApp = appName.replace(/[<>&]/g, '')
  const safeTitle = title.replace(/[<>&]/g, '')
  const safeIntro = intro.replace(/[<>&]/g, '')
  const safeOtp = otp.replace(/[<>&]/g, '')
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#f8fafc;border-radius:12px;border:1px solid #e2e8f0">
    <p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:0.08em;color:#d97706;text-transform:uppercase">${safeApp}</p>
    <h2 style="margin:0 0 12px;font-size:20px;color:#0f172a">${safeTitle}</h2>
    <p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#475569">${safeIntro}</p>
    <div style="background:#0f172a;color:#ffffff;font-size:32px;font-weight:800;letter-spacing:8px;text-align:center;padding:16px 20px;border-radius:10px;margin:0 0 20px">${safeOtp}</div>
    <p style="margin:0;font-size:12px;color:#64748b">This code expires shortly. If you did not request this, you can safely ignore this email.</p>
  </div>`
}

async function sendViaBrevo(params: {
  apiKey: string
  senderEmail: string
  senderName: string
  toEmail: string
  toName?: string
  subject: string
  htmlContent: string
}) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': params.apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { name: params.senderName, email: params.senderEmail },
      to: [{ email: params.toEmail, name: params.toName || params.toEmail }],
      subject: params.subject,
      htmlContent: params.htmlContent,
    }),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    let msg = `Brevo API error (${res.status})`
    try {
      const parsed = JSON.parse(text) as { message?: string }
      if (parsed.message) msg = `Brevo: ${parsed.message}`
    } catch {
      if (text) msg = `Brevo: ${text}`
    }
    throw new Error(msg)
  }
}

export async function handleAuthOtpRequest(
  req: NodeReq,
  res: NodeRes,
  env: AuthOtpEnv = {},
): Promise<boolean> {
  const url = req.url?.split('?')[0] ?? ''
  if (url !== '/api/auth-otp') return false

  if (req.method !== 'POST') {
    json(res, 405, { ok: false, error: 'Method not allowed' })
    return true
  }

  try {
    const body = await readJsonBody(req)
    const action = body.action
    const email = (body.email ?? '').trim().toLowerCase()
    const appName = (body.app_name ?? 'EPNE Hardware').trim()

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      json(res, 400, { ok: false, error: 'Please enter a valid email address.' })
      return true
    }

    const sbUrl = (env.VITE_SUPABASE_URL ?? '').trim()
    const sbSecret = (env.SUPABASE_SECRET_KEY ?? '').trim()
    const brevoKey = (env.BREVO_API_KEY ?? '').trim()
    const senderEmail = (env.BREVO_SENDER_EMAIL ?? '').trim()
    const senderName = (env.BREVO_SENDER_NAME ?? appName).trim()

    if (!sbUrl || !sbSecret) {
      json(res, 500, { ok: false, error: 'Missing Supabase server credentials (VITE_SUPABASE_URL / SUPABASE_SECRET_KEY).' })
      return true
    }
    if (!brevoKey || !senderEmail) {
      json(res, 503, {
        ok: false,
        error: 'Brevo REST API is not configured yet. Add BREVO_API_KEY (xkeysib-...) and BREVO_SENDER_EMAIL to your environment variables.',
      })
      return true
    }

    const admin = createClient(sbUrl, sbSecret, { auth: { autoRefreshToken: false, persistSession: false } })

    if (action === 'signup_send') {
      const password = body.password ?? ''
      if (password.length < 8) {
        json(res, 400, { ok: false, error: 'Password must be at least 8 characters.' })
        return true
      }

      const meta = {
        full_name: (body.full_name ?? '').trim(),
        mobile: (body.mobile ?? '').trim(),
        org_slug: (body.org_slug ?? '').trim(),
      }

      let gen = await admin.auth.admin.generateLink({
        type: 'signup',
        email,
        password,
        options: { data: meta },
      })

      if (gen.error && /already|registered|exists/i.test(gen.error.message)) {
        const { data: listData } = await admin.auth.admin.listUsers({ perPage: 1000 })
        const existing = (listData?.users ?? []).find((u) => String(u.email).toLowerCase() === email)
        if (existing && !existing.email_confirmed_at) {
          await admin.auth.admin.deleteUser(existing.id)
          gen = await admin.auth.admin.generateLink({
            type: 'signup',
            email,
            password,
            options: { data: meta },
          })
        } else {
          json(res, 409, { ok: false, error: 'An account with this email already exists. Please sign in or use Forgot Password.' })
          return true
        }
      }

      if (gen.error || !gen.data?.properties?.email_otp) {
        json(res, 400, { ok: false, error: gen.error?.message || 'Could not generate signup verification OTP.' })
        return true
      }

      const otp = gen.data.properties.email_otp
      await sendViaBrevo({
        apiKey: brevoKey,
        senderEmail,
        senderName,
        toEmail: email,
        toName: meta.full_name || email,
        subject: `${appName} — Your 6-Digit Verification Code`,
        htmlContent: buildEmailHtml(
          appName,
          'Verify your email address',
          'Enter this 6-digit verification code to activate your account:',
          otp,
        ),
      })

      json(res, 200, { ok: true, userId: gen.data.user?.id ?? null })
      return true
    }

    if (action === 'recovery_send') {
      const gen = await admin.auth.admin.generateLink({
        type: 'recovery',
        email,
      })

      if (gen.error || !gen.data?.properties?.email_otp) {
        json(res, 400, { ok: false, error: gen.error?.message || 'Could not find an account with that email.' })
        return true
      }

      const otp = gen.data.properties.email_otp
      await sendViaBrevo({
        apiKey: brevoKey,
        senderEmail,
        senderName,
        toEmail: email,
        subject: `${appName} — Password Reset 6-Digit OTP`,
        htmlContent: buildEmailHtml(
          appName,
          'Reset your password',
          'Enter this 6-digit recovery OTP on the Forgot Password screen to set a new password:',
          otp,
        ),
      })

      json(res, 200, { ok: true })
      return true
    }

    json(res, 400, { ok: false, error: 'Unsupported OTP action.' })
    return true
  } catch (err) {
    json(res, 500, { ok: false, error: err instanceof Error ? err.message : 'Server error sending OTP' })
    return true
  }
}
