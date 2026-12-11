import { useMemo, useState } from 'react';
import { PageHeader, Card, Btn, Modal, OrgBadge, KpiCard } from '../components/shared';
import { DataState, useTable, SortHeader, Pagination, SearchInput, FilterSelect, GroupBadge, PeriodFilter, periodRange, inRange, type Period } from '../components/ui';
import { useData } from '../lib/DataContext';
import { fedExec } from '../lib/federationClient';
import { downloadCsv } from '../lib/csv';
import { peso, short, when } from '../lib/format';
import type { OrgFilter, Payment } from '../lib/types';

export default function Payments({ orgFilter, embedded }: { orgFilter: OrgFilter; embedded?: boolean }) {
  const { payments, orders, mutate } = useData();
  const [status, setStatus] = useState('all');
  const [method, setMethod] = useState('all');
  const [period, setPeriod] = useState<Period>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [open, setOpen] = useState<Payment | null>(null);

  const rows = useMemo(() => {
    const range = periodRange(period, from, to);
    return payments.filter((p) => (orgFilter === 'all' || p.org_slug === orgFilter) && (status === 'all' || p.status === status)
      && (method === 'all' || p.method === method) && inRange(p.paid_at ?? p.created_at, range));
  }, [payments, orgFilter, status, method, period, from, to]);
  const t = useTable(rows, { search: (p) => `${p.payment_no ?? ''} ${p.order_no} ${p.customer_name} ${p.reference ?? ''}`, initialSort: { key: 'created_at', dir: 'desc' } });
  const methods = Array.from(new Set(payments.map((p) => p.method))).sort();
  const collected = rows.filter((p) => p.status === 'paid' || p.status === 'refunded').reduce((s, p) => s + p.amount - p.refunded_amount, 0);
  const pending = rows.filter((p) => p.status === 'pending').reduce((s, p) => s + p.amount, 0);
  const refunded = rows.reduce((s, p) => s + p.refunded_amount, 0);
  const order = open ? orders.find((o) => o.id === open.order_id) : null;
  const reload = ['payments', 'orders', 'summaries', 'monthly', 'products', 'movements'] as const;

  return (
    <DataState keys={['payments', 'orders']}>
      {!embedded && <PageHeader title="Payments" subtitle="Payment records, kept separate from orders. Pending payments are not counted as collected." />}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <KpiCard label="Collected" value={short(collected)} sub="Paid minus refunds (filtered)" />
        <KpiCard label="Pending records" value={short(pending)} sub="Awaiting verification" />
        <KpiCard label="Refunded" value={short(refunded)} />
        <KpiCard label="Records" value={String(rows.length)} />
      </div>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <SearchInput value={t.query} onChange={t.setQuery} placeholder="Search payment, order, reference…" />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={['all', 'paid', 'pending', 'refunded', 'failed', 'voided'].map((v) => ({ value: v, label: v === 'all' ? 'All statuses' : v }))} />
        <FilterSelect label="Method" value={method} onChange={setMethod} options={[{ value: 'all', label: 'All methods' }, ...methods.map((m) => ({ value: m, label: m }))]} />
        <PeriodFilter period={period} setPeriod={setPeriod} from={from} setFrom={setFrom} to={to} setTo={setTo} />
        <div className="flex-1" />
        <Btn onClick={() => downloadCsv('payments.csv', t.filtered.map((p) => ({ payment_no: p.payment_no, organization: p.org_name, order_no: p.order_no, customer: p.customer_name, amount: p.amount, refunded: p.refunded_amount, method: p.method, status: p.status, paid_at: p.paid_at, reference: p.reference })))}>⇩ CSV</Btn>
      </div>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full min-w-max text-sm">
            <thead><tr className="border-b border-[#e0e3e7] text-left text-[10px] font-bold uppercase tracking-widest text-[#6b7178] font-mono">
              <th className="py-3 px-4"><SortHeader label="Payment ID" k="payment_no" sort={t.sort} onSort={t.toggleSort} /></th>
              <th className="py-3 px-4">Org</th>
              <th className="py-3 px-4"><SortHeader label="Customer" k="customer_name" sort={t.sort} onSort={t.toggleSort} /></th>
              <th className="py-3 px-4"><SortHeader label="Order" k="order_no" sort={t.sort} onSort={t.toggleSort} /></th>
              <th className="py-3 px-4 text-right"><SortHeader label="Amount" k="amount" sort={t.sort} onSort={t.toggleSort} /></th>
              <th className="py-3 px-4">Method</th><th className="py-3 px-4">Status</th>
              <th className="py-3 px-4"><SortHeader label="Date" k="created_at" sort={t.sort} onSort={t.toggleSort} /></th>
            </tr></thead>
            <tbody>
              {t.pageRows.map((p) => (
                <tr key={p.id} onClick={() => setOpen(p)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setOpen(p)} className="border-b border-[#f0f1f3] hover:bg-[#fafbfc] cursor-pointer">
                  <td className="py-3 px-4 font-mono text-xs font-bold">{p.payment_no ?? '—'}{p.is_auto && <span className="text-[9px] text-[#6b7178]"> auto</span>}</td>
                  <td className="py-3 px-4"><OrgBadge slug={p.org_slug} name={p.org_name} /></td>
                  <td className="py-3 px-4">{p.customer_name || 'Walk-in'}</td>
                  <td className="py-3 px-4 font-mono text-xs">{p.order_no}</td>
                  <td className="py-3 px-4 text-right font-mono">{peso(p.amount)}{p.refunded_amount > 0 && <span className="block text-[10px] text-[#6b7178]">−{peso(p.refunded_amount)} refunded</span>}</td>
                  <td className="py-3 px-4">{p.method}</td>
                  <td className="py-3 px-4"><GroupBadge label={p.status} group={p.status} /></td>
                  <td className="py-3 px-4 text-xs text-[#6b7178]">{when(p.paid_at ?? p.created_at)}</td>
                </tr>
              ))}
              {t.pageRows.length === 0 && <tr><td colSpan={8} className="py-12 text-center text-[#6b7178]">No payments match.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={t.page} pages={t.pages} total={t.filtered.length} onPage={t.setPage} />
      </Card>

      <Modal open={!!open} title={`Payment ${open?.payment_no ?? ''}`} onClose={() => setOpen(null)}>
        {open && (
          <div className="space-y-3 text-sm">
            <div className="flex gap-2 items-center"><OrgBadge slug={open.org_slug} name={open.org_name} /><GroupBadge label={open.status} group={open.status} /></div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
              <dt className="text-[#6b7178]">Order</dt><dd className="font-mono">{open.order_no}</dd>
              <dt className="text-[#6b7178]">Customer</dt><dd>{open.customer_name || 'Walk-in'}</dd>
              <dt className="text-[#6b7178]">Amount</dt><dd className="font-mono">{peso(open.amount)}</dd>
              <dt className="text-[#6b7178]">Refunded</dt><dd className="font-mono">{peso(open.refunded_amount)}</dd>
              <dt className="text-[#6b7178]">Method</dt><dd>{open.method}{open.card_brand ? ` · ${open.card_brand} •••• ${open.card_last4 ?? ''}` : ''}</dd>
              <dt className="text-[#6b7178]">Reference</dt><dd className="font-mono">{open.reference ?? '—'}</dd>
              <dt className="text-[#6b7178]">Paid at</dt><dd>{when(open.paid_at)}</dd>
              <dt className="text-[#6b7178]">Recorded</dt><dd>{when(open.created_at)}{open.is_auto ? ' (automatic, from order status)' : ''}</dd>
              <dt className="text-[#6b7178]">Order status</dt><dd>{order ? `${order.status} · ${order.payment_status}` : '—'}</dd>
            </dl>
            {open.notes && <p className="text-xs text-[#6b7178]">{open.notes}</p>}
            <div className="flex flex-wrap gap-2 pt-2">
              {open.status === 'pending' && <Btn variant="primary" onClick={async () => { if (await mutate('Payment confirmed', () => fedExec(open.org_slug, 'payment_update', { id: open.id, status: 'paid' }), [...reload])) setOpen(null); }}>Confirm received</Btn>}
              {open.status === 'pending' && <Btn variant="danger" onClick={async () => { if (await mutate('Payment marked failed', () => fedExec(open.org_slug, 'payment_update', { id: open.id, status: 'failed' }), [...reload])) setOpen(null); }}>Mark failed</Btn>}
              {open.status === 'paid' && <Btn variant="danger" onClick={async () => { if (await mutate('Refund recorded', () => fedExec(open.org_slug, 'payment_update', { id: open.id, status: 'refunded', refunded_amount: open.amount }), [...reload])) setOpen(null); }}>Refund in full</Btn>}
            </div>
          </div>
        )}
      </Modal>
    </DataState>
  );
}
