import { useMemo, useState } from 'react';
import { Card, KpiCard, Btn, StatusBadge } from '../components/shared';
import { DataState } from '../components/ui';
import { useData } from '../lib/DataContext';
import { useNav } from '../lib/router';
import { peso, short, relative } from '../lib/format';
import Products from './Products';
import Customers from './Customers';
import Suppliers from './Suppliers';
import Orders from './Orders';
import Payments from './Payments';
import Inventory from './Inventory';
import Users from './Users';
import ActivityLogPage from './ActivityLog';
import type { OrgSlug } from '../lib/types';

const TABS = ['Overview', 'Products', 'Stock', 'Customers', 'Suppliers', 'Orders', 'Payments', 'Staff', 'Activity'] as const;
type Tab = (typeof TABS)[number];

export default function OrganizationDetail({ slug }: { slug: string }) {
  const { organizations, summaries, products } = useData();
  const { go, query, setQuery } = useNav();
  const tab = (TABS.find((t) => t.toLowerCase() === query.get('tab')) ?? 'Overview') as Tab;
  const org = organizations.find((o) => o.slug === slug);
  const s = summaries.find((x) => x.slug === slug);
  const [showAll, setShowAll] = useState(false);

  // Which org-specific attribute keys this org's products use, and how often
  const attributeUsage = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of products) {
      if (p.org_slug !== slug) continue;
      for (const k of Object.keys(p.attributes ?? {})) m.set(k, (m.get(k) ?? 0) + 1);
    }
    return Array.from(m).sort((a, b) => b[1] - a[1]);
  }, [products, slug]);

  if (!org) {
    return (
      <DataState keys={['organizations']}>
        <Card className="p-6 text-sm text-[#6b7178]">Organization “{slug}” was not found. <button className="text-[#f7931e] underline cursor-pointer" onClick={() => go('/organizations')}>Back to organizations</button></Card>
      </DataState>
    );
  }
  const filter = org.slug as OrgSlug;

  return (
    <DataState keys={['organizations', 'summaries']}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <button onClick={() => go('/organizations')} className="text-xs text-[#6b7178] hover:text-[#f7931e] cursor-pointer">← All organizations</button>
          <h1 className="text-2xl font-bold text-[#141414] mt-1">{org.name}</h1>
          <p className="text-xs font-mono text-[#6b7178]">{org.code} · {org.address || 'No address on file'}</p>
        </div>
        <StatusBadge variant={org.is_active ? 'green' : 'gray'} label={org.is_active ? 'ACTIVE' : 'INACTIVE'} />
      </div>
      <div className="flex gap-1 overflow-x-auto mb-5 border-b border-[#e0e3e7]" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setQuery('tab', t === 'Overview' ? null : t.toLowerCase())}
            className={`px-4 py-2 text-sm font-medium whitespace-nowrap cursor-pointer border-b-2 -mb-px ${tab === t ? 'border-[#f7931e] text-[#141414]' : 'border-transparent text-[#6b7178] hover:text-[#141414]'}`}>{t}</button>
        ))}
      </div>

      {tab === 'Overview' && s && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard label="Gross sales" value={short(s.gross_sales)} sub={`Net ${short(s.net_sales)} · last 30 days ${short(s.gross_sales_30d)}`} />
            <KpiCard label="Collected" value={short(s.collected_payments)} sub={`Pending ${short(s.pending_payments)}`} />
            <KpiCard label="Orders" value={String(s.order_count)} sub={`${s.open_order_count} open · ${s.cancelled_count} cancelled`} />
            <KpiCard label="Stock value" value={short(s.stock_value)} sub={`${s.stock_units} units · ${s.low_stock_count} low · ${s.out_of_stock_count} out`} />
            <KpiCard label="Products" value={String(s.product_count)} sub={`${s.active_product_count} active`} />
            <KpiCard label="Customers" value={String(s.customer_count)} />
            <KpiCard label="Suppliers" value={String(s.supplier_count)} />
            <KpiCard label="Users" value={String(s.user_count)} sub={`Last order ${relative(s.last_order_at)}`} />
          </div>
          {s.incomplete_payment_orders > 0 && (
            <p className="rounded-xl border border-[#fde68a] bg-[#fef3c7] px-4 py-3 text-xs text-[#d97706]">
              Incomplete: {s.incomplete_payment_orders} order(s) have no payment record (“Not recorded”). Collected and pending amounts exclude what was never recorded.
            </p>
          )}
          <Card className="p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178] mb-3">Organization-specific product attributes</p>
            {attributeUsage.length === 0 ? <p className="text-sm text-[#6b7178]">No attributes recorded yet.</p> : (
              <div className="flex flex-wrap gap-2">
                {(showAll ? attributeUsage : attributeUsage.slice(0, 12)).map(([k, n]) => (
                  <span key={k} className="px-2 py-1 rounded-lg bg-[#fafbfc] border border-[#e0e3e7] text-xs font-mono">{k} <span className="text-[#6b7178]">×{n}</span></span>
                ))}
                {attributeUsage.length > 12 && <Btn size="sm" variant="ghost" onClick={() => setShowAll((v) => !v)}>{showAll ? 'Show less' : `+${attributeUsage.length - 12} more`}</Btn>}
              </div>
            )}
          </Card>
          <Card className="p-5 text-sm text-[#6b7178]">
            Retail value of stock: <span className="font-mono text-[#141414]">{peso(s.retail_value)}</span> · Refunded: <span className="font-mono text-[#141414]">{peso(s.refunded)}</span>
          </Card>
        </div>
      )}
      {tab === 'Products' && <Products orgFilter={filter} embedded />}
      {tab === 'Stock' && <Inventory orgFilter={filter} embedded />}
      {tab === 'Customers' && <Customers orgFilter={filter} embedded />}
      {tab === 'Suppliers' && <Suppliers orgFilter={filter} embedded />}
      {tab === 'Orders' && <Orders orgFilter={filter} embedded />}
      {tab === 'Payments' && <Payments orgFilter={filter} embedded />}
      {tab === 'Staff' && <Users orgFilter={filter} embedded />}
      {tab === 'Activity' && <ActivityLogPage orgFilter={filter} embedded />}
    </DataState>
  );
}
