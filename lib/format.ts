import { formatManila, formatPHP } from '@epne/shared';

export const peso = (n: number | null | undefined) => formatPHP(n);
export const peso0 = (n: number | null | undefined) => formatPHP(n, 0);
export const when = (iso: string | null | undefined) => formatManila(iso);
export const day = (iso: string | null | undefined) => formatManila(iso, { dateStyle: 'medium' });

export function short(v: number) {
  if (Math.abs(v) >= 1_000_000) return `₱${(v / 1_000_000).toFixed(2)}M`;
  if (Math.abs(v) >= 1_000) return `₱${(v / 1_000).toFixed(1)}K`;
  return `₱${v.toFixed(0)}`;
}

export function relative(iso: string | null | undefined) {
  if (!iso) return 'never';
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  if (diff < 86400 * 30) return `${Math.floor(diff / 86400)} d ago`;
  return day(iso);
}

export const ORG_COLORS: Record<string, string> = { plumbing: '#f7931e', steel: '#64748b', electrical: '#a8870f' };
