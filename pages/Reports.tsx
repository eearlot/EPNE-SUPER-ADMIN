import { useMemo, useState } from 'react';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { PageHeader, Card, Btn, KpiCard, OrgBadge } from '../components/shared';
import { DataState, PeriodFilter, periodRange, inRange, type Period } from '../components/ui';
import { useData } from '../lib/DataContext';
import { downloadCsv } from '../lib/csv';
import { peso, short, ORG_COLORS } from '../lib/format';
import type { Order, OrgFilter } from '../lib/types';

const GROUP_COLORS: Record<string, string> = {
  open: '#d97706', in_progress: '#2563eb', completed: '#16a34a', cancelled: '#dc2626', returned: '#6b7178',
  unpaid: '#d97706', verifying: '#2563eb', paid: '#16a34a', refund_pending: '#60a5fa', refunded: '#6b7178', not_recorded: '#9ca3af',
};

/** Finance rules (same as the database views): pending is not collected, cancelled is not a sale, refunds are subtracted once. */
function metrics(rows: Order[]) {
  const sales = rows.filter((o) => o.status_group !== 'cancelled');
  const cancelled = rows.filter((o) => o.status_group === 'cancelled');
  const gross = sales.reduce((s, o) => s + o.total, 0);
  const refundedOnSales = sales.reduce((s, o) => s + o.refunded_amount, 0);
  return {
    orders: rows.length,
    gross,
    net: gross - refundedOnSales,
    collected: rows.reduce((s, o) => s + o.collected, 0),
    pending: sales.reduce((s, o) => s + o.balance_due, 0),
    unpaidCount: sales.filter((o) => o.payment_group === 'unpaid' || o.payment_group === 'verifying').length,
    unpaidAmount: sales.filter((o) => o.payment_group === 'unpaid' || o.payment_group === 'verifying').reduce((s, o) => s + o.balance_due, 0),
    refunded: rows.reduce((s, o) => s + o.refunded_amount, 0),
    cancelledCount: cancelled.length,
    cancelledAmount: cancelled.reduce((s, o) => s + o.total, 0),
    incomplete: rows.filter((o) => o.payment_incomplete).length,
  };
}

