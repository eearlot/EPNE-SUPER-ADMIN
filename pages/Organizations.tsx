import { useState } from 'react';
import { PageHeader, Card, StatusBadge, Btn, Modal, Input, ConfirmDialog } from '../components/shared';
import { DataState, TextArea, Toggle } from '../components/ui';
import { useData } from '../lib/DataContext';
import { useNav } from '../lib/router';
import { fedExec } from '../lib/federationClient';
import { peso, short, relative } from '../lib/format';
import type { Organization } from '../lib/types';

type Draft = Pick<Organization, 'name' | 'code' | 'description' | 'address' | 'contact_email' | 'contact_phone' | 'is_active'>;

export default function Organizations() {
  const { organizations, summaries, mutate } = useData();
  const { go } = useNav();
  const [editing, setEditing] = useState<Organization | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [error, setError] = useState('');

  const open = (o: Organization) => {
    setEditing(o);
    setError('');
    setDraft({ name: o.name, code: o.code, description: o.description, address: o.address, contact_email: o.contact_email, contact_phone: o.contact_phone, is_active: o.is_active });
  };
  const save = async () => {
    if (!editing || !draft) return;
    if (!draft.name.trim()) return setError('Name is required');
    if (draft.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.contact_email)) return setError('Enter a valid email');
    const ok = await mutate(`Saved ${draft.name}`, () => fedExec(editing.slug, 'organization_update', { id: editing.id, ...draft, name: draft.name.trim() }), ['organizations', 'summaries']);
    if (ok) { setEditing(null); setDraft(null); }
  };

  return (
    <DataState keys={['organizations', 'summaries']}>
      <PageHeader title="Organizations" subtitle="The three EPNE business units. Edit details or pause an organization here; each unit keeps its own app and login." />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {organizations.map((o) => {
          const s = summaries.find((x) => x.org_id === o.id);
          return (
            <Card key={o.id} className="p-5 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-bold text-[#141414]">{o.name}</p>
                  <p className="text-[11px] font-mono text-[#6b7178]">{o.code} · /{o.slug}</p>
                </div>
                <StatusBadge variant={o.is_active ? 'green' : 'gray'} label={o.is_active ? 'ACTIVE' : 'INACTIVE'} />
              </div>
              <p className="text-sm text-[#6b7178] min-h-10">{o.description || '—'}</p>
              {s ? (
                <div className="grid grid-cols-3 gap-3 text-center">
                  {[['Products', s.product_count], ['Customers', s.customer_count], ['Users', s.user_count], ['Orders', s.order_count], ['Gross', short(s.gross_sales)], ['Collected', short(s.collected_payments)]].map(([l, v]) => (
                    <div key={String(l)} className="rounded-lg bg-[#fafbfc] py-2"><p className="text-[10px] uppercase tracking-widest text-[#6b7178] font-mono">{l}</p><p className="text-sm font-bold font-mono text-[#141414]">{v}</p></div>
                  ))}
                </div>
              ) : <p className="text-xs text-[#6b7178]">Summary unavailable.</p>}
              <div className="text-xs text-[#6b7178] space-y-0.5">
                <p>{o.address || 'No address'}</p>
                <p>{o.contact_email || 'No email'} · {o.contact_phone || 'No phone'}</p>
                <p>Last order {relative(s?.last_order_at)} · Stock value {peso(s?.stock_value ?? 0)}</p>
              </div>
              <div className="flex gap-2 mt-auto">
                <Btn variant="primary" size="sm" onClick={() => go(`/organizations/${o.slug}`)}>Open monitoring</Btn>
                <Btn size="sm" onClick={() => open(o)}>Edit</Btn>
              </div>
            </Card>
          );
        })}
      </div>

      <Modal open={!!editing && !!draft} title={`Edit ${editing?.name ?? ''}`} onClose={() => setEditing(null)}>
        {draft && (
          <div className="space-y-3">
            <Input label="Name" required value={draft.name} onChange={(v) => setDraft({ ...draft, name: v })} />
            <Input label="Code" value={draft.code} onChange={(v) => setDraft({ ...draft, code: v })} />
            <TextArea label="Description" value={draft.description} onChange={(v) => setDraft({ ...draft, description: v })} />
            <Input label="Address" value={draft.address} onChange={(v) => setDraft({ ...draft, address: v })} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Contact email" value={draft.contact_email} onChange={(v) => setDraft({ ...draft, contact_email: v })} />
              <Input label="Contact phone" value={draft.contact_phone} onChange={(v) => setDraft({ ...draft, contact_phone: v })} />
            </div>
            <Toggle label="Organization is active (inactive organizations' staff cannot sign in and their store is hidden)" checked={draft.is_active}
              onChange={(v) => (v ? setDraft({ ...draft, is_active: true }) : setConfirmDeactivate(true))} />
            {error && <p role="alert" className="text-xs text-[#dc2626]">{error}</p>}
            <div className="flex justify-end gap-2 pt-2"><Btn onClick={() => setEditing(null)}>Cancel</Btn><Btn variant="primary" onClick={save}>Save</Btn></div>
          </div>
        )}
      </Modal>
      <ConfirmDialog open={confirmDeactivate} title="Deactivate organization?" confirmLabel="Deactivate"
        message="Staff of this organization will be refused at sign-in and its storefront will be hidden until you activate it again. No data is deleted."
        onCancel={() => setConfirmDeactivate(false)} onConfirm={() => { if (draft) setDraft({ ...draft, is_active: false }); setConfirmDeactivate(false); }} />
    </DataState>
  );
}
