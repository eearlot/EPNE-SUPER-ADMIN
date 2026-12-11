import { useEffect, useMemo, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { runOlapQuery, type OlapConfig, type OlapFactRow, type OlapResult } from '@epne/shared';
import { PageHeader, Card, Btn, KpiCard } from '../components/shared';
import { fetchFederatedDatasets } from '../lib/federationClient';
import { peso, short } from '../lib/format';
import type { OrgFilter } from '../lib/types';

export default function Analytics({ orgFilter }: { orgFilter: OrgFilter }) {
  const [facts, setFacts] = useState<OlapFactRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [cfg, setCfg] = useState<OlapConfig>({
    operation: 'rollup',
    orgFilter: orgFilter,
    metric: 'grossSales',
    rollupBy: 'year',
    drillYear: 'all',
    drillQuarter: 'all',
    drillTarget: 'quarter',
    sliceDim: 'year',
    sliceVal: '2025',
    pivotRow: 'category',
    pivotCol: 'year',
  });
  const [result, setResult] = useState<OlapResult | null>(null);

  useEffect(() => {
    setCfg((c) => ({ ...c, orgFilter }));
  }, [orgFilter]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetchFederatedDatasets(['olap_facts'])
      .then((res) => {
        if (!alive) return;
        setFacts((res.olap_facts ?? []) as OlapFactRow[]);
        setLoading(false);
      })
      .catch((e) => {
        if (!alive) return;
        setErr(e instanceof Error ? e.message : 'Failed to load OLAP facts');
        setLoading(false);
      });
    return () => { alive = false; };
  }, []);

  const categories = useMemo(() => Array.from(new Set(facts.map((f) => f.category))).sort(), [facts]);
  const statuses = useMemo(() => Array.from(new Set(facts.map((f) => f.status))).sort(), [facts]);
  const years = ['2024', '2025', '2026'];

  const generate = () => {
    setResult(runOlapQuery(facts, cfg));
  };

  const fmtVal = (v: number) => (cfg.metric === 'grossSales' ? peso(v) : v.toLocaleString());

  return (
    <div className="space-y-6">
      <PageHeader
        title="OLAP Analytics"
        subtitle="On-demand Roll-Up, Drill-Down, Slice, and Dice/Pivot analytics across 2024–2026 records."
      />

      <Card className="p-5">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="block text-xs font-semibold text-[#6b7178]">
            Organization Scope
            <select
              value={cfg.orgFilter}
              onChange={(e) => setCfg({ ...cfg, orgFilter: e.target.value as OlapConfig['orgFilter'] })}
              className="mt-1.5 h-10 w-full rounded-lg border border-[#e0e3e7] bg-white px-3 text-sm text-[#141414]"
            >
              <option value="all">All Organizations Combined</option>
              <option value="plumbing">EPNE Plumbing Supplies</option>
              <option value="electrical">EPNE Electrical & Lights</option>
              <option value="steel">EPNE Steel Products</option>
            </select>
          </label>

          <label className="block text-xs font-semibold text-[#6b7178]">
            OLAP Operation
            <select
              value={cfg.operation}
              onChange={(e) => setCfg({ ...cfg, operation: e.target.value as OlapConfig['operation'] })}
              className="mt-1.5 h-10 w-full rounded-lg border border-[#e0e3e7] bg-white px-3 text-sm text-[#141414]"
            >
              <option value="rollup">Roll-Up (Aggregate Hierarchy)</option>
              <option value="drilldown">Drill-Down (Finer Granularity)</option>
              <option value="slice">Slice (Single Dimension Filter)</option>
              <option value="dice">Dice / Pivot (Multi-Dimensional)</option>
            </select>
          </label>

          <label className="block text-xs font-semibold text-[#6b7178]">
            Metric
            <select
              value={cfg.metric}
              onChange={(e) => setCfg({ ...cfg, metric: e.target.value as OlapConfig['metric'] })}
              className="mt-1.5 h-10 w-full rounded-lg border border-[#e0e3e7] bg-white px-3 text-sm text-[#141414]"
            >
              <option value="grossSales">Gross Sales (₱)</option>
              <option value="orders">Order Count</option>
              <option value="units">Units Sold</option>
            </select>
          </label>

          {cfg.operation === 'rollup' && (
            <label className="block text-xs font-semibold text-[#6b7178]">
              Roll-Up Level
              <select
                value={cfg.rollupBy}
                onChange={(e) => setCfg({ ...cfg, rollupBy: e.target.value as OlapConfig['rollupBy'] })}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#e0e3e7] bg-white px-3 text-sm text-[#141414]"
              >
                <option value="year">Yearly (2024–2026)</option>
                <option value="quarter">Quarterly</option>
                <option value="month">Monthly</option>
                <option value="category">Product Category</option>
                <option value="organization">Organization</option>
              </select>
            </label>
          )}

          {cfg.operation === 'drilldown' && (
            <>
              <label className="block text-xs font-semibold text-[#6b7178]">
                Filter Year
                <select
                  value={cfg.drillYear}
                  onChange={(e) => setCfg({ ...cfg, drillYear: e.target.value })}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#e0e3e7] bg-white px-3 text-sm text-[#141414]"
                >
                  <option value="all">All Years</option>
                  {years.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
              </label>
              <label className="block text-xs font-semibold text-[#6b7178]">
                Drill-Down Target
                <select
                  value={cfg.drillTarget}
                  onChange={(e) => setCfg({ ...cfg, drillTarget: e.target.value as OlapConfig['drillTarget'] })}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#e0e3e7] bg-white px-3 text-sm text-[#141414]"
                >
                  <option value="quarter">Quarters</option>
                  <option value="month">Months</option>
                  <option value="category">Categories</option>
                  <option value="product">Top Products</option>
                  <option value="buyer">Top Buyers</option>
                </select>
              </label>
            </>
          )}

          {cfg.operation === 'slice' && (
            <>
              <label className="block text-xs font-semibold text-[#6b7178]">
                Slice Dimension
                <select
                  value={cfg.sliceDim}
                  onChange={(e) => setCfg({ ...cfg, sliceDim: e.target.value as OlapConfig['sliceDim'], sliceVal: 'all' })}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#e0e3e7] bg-white px-3 text-sm text-[#141414]"
                >
                  <option value="year">Year</option>
                  <option value="category">Product Category</option>
                  <option value="status">Order Status</option>
                </select>
              </label>
              <label className="block text-xs font-semibold text-[#6b7178]">
                Slice Value
                <select
                  value={cfg.sliceVal}
                  onChange={(e) => setCfg({ ...cfg, sliceVal: e.target.value })}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#e0e3e7] bg-white px-3 text-sm text-[#141414]"
                >
                  <option value="all">All</option>
                  {(cfg.sliceDim === 'year' ? years : cfg.sliceDim === 'category' ? categories : statuses).map((v) => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </select>
              </label>
            </>
          )}

          {cfg.operation === 'dice' && (
            <>
              <label className="block text-xs font-semibold text-[#6b7178]">
                Pivot Rows
                <select
                  value={cfg.pivotRow}
                  onChange={(e) => setCfg({ ...cfg, pivotRow: e.target.value as OlapConfig['pivotRow'] })}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#e0e3e7] bg-white px-3 text-sm text-[#141414]"
                >
                  <option value="category">Product Category</option>
                  <option value="organization">Organization</option>
                  <option value="buyer">Top Buyers</option>
                  <option value="status">Order Status</option>
                </select>
              </label>
              <label className="block text-xs font-semibold text-[#6b7178]">
                Pivot Columns
                <select
                  value={cfg.pivotCol}
                  onChange={(e) => setCfg({ ...cfg, pivotCol: e.target.value as OlapConfig['pivotCol'] })}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#e0e3e7] bg-white px-3 text-sm text-[#141414]"
                >
                  <option value="year">Year (2024–2026)</option>
                  <option value="quarter">Quarter</option>
                  <option value="status">Order Status</option>
                  <option value="category">Category</option>
                </select>
              </label>
            </>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#e0e3e7] pt-4">
          <span className="text-xs text-[#6b7178]">
            {loading ? 'Loading 2024–2026 OLAP facts…' : `${facts.length.toLocaleString()} line-item facts ready across all divisions`}
          </span>
          <Btn variant="primary" disabled={loading} onClick={generate}>
            Generate Analytics Dashboard
          </Btn>
        </div>
        {err && <p className="mt-2 text-xs text-[#dc2626]">{err}</p>}
      </Card>

      {!result ? (
        <Card className="p-12 text-center text-sm text-[#6b7178]">
          Select an OLAP operation above and click <b>Generate Analytics Dashboard</b> to render charts, KPIs, and pivot tables.
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard label="Gross Sales" value={short(result.kpis.totalGross)} sub={result.title} />
            <KpiCard label="Orders" value={result.kpis.totalOrders.toLocaleString()} sub={result.subtitle} />
            <KpiCard label="Units Sold" value={result.kpis.totalUnits.toLocaleString()} />
            <KpiCard label="Avg Order Value" value={peso(result.kpis.avgOrderValue)} />
          </div>

          <Card className="p-5">
            <h3 className="text-sm font-bold text-[#141414] mb-4">{result.title} — Chart</h3>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={result.series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey={cfg.metric} fill="#f7931e" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="text-sm font-bold text-[#141414] mb-4">Pivot / Cross-Tabulation Table</h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-max text-sm">
                <thead>
                  <tr className="border-b border-[#e0e3e7] text-left text-[10px] font-bold uppercase tracking-widest text-[#6b7178] font-mono">
                    <th className="py-2.5 px-3">Dimension</th>
                    {result.pivotColumns.map((col) => (
                      <th key={col} className="py-2.5 px-3 text-right">{col}</th>
                    ))}
                    <th className="py-2.5 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {result.pivotRows.map((r) => (
                    <tr key={r.rowLabel} className="border-b border-[#f0f1f3]">
                      <td className="py-2.5 px-3 font-medium text-[#141414]">{r.rowLabel}</td>
                      {result.pivotColumns.map((col) => (
                        <td key={col} className="py-2.5 px-3 text-right font-mono text-xs">{fmtVal(r.cells[col] ?? 0)}</td>
                      ))}
                      <td className="py-2.5 px-3 text-right font-mono text-xs font-bold text-[#141414]">{fmtVal(r.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
