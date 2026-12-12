// Row shapes returned by the shared database (views and tables). Numbers arrive as strings from
// PostgREST for numeric columns, so they are converted with num() when read.

export type OrgSlug = 'plumbing' | 'electrical' | 'steel'
export type OrgFilter = 'all' | OrgSlug

export type Organization = {
  id: string
  slug: OrgSlug
  name: string
  module: string
  code: string
  description: string
  address: string
  contact_email: string
  contact_phone: string
  is_active: boolean
  settings: Record<string, unknown>
  created_at: string
  updated_at: string
}

export type OrgSummary = {
  org_id: string
  slug: OrgSlug
  name: string
  code: string
  is_active: boolean
  product_count: number
  active_product_count: number
  low_stock_count: number
  out_of_stock_count: number
  stock_units: number
  stock_value: number
  retail_value: number
  customer_count: number
  supplier_count: number
  user_count: number
  order_count: number
  open_order_count: number
  cancelled_count: number
  gross_sales: number
  refunded: number
  net_sales: number
  collected_payments: number
  pending_payments: number
  incomplete_payment_orders: number
  order_count_30d: number
  gross_sales_30d: number
  collected_30d: number
  last_order_at: string | null
}

export type Product = {
  id: string
  org_id: string
  org_slug: OrgSlug
  org_name: string
  category_id: string | null
  category_name: string | null
  supplier_id: string | null
  supplier_name: string | null
  sku: string
  name: string
  description: string
  product_type: 'PRODUCT' | 'SERVICE'
  track_inventory: boolean
  unit: string
  price: number
  cost: number
  stock_qty: number
  reserved_qty: number
  available_qty: number
  reorder_level: number
  max_stock: number
  sold_qty: number
  attributes: Record<string, unknown>
  image_url: string | null
  is_active: boolean
  show_in_store: boolean
  featured: boolean
  stock_status: 'In Stock' | 'Low Stock' | 'Out of Stock' | 'Not tracked'
  stock_value: number
  retail_value: number
  is_demo: boolean
  created_at: string
  updated_at: string
}

export type Category = {
  id: string
  org_id: string
  name: string
  slug: string
  code_prefix: string
  description: string
  sort_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export type Customer = {
  id: string
  org_id: string
  org_slug: OrgSlug
  org_name: string
  user_id: string | null
  customer_code: string
  name: string
  email: string
  mobile: string
  address: string
  city: string
  status: string
  notes: string
  order_count: number
  total_spent: number
  last_order_at: string | null
  created_at: string
  updated_at: string
}

export type Supplier = {
  id: string
  org_id: string
  name: string
  contact_person: string
  phone: string
  email: string
  address: string
  products_summary: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export type StatusGroup = 'open' | 'in_progress' | 'completed' | 'cancelled' | 'returned' | 'unknown'
export type PaymentGroup = 'unpaid' | 'verifying' | 'paid' | 'refund_pending' | 'refunded' | 'not_recorded' | 'unknown'

export type Order = {
  id: string
  org_id: string
  org_slug: OrgSlug
  org_name: string
  order_no: string
  customer_id: string | null
  customer_name: string
  customer_email: string
  customer_phone: string
  delivery_method: string
  delivery_fee: number
  subtotal: number
  discount: number
  total: number
  payment_method: string
  status: string
  payment_status: string
  status_group: StatusGroup
  payment_group: PaymentGroup
  flagged: boolean
  source_system: string
  notes: unknown
  cancel_reason: string | null
  created_at: string
  updated_at: string
  item_count: number
  qty_total: number
  paid_amount: number
  refunded_amount: number
  collected: number
  pending_payment_records: number
  balance_due: number
  payment_incomplete: boolean
  is_demo: boolean
}

export type OrderItem = {
  id: string
  order_id: string
  product_id: string
  sku: string
  product_name: string
  unit: string
  qty: number
  unit_price: number
  line_total: number
}

export type Payment = {
  id: string
  org_id: string
  org_slug: OrgSlug
  org_name: string
  payment_no: string | null
  order_id: string
  order_no: string
  customer_id: string | null
  customer_name: string
  amount: number
  method: string
  status: 'pending' | 'paid' | 'failed' | 'voided' | 'refunded'
  paid_at: string | null
  refunded_amount: number
  refunded_at: string | null
  reference: string | null
  card_brand: string | null
  card_last4: string | null
  notes: string
  is_auto: boolean
  created_at: string
  updated_at: string
}

export type Transaction = {
  org_id: string
  org_slug: OrgSlug
  org_name: string
  kind: 'ORDER' | 'PAYMENT' | 'REFUND'
  record_id: string
  reference: string
  order_no: string
  customer_name: string
  amount: number
  status: string
  payment_status: string | null
  occurred_at: string
}

export type Movement = {
  id: string
  org_id: string
  product_id: string
  type: 'in' | 'out' | 'adjust'
  qty: number
  balance_after: number
  label: string
  reference: string
  reason: string
  created_by_name: string
  created_at: string
}

export type ActivityLog = {
  id: string
  org_id: string | null
  user_id: string | null
  user_name: string
  role: string
  action: string
  table_name: string | null
  record_id: string | null
  summary: string
  old_value: Record<string, unknown> | null
  new_value: Record<string, unknown> | null
  result: 'success' | 'failure'
  severity: 'info' | 'warning' | 'critical'
  source_system: string
  created_at: string
}

export type Profile = {
  id: string
  org_id: string | null
  role: 'super_admin' | 'org_admin' | 'staff' | 'customer'
  job_title: string
  full_name: string
  email: string
  mobile: string
  staff_code: string | null
  username: string | null
  is_active: boolean
  must_change_password: boolean
  last_login_at: string | null
  last_logout_at: string | null
  created_at: string
}

export type OrgStatus = { org_id: string; kind: string; value: string; sort_order: number; status_group: string; is_default: boolean }

export type MonthlySales = {
  org_id: string
  org_slug: OrgSlug
  org_name: string
  month: string
  order_count: number
  cancelled_count: number
  gross_sales: number
  refunded: number
  net_sales: number
  collected: number
  pending_payments: number
  incomplete_count: number
}

export type RestockRequestRow = {
  id: string
  org_id: string
  org_slug: OrgSlug
  org_name: string
  request_code: string | null
  product_id: string | null
  product_name: string
  current_stock: number | null
  qty: number | null
  items: { productId?: string; name?: string; qty?: number; unit?: string }[]
  priority: string
  note: string
  status: string
  response: string | null
  requested_by_name: string
  created_at: string
}
