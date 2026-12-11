import { useMemo, useState, type ReactNode } from 'react';
import { formatManila } from '@epne/shared';
import { StatusBadge, Btn, type BadgeVariant } from './shared';
import { useData, type DatasetKey } from '../lib/DataContext';

// ── Data freshness / error banner ──────────────────────────────────────────
/** Shows loading, "Unavailable" (with reason and retry) or "cached" for the datasets a page uses. */
export function DataState({ keys, children }: { keys: DatasetKey[]; children: ReactNode }) {
  const { state, refresh } = useData();
  const failed = keys.filter((k) => state[k].error);
  const neverLoaded = failed.filter((k) => !state[k].loadedAt);
  const loading = keys.some((k) => state[k].loading && !state[k].loadedAt);
  if (loading) {
    return (
      <div className="flex items-center gap-3 py-16 justify-center text-sm text-[#6b7178]" role="status">
        <svg className="animate-spin w-5 h-5 text-[#f7931e]" viewBox="0 0 24 24" fill="none" aria-hidden>
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.3" />
          <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
        Loading from the database…
      </div>
    );
  }
  if (neverLoaded.length > 0) {
    return (
      <div className="rounded-xl border border-[#fecaca] bg-[#fee2e2] p-5 text-sm text-[#dc2626]" role="alert">
        <p className="font-bold">Unavailable</p>
        <p className="mt-1">This data could not be loaded: {state[neverLoaded[0]].error}</p>
        <div className="mt-3"><Btn size="sm" variant="danger" onClick={() => refresh(keys)}>Retry</Btn></div>
      </div>
    );
  }
  return (
    <>
      {failed.length > 0 && (
        <div className="mb-4 rounded-xl border border-[#fde68a] bg-[#fef3c7] px-4 py-3 text-xs text-[#d97706] flex flex-wrap items-center gap-3" role="alert">
          <span className="font-bold">Cached data</span>
          <span>
            Last refresh failed ({state[failed[0]].error}). Showing data from {formatManila(state[failed[0]].loadedAt)}.
          </span>
          <Btn size="sm" onClick={() => refresh(keys)}>Retry</Btn>
        </div>
      )}
      {children}
    </>
  );
}

