import { useMemo, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { KpiCard, StatusBadge, Card, OrgBadge } from '../components/shared';
import { DataState, GroupBadge } from '../components/ui';
import { useData } from '../lib/DataContext';
import { useNav } from '../lib/router';
import { peso, short, relative, ORG_COLORS } from '../lib/format';
import type { OrgFilter } from '../lib/types';

const severityIcon: Record<string, string> = { info: '●', warning: '▲', critical: '■' };
const severityColor: Record<string, string> = { info: 'text-[#2563eb]', warning: 'text-[#d97706]', critical: 'text-[#dc2626]' };
const GROUP_COLORS: Record<string, string> = {
  open: '#d97706', in_progress: '#2563eb', completed: '#16a34a', cancelled: '#dc2626', returned: '#6b7178',
  unpaid: '#d97706', verifying: '#2563eb', paid: '#16a34a', refund_pending: '#60a5fa', refunded: '#6b7178', not_recorded: '#9ca3af',
};
const GROUP_LABEL: Record<string, string> = {
  open: 'Open', in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled', returned: 'Returned',
  unpaid: 'Unpaid', verifying: 'Verifying', paid: 'Paid', refund_pending: 'Refund pending', refunded: 'Refunded', not_recorded: 'Not recorded',
};

type TipProps = { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string };
const ChartTooltip = ({ active, payload, label }: TipProps) =>
  active && payload?.length ? (
    <div className="bg-[#141414] rounded-xl p-3 shadow-xl border border-[#2a2a2a] text-xs">
      {label && <p className="text-white font-bold mb-2">{label}</p>}
      {payload.map((p) => <p key={p.name} style={{ color: p.color }} className="font-mono">{p.name}: {typeof p.value === 'number' && p.value > 999 ? short(p.value) : p.value}</p>)}
    </div>
  ) : null;

export default function Dashboard({ orgFilter }: { orgFilter: OrgFilter }) {
  const { summaries, organizations, orders, payments, activity, products, monthly, profiles, realtime, lastSync, state } = useData();
  const { go } = useNav();
  const q = orgFilter === 'all' ? '' : `?org=${orgFilter}`;

  const sums = summaries.filter((s) => orgFilter === 'all' || s.slug === orgFilter);
  const total = (k: keyof (typeof sums)[number]) => sums.reduce((a, s) => a + Number(s[k] ?? 0), 0);
  const scopedOrders = orders.filter((o) => orgFilter === 'all' || o.org_slug === orgFilter);
  const scopedPayments = payments.filter((p) => orgFilter === 'all' || p.org_slug === orgFilter);
  const orgIds = new Set(sums.map((s) => s.org_id));
  const lowStock = products.filter((p) => (orgFilter === 'all' || p.org_slug === orgFilter) && p.is_active && (p.stock_status === 'Low Stock' || p.stock_status === 'Out of Stock'));
  const users = profiles.filter((p) => p.role !== 'customer' && (orgFilter === 'all' ? true : p.org_id && orgIds.has(p.org_id)));
  const incomplete = total('incomplete_payment_orders');

  const [salesYear, setSalesYear] = useState<string>('all');

  const availableYears = useMemo(() => {
    const yrs = new Set<string>(['2024', '2025', '2026']);
    for (const m of monthly) {
      if (orgFilter === 'all' || m.org_slug === orgFilter) yrs.add(m.month.slice(0, 4));
    }
    return Array.from(yrs).sort((a, b) => b.localeCompare(a));
  }, [monthly, orgFilter]);

  const yearlySalesData = useMemo(() => {
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    if (salesYear === 'all') {
      const byYear = new Map<string, Record<string, number | string>>();
      for (const y of [...availableYears].sort()) byYear.set(y, { label: y, electrical: 0, plumbing: 0, steel: 0 });
      for (const m of monthly) {
        if (orgFilter !== 'all' && m.org_slug !== orgFilter) continue;
        const y = m.month.slice(0, 4);
        const row = byYear.get(y) ?? { label: y, electrical: 0, plumbing: 0, steel: 0 };
        row[m.org_slug] = Number(row[m.org_slug] ?? 0) + Number(m.gross_sales ?? 0);
        byYear.set(y, row);
      }
      return Array.from(byYear.values());
    }
    const rows: Record<string, number | string>[] = MONTHS.map((label) => ({ label, electrical: 0, plumbing: 0, steel: 0 }));
    for (const m of monthly) {
      if (orgFilter !== 'all' && m.org_slug !== orgFilter) continue;
      if (!m.month.startsWith(salesYear + '-')) continue;
      const idx = Math.max(0, Math.min(11, parseInt(m.month.slice(5, 7), 10) - 1));
      rows[idx][m.org_slug] = Number(rows[idx][m.org_slug] ?? 0) + Number(m.gross_sales ?? 0);
    }
    return rows;
  }, [monthly, orgFilter, salesYear, availableYears]);

  // Monthly sales per org from v_sales_monthly (last 12 months that have data)
  const chartData = useMemo(() => {
    const byMonth = new Map<string, Record<string, number | string>>();
    for (const m of monthly) {
      if (orgFilter !== 'all' && m.org_slug !== orgFilter) continue;
      const key = m.month.slice(0, 7);
      const row = byMonth.get(key) ?? { month: new Date(m.month + 'T00:00:00').toLocaleDateString('en-PH', { month: 'short', year: '2-digit' }), key };
      row[m.org_slug] = m.gross_sales;
      byMonth.set(key, row);
    }
    return Array.from(byMonth.values()).sort((a, b) => String(a.key).localeCompare(String(b.key))).slice(-12);
  }, [monthly, orgFilter]);

  const statusDist = useMemo(() => {
    const m = new Map<string, number>();
    for (const o of scopedOrders) m.set(o.status_group, (m.get(o.status_group) ?? 0) + 1);
    return Array.from(m, ([group, value]) => ({ name: GROUP_LABEL[group] ?? group, group, value }));
  }, [scopedOrders]);
  const payDist = useMemo(() => {
    const m = new Map<string, number>();
    for (const o of scopedOrders) m.set(o.payment_group, (m.get(o.payment_group) ?? 0) + 1);
    return Array.from(m, ([group, value]) => ({ name: GROUP_LABEL[group] ?? group, group, value }));
  }, [scopedOrders]);

  const recentActivity = activity.filter((a) => orgFilter === 'all' || (a.org_id && orgIds.has(a.org_id))).slice(0, 10);
  const anyError = Object.values(state).some((s) => s.error);

  return (
    <DataState keys={['summaries', 'orders', 'payments', 'products', 'monthly', 'activity', 'organizations']}>
      <div className="space-y-6">
        <section className="fx-rise relative isolate min-h-[200px] overflow-hidden rounded-2xl border border-white/10 bg-[#141414] shadow-[0_18px_45px_-24px_rgba(20,20,20,0.7)] sm:min-h-[240px]">
          <img src="/epne-headquarters.png" alt="EPNE Hardware Corporation headquarters" className="absolute inset-0 h-full w-full object-cover object-center" />
          <div aria-hidden className="absolute inset-0 bg-[linear-gradient(90deg,rgba(10,10,10,0.9)_0%,rgba(10,10,10,0.6)_42%,rgba(10,10,10,0.08)_75%),linear-gradient(0deg,rgba(10,10,10,0.45)_0%,transparent_55%)]" />
          <div className="relative z-10 flex min-h-[200px] flex-col justify-between p-5 sm:min-h-[240px] sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/25 px-3 py-1.5 font-mono text-[10px] tracking-[0.18em] text-white/75 backdrop-blur-md">
                <span className={`h-1.5 w-1.5 rounded-full ${realtime === 'live' && !anyError ? 'bg-[#22a04b]' : 'bg-[#d97706]'}`} />
                SUPER ADMIN OVERVIEW
              </div>
              <div className="hidden rounded-xl border border-white/15 bg-black/25 px-4 py-2 text-right backdrop-blur-md sm:block">
                <p className="font-mono text-[9px] tracking-[0.18em] text-white/45">DATA STATUS</p>
                <p className="mt-1 text-xs font-semibold text-white">
                  {anyError ? 'Some data failed to load' : realtime === 'live' ? 'Live from database' : 'Realtime reconnecting'} · {relative(lastSync)}
                </p>
              </div>
            </div>
            <div className="max-w-xl">
              <p className="mb-2 font-mono text-[10px] tracking-[0.22em] text-[#f7931e]">EPNE HARDWARE CORPORATION</p>
              <h2 className="max-w-lg text-2xl font-bold leading-tight tracking-tight text-white drop-shadow-sm sm:text-4xl">One company. Three units. One clear view.</h2>
              <p className="mt-3 max-w-md text-sm leading-6 text-white/65">Every figure on this page is read from the shared database.</p>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 fx-stagger">
          <KpiCard label="Organizations" value={String(sums.length)} sub={`${sums.filter((s) => s.is_active).length} active`} icon={<span>◉</span>} onClick={() => go('/organizations')} />
          <KpiCard label="Products" value={String(total('product_count'))} sub={`${total('low_stock_count')} low · ${total('out_of_stock_count')} out`} icon={<span>▣</span>} onClick={() => go('/products' + q)} />
          <KpiCard label="Customers" value={String(total('customer_count'))} sub="Store customers" icon={<span>◈</span>} onClick={() => go('/customers' + q)} />
          <KpiCard label="Users" value={String(users.length)} sub="Admins and staff" icon={<span>◎</span>} onClick={() => go('/users' + q)} />
          <KpiCard label="Total Orders" value={String(total('order_count'))} sub={`${total('open_order_count')} pending · ${total('cancelled_count')} cancelled`} icon={<span>☰</span>} onClick={() => go('/orders' + q)} />
          <KpiCard label="Gross Sales" value={short(total('gross_sales'))} sub="Excludes cancelled orders" icon={<span>₱</span>} onClick={() => go('/reports' + q)} />
          <KpiCard label="Collected" value={short(total('collected_payments'))} sub="Paid payments minus refunds" icon={<span>✓</span>} onClick={() => go('/payments' + q)} />
          <KpiCard label="Pending Payments" value={short(total('pending_payments'))} sub={incomplete > 0 ? `Incomplete: ${incomplete} order(s) without payment records` : 'Not yet collected'} icon={<span>⏳</span>} onClick={() => go('/payments' + q)} />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <div className="xl:col-span-1 space-y-3">
            {sums.map((s) => (
              <button key={s.org_id} type="button" onClick={() => go(`/organizations/${s.slug}`)} aria-label={`View ${s.name}`}
                className="w-full rounded-xl border border-[#e0e3e7] bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[#f7931e]/60 hover:shadow-sm cursor-pointer">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <p className="font-bold text-[#141414] text-sm">{s.name}</p>
                    <p className="text-[11px] font-mono text-[#6b7178]">{s.code} · last order {relative(s.last_order_at)}</p>
                  </div>
                  <StatusBadge variant={s.is_active ? 'green' : 'gray'} label={s.is_active ? 'ACTIVE' : 'INACTIVE'} />
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div><p className="text-[10px] uppercase tracking-widest text-[#6b7178] font-mono">Gross</p><p className="text-sm font-bold font-mono text-[#141414]">{short(s.gross_sales)}</p></div>
                  <div><p className="text-[10px] uppercase tracking-widest text-[#6b7178] font-mono">Orders</p><p className="text-sm font-bold font-mono text-[#141414]">{s.order_count}</p></div>
                  <div><p className="text-[10px] uppercase tracking-widest text-[#6b7178] font-mono">Stock val.</p><p className="text-sm font-bold font-mono text-[#141414]">{short(s.stock_value)}</p></div>
                </div>
              </button>
            ))}
          </div>
          <Card className="xl:col-span-2 p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178] mb-4">Monthly Gross Sales by Organization</p>
            {chartData.length === 0 ? <p className="text-sm text-[#6b7178] py-16 text-center">No orders yet.</p> : (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={chartData} barCategoryGap="30%">
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f1f3" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fontFamily: 'JetBrains Mono', fill: '#6b7178' }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={short} tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: '#6b7178' }} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 11, fontFamily: 'JetBrains Mono' }} />
                  {organizations.filter((o) => orgFilter === 'all' || o.slug === orgFilter).map((o) => (
                    <Bar key={o.slug} dataKey={o.slug} name={o.name.replace('EPNE ', '')} fill={ORG_COLORS[o.slug]} radius={[3, 3, 0, 0]} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            )}
          </Card>
        </div>

        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178]">
                {salesYear === 'all' ? 'Yearly Gross Sales Comparison' : `Monthly Gross Sales — ${salesYear}`}
              </p>
              <p className="text-[11px] text-[#6b7178] mt-0.5">Adjust the year filter to inspect annual or monthly performance</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSalesYear('all')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition ${salesYear === 'all' ? 'bg-[#141414] text-white' : 'bg-[#f4f5f7] text-[#4b5563] hover:bg-[#e5e7eb]'}`}
              >
                All Years
              </button>
              {availableYears.map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => setSalesYear(y)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition ${salesYear === y ? 'bg-[#f7931e] text-white' : 'bg-[#f4f5f7] text-[#4b5563] hover:bg-[#e5e7eb]'}`}
                >
                  {y}
                </button>
              ))}
            </div>
          </div>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={yearlySalesData} barCategoryGap="28%">
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f1f3" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fontFamily: 'JetBrains Mono', fill: '#6b7178' }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={short} tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: '#6b7178' }} axisLine={false} tickLine={false} />
              <Tooltip content={<ChartTooltip />} />
              <Legend wrapperStyle={{ fontSize: 11, fontFamily: 'JetBrains Mono' }} />
              {organizations.filter((o) => orgFilter === 'all' || o.slug === orgFilter).map((o) => (
                <Bar key={o.slug} dataKey={o.slug} name={o.name.replace('EPNE ', '')} fill={ORG_COLORS[o.slug]} radius={[3, 3, 0, 0]} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[{ title: 'Order Status Distribution', data: statusDist }, { title: 'Payment Status Distribution', data: payDist }].map((c) => (
            <Card key={c.title} className="p-5">
              <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178] mb-2">{c.title}</p>
              {c.data.length === 0 ? <p className="text-sm text-[#6b7178] py-10 text-center">No orders yet.</p> : (
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie data={c.data} dataKey="value" nameKey="name" innerRadius={45} outerRadius={75} paddingAngle={2}>
                      {c.data.map((d) => <Cell key={d.group} fill={GROUP_COLORS[d.group] ?? '#9ca3af'} />)}
                    </Pie>
                    <Tooltip content={<ChartTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </Card>
          ))}
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <Card className="xl:col-span-2">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#e0e3e7]">
              <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178]">Recent Orders</p>
              <button onClick={() => go('/orders' + q)} className="text-[10px] font-bold uppercase tracking-wider text-[#f7931e] cursor-pointer">View all →</button>
            </div>
            <div className="divide-y divide-[#f0f1f3]">
              {scopedOrders.slice(0, 6).map((o) => (
                <div key={o.id} className="px-5 py-3 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2"><span className="text-xs font-mono font-bold text-[#f7931e]">{o.order_no}</span><OrgBadge slug={o.org_slug} name={o.org_name} /></div>
                    <p className="text-sm text-[#141414] font-medium mt-0.5 truncate">{o.customer_name || 'Walk-in'} · {relative(o.created_at)}</p>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <p className="text-sm font-bold font-mono text-[#141414]">{peso(o.total)}</p>
                    <div className="flex gap-1 justify-end"><GroupBadge label={o.status} group={o.status_group} /><GroupBadge label={o.payment_status} group={o.payment_group} /></div>
                  </div>
                </div>
              ))}
              {scopedOrders.length === 0 && <p className="px-5 py-8 text-sm text-[#6b7178] text-center">No orders yet.</p>}
            </div>
          </Card>
          <Card>
            <div className="px-5 py-4 border-b border-[#e0e3e7] flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178]">Activity Feed</p>
              <button onClick={() => go('/activity' + q)} className="text-[10px] font-bold uppercase tracking-wider text-[#f7931e] cursor-pointer">All →</button>
            </div>
            <div className="divide-y divide-[#f0f1f3] max-h-80 overflow-y-auto">
              {recentActivity.map((a) => (
                <div key={a.id} className="px-4 py-3 flex gap-2.5">
                  <span className={`text-[10px] mt-0.5 shrink-0 ${severityColor[a.severity]}`}>{severityIcon[a.severity]}</span>
                  <div className="min-w-0">
                    <p className="text-[11px] text-[#141414] leading-snug">{a.summary}</p>
                    <p className="text-[10px] font-mono text-[#9ba3af] mt-0.5">{a.user_name || 'System'} · {a.source_system} · {relative(a.created_at)}</p>
                  </div>
                </div>
              ))}
              {recentActivity.length === 0 && <p className="px-4 py-8 text-sm text-[#6b7178] text-center">No activity recorded yet.</p>}
            </div>
          </Card>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <Card>
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#e0e3e7]">
              <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178]">Recent Payments</p>
              <button onClick={() => go('/payments' + q)} className="text-[10px] font-bold uppercase tracking-wider text-[#f7931e] cursor-pointer">View all →</button>
            </div>
            <div className="divide-y divide-[#f0f1f3]">
              {scopedPayments.slice(0, 6).map((p) => (
                <div key={p.id} className="px-5 py-3 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2"><span className="text-xs font-mono font-bold text-[#141414]">{p.payment_no ?? '—'}</span><OrgBadge slug={p.org_slug} /></div>
                    <p className="text-xs text-[#6b7178] mt-0.5 truncate">{p.order_no} · {p.method} · {relative(p.paid_at ?? p.created_at)}</p>
                  </div>
                  <div className="text-right"><p className="text-sm font-bold font-mono">{peso(p.amount)}</p><GroupBadge label={p.status} group={p.status} /></div>
                </div>
              ))}
              {scopedPayments.length === 0 && <p className="px-5 py-8 text-sm text-[#6b7178] text-center">No payments yet.</p>}
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#e0e3e7]">
              <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178]">Low-Stock Alerts</p>
              <span className="text-xs font-mono text-[#d97706]">{lowStock.length}</span>
            </div>
            <div className="divide-y divide-[#f0f1f3] max-h-80 overflow-y-auto">
              {lowStock.slice(0, 12).map((p) => (
                <button key={p.id} onClick={() => go('/inventory?org=' + p.org_slug)} className="w-full text-left px-5 py-3 flex items-center gap-3 hover:bg-[#fafbfc] cursor-pointer">
                  <div className="flex-1 min-w-0"><p className="text-sm font-medium text-[#141414] truncate">{p.name}</p><p className="text-[11px] font-mono text-[#6b7178]">{p.sku} · reorder at {p.reorder_level}</p></div>
                  <OrgBadge slug={p.org_slug} />
                  <span className={`text-sm font-bold font-mono ${p.available_qty === 0 ? 'text-[#dc2626]' : 'text-[#d97706]'}`}>{p.available_qty}</span>
                </button>
              ))}
              {lowStock.length === 0 && <p className="px-5 py-8 text-sm text-[#6b7178] text-center">All products are above their reorder level.</p>}
            </div>
          </Card>
        </div>
      </div>
    </DataState>
  );
}
