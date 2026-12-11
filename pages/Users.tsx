import { useMemo, useState } from 'react';
import { errorMessage } from '@epne/shared';
import { PageHeader, Card, Btn, Modal, Input, Select, OrgBadge, StatusBadge, ConfirmDialog } from '../components/shared';
import { DataState, useTable, SortHeader, Pagination, SearchInput, FilterSelect } from '../components/ui';
import { useData } from '../lib/DataContext';
import { callFederatedAdminUsers } from '../lib/federationClient';
import { downloadCsv } from '../lib/csv';
import { relative } from '../lib/format';
import type { OrgFilter, Profile } from '../lib/types';

type Draft = { email: string; full_name: string; role: 'super_admin' | 'org_admin' | 'staff'; org_slug: string; job_title: string; mobile: string; staff_code: string };
const ROLE_LABEL: Record<string, string> = { super_admin: 'Super Admin', org_admin: 'Org Admin', staff: 'Staff', customer: 'Customer' };

export function TempPasswordModal({ value, onClose }: { value: { email: string; password: string } | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <Modal open={!!value} title="Temporary password" onClose={onClose}>
      {value && (
        <div className="space-y-3">
          <p className="text-sm text-[#6b7178]">Give this password to <b className="text-[#141414]">{value.email}</b> in person or over a secure channel. It is shown only once and is not stored. The user must change it after signing in.</p>
          <div className="rounded-xl bg-[#fafbfc] border border-[#e0e3e7] p-4 flex items-center justify-between gap-3">
            <code className="font-mono text-base font-bold break-all">{value.password}</code>
            <Btn size="sm" onClick={async () => { try { await navigator.clipboard.writeText(value.password); setCopied(true); } catch { setCopied(false); } }}>{copied ? 'Copied' : 'Copy'}</Btn>
          </div>
          <div className="flex justify-end"><Btn variant="primary" onClick={onClose}>Done</Btn></div>
        </div>
      )}
    </Modal>
  );
}

