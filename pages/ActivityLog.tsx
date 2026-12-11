import { useMemo, useState } from 'react';
import { PageHeader, Card, Btn, Modal, OrgBadge, StatusBadge } from '../components/shared';
import { DataState, useTable, SortHeader, Pagination, SearchInput, FilterSelect, PeriodFilter, periodRange, inRange, type Period } from '../components/ui';
import { useData } from '../lib/DataContext';
import { downloadCsv } from '../lib/csv';
import { when } from '../lib/format';
import type { ActivityLog, OrgFilter } from '../lib/types';

const RECORD_LABEL: Record<string, string> = {
  sales_orders: 'Order', payments: 'Payment', products: 'Product', inventory_movements: 'Stock movement', customers: 'Customer',
  suppliers: 'Supplier', categories: 'Category', organizations: 'Organization', profiles: 'User', return_requests: 'Return',
  restock_requests: 'Restock request', staff_directory: 'Staff record', role_permissions: 'Permissions', issue_reports: 'Issue report',
  support_tickets: 'Support ticket', product_reviews: 'Review',
};

/** Centralized activity log. Entries start from the integration date; older systems kept no comparable history. */
export default function ActivityLogPage({ orgFilter, embedded }: { orgFilter: OrgFilter; embedded?: boolean }) {
  const { activity, orgById } = useData();
  const [action, setAction] = useState('all');
  const [role, setRole] = useState('all');
  const [result, setResult] = useState('all');
  const [user, setUser] = useState('all');
  const [period, setPeriod] = useState<Period>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [open, setOpen] = useState<ActivityLog | null>(null);

  const rows = useMemo(() => {
    const range = periodRange(period, from, to);
    return activity.filter((a) => (orgFilter === 'all' || orgById(a.org_id)?.slug === orgFilter) && (action === 'all' || a.action === action)
      && (role === 'all' || a.role === role) && (result === 'all' || a.result === result) && (user === 'all' || a.user_name === user) && inRange(a.created_at, range));
  }, [activity, orgFilter, orgById, action, role, result, user, period, from, to]);
  const t = useTable(rows, { search: (a) => `${a.summary} ${a.user_name} ${a.table_name ?? ''} ${a.record_id ?? ''} ${a.source_system}`, initialSort: { key: 'created_at', dir: 'desc' }, pageSize: 20 });
  const uniq = (f: (a: ActivityLog) => string) => Array.from(new Set(activity.map(f).filter(Boolean))).sort();

  return (
    <DataState keys={['activity']}>
      {!embedded && <PageHeader title="Activity Log" subtitle="Every change in all four systems, recorded by the database. History starts when the integration went live; no earlier history is claimed." />}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <SearchInput value={t.query} onChange={t.setQuery} placeholder="Search summary, user, record…" />
        <FilterSelect label="Action" value={action} onChange={setAction} options={[{ value: 'all', label: 'All actions' }, ...uniq((a) => a.action).map((v) => ({ value: v, label: v }))]} />
        <FilterSelect label="User" value={user} onChange={setUser} options={[{ value: 'all', label: 'All users' }, ...uniq((a) => a.user_name).map((v) => ({ value: v, label: v }))]} />
        <FilterSelect label="Role" value={role} onChange={setRole} options={[{ value: 'all', label: 'All roles' }, ...uniq((a) => a.role).map((v) => ({ value: v, label: v }))]} />
        <FilterSelect label="Result" value={result} onChange={setResult} options={[{ value: 'all', label: 'Success + failure' }, { value: 'success', label: 'Success' }, { value: 'failure', label: 'Failure' }]} />
        <PeriodFilter period={period} setPeriod={setPeriod} from={from} setFrom={setFrom} to={to} setTo={setTo} />
        <div className="flex-1" />
        <Btn onClick={() => downloadCsv('activity-log.csv', t.filtered.map((a) => ({ timestamp: a.created_at, organization: orgById(a.org_id)?.name ?? '', user: a.user_name, role: a.role, action: a.action, record_type: a.table_name, record_id: a.record_id, summary: a.summary, old_value: a.old_value, new_value: a.new_value, result: a.result, source_system: a.source_system })))}>⇩ CSV</Btn>
      </div>
      <Card>
        <div className="overflow-x-auto"><table className="w-full min-w-max text-sm">
          <thead><tr className="border-b border-[#e0e3e7] text-left text-[10px] font-bold uppercase tracking-widest text-[#6b7178] font-mono">
            <th className="py-3 px-4"><SortHeader label="Timestamp" k="created_at" sort={t.sort} onSort={t.toggleSort} /></th><th className="py-3 px-4">Org</th>
            <th className="py-3 px-4"><SortHeader label="User" k="user_name" sort={t.sort} onSort={t.toggleSort} /></th><th className="py-3 px-4">Role</th>
            <th className="py-3 px-4"><SortHeader label="Action" k="action" sort={t.sort} onSort={t.toggleSort} /></th><th className="py-3 px-4">Record</th><th className="py-3 px-4">Summary</th><th className="py-3 px-4">Result</th><th className="py-3 px-4">Source</th>
          </tr></thead>
          <tbody>
            {t.pageRows.map((a) => {
              const org = orgById(a.org_id);
              return (
                <tr key={a.id} onClick={() => setOpen(a)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setOpen(a)} className="border-b border-[#f0f1f3] hover:bg-[#fafbfc] cursor-pointer">
                  <td className="py-3 px-4 text-xs text-[#6b7178] whitespace-nowrap">{when(a.created_at)}</td>
                  <td className="py-3 px-4">{org ? <OrgBadge slug={org.slug} name={org.name} /> : <span className="text-xs text-[#6b7178]">Platform</span>}</td>
                  <td className="py-3 px-4">{a.user_name || 'System'}</td><td className="py-3 px-4 text-xs">{a.role || '—'}</td>
                  <td className="py-3 px-4 font-mono text-xs">{a.action}</td><td className="py-3 px-4 text-xs">{a.table_name ? RECORD_LABEL[a.table_name] ?? a.table_name : '—'}</td>
                  <td className="py-3 px-4 max-w-md truncate">{a.summary}</td>
                  <td className="py-3 px-4"><StatusBadge variant={a.result === 'failure' ? 'red' : a.severity === 'critical' ? 'red' : a.severity === 'warning' ? 'amber' : 'green'} label={a.result === 'failure' ? 'FAILED' : a.severity.toUpperCase()} /></td>
                  <td className="py-3 px-4 font-mono text-xs">{a.source_system}</td>
                </tr>
              );
            })}
            {t.pageRows.length === 0 && <tr><td colSpan={9} className="py-12 text-center text-[#6b7178]">No activity recorded{activity.length ? ' for these filters' : ' yet'}.</td></tr>}
          </tbody>
        </table></div>
        <Pagination page={t.page} pages={t.pages} total={t.filtered.length} onPage={t.setPage} />
      </Card>
      <Modal open={!!open} title="Activity details" onClose={() => setOpen(null)} wide>
        {open && (
          <div className="space-y-3 text-sm">
            <p className="font-semibold">{open.summary}</p>
            <p className="text-xs text-[#6b7178]">{when(open.created_at)} · {open.user_name || 'System'} ({open.role || '—'}) · {open.source_system} · record {open.table_name ?? '—'} {open.record_id ?? ''}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div><p className="text-xs font-bold uppercase tracking-widest text-[#6b7178] mb-1">Old value</p><pre className="text-xs bg-[#fafbfc] border border-[#e0e3e7] rounded-lg p-3 overflow-auto max-h-80">{open.old_value ? JSON.stringify(open.old_value, null, 2) : '—'}</pre></div>
              <div><p className="text-xs font-bold uppercase tracking-widest text-[#6b7178] mb-1">New value</p><pre className="text-xs bg-[#fafbfc] border border-[#e0e3e7] rounded-lg p-3 overflow-auto max-h-80">{open.new_value ? JSON.stringify(open.new_value, null, 2) : '—'}</pre></div>
            </div>
          </div>
        )}
      </Modal>
    </DataState>
  );
}