// ── Toasts ─────────────────────────────────────────────────────────────────
export function Toasts() {
  const { toasts, dismissToast } = useData();
  return (
    <div className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2 max-w-sm" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`fx-pop flex items-start gap-3 rounded-xl px-4 py-3 text-sm shadow-xl border ${
            t.kind === 'error' ? 'bg-[#fee2e2] border-[#fecaca] text-[#dc2626]' : t.kind === 'info' ? 'bg-white border-[#e0e3e7] text-[#141414]' : 'bg-[#141414] border-[#2a2a2a] text-white'
          }`}
          role={t.kind === 'error' ? 'alert' : 'status'}
        >
          <span>{t.kind === 'error' ? '✕' : '✓'}</span>
          <span className="flex-1">{t.message}</span>
          <button onClick={() => dismissToast(t.id)} aria-label="Dismiss" className="opacity-60 hover:opacity-100 cursor-pointer">×</button>
        </div>
      ))}
    </div>
  );
}

// ── Search / sort / paginate ───────────────────────────────────────────────
export type SortDir = 'asc' | 'desc';
export function useTable<T>(rows: T[], opts: { search?: (row: T) => string; pageSize?: number; initialSort?: { key: keyof T & string; dir: SortDir } }) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ key: string; dir: SortDir } | null>(opts.initialSort ?? null);
  const [page, setPage] = useState(1);
  const pageSize = opts.pageSize ?? 15;
  const { search } = opts;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let out = q && search ? rows.filter((r) => search(r).toLowerCase().includes(q)) : rows;
    if (sort) {
      out = [...out].sort((a, b) => {
        const av = (a as Record<string, unknown>)[sort.key];
        const bv = (b as Record<string, unknown>)[sort.key];
        const cmp = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av ?? '').localeCompare(String(bv ?? ''), undefined, { numeric: true });
        return sort.dir === 'asc' ? cmp : -cmp;
      });
    }
    return out;
  }, [rows, query, sort, search]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages);
  const pageRows = filtered.slice((current - 1) * pageSize, current * pageSize);
  return {
    query,
    setQuery: (v: string) => { setQuery(v); setPage(1); },
    sort,
    toggleSort: (key: string) => setSort((s) => (s?.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' })),
    page: current,
    pages,
    setPage,
    filtered,
    pageRows,
  };
}

export function SortHeader({ label, k, sort, onSort }: { label: string; k: string; sort: { key: string; dir: SortDir } | null; onSort: (k: string) => void }) {
  const active = sort?.key === k;
  return (
    <button type="button" onClick={() => onSort(k)} className="inline-flex items-center gap-1 uppercase cursor-pointer hover:text-[#f7931e]" aria-label={`Sort by ${label}`}>
      {label}
      <span className={active ? 'text-[#f7931e]' : 'opacity-30'}>{active && sort?.dir === 'desc' ? '↓' : '↑'}</span>
    </button>
  );
}

export function Pagination({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (p: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-[#f0f1f3] text-xs text-[#6b7178]">
      <span className="font-mono">{total} record{total === 1 ? '' : 's'}</span>
      <div className="flex items-center gap-2">
        <Btn size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>‹ Prev</Btn>
        <span className="font-mono">{page} / {pages}</span>
        <Btn size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next ›</Btn>
      </div>
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search…' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
      className="w-full sm:w-64 px-3 py-2 rounded-lg border border-[#e0e3e7] text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#f7931e]"
    />
  );
}

export function FilterSelect({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; label: string }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      className="px-3 py-2 rounded-lg border border-[#e0e3e7] text-xs font-medium bg-white focus:outline-none focus:ring-2 focus:ring-[#f7931e] cursor-pointer"
    >
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function TextArea({ label, value, onChange, rows = 3, placeholder }: { label: string; value: string; onChange: (v: string) => void; rows?: number; placeholder?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-semibold text-[#6b7178] uppercase tracking-wide">{label}</label>
      <textarea
        value={value}
        rows={rows}
        placeholder={placeholder}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 rounded-lg border border-[#e0e3e7] text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#f7931e]"
      />
    </div>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm text-[#141414] cursor-pointer select-none">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="w-4 h-4 accent-[#f7931e]" />
      {label}
    </label>
  );
}

// ── Status badges (org's own label, coloured by its group) ─────────────────
const groupVariant: Record<string, BadgeVariant> = {
  open: 'amber', in_progress: 'blue', completed: 'green', cancelled: 'red', returned: 'gray',
  unpaid: 'amber', verifying: 'blue', paid: 'green', refund_pending: 'blue', refunded: 'gray', not_recorded: 'gray',
  pending: 'amber', failed: 'red', voided: 'gray',
};
export function GroupBadge({ label, group }: { label: string; group: string }) {
  return <StatusBadge variant={groupVariant[group] ?? 'gray'} label={label.toUpperCase()} />;
}

export function stockBadge(status: string) {
  const v: BadgeVariant = status === 'In Stock' ? 'green' : status === 'Low Stock' ? 'amber' : status === 'Out of Stock' ? 'red' : 'gray';
  return <StatusBadge variant={v} label={status.toUpperCase()} />;
}

// ── Date range filter ──────────────────────────────────────────────────────
export type Period = 'all' | 'today' | 'week' | 'month' | 'year' | 'custom';
export function periodRange(period: Period, from: string, to: string): [Date | null, Date | null] {
  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  switch (period) {
    case 'today': return [start, null];
    case 'week': { const d = new Date(start); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return [d, null]; }
    case 'month': return [new Date(now.getFullYear(), now.getMonth(), 1), null];
    case 'year': return [new Date(now.getFullYear(), 0, 1), null];
    case 'custom': return [from ? new Date(from + 'T00:00:00') : null, to ? new Date(to + 'T23:59:59') : null];
    default: return [null, null];
  }
}
export function inRange(iso: string, range: [Date | null, Date | null]) {
  const t = new Date(iso).getTime();
  return (!range[0] || t >= range[0].getTime()) && (!range[1] || t <= range[1].getTime());
}

export function PeriodFilter({ period, setPeriod, from, setFrom, to, setTo }: {
  period: Period; setPeriod: (p: Period) => void; from: string; setFrom: (v: string) => void; to: string; setTo: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <FilterSelect label="Period" value={period} onChange={(v) => setPeriod(v as Period)} options={[
        { value: 'all', label: 'All time' }, { value: 'today', label: 'Today' }, { value: 'week', label: 'This week' },
        { value: 'month', label: 'This month' }, { value: 'year', label: 'This year' }, { value: 'custom', label: 'Custom range' },
      ]} />
      {period === 'custom' && (
        <>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" className="px-2 py-1.5 rounded-lg border border-[#e0e3e7] text-xs bg-white" />
          <span className="text-xs text-[#6b7178]">to</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" className="px-2 py-1.5 rounded-lg border border-[#e0e3e7] text-xs bg-white" />
        </>
      )}
    </div>
  );
}

// ── Key/value editor for products.attributes ───────────────────────────────
export function AttributesEditor({ value, onChange }: { value: Record<string, unknown>; onChange: (v: Record<string, unknown>) => void }) {
  const entries = Object.entries(value).filter(([, v]) => typeof v !== 'object' || v === null);
  const nested = Object.entries(value).filter(([, v]) => typeof v === 'object' && v !== null);
  const [k, setK] = useState('');
  const [v, setV] = useState('');
  return (
    <div className="flex flex-col gap-2">
      <label className="text-xs font-semibold text-[#6b7178] uppercase tracking-wide">Attributes (organization-specific fields)</label>
      {entries.length === 0 && <p className="text-xs text-[#9ba3af]">No attributes yet.</p>}
      {entries.map(([key, val]) => (
        <div key={key} className="flex items-center gap-2">
          <span className="w-36 shrink-0 text-xs font-mono text-[#6b7178] truncate" title={key}>{key}</span>
          <input
            value={String(val ?? '')}
            aria-label={key}
            onChange={(e) => onChange({ ...value, [key]: e.target.value })}
            className="flex-1 px-2 py-1.5 rounded-lg border border-[#e0e3e7] text-sm bg-white"
          />
          <button type="button" aria-label={`Remove ${key}`} onClick={() => { const n = { ...value }; delete n[key]; onChange(n); }} className="text-[#dc2626] text-sm px-2 cursor-pointer">✕</button>
        </div>
      ))}
      {nested.length > 0 && <p className="text-[11px] text-[#9ba3af]">Also stored: {nested.map(([key]) => key).join(', ')} (edited in the organization's own app).</p>}
      <div className="flex items-center gap-2">
        <input value={k} onChange={(e) => setK(e.target.value)} placeholder="key (e.g. pipe_size)" aria-label="New attribute key" className="w-36 px-2 py-1.5 rounded-lg border border-[#e0e3e7] text-xs font-mono bg-white" />
        <input value={v} onChange={(e) => setV(e.target.value)} placeholder="value" aria-label="New attribute value" className="flex-1 px-2 py-1.5 rounded-lg border border-[#e0e3e7] text-sm bg-white" />
        <Btn size="sm" disabled={!k.trim()} onClick={() => { onChange({ ...value, [k.trim().toLowerCase().replace(/\s+/g, '_')]: v }); setK(''); setV(''); }}>Add</Btn>
      </div>
    </div>
  );
}

export const ATTRIBUTE_HINTS: Record<string, string[]> = {
  plumbing: ['pipe_size', 'material', 'pressure_rating'],
  electrical: ['wattage', 'voltage', 'lumens', 'amperage'],
  steel: ['gauge', 'grade', 'length', 'weight'],
};
