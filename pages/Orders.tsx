import { useEffect, useMemo, useState } from 'react';
import { errorMessage } from '@epne/shared';
import { PageHeader, Card, Btn, Modal, Input, Select, OrgBadge } from '../components/shared';
import { DataState, useTable, SortHeader, Pagination, SearchInput, FilterSelect, GroupBadge, PeriodFilter, periodRange, inRange, TextArea, Toggle, type Period } from '../components/ui';
import { useData } from '../lib/DataContext';
import { fedExec, mutateDivision } from '../lib/federationClient';
import type { OrgSlug } from '../lib/types';
import { downloadCsv } from '../lib/csv';
import { peso, when } from '../lib/format';
import type { Order, OrderItem, OrgFilter } from '../lib/types';

type StatusLogEntry = { at: string; from: string; to: string; by: string };

function OrderDetail({ order, onClose }: { order: Order; onClose: () => void }) {
  const { payments, statusesFor, mutate } = useData();
  const [items, setItems] = useState<OrderItem[] | null>(null);
  const [itemsError, setItemsError] = useState('');
  const [log, setLog] = useState<StatusLogEntry[]>([]);
  const [status, setStatus] = useState(order.status);
  const [payStatus, setPayStatus] = useState(order.payment_status);
  const [cancelReason, setCancelReason] = useState('');
  const [pay, setPay] = useState({ amount: String(order.balance_due || ''), method: order.payment_method || 'Cash', status: 'paid', reference: '' });
  const [payErr, setPayErr] = useState('');

  useEffect(() => {
    let alive = true;
    mutateDivision<{ items: Record<string, unknown>[]; status_log: StatusLogEntry[] }>(order.org_slug, 'order_detail', { id: order.id })
      .then((res) => {
        if (!alive) return;
        setItems((res.items ?? []).map((r) => ({ ...r, qty: Number(r.qty), unit_price: Number(r.unit_price), line_total: Number(r.line_total) })) as OrderItem[]);
        setLog(res.status_log ?? []);
      })
      .catch((e) => {
        if (alive) setItemsError(errorMessage(e));
      });
    return () => { alive = false; };
  }, [order.id, order.org_slug, order.updated_at]);

  const orderStatuses = statusesFor(order.org_id, 'order');
  const payStatuses = statusesFor(order.org_id, 'payment');
  const cancelled = order.status_group === 'cancelled';
  const toCancel = orderStatuses.find((s) => s.value === status)?.status_group === 'cancelled' && !cancelled;
  const orderPayments = payments.filter((p) => p.order_id === order.id);
  const reload = ['orders', 'payments', 'summaries', 'monthly', 'products', 'movements', 'customers'] as const;

  const saveStatus = async () => {
    const patch: Record<string, unknown> = {};
    if (status !== order.status) patch.status = status;
    if (payStatus !== order.payment_status) patch.payment_status = payStatus;
    if (toCancel) {
      if (!cancelReason.trim()) return;
      patch.cancel_reason = cancelReason.trim();
    }
    if (Object.keys(patch).length === 0) return;
    await mutate(`Order ${order.order_no} updated`, () => fedExec(order.org_slug, 'order_update', { id: order.id, ...patch }), [...reload]);
  };
  const recordPayment = async () => {
    const amount = Number(pay.amount);
    if (!(amount > 0)) return setPayErr('Enter an amount above 0');
    if (pay.status === 'paid' && amount > order.balance_due + 0.001 && order.balance_due > 0) return setPayErr(`Amount is more than the balance due (${peso(order.balance_due)})`);
    setPayErr('');
    const ok = await mutate(`Payment of ${peso(amount)} recorded`, () => fedExec(order.org_slug, 'payment_insert', {
      org_id: order.org_id, order_id: order.id, amount, method: pay.method, status: pay.status, reference: pay.reference || null, notes: 'Recorded by Super Admin',
    }), [...reload]);
    if (ok) setPay({ ...pay, amount: '', reference: '' });
  };
  const refund = async (paymentId: string, amount: number) => {
    await mutate('Refund recorded', () => fedExec(order.org_slug, 'payment_update', { id: paymentId, refunded_amount: amount, status: 'refunded' }), [...reload]);
  };

  return (
    <Modal open title={`Order ${order.order_no}`} onClose={onClose} wide>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <OrgBadge slug={order.org_slug} name={order.org_name} /><GroupBadge label={order.status} group={order.status_group} /><GroupBadge label={order.payment_status} group={order.payment_group} />
            {order.flagged && <span className="text-[10px] font-bold text-[#dc2626] bg-[#fee2e2] px-1.5 rounded">FLAGGED</span>}
          </div>
          <div className="text-sm text-[#141414] space-y-0.5">
            <p><b>{order.customer_name || 'Walk-in customer'}</b> · {order.customer_email || 'no email'} · {order.customer_phone || 'no phone'}</p>
            <p className="text-[#6b7178]">{order.delivery_method || '—'} · {order.payment_method || '—'} · placed {when(order.created_at)} via {order.source_system}</p>
            {order.cancel_reason && <p className="text-[#dc2626]">Cancel reason: {order.cancel_reason}</p>}
          </div>
          <div className="rounded-xl border border-[#e0e3e7] overflow-hidden">
            <table className="w-full text-sm">
              <thead><tr className="bg-[#fafbfc] text-left text-[10px] uppercase tracking-widest text-[#6b7178] font-mono"><th className="py-2 px-3">Item</th><th className="py-2 px-3 text-right">Qty</th><th className="py-2 px-3 text-right">Price</th><th className="py-2 px-3 text-right">Line</th></tr></thead>
              <tbody>
                {items === null && !itemsError && <tr><td colSpan={4} className="py-4 text-center text-[#6b7178]">Loading items…</td></tr>}
                {itemsError && <tr><td colSpan={4} className="py-4 text-center text-[#dc2626]">Items unavailable: {itemsError}</td></tr>}
                {items?.map((i) => (
                  <tr key={i.id} className="border-t border-[#f0f1f3]"><td className="py-2 px-3"><span className="font-mono text-xs text-[#6b7178]">{i.sku}</span> {i.product_name}</td><td className="py-2 px-3 text-right font-mono">{i.qty} {i.unit}</td><td className="py-2 px-3 text-right font-mono">{peso(i.unit_price)}</td><td className="py-2 px-3 text-right font-mono">{peso(i.line_total)}</td></tr>
                ))}
              </tbody>
              <tfoot className="text-sm font-mono">
                <tr className="border-t border-[#e0e3e7]"><td colSpan={3} className="py-1.5 px-3 text-right text-[#6b7178]">Subtotal</td><td className="py-1.5 px-3 text-right">{peso(order.subtotal)}</td></tr>
                {order.discount > 0 && <tr><td colSpan={3} className="py-1.5 px-3 text-right text-[#6b7178]">Discount</td><td className="py-1.5 px-3 text-right">−{peso(order.discount)}</td></tr>}
                <tr><td colSpan={3} className="py-1.5 px-3 text-right text-[#6b7178]">Delivery</td><td className="py-1.5 px-3 text-right">{peso(order.delivery_fee)}</td></tr>
                <tr className="font-bold"><td colSpan={3} className="py-1.5 px-3 text-right">Total</td><td className="py-1.5 px-3 text-right">{peso(order.total)}</td></tr>
                <tr><td colSpan={3} className="py-1.5 px-3 text-right text-[#6b7178]">Collected / balance</td><td className="py-1.5 px-3 text-right">{peso(order.collected)} / {peso(order.balance_due)}</td></tr>
              </tfoot>
            </table>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178] mb-2">Payments</p>
            {orderPayments.length === 0 ? <p className="text-sm text-[#6b7178]">No payment records.</p> : (
              <div className="space-y-1">
                {orderPayments.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-center gap-2 text-sm border border-[#f0f1f3] rounded-lg px-3 py-2">
                    <span className="font-mono text-xs">{p.payment_no}</span><GroupBadge label={p.status} group={p.status} />
                    <span className="font-mono">{peso(p.amount)}</span><span className="text-[#6b7178]">{p.method} · {when(p.paid_at ?? p.created_at)}</span>
                    {p.refunded_amount > 0 && <span className="text-[#6b7178]">refunded {peso(p.refunded_amount)}</span>}
                    {p.status === 'paid' && <Btn size="sm" variant="ghost" onClick={() => refund(p.id, p.amount)}>Refund</Btn>}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178] mb-2">Status history</p>
            {log.length === 0 ? <p className="text-sm text-[#6b7178]">No status changes recorded since integration.</p> : (
              <ol className="text-xs space-y-1 font-mono">{log.map((l, i) => <li key={i}>{when(l.at)} · {l.from} → {l.to} · {l.by}</li>)}</ol>
            )}
            {Array.isArray(order.notes) && order.notes.length > 0 && <p className="text-xs text-[#6b7178] mt-2">Notes: {(order.notes as unknown[]).map(String).join(' · ')}</p>}
          </div>
        </div>
        <div className="space-y-4">
          <div className="rounded-xl border border-[#e0e3e7] p-4 space-y-3">
            <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178]">Update status</p>
            <Select label="Order status" value={status} disabled={cancelled} onChange={setStatus} options={orderStatuses.map((s) => ({ value: s.value, label: s.value }))} />
            {toCancel && <TextArea label="Cancel reason (required)" value={cancelReason} onChange={setCancelReason} rows={2} />}
            <Select label="Payment status" value={payStatus} onChange={setPayStatus} options={payStatuses.map((s) => ({ value: s.value, label: s.value }))} />
            {cancelled && <p className="text-[11px] text-[#6b7178]">Cancelled orders cannot be reopened (their stock was returned).</p>}
            <Btn variant="primary" disabled={(status === order.status && payStatus === order.payment_status) || (toCancel && !cancelReason.trim())} onClick={saveStatus}>Save status</Btn>
            <Toggle label="Flag for review" checked={order.flagged} onChange={(v) => mutate(v ? 'Order flagged' : 'Flag removed', () => fedExec(order.org_slug, 'order_update', { id: order.id, flagged: v }), ['orders'])} />
          </div>
          <div className="rounded-xl border border-[#e0e3e7] p-4 space-y-3">
            <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178]">Record payment</p>
            <Input label="Amount" type="number" min="0" step="0.01" value={pay.amount} onChange={(v) => setPay({ ...pay, amount: v })} />
            <Input label="Method" value={pay.method} onChange={(v) => setPay({ ...pay, method: v })} />
            <Select label="Payment record status" value={pay.status} onChange={(v) => setPay({ ...pay, status: v })} options={[{ value: 'paid', label: 'Paid (money received)' }, { value: 'pending', label: 'Pending (awaiting verification)' }]} />
            <Input label="Reference" value={pay.reference} onChange={(v) => setPay({ ...pay, reference: v })} />
            {payErr && <p className="text-xs text-[#dc2626]">{payErr}</p>}
            <Btn onClick={recordPayment} disabled={cancelled}>Record payment</Btn>
          </div>
        </div>
      </div>
    </Modal>
  );
}

