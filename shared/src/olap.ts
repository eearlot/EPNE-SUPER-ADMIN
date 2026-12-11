export type OlapOrgSlug = 'plumbing' | 'electrical' | 'steel'
export type OlapOperation = 'rollup' | 'drilldown' | 'slice' | 'dice'
export type OlapMetric = 'grossSales' | 'orders' | 'units'
export type OlapDimension = 'year' | 'quarter' | 'month' | 'category' | 'buyer' | 'status' | 'organization'

export type OlapFactRow = {
  id: string
  orgSlug: OlapOrgSlug
  orgName: string
  date: string
  category: string
  product: string
  buyer: string
  status: string
  grossSales: number
  units: number
}

export type OlapConfig = {
  operation: OlapOperation
  orgFilter: 'all' | OlapOrgSlug
  metric: OlapMetric
  rollupBy: 'year' | 'quarter' | 'month' | 'category' | 'organization'
  drillYear: string
  drillQuarter: string
  drillTarget: 'quarter' | 'month' | 'category' | 'product' | 'buyer'
  sliceDim: 'year' | 'category' | 'status'
  sliceVal: string
  pivotRow: 'category' | 'buyer' | 'organization' | 'status'
  pivotCol: 'year' | 'quarter' | 'category' | 'status'
}

export type OlapResult = {
  title: string
  subtitle: string
  kpis: { totalGross: number; totalOrders: number; totalUnits: number; avgOrderValue: number }
  series: { label: string; grossSales: number; orders: number; units: number }[]
  pivotColumns: string[]
  pivotRows: { rowLabel: string; cells: Record<string, number>; total: number }[]
}

const monthName = (m: number) =>
  ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m] ?? String(m + 1)

export function dimValue(row: OlapFactRow, dim: OlapDimension): string {
  const d = new Date(row.date)
  const valid = !Number.isNaN(d.getTime())
  const y = valid ? String(d.getUTCFullYear()) : '2026'
  const m = valid ? d.getUTCMonth() : 0
  const q = `Q${Math.floor(m / 3) + 1}`
  switch (dim) {
    case 'year':
      return y
    case 'quarter':
      return `${y}-${q}`
    case 'month':
      return `${y}-${String(m + 1).padStart(2, '0')} (${monthName(m)})`
    case 'category':
      return row.category || 'Uncategorized'
    case 'buyer':
      return row.buyer || 'Walk-in'
    case 'status':
      return row.status || 'Unknown'
    case 'organization':
      return row.orgName || row.orgSlug
  }
}

export function runOlapQuery(facts: OlapFactRow[], cfg: OlapConfig): OlapResult {
  const scoped = cfg.orgFilter === 'all' ? facts : facts.filter((f) => f.orgSlug === cfg.orgFilter)

  let active = scoped
  if (cfg.operation === 'drilldown') {
    if (cfg.drillYear !== 'all') active = active.filter((f) => dimValue(f, 'year') === cfg.drillYear)
    if (cfg.drillQuarter !== 'all') {
      active = active.filter((f) => dimValue(f, 'quarter').endsWith(cfg.drillQuarter))
    }
  } else if (cfg.operation === 'slice' && cfg.sliceVal !== 'all') {
    active = active.filter((f) => dimValue(f, cfg.sliceDim) === cfg.sliceVal)
  }

  const orderIds = new Set(active.map((f) => f.id))
  const totalGross = active.reduce((s, f) => s + f.grossSales, 0)
  const totalUnits = active.reduce((s, f) => s + f.units, 0)
  const totalOrders = orderIds.size
  const avgOrderValue = totalOrders > 0 ? totalGross / totalOrders : 0

  const groupDim: OlapDimension =
    cfg.operation === 'rollup'
      ? cfg.rollupBy
      : cfg.operation === 'drilldown'
        ? cfg.drillTarget === 'product'
          ? 'category'
          : cfg.drillTarget
        : cfg.operation === 'slice'
          ? 'month'
          : cfg.pivotRow

  // Aggregate series
  const buckets = new Map<string, { grossSales: number; orderIds: Set<string>; units: number }>()
  for (const f of active) {
    const key =
      cfg.operation === 'drilldown' && cfg.drillTarget === 'product'
        ? f.product || 'Product'
        : dimValue(f, groupDim)
    let b = buckets.get(key)
    if (!b) {
      b = { grossSales: 0, orderIds: new Set(), units: 0 }
      buckets.set(key, b)
    }
    b.grossSales += f.grossSales
    b.orderIds.add(f.id)
    b.units += f.units
  }

  const series = Array.from(buckets.entries())
    .map(([label, b]) => ({
      label,
      grossSales: Number(b.grossSales.toFixed(2)),
      orders: b.orderIds.size,
      units: b.units,
    }))
    .sort((a, b) =>
      groupDim === 'year' || groupDim === 'quarter' || groupDim === 'month'
        ? a.label.localeCompare(b.label)
        : b.grossSales - a.grossSales,
    )
    .slice(0, 24)

  // Pivot table (for Dice/Pivot, or general cross-tab)
  const colDim: OlapDimension = cfg.operation === 'dice' ? cfg.pivotCol : 'year'
  const rowDim: OlapDimension = cfg.operation === 'dice' ? cfg.pivotRow : groupDim
  const colSet = new Set<string>()
  const rowMap = new Map<string, Map<string, { grossSales: number; orderIds: Set<string>; units: number }>>()

  for (const f of active) {
    const rKey =
      cfg.operation === 'drilldown' && cfg.drillTarget === 'product'
        ? f.product || 'Product'
        : dimValue(f, rowDim)
    const cKey = dimValue(f, colDim)
    colSet.add(cKey)
    let r = rowMap.get(rKey)
    if (!r) {
      r = new Map()
      rowMap.set(rKey, r)
    }
    let cell = r.get(cKey)
    if (!cell) {
      cell = { grossSales: 0, orderIds: new Set(), units: 0 }
      r.set(cKey, cell)
    }
    cell.grossSales += f.grossSales
    cell.orderIds.add(f.id)
    cell.units += f.units
  }

  const pivotColumns = Array.from(colSet).sort()
  const metricVal = (c: { grossSales: number; orderIds: Set<string>; units: number }) =>
    cfg.metric === 'orders' ? c.orderIds.size : cfg.metric === 'units' ? c.units : Number(c.grossSales.toFixed(2))

  const pivotRows = Array.from(rowMap.entries())
    .map(([rowLabel, cols]) => {
      const cells: Record<string, number> = {}
      let total = 0
      for (const col of pivotColumns) {
        const c = cols.get(col)
        const v = c ? metricVal(c) : 0
        cells[col] = v
        total += v
      }
      return { rowLabel, cells, total: Number(total.toFixed(2)) }
    })
    .sort((a, b) => b.total - a.total)
    .slice(0, 20)

  const opLabel =
    cfg.operation === 'rollup'
      ? `Roll-Up by ${cfg.rollupBy}`
      : cfg.operation === 'drilldown'
        ? `Drill-Down to ${cfg.drillTarget}`
        : cfg.operation === 'slice'
          ? `Slice (${cfg.sliceDim}: ${cfg.sliceVal})`
          : `Dice / Pivot (${cfg.pivotRow} × ${cfg.pivotCol})`

  return {
    title: opLabel,
    subtitle: `${totalOrders} orders · ${totalUnits.toLocaleString()} units analyzed`,
    kpis: {
      totalGross: Number(totalGross.toFixed(2)),
      totalOrders,
      totalUnits,
      avgOrderValue: Number(avgOrderValue.toFixed(2)),
    },
    series,
    pivotColumns,
    pivotRows,
  }
}
