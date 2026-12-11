import { useCallback, useEffect, useMemo, useState } from 'react';
import { errorMessage } from '@epne/shared';
import { PageHeader, Card, Btn, OrgBadge } from '../components/shared';
import { useTable, SortHeader, Pagination, SearchInput, FilterSelect, PeriodFilter, periodRange, inRange, type Period } from '../components/ui';
import { fetchFederatedDatasets } from '../lib/federationClient';
import { downloadCsv } from '../lib/csv';
import { peso, when } from '../lib/format';
import type { OrgFilter, Transaction } from '../lib/types';

/** Every money event in one list: order placed, payment received, refund issued (v_all_transactions). */
export default function Transactions({ orgFilter }: { orgFilter: OrgFilter }) {
  const [rows, setRows] = useState<Transaction[] | null>(null);
  const [error, setError] = useState('');
  const [loadedAt, setLoadedAt] = useState<string | null>(null);
  const [kind, setKind] = useState('all');
  const [period, setPeriod] = useState<Period>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const { transactions } = await fetchFederatedDatasets(['transactions']);
      setRows((transactions ?? []).map((r) => ({ ...(r as Record<string, unknown>), amount: Number((r as Record<string, unknown>).amount) })) as Transaction[]);
      setLoadedAt(new Date().toISOString());
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const range = periodRange(period, from, to);
    return (rows ?? []).filter((r) => (orgFilter === 'all' || r.org_slug === orgFilter) && (kind === 'all' || r.kind === kind) && inRange(r.occurred_at, range));
  }, [rows, orgFilter, kind, period, from, to]);
  const t = useTable(filtered, { search: (r) => `${r.reference} ${r.order_no} ${r.customer_name}`, initialSort: { key: 'occurred_at', dir: 'desc' } });

  return (
    <>
      <PageHeader title="All Transactions" subtitle="Orders, payments and refunds as separate entries. Amounts here are events, not totals — do not add order and payment rows together." />
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <SearchInput value={t.query} onChange={t.setQuery} placeholder="Search reference, order, customer…" />
        <FilterSelect label="Type" value={kind} onChange={setKind} options={[{ value: 'all', label: 'All types' }, { value: 'ORDER', label: 'Orders placed' }, { value: 'PAYMENT', label: 'Payments' }, { value: 'REFUND', label: 'Refunds' }]} />
        <PeriodFilter period={period} setPeriod={setPeriod} from={from} setFrom={setFrom} to={to} setTo={setTo} />
        <div className="flex-1" />
        <span className="text-[11px] font-mono text-[#6b7178]">{loadedAt ? `Loaded ${when(loadedAt)}` : ''}</span>
        <Btn onClick={load}>↻ Refresh</Btn>
        <Btn onClick={() => downloadCsv('transactions.csv', t.filtered.map((r) => ({ type: r.kind, organization: r.org_name, reference: r.reference, order_no: r.order_no, customer: r.customer_name, amount: r.amount, status: r.status, occurred_at: r.occurred_at })))}>⇩ CSV</Btn>
      </div>
      {error && <div role="alert" className="mb-4 rounded-xl border border-[#fecaca] bg-[#fee2e2] p-4 text-sm text-[#dc2626]">Unavailable: {error} <Btn size="sm" variant="danger" onClick={load}>Retry</Btn></div>}
      {rows === null && !error ? <p className="py-16 text-center text-sm text-[#6b7178]">Loading from the database…</p> : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-sm">
              <thead><tr className="border-b border-[#e0e3e7] text-left text-[10px] font-bold uppercase tracking-widest text-[#6b7178] font-mono">
                <th className="py-3 px-4"><SortHeader label="Type" k="kind" sort={t.sort} onSort={t.toggleSort} /></th>
                <th className="py-3 px-4">Org</th>
                <th className="py-3 px-4"><SortHeader label="Reference" k="reference" sort={t.sort} onSort={t.toggleSort} /></th>
                <th className="py-3 px-4">Order</th><th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4 text-right"><SortHeader label="Amount" k="amount" sort={t.sort} onSort={t.toggleSort} /></th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4"><SortHeader label="When" k="occurred_at" sort={t.sort} onSort={t.toggleSort} /></th>
              </tr></thead>
              <tbody>
                {t.pageRows.map((r) => (
                  <tr key={r.kind + r.record_id} className="border-b border-[#f0f1f3]">
                    <td className="py-3 px-4 font-mono text-xs font-bold">{r.kind}</td>
                    <td className="py-3 px-4"><OrgBadge slug={r.org_slug} name={r.org_name} /></td>
                    <td className="py-3 px-4 font-mono text-xs">{r.reference}</td>
                    <td className="py-3 px-4 font-mono text-xs">{r.order_no}</td>
                    <td className="py-3 px-4">{r.customer_name || 'Walk-in'}</td>
                    <td className={`py-3 px-4 text-right font-mono ${r.amount < 0 ? 'text-[#dc2626]' : ''}`}>{peso(r.amount)}</td>
                    <td className="py-3 px-4 text-xs">{r.status}{r.payment_status ? ` · ${r.payment_status}` : ''}</td>
                    <td className="py-3 px-4 text-xs text-[#6b7178]">{when(r.occurred_at)}</td>
                  </tr>
                ))}
                {t.pageRows.length === 0 && <tr><td colSpan={8} className="py-12 text-center text-[#6b7178]">No transactions match.</td></tr>}
              </tbody>
            </table>
          </div>
          <Pagination page={t.page} pages={t.pages} total={t.filtered.length} onPage={t.setPage} />
        </Card>
      )}
    </>
  );
}
