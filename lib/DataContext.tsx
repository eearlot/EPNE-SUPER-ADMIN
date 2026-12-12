import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { errorMessage, subscribeToTables, type RealtimeState } from '@epne/shared'
import { fetchFederatedDatasets, subscribeFederationEvents, type RestockAlert } from './federationClient'
import { supabase } from './supabase'
import type {
  ActivityLog, Category, Customer, MonthlySales, Movement, Order, OrgSlug, OrgStatus, OrgSummary, Organization, Payment,
  Product, Profile, RestockRequestRow, Supplier,
} from './types'

// ---------------------------------------------------------------------------
// Datasets: loaded via the server-side multi-database federation layer, which
// queries Electrical, Plumbing, and Steel in parallel and merges with Super Admin.
// ---------------------------------------------------------------------------
type Datasets = {
  organizations: Organization[]
  summaries: OrgSummary[]
  products: Product[]
  categories: Category[]
  customers: Customer[]
  suppliers: Supplier[]
  orders: Order[]
  payments: Payment[]
  movements: Movement[]
  activity: ActivityLog[]
  profiles: Profile[]
  statuses: OrgStatus[]
  monthly: MonthlySales[]
  restock_requests: RestockRequestRow[]
}
export type DatasetKey = keyof Datasets

type DatasetState = { loading: boolean; error: string | null; loadedAt: string | null }

const NUMERIC: Partial<Record<DatasetKey, string[]>> = {
  summaries: ['product_count', 'active_product_count', 'low_stock_count', 'out_of_stock_count', 'stock_units', 'stock_value',
    'retail_value', 'customer_count', 'supplier_count', 'user_count', 'order_count', 'open_order_count', 'cancelled_count',
    'gross_sales', 'refunded', 'net_sales', 'collected_payments', 'pending_payments', 'incomplete_payment_orders',
    'order_count_30d', 'gross_sales_30d', 'collected_30d'],
  products: ['price', 'cost', 'stock_qty', 'reserved_qty', 'available_qty', 'reorder_level', 'max_stock', 'sold_qty', 'stock_value', 'retail_value'],
  customers: ['order_count', 'total_spent'],
  orders: ['delivery_fee', 'subtotal', 'discount', 'total', 'item_count', 'qty_total', 'paid_amount', 'refunded_amount',
    'collected', 'pending_payment_records', 'balance_due'],
  payments: ['amount', 'refunded_amount'],
  movements: ['qty', 'balance_after'],
  monthly: ['order_count', 'cancelled_count', 'gross_sales', 'refunded', 'net_sales', 'collected', 'pending_payments', 'incomplete_count'],
}

// Which datasets to reload when a table changes (realtime)
const TABLE_TO_DATASETS: Record<string, DatasetKey[]> = {
  organizations: ['organizations', 'summaries'],
  products: ['products', 'summaries', 'restock_requests'],
  categories: ['categories', 'products'],
  suppliers: ['suppliers', 'products', 'summaries'],
  customers: ['customers', 'summaries'],
  sales_orders: ['orders', 'summaries', 'monthly', 'customers', 'payments'],
  payments: ['payments', 'orders', 'summaries', 'monthly'],
  inventory_movements: ['movements', 'products', 'summaries', 'restock_requests'],
  restock_requests: ['restock_requests'],
  activity_logs: ['activity'],
  profiles: ['profiles', 'summaries'],
}

const ALL: DatasetKey[] = [
  'organizations', 'summaries', 'products', 'categories', 'customers', 'suppliers',
  'orders', 'payments', 'movements', 'activity', 'profiles', 'statuses', 'monthly', 'restock_requests',
]
const EMPTY: Datasets = {
  organizations: [], summaries: [], products: [], categories: [], customers: [], suppliers: [], orders: [], payments: [],
  movements: [], activity: [], profiles: [], statuses: [], monthly: [], restock_requests: [],
}

function normalize(key: DatasetKey, rows: unknown[]): unknown[] {
  const cols = NUMERIC[key]
  if (!cols) return rows
  return rows.map((r) => {
    const o = { ...(r as Record<string, unknown>) }
    for (const c of cols) if (o[c] !== null && o[c] !== undefined) o[c] = Number(o[c])
    return o
  })
}

export type Toast = { id: number; kind: 'success' | 'error' | 'info'; message: string }

