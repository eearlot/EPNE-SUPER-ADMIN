export type RegisterCustomerPayload = {
  email: string
  password: string
  full_name?: string
  mobile?: string
  org_slug: string
}

export async function registerPendingCustomer(
  payload: RegisterCustomerPayload,
): Promise<{ ok: true; userId?: string | null; status?: string } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/register-customer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const json = (await res.json().catch(() => null)) as {
      ok?: boolean
      userId?: string | null
      status?: string
      error?: string
    } | null
    if (!res.ok || !json?.ok) {
      return { ok: false, error: json?.error || `Registration failed (${res.status})` }
    }
    return { ok: true, userId: json.userId ?? null, status: json.status ?? 'Pending' }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error during registration' }
  }
}
