import { useMemo, useState } from 'react';
import { PageHeader, Card, Btn, Modal, Input, Select, OrgBadge, ConfirmDialog } from '../components/shared';
import { DataState, useTable, SortHeader, Pagination, SearchInput, FilterSelect, GroupBadge, TextArea } from '../components/ui';
import { useData } from '../lib/DataContext';
import { fedExec } from '../lib/federationClient';
import { downloadCsv } from '../lib/csv';
import { peso, day } from '../lib/format';
import type { Customer, OrgFilter } from '../lib/types';

type Draft = { org_slug: string; name: string; email: string; mobile: string; address: string; city: string; status: string; notes: string };

export default function Customers({ orgFilter, embedded }: { orgFilter: OrgFilter; embedded?: boolean }) {
  const { customers, organizations, statusesFor, orgBySlug, mutate } = useData();
  const [status, setStatus] = useState('all');
  const [editing, setEditing] = useState<Customer | 'new' | null>(null);
  const [draft, setDraft] = useState<Draft>({ org_slug: 'plumbing', name: '', email: '', mobile: '', address: '', city: '', status: '', notes: '' });
  const [err, setErr] = useState('');
  const [toDelete, setToDelete] = useState<Customer | null>(null);
  const rows = useMemo(() => customers.filter((c) => (orgFilter === 'all' || c.org_slug === orgFilter) && (status === 'all' || c.status === status)), [customers, orgFilter, status]);
  const t = useTable(rows, { search: (c) => `${c.customer_code} ${c.name} ${c.email} ${c.mobile} ${c.city}`, initialSort: { key: 'name', dir: 'asc' } });
  const allStatuses = Array.from(new Set(customers.map((c) => c.status))).sort();
  const draftOrg = orgBySlug(draft.org_slug);
  const statusOptions = draftOrg ? statusesFor(draftOrg.id, 'customer') : [];

  const save = async () => {
    if (!draftOrg || !draft.name.trim()) return setErr('Name and organization are required');
    if (draft.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email)) return setErr('Enter a valid email');
    const row = { name: draft.name.trim(), email: draft.email.trim().toLowerCase(), mobile: draft.mobile, address: draft.address, city: draft.city, status: draft.status || undefined, notes: draft.notes };
    const ok = editing === 'new'
      ? await mutate(`Customer ${row.name} added to ${draftOrg.name}`, () => fedExec(draftOrg.slug, 'customer_insert', { ...row, org_id: draftOrg.id }), ['customers', 'summaries'])
      : await mutate(`Customer ${row.name} saved`, () => fedExec((editing as Customer).org_slug, 'customer_update', { id: (editing as Customer).id, ...row }), ['customers']);
    if (ok) setEditing(null);
  };

  return (
    <DataState keys={['customers']}>
      {!embedded && <PageHeader title="Customers" subtitle="Customer records of each store. Order counts and spending are computed from orders (cancelled orders excluded)." />}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <SearchInput value={t.query} onChange={t.setQuery} placeholder="Search name, code, email…" />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: 'all', label: 'All statuses' }, ...allStatuses.map((s) => ({ value: s, label: s }))]} />
        <div className="flex-1" />
        <Btn onClick={() => downloadCsv('customers.csv', t.filtered.map((c) => ({ code: c.customer_code, organization: c.org_name, name: c.name, email: c.email, mobile: c.mobile, city: c.city, status: c.status, orders: c.order_count, total_spent: c.total_spent, last_order: c.last_order_at, has_login: !!c.user_id })))}>⇩ CSV</Btn>
        <Btn variant="primary" onClick={() => { setErr(''); setDraft({ org_slug: orgFilter === 'all' ? 'plumbing' : orgFilter, name: '', email: '', mobile: '', address: '', city: '', status: '', notes: '' }); setEditing('new'); }}>+ Add customer</Btn>
      </div>
      <Card>
        <div className="overflow-x-auto"><table className="w-full min-w-max text-sm">
          <thead><tr className="border-b border-[#e0e3e7] text-left text-[10px] font-bold uppercase tracking-widest text-[#6b7178] font-mono">
            <th className="py-3 px-4"><SortHeader label="Code" k="customer_code" sort={t.sort} onSort={t.toggleSort} /></th>
            <th className="py-3 px-4"><SortHeader label="Name" k="name" sort={t.sort} onSort={t.toggleSort} /></th>
            <th className="py-3 px-4">Org</th><th className="py-3 px-4">Contact</th><th className="py-3 px-4">Status</th>
            <th className="py-3 px-4 text-right"><SortHeader label="Orders" k="order_count" sort={t.sort} onSort={t.toggleSort} /></th>
            <th className="py-3 px-4 text-right"><SortHeader label="Spent" k="total_spent" sort={t.sort} onSort={t.toggleSort} /></th>
            <th className="py-3 px-4"><SortHeader label="Last order" k="last_order_at" sort={t.sort} onSort={t.toggleSort} /></th><th />
          </tr></thead>
          <tbody>
            {t.pageRows.map((c) => (
              <tr key={c.id} className="border-b border-[#f0f1f3]">
                <td className="py-3 px-4 font-mono text-xs">{c.customer_code}</td>
                <td className="py-3 px-4 font-medium">{c.name}{c.user_id && <span title="Has a store login" className="text-[10px] text-[#16a34a]"> ● login</span>}</td>
                <td className="py-3 px-4"><OrgBadge slug={c.org_slug} name={c.org_name} /></td>
                <td className="py-3 px-4 text-xs text-[#6b7178]">{c.email || '—'}<br />{c.mobile}</td>
                <td className="py-3 px-4"><GroupBadge label={c.status} group={c.status === 'Deactivated' || c.status === 'Inactive' ? 'cancelled' : c.status === 'Pending' ? 'open' : 'completed'} /></td>
                <td className="py-3 px-4 text-right font-mono">{c.order_count}</td><td className="py-3 px-4 text-right font-mono">{peso(c.total_spent)}</td>
                <td className="py-3 px-4 text-xs text-[#6b7178]">{c.last_order_at ? day(c.last_order_at) : '—'}</td>
                <td className="py-3 px-4 text-right whitespace-nowrap">
                  <Btn size="sm" onClick={() => { setErr(''); setDraft({ org_slug: c.org_slug, name: c.name, email: c.email, mobile: c.mobile, address: c.address, city: c.city, status: c.status, notes: c.notes }); setEditing(c); }}>Edit</Btn>{' '}
                  <Btn size="sm" variant="ghost" onClick={() => setToDelete(c)}>Delete</Btn>
                </td>
              </tr>
            ))}
            {t.pageRows.length === 0 && <tr><td colSpan={9} className="py-12 text-center text-[#6b7178]">No customers match.</td></tr>}
          </tbody>
        </table></div>
        <Pagination page={t.page} pages={t.pages} total={t.filtered.length} onPage={t.setPage} />
      </Card>
      <Modal open={editing !== null} title={editing === 'new' ? 'Add customer' : 'Edit customer'} onClose={() => setEditing(null)}>
        <div className="space-y-3">
          <Select label="Organization" value={draft.org_slug} disabled={editing !== 'new'} onChange={(v) => setDraft({ ...draft, org_slug: v, status: '' })} options={organizations.map((o) => ({ value: o.slug, label: o.name }))} />
          <Input label="Name" required value={draft.name} onChange={(v) => setDraft({ ...draft, name: v })} />
          <div className="grid grid-cols-2 gap-3"><Input label="Email" value={draft.email} onChange={(v) => setDraft({ ...draft, email: v })} /><Input label="Mobile" value={draft.mobile} onChange={(v) => setDraft({ ...draft, mobile: v })} /></div>
          <div className="grid grid-cols-2 gap-3"><Input label="Address" value={draft.address} onChange={(v) => setDraft({ ...draft, address: v })} /><Input label="City" value={draft.city} onChange={(v) => setDraft({ ...draft, city: v })} /></div>
          <Select label="Status" value={draft.status} onChange={(v) => setDraft({ ...draft, status: v })} options={[{ value: '', label: 'Organization default' }, ...statusOptions.map((s) => ({ value: s.value, label: s.value }))]} />
          <TextArea label="Notes" value={draft.notes} onChange={(v) => setDraft({ ...draft, notes: v })} />
          {err && <p role="alert" className="text-xs text-[#dc2626]">{err}</p>}
          <div className="flex justify-end gap-2"><Btn onClick={() => setEditing(null)}>Cancel</Btn><Btn variant="primary" onClick={save}>Save</Btn></div>
        </div>
      </Modal>
      <ConfirmDialog open={!!toDelete} title={`Delete ${toDelete?.name}?`} confirmLabel="Delete" message="Customers with orders cannot be deleted; set their status to inactive instead."
        onCancel={() => setToDelete(null)} onConfirm={async () => { if (toDelete) await mutate('Customer deleted', () => fedExec(toDelete.org_slug, 'customer_delete', { id: toDelete.id }), ['customers', 'summaries']); setToDelete(null); }} />
    </DataState>
  );
}
