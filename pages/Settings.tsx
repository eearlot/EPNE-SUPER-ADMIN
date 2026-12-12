import { useEffect, useState } from 'react';
import { errorMessage, type AppAccess } from '@epne/shared';
import { PageHeader, Card, Btn, Input, StatusBadge } from '../components/shared';
import { useData, type DatasetKey } from '../lib/DataContext';
import { supabase } from '../lib/supabase';
import { when, relative } from '../lib/format';

const DATASET_LABEL: Record<DatasetKey, string> = {
  organizations: 'Organizations', summaries: 'Organization summaries (view)', products: 'Products (view)', categories: 'Categories',
  customers: 'Customers (view)', suppliers: 'Suppliers', orders: 'Orders (view)', payments: 'Payments (view)', movements: 'Inventory movements',
  activity: 'Activity log', profiles: 'User profiles', statuses: 'Status lists', monthly: 'Monthly sales (view)',
  restock_requests: 'Restock requests',
};

function strongEnough(p: string) {
  return p.length >= 8 && /[A-Z]/.test(p) && /[a-z]/.test(p) && /\d/.test(p);
}

export default function Settings({ access }: { access: AppAccess }) {
  const { state, realtime, refresh, lastSync, toast, mutate } = useData();
  const [name, setName] = useState(access.profile.full_name);
  const [mobile, setMobile] = useState(access.profile.mobile);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [general, setGeneral] = useState({ company_name: 'EPNE Hardware Corporation', currency: 'PHP', low_stock_default: '10' });
  const [generalLoaded, setGeneralLoaded] = useState<'loading' | 'ok' | string>('loading');

  useEffect(() => {
    let alive = true;
    supabase.from('system_settings').select('*').eq('key', 'general').maybeSingle().then(({ data, error }) => {
      if (!alive) return;
      if (error) { setGeneralLoaded(error.message); return; }
      if (data?.value) setGeneral((g) => ({ ...g, ...(data.value as Record<string, string>) }));
      setGeneralLoaded('ok');
    });
    return () => { alive = false; };
  }, []);

  const changePassword = async () => {
    setPwMsg(null);
    if (!strongEnough(pw.next)) return setPwMsg({ ok: false, text: 'Use at least 8 characters with upper- and lower-case letters and a number.' });
    if (pw.next !== pw.confirm) return setPwMsg({ ok: false, text: 'The new passwords do not match.' });
    setBusy(true);
    try {
      // Re-check the current password before changing it
      const { error: reauth } = await supabase.auth.signInWithPassword({ email: access.profile.email, password: pw.current });
      if (reauth) throw new Error('Current password is incorrect.');
      const { error } = await supabase.auth.updateUser({ password: pw.next });
      if (error) throw error;
      await supabase.from('profiles').update({ must_change_password: false }).eq('id', access.profile.id);
      setPw({ current: '', next: '', confirm: '' });
      setPwMsg({ ok: true, text: 'Password changed.' });
      toast('Password changed');
    } catch (e) {
      setPwMsg({ ok: false, text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Settings" subtitle="Your account, platform settings, and the health of the database connection." />
      {access.profile.must_change_password && (
        <p role="alert" className="mb-4 rounded-xl border border-[#fde68a] bg-[#fef3c7] px-4 py-3 text-sm text-[#d97706]">You are using a temporary password. Please change it below.</p>
      )}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card className="p-5 space-y-3">
          <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178]">My account</p>
          <Input label="Email" value={access.profile.email} onChange={() => undefined} readOnly />
          <Input label="Full name" value={name} onChange={setName} />
          <Input label="Mobile" value={mobile} onChange={setMobile} />
          <Btn variant="primary" disabled={!name.trim()} onClick={() => mutate('Profile saved', () => supabase.from('profiles').update({ full_name: name.trim(), mobile }).eq('id', access.profile.id), ['profiles'])}>Save profile</Btn>
        </Card>
        <Card className="p-5 space-y-3">
          <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178]">Change password</p>
          <Input label="Current password" type="password" value={pw.current} onChange={(v) => setPw({ ...pw, current: v })} />
          <Input label="New password" type="password" value={pw.next} onChange={(v) => setPw({ ...pw, next: v })} />
          <Input label="Confirm new password" type="password" value={pw.confirm} onChange={(v) => setPw({ ...pw, confirm: v })} />
          {pwMsg && <p role={pwMsg.ok ? 'status' : 'alert'} className={`text-xs ${pwMsg.ok ? 'text-[#16a34a]' : 'text-[#dc2626]'}`}>{pwMsg.text}</p>}
          <Btn variant="primary" disabled={busy || !pw.current || !pw.next} onClick={changePassword}>{busy ? 'Saving…' : 'Change password'}</Btn>
        </Card>
        <Card className="p-5 space-y-3">
          <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178]">Platform settings</p>
          {generalLoaded !== 'ok' && generalLoaded !== 'loading' && <p role="alert" className="text-xs text-[#dc2626]">Could not load settings: {generalLoaded}</p>}
          <Input label="Company name" value={general.company_name} onChange={(v) => setGeneral({ ...general, company_name: v })} />
          <Input label="Currency" value={general.currency} onChange={() => undefined} readOnly />
          <Input label="Default reorder level for new products" type="number" min="0" value={general.low_stock_default} onChange={(v) => setGeneral({ ...general, low_stock_default: v })} />
          <Btn variant="primary" disabled={generalLoaded === 'loading'} onClick={() => mutate('Settings saved', () => supabase.from('system_settings').upsert({ key: 'general', value: general }), [])}>Save settings</Btn>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-bold uppercase tracking-widest text-[#6b7178]">Connection & data freshness</p>
            <Btn size="sm" onClick={() => refresh()}>↻ Refresh all</Btn>
          </div>
          <div className="flex flex-wrap gap-3 text-sm mb-3">
            <span>Supabase: <StatusBadge variant={Object.values(state).some((s) => s.error) ? 'red' : 'green'} label={Object.values(state).some((s) => s.error) ? 'ERRORS' : 'CONNECTED'} /></span>
            <span>Realtime: <StatusBadge variant={realtime === 'live' ? 'green' : realtime === 'connecting' ? 'amber' : 'red'} label={realtime.toUpperCase()} /></span>
            <span className="text-xs text-[#6b7178]">Last successful fetch {relative(lastSync)}</span>
          </div>
          <table className="w-full text-xs">
            <thead><tr className="text-left text-[10px] uppercase tracking-widest text-[#6b7178] font-mono"><th className="py-1">Data</th><th>Status</th><th>Loaded</th></tr></thead>
            <tbody>
              {(Object.keys(DATASET_LABEL) as DatasetKey[]).map((k) => (
                <tr key={k} className="border-t border-[#f0f1f3]">
                  <td className="py-1.5">{DATASET_LABEL[k]}</td>
                  <td>{state[k].loading ? 'loading…' : state[k].error ? <span className="text-[#dc2626]" title={state[k].error ?? ''}>{state[k].loadedAt ? 'cached (refresh failed)' : 'unavailable'}</span> : <span className="text-[#16a34a]">live</span>}</td>
                  <td className="font-mono">{when(state[k].loadedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </>
  );
}
