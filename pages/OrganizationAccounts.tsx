import { useState } from 'react';
import { errorMessage } from '@epne/shared';
import { PageHeader, Card, Btn, StatusBadge, ConfirmDialog } from '../components/shared';
import { DataState } from '../components/ui';
import { useData } from '../lib/DataContext';
import { callFederatedAdminUsers } from '../lib/federationClient';
import { relative } from '../lib/format';
import { TempPasswordModal } from './Users';
import type { Profile } from '../lib/types';

/** Each organization's admin accounts and the Super Admin password-reset service. */
export default function OrganizationAccounts() {
  const { organizations, profiles, refresh, toast } = useData();
  const [target, setTarget] = useState<Profile | null>(null);
  const [temp, setTemp] = useState<{ email: string; password: string } | null>(null);

  const reset = async () => {
    if (!target) return;
    try {
      const res = await callFederatedAdminUsers({ action: 'reset_password', user_id: target.id });
      if (res.temporary_password) setTemp({ email: target.email, password: res.temporary_password });
      toast('Temporary password created');
      await refresh(['profiles', 'activity']);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
    setTarget(null);
  };

  return (
    <DataState keys={['profiles', 'organizations']}>
      <PageHeader title="Organization Accounts" subtitle="When an organization admin forgets a password, the Super Admin issues a temporary one. Existing passwords can never be viewed." />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {organizations.map((o) => {
          const admins = profiles.filter((p) => p.org_id === o.id && p.role === 'org_admin');
          return (
            <Card key={o.id} className="p-5">
              <p className="font-bold text-[#141414]">{o.name}</p>
              <p className="text-[11px] font-mono text-[#6b7178] mb-4">{o.code}</p>
              {admins.length === 0 && <p className="text-sm text-[#6b7178]">No organization admin yet. Create one in Users & Staff.</p>}
              <div className="space-y-3">
                {admins.map((a) => (
                  <div key={a.id} className="rounded-xl border border-[#e0e3e7] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0"><p className="text-sm font-semibold truncate">{a.full_name || a.email}</p><p className="text-[11px] text-[#6b7178] truncate">{a.email}</p></div>
                      <StatusBadge variant={a.is_active ? 'green' : 'gray'} label={a.is_active ? 'ACTIVE' : 'INACTIVE'} />
                    </div>
                    <p className="text-[11px] text-[#6b7178] mt-2">Last login {relative(a.last_login_at)}{a.must_change_password ? ' · must change password' : ''}</p>
                    <div className="mt-2"><Btn size="sm" onClick={() => setTarget(a)}>Reset password</Btn></div>
                  </div>
                ))}
              </div>
            </Card>
          );
        })}
      </div>
      <Card className="p-5 mt-4">
        <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178] mb-3">How password resets work</p>
        <ol className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
          {[['01', 'Verify the request', 'Confirm the request comes from the organization’s authorized contact.'], ['02', 'Issue a temporary password', 'It is shown once here and never stored.'], ['03', 'Require a change', 'The admin must set a private password after signing in to their own system.']].map(([n, t, d]) => (
            <li key={n} className="rounded-xl bg-[#fafbfc] p-3"><p className="font-mono text-[#f7931e] text-xs">{n}</p><p className="font-semibold">{t}</p><p className="text-[#6b7178] text-xs mt-1">{d}</p></li>
          ))}
        </ol>
      </Card>
      <ConfirmDialog open={!!target} title={`Reset password for ${target?.email}?`} confirmLabel="Reset password" variant="primary"
        message="The current password stops working immediately. A one-time temporary password will be shown." onCancel={() => setTarget(null)} onConfirm={reset} />
      <TempPasswordModal value={temp} onClose={() => setTemp(null)} />
    </DataState>
  );
}