type Line = { product_id: string; qty: string };
function NewOrder({ onClose, defaultOrg }: { onClose: () => void; defaultOrg: string }) {
  const { organizations, customers, products, statusesFor, refresh, toast, orgBySlug } = useData();
  const [orgSlug, setOrgSlug] = useState(defaultOrg);
  const org = orgBySlug(orgSlug);
  const [customerId, setCustomerId] = useState('');
  const [walkIn, setWalkIn] = useState('');
  const [lines, setLines] = useState<Line[]>([{ product_id: '', qty: '1' }]);
  const [delivery, setDelivery] = useState({ method: 'Store Pickup', fee: '0', address: '' });
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [payStatus, setPayStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const orgProducts = products.filter((p) => p.org_slug === orgSlug && p.is_active);
  const orgCustomers = customers.filter((c) => c.org_slug === orgSlug);
  const payStatuses = org ? statusesFor(org.id, 'payment').filter((s) => ['unpaid', 'paid', 'verifying'].includes(s.status_group)) : [];
  const subtotal = lines.reduce((s, l) => s + (orgProducts.find((p) => p.id === l.product_id)?.price ?? 0) * (Number(l.qty) || 0), 0);

  const submit = async () => {
    const items = lines.filter((l) => l.product_id).map((l) => ({ product_id: l.product_id, qty: Math.floor(Number(l.qty)) }));
    if (!org) return setErr('Choose an organization');
    if (items.length === 0 || items.some((i) => !(i.qty > 0))) return setErr('Add at least one product with a quantity of 1 or more');
    if (!customerId && !walkIn.trim()) return setErr('Choose a customer or enter a walk-in name');
    setBusy(true);
    setErr('');
    try {
      const res = await mutateDivision<{ data: { order_no: string } }>(orgSlug as OrgSlug, 'order_place', {
        p_org_slug: orgSlug,
        p_order: {
          customer_id: customerId || '', customer_name: customerId ? '' : walkIn.trim(), delivery_method: delivery.method,
          delivery_fee: Number(delivery.fee) || 0, delivery_address: delivery.address, payment_method: paymentMethod,
          payment_status: payStatus || undefined, notes: ['Created in Super Admin'],
        },
        p_items: items,
      });
      setBusy(false);
      toast(`Order ${res.data.order_no} created`);
      await refresh(['orders', 'payments', 'summaries', 'monthly', 'products', 'movements', 'customers']);
      onClose();
    } catch (e) {
      setBusy(false);
      setErr(errorMessage(e));
    }
  };

  return (
    <Modal open title="Create order for an organization" onClose={onClose} wide>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Select label="Organization" value={orgSlug} onChange={(v) => { setOrgSlug(v); setCustomerId(''); setLines([{ product_id: '', qty: '1' }]); setPayStatus(''); }} options={organizations.map((o) => ({ value: o.slug, label: o.name }))} />
        <Select label="Customer" value={customerId} onChange={setCustomerId} options={[{ value: '', label: '— Walk-in (type a name) —' }, ...orgCustomers.map((c) => ({ value: c.id, label: `${c.name} (${c.customer_code})` }))]} />
        {!customerId && <Input label="Walk-in customer name" value={walkIn} onChange={setWalkIn} />}
        <Input label="Delivery method" value={delivery.method} onChange={(v) => setDelivery({ ...delivery, method: v })} />
        <Input label="Delivery fee" type="number" min="0" value={delivery.fee} onChange={(v) => setDelivery({ ...delivery, fee: v })} />
        <Input label="Delivery address" value={delivery.address} onChange={(v) => setDelivery({ ...delivery, address: v })} />
        <Input label="Payment method" value={paymentMethod} onChange={setPaymentMethod} />
        <Select label="Initial payment status" value={payStatus} onChange={setPayStatus} options={[{ value: '', label: 'Organization default' }, ...payStatuses.map((s) => ({ value: s.value, label: s.value }))]} />
      </div>
      <div className="mt-4 space-y-2">
        <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178]">Items (prices come from the catalogue)</p>
        {lines.map((l, i) => (
          <div key={i} className="flex gap-2 items-end">
            <div className="flex-1"><Select value={l.product_id} onChange={(v) => setLines(lines.map((x, j) => (j === i ? { ...x, product_id: v } : x)))} options={[{ value: '', label: '— Choose product —' }, ...orgProducts.map((p) => ({ value: p.id, label: `${p.sku} · ${p.name} · ${peso(p.price)} · ${p.available_qty} available` }))]} /></div>
            <div className="w-24"><Input type="number" min="1" value={l.qty} onChange={(v) => setLines(lines.map((x, j) => (j === i ? { ...x, qty: v } : x)))} /></div>
            <Btn variant="ghost" onClick={() => setLines(lines.filter((_, j) => j !== i))} disabled={lines.length === 1}>✕</Btn>
          </div>
        ))}
        <Btn size="sm" onClick={() => setLines([...lines, { product_id: '', qty: '1' }])}>+ Add line</Btn>
        <p className="text-sm font-mono text-right">Subtotal {peso(subtotal)} + fee {peso(Number(delivery.fee) || 0)}</p>
      </div>
      {err && <p role="alert" className="text-xs text-[#dc2626] mt-2">{err}</p>}
      <div className="flex justify-end gap-2 pt-4"><Btn onClick={onClose}>Cancel</Btn><Btn variant="primary" disabled={busy} onClick={submit}>{busy ? 'Saving…' : 'Create order'}</Btn></div>
    </Modal>
  );
}

