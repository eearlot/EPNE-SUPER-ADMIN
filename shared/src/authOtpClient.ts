export type BrevoOtpRequest =
  | {
      action: 'signup_send'
      email: string
      password: string
      full_name?: string
      mobile?: string
      org_slug?: string
      app_name?: string
    }
  | {
      action: 'recovery_send'
      email: string
      app_name?: string
    }

export async function requestBrevoOtp(
  payload: BrevoOtpRequest,
): Promise<{ ok: true; userId?: string | null } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/auth-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const json = (await res.json().catch(() => null)) as { ok?: boolean; userId?: string | null; error?: string } | null
    if (!res.ok || !json?.ok) {
      return { ok: false, error: json?.error || `Failed to send OTP (${res.status})` }
    }
    return { ok: true, userId: json.userId ?? null }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error sending OTP' }
  }
}