export default function Reports({ orgFilter }: { orgFilter: OrgFilter }) {
  const { orders, organizations, summaries } = useData();
  const [period, setPeriod] = useState<Period>('year');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const rows = useMemo(() => {
    const range = periodRange(period, from, to);
    return orders.filter((o) => (orgFilter === 'all' || o.org_slug === orgFilter) && inRange(o.created_at, range));
  }, [orders, orgFilter, period, from, to]);
  const m = metrics(rows);
  const orgs = organizations.filter((o) => orgFilter === 'all' || o.slug === orgFilter);
  const perOrg = orgs.map((o) => ({ org: o, ...metrics(rows.filter((r) => r.org_slug === o.slug)) }));

  const trend = useMemo(() => {
    const daily = period === 'today' || period === 'week' || period === 'month';
    const map = new Map<string, Record<string, number | string>>();
    for (const o of rows) {
      if (o.status_group === 'cancelled') continue;
      const d = new Date(o.created_at);
      const key = daily ? d.toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }) : d.toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }).slice(0, 7);
      const row = map.get(key) ?? { key };
      row[o.org_slug] = Number(row[o.org_slug] ?? 0) + o.total;
      map.set(key, row);
    }
    return Array.from(map.values()).sort((a, b) => String(a.key).localeCompare(String(b.key)));
  }, [rows, period]);
  const dist = (f: (o: Order) => string) => Array.from(rows.reduce((mm, o) => mm.set(f(o), (mm.get(f(o)) ?? 0) + 1), new Map<string, number>()), ([name, value]) => ({ name, value }));

  return (
    <DataState keys={['orders', 'summaries', 'organizations']}>
      <PageHeader title="Sales & Revenue Reports" subtitle="Currency: PHP. Gross, net and collected are kept separate. Computed from order and payment records."
        actions={<Btn onClick={() => downloadCsv('consolidated-report.csv', perOrg.map((p) => ({ organization: p.org.name, orders: p.orders, gross_sales: p.gross, net_sales: p.net, collected: p.collected, pending: p.pending, unpaid_orders: p.unpaidCount, refunded: p.refunded, cancelled_orders: p.cancelledCount, cancelled_amount: p.cancelledAmount, orders_without_payment_record: p.incomplete })))}>⇩ Consolidated CSV</Btn>} />
      <div className="flex flex-wrap gap-2 mb-4"><PeriodFilter period={period} setPeriod={setPeriod} from={from} setFrom={setFrom} to={to} setTo={setTo} /></div>
      {m.incomplete > 0 && (
        <p className="mb-4 rounded-xl border border-[#fde68a] bg-[#fef3c7] px-4 py-3 text-xs text-[#d97706]">
          Incomplete: {m.incomplete} order(s) in this range have no recorded payment (payment status “Not recorded”). Collected excludes them; pending includes their full balance.
        </p>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <KpiCard label="Gross sales" value={short(m.gross)} sub={`${m.orders - m.cancelledCount} non-cancelled orders`} />
        <KpiCard label="Net sales" value={short(m.net)} sub="Gross minus refunds" />
        <KpiCard label="Collected" value={short(m.collected)} sub="Paid payments minus refunds" />
        <KpiCard label="Pending payments" value={short(m.pending)} sub="Not yet collected" />
        <KpiCard label="Unpaid orders" value={String(m.unpaidCount)} sub={peso(m.unpaidAmount)} />
        <KpiCard label="Refunded" value={short(m.refunded)} />
        <KpiCard label="Cancelled" value={String(m.cancelledCount)} sub={`${peso(m.cancelledAmount)} (not counted as sales)`} />
        <KpiCard label="All orders" value={String(m.orders)} />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4">
        <Card className="p-5">
          <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178] mb-4">Sales comparison by organization</p>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={perOrg.map((p) => ({ name: p.org.name.replace('EPNE ', ''), Gross: p.gross, Net: p.net, Collected: p.collected, Pending: p.pending }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f1f3" /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis tickFormatter={short} tick={{ fontSize: 10 }} />
              <Tooltip formatter={(v) => peso(Number(v))} /><Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="Gross" fill="#f7931e" /><Bar dataKey="Net" fill="#a8870f" /><Bar dataKey="Collected" fill="#16a34a" /><Bar dataKey="Pending" fill="#d97706" />
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178] mb-4">Sales trend (gross, excluding cancelled)</p>
          {trend.length === 0 ? <p className="text-sm text-[#6b7178] py-16 text-center">No sales in this range.</p> : (
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f1f3" /><XAxis dataKey="key" tick={{ fontSize: 10 }} /><YAxis tickFormatter={short} tick={{ fontSize: 10 }} />
                <Tooltip formatter={(v) => peso(Number(v))} /><Legend wrapperStyle={{ fontSize: 11 }} />
                {orgs.map((o) => <Line key={o.slug} type="monotone" dataKey={o.slug} name={o.name.replace('EPNE ', '')} stroke={ORG_COLORS[o.slug]} strokeWidth={2} dot={false} connectNulls />)}
              </LineChart>
            </ResponsiveContainer>
          )}
        </Card>
        {[{ title: 'Order status distribution', data: dist((o) => o.status_group) }, { title: 'Payment status distribution', data: dist((o) => o.payment_group) }].map((c) => (
          <Card key={c.title} className="p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178] mb-2">{c.title}</p>
            {c.data.length === 0 ? <p className="text-sm text-[#6b7178] py-10 text-center">No orders in this range.</p> : (
              <ResponsiveContainer width="100%" height={220}>
                <PieChart><Pie data={c.data} dataKey="value" nameKey="name" innerRadius={45} outerRadius={80} paddingAngle={2}>{c.data.map((d) => <Cell key={d.name} fill={GROUP_COLORS[d.name] ?? '#9ca3af'} />)}</Pie><Tooltip /><Legend wrapperStyle={{ fontSize: 11 }} /></PieChart>
              </ResponsiveContainer>
            )}
          </Card>
        ))}
      </div>
      <Card>
        <div className="px-5 py-4 border-b border-[#e0e3e7] text-xs font-bold uppercase tracking-widest text-[#6b7178]">Organization performance comparison</div>
        <div className="overflow-x-auto"><table className="w-full min-w-max text-sm">
          <thead><tr className="text-left text-[10px] uppercase tracking-widest text-[#6b7178] font-mono border-b border-[#e0e3e7]">
            {['Organization', 'Orders', 'Gross', 'Net', 'Collected', 'Pending', 'Refunded', 'Cancelled', 'Avg order', 'Stock value'].map((h) => <th key={h} className="py-3 px-4">{h}</th>)}
          </tr></thead>
          <tbody>
            {perOrg.map((p) => {
              const s = summaries.find((x) => x.slug === p.org.slug);
              const nonCancelled = p.orders - p.cancelledCount;
              return (
                <tr key={p.org.id} className="border-b border-[#f0f1f3] font-mono">
                  <td className="py-3 px-4 font-sans"><OrgBadge slug={p.org.slug} /> {p.org.name}</td><td className="py-3 px-4">{p.orders}</td>
                  <td className="py-3 px-4">{peso(p.gross)}</td><td className="py-3 px-4">{peso(p.net)}</td><td className="py-3 px-4">{peso(p.collected)}</td>
                  <td className="py-3 px-4">{peso(p.pending)}</td><td className="py-3 px-4">{peso(p.refunded)}</td><td className="py-3 px-4">{p.cancelledCount}</td>
                  <td className="py-3 px-4">{nonCancelled ? peso(p.gross / nonCancelled) : '—'}</td><td className="py-3 px-4">{s ? peso(s.stock_value) : 'Unavailable'}</td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      </Card>
    </DataState>
  );
}
