/** PHP currency, e.g. ₱1,234.50 */
export const formatPHP = (n: number | null | undefined, decimals = 2) =>
  '₱' + Number(n ?? 0).toLocaleString('en-PH', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })

/** Date/time in Philippine time */
export const formatManila = (iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' }) =>
  iso ? new Date(iso).toLocaleString('en-PH', { timeZone: 'Asia/Manila', ...opts }) : '—'

export const num = (v: unknown) => (v === null || v === undefined || v === '' ? 0 : Number(v))

/** Turns any thrown value into a readable message. */
const NETWORK_ERROR = /failed to fetch|networkerror|network request failed|load failed|fetch failed/i

/** Readable message for any error; network failures get a plain explanation instead of "TypeError: Failed to fetch". */
export const errorMessage = (e: unknown, fallback = 'Something went wrong. Please try again.') => {
  if (!e) return fallback
  let msg: string
  if (e instanceof Error) msg = e.message
  else if (typeof e === 'object' && e && 'message' in e) msg = String((e as { message: unknown }).message)
  else msg = String(e)
  msg = msg.replace(/^TypeError:\s*/, '')
  if (NETWORK_ERROR.test(msg)) return 'Cannot reach the server. Check your internet connection (and the Supabase URL in .env), then try again.'
  return msg || fallback
}

/** Random temporary password that meets the usual policy (upper, lower, digit, symbol). */
export function temporaryPassword(length = 12): string {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%*?']
  const all = sets.join('')
  const rand = (max: number) => {
    const a = new Uint32Array(1)
    crypto.getRandomValues(a)
    return a[0] % max
  }
  const chars = sets.map((s) => s[rand(s.length)])
  while (chars.length < length) chars.push(all[rand(all.length)])
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rand(i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}