type DataContextValue = Datasets & {
  state: Record<DatasetKey, DatasetState>
  realtime: RealtimeState
  lastSync: string | null
  refresh: (keys?: DatasetKey[]) => Promise<void>
  orgBySlug: (slug: string) => Organization | undefined
  orgById: (id: string | null | undefined) => Organization | undefined
  statusesFor: (orgId: string, kind: string) => OrgStatus[]
  /** Runs a database write. On success shows a toast and reloads the affected datasets from the database. */
  mutate: (label: string, fn: () => PromiseLike<{ error: { message: string } | null }>, reload: DatasetKey[]) => Promise<boolean>
  toasts: Toast[]
  toast: (message: string, kind?: Toast['kind']) => void
  dismissToast: (id: number) => void
  restockAlerts: RestockAlert[]
  dismissRestockAlert: (id: string) => void
}

const DataContext = createContext<DataContextValue | null>(null)

export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Datasets>(EMPTY)
  const [state, setState] = useState<Record<DatasetKey, DatasetState>>(
    () => Object.fromEntries(ALL.map((k) => [k, { loading: true, error: null, loadedAt: null }])) as Record<DatasetKey, DatasetState>,
  )
  const [realtime, setRealtime] = useState<RealtimeState>('connecting')
  const [toasts, setToasts] = useState<Toast[]>([])
  const [restockAlerts, setRestockAlerts] = useState<RestockAlert[]>([])
  const pending = useRef<Set<DatasetKey>>(new Set())
  const timer = useRef<number | null>(null)

  const dismissRestockAlert = useCallback((id: string) => setRestockAlerts((a) => a.filter((x) => x.id !== id)), [])

  const toast = useCallback((message: string, kind: Toast['kind'] = 'success') => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, kind, message }])
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 3500)
  }, [])
  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), [])

  const refresh = useCallback(async (keys: DatasetKey[] = ALL) => {
    const unique = Array.from(new Set(keys))
    setState((s) => ({ ...s, ...Object.fromEntries(unique.map((k) => [k, { ...s[k], loading: true }])) }))
    try {
      const fetched = await fetchFederatedDatasets(unique)
      const now = new Date().toISOString()
      setData((d) => {
        const next = { ...d }
        for (const k of unique) {
          if (fetched[k]) {
            (next as Record<string, unknown[]>)[k] = normalize(k, fetched[k])
          }
        }
        return next
      })
      setState((s) => ({
        ...s,
        ...Object.fromEntries(unique.map((k) => [k, { loading: false, error: null, loadedAt: now }])),
      }))
    } catch (e) {
      const msg = errorMessage(e)
      setState((s) => ({
        ...s,
        ...Object.fromEntries(unique.map((k) => [k, { ...s[k], loading: false, error: msg }])),
      }))
    }
  }, [])

  // initial load
  useEffect(() => {
    void refresh()
  }, [refresh])

  // realtime: listen to all 3 division DBs via SSE + super-admin DB directly
  useEffect(() => {
    const scheduleReload = (table: string) => {
      for (const k of TABLE_TO_DATASETS[table] ?? []) pending.current.add(k)
      if (timer.current) window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => {
        const keys = Array.from(pending.current)
        pending.current.clear()
        void refresh(keys)
      }, 400)
    }

    const unsubDivisions = subscribeFederationEvents(
      ({ table }) => scheduleReload(table),
      setRealtime,
      (alert) => {
        setRestockAlerts((prev) => [alert, ...prev.filter((x) => x.id !== alert.id)].slice(0, 8))
      },
    )
    const unsubLocal = subscribeToTables(
      supabase,
      'super-admin-local-live',
      ['organizations', 'profiles', 'activity_logs'],
      null,
      scheduleReload,
    )

    return () => {
      unsubDivisions()
      unsubLocal()
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [refresh])

  const mutate = useCallback<DataContextValue['mutate']>(
    async (label, fn, reload) => {
      try {
        const { error } = await fn()
        if (error) throw new Error(error.message)
        toast(label)
        await refresh(reload)
        return true
      } catch (e) {
        toast(errorMessage(e), 'error')
        return false
      }
    },
    [refresh, toast],
  )

  const lastSync = useMemo(() => {
    const times = ALL.map((k) => state[k].loadedAt).filter(Boolean) as string[]
    const sorted = times.sort()
    return sorted.length ? sorted[sorted.length - 1] ?? null : null
  }, [state])

  const value = useMemo<DataContextValue>(
    () => ({
      ...data,
      state,
      realtime,
      lastSync,
      refresh,
      orgBySlug: (slug: string) => data.organizations.find((o) => o.slug === (slug as OrgSlug)),
      orgById: (id) => data.organizations.find((o) => o.id === id),
      statusesFor: (orgId, kind) => data.statuses.filter((s) => s.org_id === orgId && s.kind === kind),
      mutate,
      toasts,
      toast,
      dismissToast,
      restockAlerts,
      dismissRestockAlert,
    }),
    [data, state, realtime, lastSync, refresh, mutate, toasts, toast, dismissToast, restockAlerts, dismissRestockAlert],
  )

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used inside DataProvider')
  return ctx
}