export default function Orders({ orgFilter, embedded }: { orgFilter: OrgFilter; embedded?: boolean }) {
  const { orders } = useData();
  const [group, setGroup] = useState('all');
  const [payGroup, setPayGroup] = useState('all');
  const [period, setPeriod] = useState<Period>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const rows = useMemo(() => {
    const range = periodRange(period, from, to);
    return orders.filter((o) => (orgFilter === 'all' || o.org_slug === orgFilter) && (group === 'all' || o.status_group === group)
      && (payGroup === 'all' || o.payment_group === payGroup) && inRange(o.created_at, range));
  }, [orders, orgFilter, group, payGroup, period, from, to]);
  const t = useTable(rows, { search: (o) => `${o.order_no} ${o.customer_name} ${o.customer_email} ${o.org_name}`, initialSort: { key: 'created_at', dir: 'desc' } });
  const open = orders.find((o) => o.id === openId) ?? null;

  return (
    <DataState keys={['orders', 'statuses']}>
      {!embedded && <PageHeader title="Orders" subtitle="Order status and payment status are tracked separately. Each organization keeps its own status names." />}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <SearchInput value={t.query} onChange={t.setQuery} placeholder="Search order no, customer…" />
        <FilterSelect label="Order status" value={group} onChange={setGroup} options={[{ value: 'all', label: 'All order statuses' }, { value: 'open', label: 'Open / pending' }, { value: 'in_progress', label: 'In progress' }, { value: 'completed', label: 'Completed' }, { value: 'cancelled', label: 'Cancelled' }, { value: 'returned', label: 'Returned' }]} />
        <FilterSelect label="Payment status" value={payGroup} onChange={setPayGroup} options={[{ value: 'all', label: 'All payment statuses' }, { value: 'unpaid', label: 'Unpaid' }, { value: 'verifying', label: 'Verifying' }, { value: 'paid', label: 'Paid' }, { value: 'refund_pending', label: 'Refund pending' }, { value: 'refunded', label: 'Refunded' }, { value: 'not_recorded', label: 'Not recorded' }]} />
        <PeriodFilter period={period} setPeriod={setPeriod} from={from} setFrom={setFrom} to={to} setTo={setTo} />
        <div className="flex-1" />
        <Btn onClick={() => downloadCsv('orders.csv', t.filtered.map((o) => ({ order_no: o.order_no, organization: o.org_name, customer: o.customer_name, items: o.item_count, qty: o.qty_total, subtotal: o.subtotal, discount: o.discount, delivery_fee: o.delivery_fee, total: o.total, collected: o.collected, balance_due: o.balance_due, payment_status: o.payment_status, order_status: o.status, created: o.created_at, updated: o.updated_at })))}>⇩ CSV</Btn>
        <Btn variant="primary" onClick={() => setCreating(true)}>+ New order</Btn>
      </div>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full min-w-max text-sm">
            <thead><tr className="border-b border-[#e0e3e7] text-left text-[10px] font-bold uppercase tracking-widest text-[#6b7178] font-mono">
              <th className="py-3 px-4"><SortHeader label="Order no" k="order_no" sort={t.sort} onSort={t.toggleSort} /></th>
              <th className="py-3 px-4">Org</th>
              <th className="py-3 px-4"><SortHeader label="Customer" k="customer_name" sort={t.sort} onSort={t.toggleSort} /></th>
              <th className="py-3 px-4 text-right">Items</th><th className="py-3 px-4 text-right">Qty</th>
              <th className="py-3 px-4 text-right"><SortHeader label="Total" k="total" sort={t.sort} onSort={t.toggleSort} /></th>
              <th className="py-3 px-4">Payment</th><th className="py-3 px-4">Order status</th>
              <th className="py-3 px-4"><SortHeader label="Created" k="created_at" sort={t.sort} onSort={t.toggleSort} /></th>
              <th className="py-3 px-4"><SortHeader label="Updated" k="updated_at" sort={t.sort} onSort={t.toggleSort} /></th>
            </tr></thead>
            <tbody>
              {t.pageRows.map((o) => (
                <tr key={o.id} onClick={() => setOpenId(o.id)} className="border-b border-[#f0f1f3] hover:bg-[#fafbfc] cursor-pointer" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setOpenId(o.id)}>
                  <td className="py-3 px-4 font-mono text-xs font-bold text-[#f7931e]">{o.order_no}{o.flagged && ' ⚑'}</td>
                  <td className="py-3 px-4"><OrgBadge slug={o.org_slug} name={o.org_name} /></td>
                  <td className="py-3 px-4">{o.customer_name || 'Walk-in'}</td>
                  <td className="py-3 px-4 text-right font-mono">{o.item_count}</td>
                  <td className="py-3 px-4 text-right font-mono">{o.qty_total}</td>
                  <td className="py-3 px-4 text-right font-mono">{peso(o.total)}</td>
                  <td className="py-3 px-4"><GroupBadge label={o.payment_status} group={o.payment_group} /></td>
                  <td className="py-3 px-4"><GroupBadge label={o.status} group={o.status_group} /></td>
                  <td className="py-3 px-4 text-xs text-[#6b7178]">{when(o.created_at)}</td>
                  <td className="py-3 px-4 text-xs text-[#6b7178]">{when(o.updated_at)}</td>
                </tr>
              ))}
              {t.pageRows.length === 0 && <tr><td colSpan={10} className="py-12 text-center text-[#6b7178]">No orders match.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={t.page} pages={t.pages} total={t.filtered.length} onPage={t.setPage} />
      </Card>
      {open && <OrderDetail key={open.id + open.updated_at} order={open} onClose={() => setOpenId(null)} />}
      {creating && <NewOrder defaultOrg={orgFilter === 'all' ? 'plumbing' : orgFilter} onClose={() => setCreating(false)} />}
    </DataState>
  );
}
