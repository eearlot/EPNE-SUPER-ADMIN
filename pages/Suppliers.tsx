import { useMemo, useState } from 'react';
import { PageHeader, Card, Btn, Modal, Input, Select, OrgBadge, ConfirmDialog, StatusBadge } from '../components/shared';
import { DataState, useTable, SortHeader, Pagination, SearchInput, Toggle } from '../components/ui';
import { useData } from '../lib/DataContext';
import { fedExec } from '../lib/federationClient';
import { downloadCsv } from '../lib/csv';
import type { OrgFilter, Supplier } from '../lib/types';

type Draft = { org_slug: string; name: string; contact_person: string; phone: string; email: string; address: string; products_summary: string; is_active: boolean };
const empty = (org: string): Draft => ({ org_slug: org, name: '', contact_person: '', phone: '', email: '', address: '', products_summary: '', is_active: true });

export default function Suppliers({ orgFilter, embedded }: { orgFilter: OrgFilter; embedded?: boolean }) {
  const { suppliers, organizations, products, orgBySlug, orgById, mutate } = useData();
  const [editing, setEditing] = useState<Supplier | 'new' | null>(null);
  const [draft, setDraft] = useState<Draft>(empty('plumbing'));
  const [err, setErr] = useState('');
  const [toDelete, setToDelete] = useState<Supplier | null>(null);
  const rows = useMemo(() => suppliers.filter((s) => orgFilter === 'all' || orgById(s.org_id)?.slug === orgFilter), [suppliers, orgFilter, orgById]);
  const t = useTable(rows, { search: (s) => `${s.name} ${s.contact_person} ${s.email} ${s.products_summary}`, initialSort: { key: 'name', dir: 'asc' } });

  const save = async () => {
    const org = orgBySlug(draft.org_slug);
    if (!org || !draft.name.trim()) return setErr('Name and organization are required');
    if (draft.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email)) return setErr('Enter a valid email');
    const row = {
      name: draft.name.trim(), contact_person: draft.contact_person, phone: draft.phone, email: draft.email.trim(),
      address: draft.address, products_summary: draft.products_summary, is_active: draft.is_active,
    };
    const ok = editing === 'new'
      ? await mutate(`Supplier ${row.name} added`, () => fedExec(org.slug, 'supplier_insert', { ...row, org_id: org.id }), ['suppliers', 'summaries'])
      : await mutate(`Supplier ${row.name} saved`, () => fedExec(org.slug, 'supplier_update', { id: (editing as Supplier).id, ...row }), ['suppliers', 'products']);
    if (ok) setEditing(null);
  };

  return (
    <DataState keys={['suppliers']}>
      {!embedded && <PageHeader title="Suppliers" subtitle="Suppliers of each organization." />}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <SearchInput value={t.query} onChange={t.setQuery} placeholder="Search suppliers…" />
        <div className="flex-1" />
        <Btn onClick={() => downloadCsv('suppliers.csv', t.filtered.map((s) => ({ organization: orgById(s.org_id)?.name, name: s.name, contact: s.contact_person, phone: s.phone, email: s.email, supplies: s.products_summary, active: s.is_active })))}>⇩ CSV</Btn>
        <Btn variant="primary" onClick={() => { setErr(''); setDraft(empty(orgFilter === 'all' ? 'plumbing' : orgFilter)); setEditing('new'); }}>+ Add supplier</Btn>
      </div>
      <Card>
        <div className="overflow-x-auto"><table className="w-full min-w-max text-sm">
          <thead><tr className="border-b border-[#e0e3e7] text-left text-[10px] font-bold uppercase tracking-widest text-[#6b7178] font-mono">
            <th className="py-3 px-4"><SortHeader label="Name" k="name" sort={t.sort} onSort={t.toggleSort} /></th><th className="py-3 px-4">Org</th><th className="py-3 px-4">Contact</th><th className="py-3 px-4">Supplies</th><th className="py-3 px-4 text-right">Products</th><th className="py-3 px-4">Status</th><th />
          </tr></thead>
          <tbody>
            {t.pageRows.map((s) => {
              const org = orgById(s.org_id);
              return (
                <tr key={s.id} className="border-b border-[#f0f1f3]">
                  <td className="py-3 px-4 font-medium">{s.name}</td><td className="py-3 px-4">{org && <OrgBadge slug={org.slug} name={org.name} />}</td>
                  <td className="py-3 px-4 text-xs text-[#6b7178]">{s.contact_person || '—'}<br />{[s.phone, s.email].filter(Boolean).join(' · ')}</td>
                  <td className="py-3 px-4 text-xs">{s.products_summary || '—'}</td>
                  <td className="py-3 px-4 text-right font-mono">{products.filter((p) => p.supplier_id === s.id).length}</td>
                  <td className="py-3 px-4"><StatusBadge variant={s.is_active ? 'green' : 'gray'} label={s.is_active ? 'ACTIVE' : 'INACTIVE'} /></td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <Btn size="sm" onClick={() => { setErr(''); setDraft({ org_slug: org?.slug ?? 'plumbing', name: s.name, contact_person: s.contact_person, phone: s.phone, email: s.email, address: s.address, products_summary: s.products_summary, is_active: s.is_active }); setEditing(s); }}>Edit</Btn>{' '}
                    <Btn size="sm" variant="ghost" onClick={() => setToDelete(s)}>Delete</Btn>
                  </td>
                </tr>
              );
            })}
            {t.pageRows.length === 0 && <tr><td colSpan={7} className="py-12 text-center text-[#6b7178]">No suppliers.</td></tr>}
          </tbody>
        </table></div>
        <Pagination page={t.page} pages={t.pages} total={t.filtered.length} onPage={t.setPage} />
      </Card>
      <Modal open={editing !== null} title={editing === 'new' ? 'Add supplier' : 'Edit supplier'} onClose={() => setEditing(null)}>
        <div className="space-y-3">
          <Select label="Organization" value={draft.org_slug} disabled={editing !== 'new'} onChange={(v) => setDraft({ ...draft, org_slug: v })} options={organizations.map((o) => ({ value: o.slug, label: o.name }))} />
          <Input label="Name" required value={draft.name} onChange={(v) => setDraft({ ...draft, name: v })} />
          <div className="grid grid-cols-2 gap-3"><Input label="Contact person" value={draft.contact_person} onChange={(v) => setDraft({ ...draft, contact_person: v })} /><Input label="Phone" value={draft.phone} onChange={(v) => setDraft({ ...draft, phone: v })} /></div>
          <div className="grid grid-cols-2 gap-3"><Input label="Email" value={draft.email} onChange={(v) => setDraft({ ...draft, email: v })} /><Input label="Address" value={draft.address} onChange={(v) => setDraft({ ...draft, address: v })} /></div>
          <Input label="Products supplied" value={draft.products_summary} onChange={(v) => setDraft({ ...draft, products_summary: v })} />
          <Toggle label="Active" checked={draft.is_active} onChange={(v) => setDraft({ ...draft, is_active: v })} />
          {err && <p role="alert" className="text-xs text-[#dc2626]">{err}</p>}
          <div className="flex justify-end gap-2"><Btn onClick={() => setEditing(null)}>Cancel</Btn><Btn variant="primary" onClick={save}>Save</Btn></div>
        </div>
      </Modal>
      <ConfirmDialog open={!!toDelete} title={`Delete ${toDelete?.name}?`} confirmLabel="Delete" message="Suppliers linked to products or stock movements cannot be deleted; mark them inactive instead."
        onCancel={() => setToDelete(null)} onConfirm={async () => { if (toDelete) { const slug = orgById(toDelete.org_id)?.slug; if (slug) await mutate('Supplier deleted', () => fedExec(slug, 'supplier_delete', { id: toDelete.id }), ['suppliers', 'summaries']); } setToDelete(null); }} />
    </DataState>
  );
}