export default function Users({ orgFilter, embedded }: { orgFilter: OrgFilter; embedded?: boolean }) {
  const { profiles, organizations, orgById, refresh, toast } = useData();
  const [role, setRole] = useState('all');
  const [active, setActive] = useState('all');
  const [editing, setEditing] = useState<Profile | 'new' | null>(null);
  const [draft, setDraft] = useState<Draft>({ email: '', full_name: '', role: 'staff', org_slug: 'plumbing', job_title: '', mobile: '', staff_code: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [temp, setTemp] = useState<{ email: string; password: string } | null>(null);
  const [toggle, setToggle] = useState<Profile | null>(null);
  const [resetFor, setResetFor] = useState<Profile | null>(null);

  const rows = useMemo(() => profiles.filter((p) => p.role !== 'customer'
    && (orgFilter === 'all' || orgById(p.org_id)?.slug === orgFilter)
    && (role === 'all' || p.role === role) && (active === 'all' || (active === 'active') === p.is_active)), [profiles, orgFilter, role, active, orgById]);
  const t = useTable(rows, { search: (p) => `${p.full_name} ${p.email} ${p.job_title} ${p.staff_code ?? ''}`, initialSort: { key: 'full_name', dir: 'asc' } });

  const run = async (fn: () => Promise<{ temporary_password?: string }>, success: string, email?: string) => {
    setBusy(true);
    setErr('');
    try {
      const res = await fn();
      toast(success);
      if (res.temporary_password && email) setTemp({ email, password: res.temporary_password });
      await refresh(['profiles', 'summaries', 'activity']);
      return true;
    } catch (e) {
      setErr(errorMessage(e));
      toast(errorMessage(e), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (editing === 'new') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email)) return setErr('Enter a valid email');
      if (!draft.full_name.trim()) return setErr('Full name is required');
      const ok = await run(() => callFederatedAdminUsers({ action: 'create_user', email: draft.email, full_name: draft.full_name, role: draft.role, org_slug: draft.role === 'super_admin' ? undefined : draft.org_slug, job_title: draft.job_title, mobile: draft.mobile, staff_code: draft.staff_code || undefined }), `Account created for ${draft.email}`, draft.email);
      if (ok) setEditing(null);
    } else if (editing) {
      const ok = await run(() => callFederatedAdminUsers({ action: 'update_user', user_id: editing.id, full_name: draft.full_name, role: draft.role, org_slug: draft.role === 'super_admin' ? undefined : draft.org_slug, job_title: draft.job_title, mobile: draft.mobile, staff_code: draft.staff_code }), `Saved ${editing.email}`);
      if (ok) setEditing(null);
    }
  };

  return (
    <DataState keys={['profiles']}>
      {!embedded && <PageHeader title="Users & Staff" subtitle="Accounts of the Super Admin and the three organizations. Changes go through the secure admin-users function." />}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <SearchInput value={t.query} onChange={t.setQuery} placeholder="Search name, email, title…" />
        <FilterSelect label="Role" value={role} onChange={setRole} options={[{ value: 'all', label: 'All roles' }, { value: 'super_admin', label: 'Super Admin' }, { value: 'org_admin', label: 'Org Admin' }, { value: 'staff', label: 'Staff' }]} />
        <FilterSelect label="Status" value={active} onChange={setActive} options={[{ value: 'all', label: 'Active + inactive' }, { value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }]} />
        <div className="flex-1" />
        <Btn onClick={() => downloadCsv('users.csv', t.filtered.map((p) => ({ name: p.full_name, email: p.email, role: p.role, organization: orgById(p.org_id)?.name ?? '', job_title: p.job_title, staff_code: p.staff_code, active: p.is_active, last_login: p.last_login_at })))}>⇩ CSV</Btn>
        <Btn variant="primary" onClick={() => { setErr(''); setDraft({ email: '', full_name: '', role: 'staff', org_slug: orgFilter === 'all' ? 'plumbing' : orgFilter, job_title: '', mobile: '', staff_code: '' }); setEditing('new'); }}>+ Create user</Btn>
      </div>
      <Card>
        <div className="overflow-x-auto"><table className="w-full min-w-max text-sm">
          <thead><tr className="border-b border-[#e0e3e7] text-left text-[10px] font-bold uppercase tracking-widest text-[#6b7178] font-mono">
            <th className="py-3 px-4"><SortHeader label="Name" k="full_name" sort={t.sort} onSort={t.toggleSort} /></th><th className="py-3 px-4">Role</th><th className="py-3 px-4">Org</th><th className="py-3 px-4">Title</th><th className="py-3 px-4">Status</th>
            <th className="py-3 px-4"><SortHeader label="Last login" k="last_login_at" sort={t.sort} onSort={t.toggleSort} /></th><th />
          </tr></thead>
          <tbody>
            {t.pageRows.map((p) => {
              const org = orgById(p.org_id);
              return (
                <tr key={p.id} className="border-b border-[#f0f1f3]">
                  <td className="py-3 px-4"><p className="font-medium">{p.full_name || '—'}</p><p className="text-[11px] text-[#6b7178]">{p.email}</p></td>
                  <td className="py-3 px-4"><StatusBadge variant={p.role === 'super_admin' ? 'red' : p.role === 'org_admin' ? 'blue' : 'gray'} label={ROLE_LABEL[p.role]} /></td>
                  <td className="py-3 px-4">{org ? <OrgBadge slug={org.slug} name={org.name} /> : <span className="text-xs text-[#6b7178]">All</span>}</td>
                  <td className="py-3 px-4 text-xs">{p.job_title || '—'}{p.staff_code && <span className="font-mono text-[#6b7178]"> · {p.staff_code}</span>}</td>
                  <td className="py-3 px-4"><StatusBadge variant={p.is_active ? 'green' : 'gray'} label={p.is_active ? 'ACTIVE' : 'INACTIVE'} />{p.must_change_password && <span className="block text-[10px] text-[#d97706]">must change password</span>}</td>
                  <td className="py-3 px-4 text-xs text-[#6b7178]">{relative(p.last_login_at)}</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <Btn size="sm" onClick={() => { setErr(''); setDraft({ email: p.email, full_name: p.full_name, role: p.role as Draft['role'], org_slug: org?.slug ?? 'plumbing', job_title: p.job_title, mobile: p.mobile, staff_code: p.staff_code ?? '' }); setEditing(p); }}>Edit</Btn>{' '}
                    <Btn size="sm" onClick={() => setResetFor(p)}>Reset password</Btn>{' '}
                    <Btn size="sm" variant={p.is_active ? 'danger' : 'secondary'} onClick={() => setToggle(p)}>{p.is_active ? 'Deactivate' : 'Activate'}</Btn>
                  </td>
                </tr>
              );
            })}
            {t.pageRows.length === 0 && <tr><td colSpan={7} className="py-12 text-center text-[#6b7178]">No users match.</td></tr>}
          </tbody>
        </table></div>
        <Pagination page={t.page} pages={t.pages} total={t.filtered.length} onPage={t.setPage} />
      </Card>

      <Modal open={editing !== null} title={editing === 'new' ? 'Create user' : `Edit ${draft.email}`} onClose={() => setEditing(null)}>
        <div className="space-y-3">
          <Input label="Email" required value={draft.email} onChange={(v) => setDraft({ ...draft, email: v })} readOnly={editing !== 'new'} />
          <Input label="Full name" required value={draft.full_name} onChange={(v) => setDraft({ ...draft, full_name: v })} />
          <div className="grid grid-cols-2 gap-3">
            <Select label="Role" value={draft.role} onChange={(v) => setDraft({ ...draft, role: v as Draft['role'] })} options={[{ value: 'staff', label: 'Staff' }, { value: 'org_admin', label: 'Organization admin' }, { value: 'super_admin', label: 'Super admin' }]} />
            <Select label="Organization" value={draft.org_slug} disabled={draft.role === 'super_admin'} onChange={(v) => setDraft({ ...draft, org_slug: v })} options={organizations.map((o) => ({ value: o.slug, label: o.name }))} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input label="Job title" value={draft.job_title} onChange={(v) => setDraft({ ...draft, job_title: v })} placeholder="Cashier, Manager…" />
            <Input label="Mobile" value={draft.mobile} onChange={(v) => setDraft({ ...draft, mobile: v })} />
            <Input label="Staff code" value={draft.staff_code} onChange={(v) => setDraft({ ...draft, staff_code: v })} />
          </div>
          {editing === 'new' && <p className="text-xs text-[#6b7178]">A temporary password is generated and shown once. The user must change it at first sign-in.</p>}
          {err && <p role="alert" className="text-xs text-[#dc2626]">{err}</p>}
          <div className="flex justify-end gap-2"><Btn onClick={() => setEditing(null)}>Cancel</Btn><Btn variant="primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</Btn></div>
        </div>
      </Modal>
      <ConfirmDialog open={!!toggle} title={toggle?.is_active ? `Deactivate ${toggle?.email}?` : `Activate ${toggle?.email}?`} confirmLabel={toggle?.is_active ? 'Deactivate' : 'Activate'} variant={toggle?.is_active ? 'danger' : 'primary'}
        message={toggle?.is_active ? 'The user will be signed out and blocked from signing in to every EPNE system. No data is deleted.' : 'The user will be able to sign in again.'}
        onCancel={() => setToggle(null)} onConfirm={async () => { if (toggle) await run(() => callFederatedAdminUsers({ action: 'update_user', user_id: toggle.id, is_active: !toggle.is_active }), toggle.is_active ? 'User deactivated' : 'User activated'); setToggle(null); }} />
      <ConfirmDialog open={!!resetFor} title={`Reset password for ${resetFor?.email}?`} confirmLabel="Reset password" variant="primary"
        message="Their current password stops working immediately. You will see a one-time temporary password to give them."
        onCancel={() => setResetFor(null)} onConfirm={async () => { if (resetFor) await run(() => callFederatedAdminUsers({ action: 'reset_password', user_id: resetFor.id }), 'Temporary password created', resetFor.email); setResetFor(null); }} />
      <TempPasswordModal value={temp} onClose={() => setTemp(null)} />
    </DataState>
  );
}
