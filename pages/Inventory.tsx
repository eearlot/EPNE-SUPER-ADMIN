import { useEffect, useMemo, useState } from 'react';
import { PageHeader, Card, Btn, Modal, Input, Select, OrgBadge, KpiCard } from '../components/shared';
import { DataState, useTable, SortHeader, Pagination, SearchInput, FilterSelect, stockBadge } from '../components/ui';
import { useData } from '../lib/DataContext';
import { fedExec } from '../lib/federationClient';
import { useNav } from '../lib/router';
import { downloadCsv } from '../lib/csv';
import { peso, short, when } from '../lib/format';
import type { OrgFilter, Product } from '../lib/types';

export default function Inventory({ orgFilter, embedded }: { orgFilter: OrgFilter; embedded?: boolean }) {
  const { products, movements, suppliers, mutate } = useData();
  const { query: navQuery } = useNav();
  const targetProductId = navQuery.get('productId') ?? '';
  const targetSku = navQuery.get('sku') ?? '';
  const targetProductName = navQuery.get('productName') ?? '';
  const [highlightedId, setHighlightedId] = useState<string>('');
  const [view, setView] = useState<'stock' | 'movements'>('stock');
  const [stock, setStock] = useState('all');
  const [mtype, setMtype] = useState('all');
  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const [form, setForm] = useState({ type: 'in', qty: '', reference: '', reason: '', supplier_id: '', unit_cost: '' });
  const [err, setErr] = useState('');

  const scoped = products.filter((p) => (orgFilter === 'all' || p.org_slug === orgFilter) && p.track_inventory && p.product_type === 'PRODUCT');
  const rows = useMemo(() => scoped.filter((p) => stock === 'all' || p.stock_status === stock), [scoped, stock]);
  const t = useTable(rows, { search: (p) => `${p.sku} ${p.name}`, initialSort: { key: 'available_qty', dir: 'asc' } });

  useEffect(() => {
    if (!targetProductId && !targetSku && !targetProductName) return;
    setView('stock');
    setStock('all');
    const cleanName = targetProductName.replace(/^\[TEST\]\s*/i, '').trim().toLowerCase();
    const match =
      scoped.find((p) => targetProductId && p.id === targetProductId) ??
      scoped.find((p) => targetSku && p.sku.toLowerCase() === targetSku.toLowerCase()) ??
      scoped.find((p) => cleanName && p.name.toLowerCase().includes(cleanName));
    if (!match) return;
    t.setQuery(match.sku);
    setHighlightedId(match.id);
    const timer = window.setTimeout(() => {
      const el = document.querySelector(`[data-inventory-product-id="${match.id}"]`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
    const clearTimer = window.setTimeout(() => setHighlightedId(''), 6000);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(clearTimer);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetProductId, targetSku, targetProductName, scoped.length]);
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const mrows = useMemo(() => movements.filter((m) => {
    const p = productById.get(m.product_id);
    return p && (orgFilter === 'all' || p.org_slug === orgFilter) && (mtype === 'all' || m.type === mtype);
  }), [movements, productById, orgFilter, mtype]);
  const mt = useTable(mrows, { search: (m) => `${productById.get(m.product_id)?.sku ?? ''} ${productById.get(m.product_id)?.name ?? ''} ${m.reference} ${m.label}`, initialSort: { key: 'created_at', dir: 'desc' } });

  const submit = async () => {
    if (!adjusting) return;
    const qty = Math.trunc(Number(form.qty));
    if (!qty || (form.type !== 'adjust' && qty < 0)) return setErr(form.type === 'adjust' ? 'Enter the change, e.g. -3 or 5' : 'Enter a positive quantity');
    if (form.type === 'out' && qty > adjusting.stock_qty - adjusting.reserved_qty) return setErr(`Only ${adjusting.stock_qty - adjusting.reserved_qty} available`);
    if (!form.reason.trim()) return setErr('Give a reason (it is kept in the stock ledger)');
    setErr('');
    const ok = await mutate(`Stock ${form.type} recorded for ${adjusting.sku}`, () => fedExec(adjusting.org_slug, 'inventory_movement', {
      p_product_id: adjusting.id, p_type: form.type, p_qty: qty, p_reference: form.reference || 'SUPER-ADMIN', p_reason: form.reason.trim(),
      p_supplier_id: form.supplier_id || null, p_unit_cost: form.unit_cost ? Number(form.unit_cost) : null,
    }), ['products', 'movements', 'summaries']);
    if (ok) setAdjusting(null);
  };

  const units = scoped.reduce((s, p) => s + p.stock_qty, 0);
  const value = scoped.reduce((s, p) => s + p.stock_value, 0);
  const low = scoped.filter((p) => p.stock_status === 'Low Stock').length;
  const out = scoped.filter((p) => p.stock_status === 'Out of Stock').length;

  return (
    <DataState keys={['products', 'movements']}>
      {!embedded && <PageHeader title="Inventory" subtitle="Stock on hand, reservations for unpaid orders, and the stock ledger. Every change is recorded as a movement." />}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <KpiCard label="Units on hand" value={units.toLocaleString()} />
        <KpiCard label="Stock value (cost)" value={short(value)} />
        <KpiCard label="Low stock" value={String(low)} />
        <KpiCard label="Out of stock" value={String(out)} />
      </div>
      <div className="flex gap-1 mb-4" role="tablist">
        {(['stock', 'movements'] as const).map((v) => (
          <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} className={`px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${view === v ? 'bg-[#141414] text-white' : 'bg-white border border-[#e0e3e7] text-[#6b7178]'}`}>{v === 'stock' ? 'Stock levels' : 'Movements ledger'}</button>
        ))}
      </div>
      {view === 'stock' ? (
        <>
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <SearchInput value={t.query} onChange={t.setQuery} placeholder="Search SKU or name…" />
            <FilterSelect label="Stock" value={stock} onChange={setStock} options={['all', 'In Stock', 'Low Stock', 'Out of Stock'].map((v) => ({ value: v, label: v === 'all' ? 'All stock levels' : v }))} />
            <div className="flex-1" />
            <Btn onClick={() => downloadCsv('stock.csv', t.filtered.map((p) => ({ organization: p.org_name, sku: p.sku, name: p.name, on_hand: p.stock_qty, reserved: p.reserved_qty, available: p.available_qty, reorder_level: p.reorder_level, status: p.stock_status, cost: p.cost, stock_value: p.stock_value })))}>⇩ CSV</Btn>
          </div>
          <Card>
            <div className="overflow-x-auto"><table className="w-full min-w-max text-sm">
              <thead><tr className="border-b border-[#e0e3e7] text-left text-[10px] font-bold uppercase tracking-widest text-[#6b7178] font-mono">
                <th className="py-3 px-4"><SortHeader label="SKU" k="sku" sort={t.sort} onSort={t.toggleSort} /></th><th className="py-3 px-4">Product</th><th className="py-3 px-4">Org</th>
                <th className="py-3 px-4 text-right"><SortHeader label="On hand" k="stock_qty" sort={t.sort} onSort={t.toggleSort} /></th>
                <th className="py-3 px-4 text-right">Reserved</th>
                <th className="py-3 px-4 text-right"><SortHeader label="Available" k="available_qty" sort={t.sort} onSort={t.toggleSort} /></th>
                <th className="py-3 px-4 text-right">Reorder at</th><th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right"><SortHeader label="Value" k="stock_value" sort={t.sort} onSort={t.toggleSort} /></th><th />
              </tr></thead>
              <tbody>
                {t.pageRows.map((p) => (
                  <tr
                    key={p.id}
                    data-inventory-product-id={p.id}
                    className={`border-b border-[#f0f1f3] transition-colors ${highlightedId === p.id ? 'bg-[#fffbeb] ring-2 ring-[#f7931e] animate-pulse' : ''}`}
                  >
                    <td className="py-3 px-4 font-mono text-xs font-bold">{p.sku}</td><td className="py-3 px-4">{p.name}</td><td className="py-3 px-4"><OrgBadge slug={p.org_slug} /></td>
                    <td className="py-3 px-4 text-right font-mono">{p.stock_qty}</td><td className="py-3 px-4 text-right font-mono text-[#6b7178]">{p.reserved_qty}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold">{p.available_qty}</td><td className="py-3 px-4 text-right font-mono text-[#6b7178]">{p.reorder_level}</td>
                    <td className="py-3 px-4">{stockBadge(p.stock_status)}</td><td className="py-3 px-4 text-right font-mono">{peso(p.stock_value)}</td>
                    <td className="py-3 px-4 text-right"><Btn size="sm" onClick={() => { setErr(''); setForm({ type: 'in', qty: '', reference: '', reason: '', supplier_id: '', unit_cost: '' }); setAdjusting(p); }}>Adjust</Btn></td>
                  </tr>
                ))}
                {t.pageRows.length === 0 && <tr><td colSpan={10} className="py-12 text-center text-[#6b7178]">No products match.</td></tr>}
              </tbody>
            </table></div>
            <Pagination page={t.page} pages={t.pages} total={t.filtered.length} onPage={t.setPage} />
          </Card>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <SearchInput value={mt.query} onChange={mt.setQuery} placeholder="Search product, reference…" />
            <FilterSelect label="Type" value={mtype} onChange={setMtype} options={[{ value: 'all', label: 'In, out and adjust' }, { value: 'in', label: 'In' }, { value: 'out', label: 'Out' }, { value: 'adjust', label: 'Adjust' }]} />
            <div className="flex-1" />
            <Btn onClick={() => downloadCsv('stock-movements.csv', mt.filtered.map((m) => ({ when: m.created_at, sku: productById.get(m.product_id)?.sku, product: productById.get(m.product_id)?.name, type: m.type, qty: m.qty, balance_after: m.balance_after, label: m.label, reference: m.reference, reason: m.reason, by: m.created_by_name })))}>⇩ CSV</Btn>
          </div>
          <Card>
            <div className="overflow-x-auto"><table className="w-full min-w-max text-sm">
              <thead><tr className="border-b border-[#e0e3e7] text-left text-[10px] font-bold uppercase tracking-widest text-[#6b7178] font-mono">
                <th className="py-3 px-4"><SortHeader label="When" k="created_at" sort={mt.sort} onSort={mt.toggleSort} /></th><th className="py-3 px-4">Product</th><th className="py-3 px-4">Org</th>
                <th className="py-3 px-4">Type</th><th className="py-3 px-4 text-right">Qty</th><th className="py-3 px-4 text-right">Balance</th><th className="py-3 px-4">Reference</th><th className="py-3 px-4">Reason</th><th className="py-3 px-4">By</th>
              </tr></thead>
              <tbody>
                {mt.pageRows.map((m) => {
                  const p = productById.get(m.product_id);
                  return (
                    <tr key={m.id} className="border-b border-[#f0f1f3]">
                      <td className="py-3 px-4 text-xs text-[#6b7178]">{when(m.created_at)}</td><td className="py-3 px-4"><span className="font-mono text-xs">{p?.sku}</span> {p?.name}</td>
                      <td className="py-3 px-4">{p && <OrgBadge slug={p.org_slug} />}</td>
                      <td className="py-3 px-4 text-xs font-mono uppercase">{m.type}<span className="normal-case text-[#6b7178]"> · {m.label}</span></td>
                      <td className={`py-3 px-4 text-right font-mono ${m.type === 'out' || m.qty < 0 ? 'text-[#dc2626]' : 'text-[#16a34a]'}`}>{m.type === 'out' ? -m.qty : m.qty > 0 ? `+${m.qty}` : m.qty}</td>
                      <td className="py-3 px-4 text-right font-mono">{m.balance_after}</td><td className="py-3 px-4 font-mono text-xs">{m.reference}</td>
                      <td className="py-3 px-4 text-xs text-[#6b7178] max-w-xs truncate">{m.reason}</td><td className="py-3 px-4 text-xs">{m.created_by_name}</td>
                    </tr>
                  );
                })}
                {mt.pageRows.length === 0 && <tr><td colSpan={9} className="py-12 text-center text-[#6b7178]">No movements recorded.</td></tr>}
              </tbody>
            </table></div>
            <Pagination page={mt.page} pages={mt.pages} total={mt.filtered.length} onPage={mt.setPage} />
          </Card>
        </>
      )}

      <Modal open={!!adjusting} title={`Stock movement · ${adjusting?.sku ?? ''}`} onClose={() => setAdjusting(null)}>
        {adjusting && (
          <div className="space-y-3">
            <p className="text-sm text-[#6b7178]">{adjusting.name} · on hand <b className="font-mono">{adjusting.stock_qty}</b>, reserved <b className="font-mono">{adjusting.reserved_qty}</b></p>
            <Select label="Type" value={form.type} onChange={(v) => setForm({ ...form, type: v })} options={[{ value: 'in', label: 'Stock in (received)' }, { value: 'out', label: 'Stock out (damaged, used…)' }, { value: 'adjust', label: 'Adjust (count correction, + or −)' }]} />
            <Input label={form.type === 'adjust' ? 'Change (e.g. -3 or 5)' : 'Quantity'} type="number" value={form.qty} onChange={(v) => setForm({ ...form, qty: v })} />
            <Input label="Reference" value={form.reference} onChange={(v) => setForm({ ...form, reference: v })} placeholder="Delivery receipt, count sheet…" />
            <Input label="Reason" required value={form.reason} onChange={(v) => setForm({ ...form, reason: v })} />
            {form.type === 'in' && (
              <div className="grid grid-cols-2 gap-3">
                <Select label="Supplier" value={form.supplier_id} onChange={(v) => setForm({ ...form, supplier_id: v })} options={[{ value: '', label: '— None —' }, ...suppliers.filter((s) => s.org_id === adjusting.org_id).map((s) => ({ value: s.id, label: s.name }))]} />
                <Input label="Unit cost" type="number" min="0" value={form.unit_cost} onChange={(v) => setForm({ ...form, unit_cost: v })} />
              </div>
            )}
            {err && <p role="alert" className="text-xs text-[#dc2626]">{err}</p>}
            <div className="flex justify-end gap-2"><Btn onClick={() => setAdjusting(null)}>Cancel</Btn><Btn variant="primary" onClick={submit}>Record movement</Btn></div>
          </div>
        )}
      </Modal>
    </DataState>
  );
}
