import type { IncomingMessage, ServerResponse } from 'node:http';
import crypto from 'node:crypto';
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';

export type OrgSlug = 'electrical' | 'plumbing' | 'steel';
const DIVISIONS: OrgSlug[] = ['electrical', 'plumbing', 'steel'];

const REALTIME_TABLES = [
  'organizations',
  'products',
  'categories',
  'suppliers',
  'customers',
  'sales_orders',
  'payments',
  'inventory_movements',
  'restock_requests',
  'activity_logs',
  'profiles',
];

export type FederationEnv = Record<string, string | undefined>;

type Clients = {
  superAdmin: SupabaseClient;
  divisions: Record<OrgSlug, SupabaseClient>;
};

let cachedClients: Clients | null = null;
let cachedEnvKey = '';

function makeServiceClient(url: string | undefined, secretKey: string | undefined, label: string): SupabaseClient {
  const cleanUrl = (url ?? '').trim();
  const cleanKey = (secretKey ?? '').trim();
  if (!cleanUrl || !cleanKey) {
    throw new Error(`Missing server-side Supabase credentials for ${label}`);
  }
  return createClient(cleanUrl, cleanKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { 'x-source-system': 'super-admin' } },
  });
}

export function getClients(env: FederationEnv = process.env): Clients {
  const envKey = [
    env.VITE_SUPABASE_URL,
    env.SUPABASE_SECRET_KEY,
    env.ELECTRICAL_SUPABASE_URL,
    env.ELECTRICAL_SUPABASE_SECRET_KEY,
    env.PLUMBING_SUPABASE_URL,
    env.PLUMBING_SUPABASE_SECRET_KEY,
    env.STEEL_SUPABASE_URL,
    env.STEEL_SUPABASE_SECRET_KEY,
  ].join('|');

  if (cachedClients && cachedEnvKey === envKey) return cachedClients;

  cachedClients = {
    superAdmin: makeServiceClient(env.VITE_SUPABASE_URL, env.SUPABASE_SECRET_KEY, 'super-admin'),
    divisions: {
      electrical: makeServiceClient(env.ELECTRICAL_SUPABASE_URL, env.ELECTRICAL_SUPABASE_SECRET_KEY, 'electrical'),
      plumbing: makeServiceClient(env.PLUMBING_SUPABASE_URL, env.PLUMBING_SUPABASE_SECRET_KEY, 'plumbing'),
      steel: makeServiceClient(env.STEEL_SUPABASE_URL, env.STEEL_SUPABASE_SECRET_KEY, 'steel'),
    },
  };
  cachedEnvKey = envKey;
  return cachedClients;
}

async function verifySuperAdmin(clients: Clients, token: string | null): Promise<string> {
  if (!token) throw new AuthError('Missing authorization token', 401);
  const { data: authData, error: authErr } = await clients.superAdmin.auth.getUser(token);
  if (authErr || !authData.user) throw new AuthError('Invalid or expired session', 401);
  const { data: profile, error: profErr } = await clients.superAdmin
    .from('profiles')
    .select('role, is_active')
    .eq('id', authData.user.id)
    .maybeSingle();
  if (profErr || !profile || profile.role !== 'super_admin' || !profile.is_active) {
    throw new AuthError('Super Admin access required', 403);
  }
  return authData.user.id;
}

class AuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type Row = Record<string, unknown>;

async function queryAllDivisions<T extends Row>(
  clients: Clients,
  fn: (slug: OrgSlug, client: SupabaseClient) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const results = await Promise.all(
    DIVISIONS.map(async (slug) => {
      const { data, error } = await fn(slug, clients.divisions[slug]);
      if (error) throw new Error(`[${slug}] ${error.message}`);
      return (data ?? []).map((row) => ({ ...row, org_slug: (row.org_slug as OrgSlug | undefined) ?? slug }));
    }),
  );
  return results.flat();
}

const byDesc = (field: string) => (a: Row, b: Row) => String(b[field] ?? '').localeCompare(String(a[field] ?? ''));
const byAsc = (field: string) => (a: Row, b: Row) => String(a[field] ?? '').localeCompare(String(b[field] ?? ''));

async function fetchDataset(clients: Clients, key: string): Promise<Row[]> {
  switch (key) {
    case 'organizations': {
      const rows = await queryAllDivisions(clients, (slug, sb) =>
        sb.from('organizations').select('*').eq('slug', slug),
      );
      return rows.sort(byAsc('name'));
    }
    case 'summaries': {
      const rows = await queryAllDivisions(clients, (slug, sb) =>
        sb.from('v_org_summary').select('*').eq('slug', slug),
      );
      return rows.sort(byAsc('name'));
    }
    case 'products': {
      const rows = await queryAllDivisions(clients, (slug, sb) =>
        sb.from('v_all_products').select('*').eq('org_slug', slug).order('sku').limit(2000),
      );
      return rows.sort((a, b) => String(a.org_slug).localeCompare(String(b.org_slug)) || String(a.sku).localeCompare(String(b.sku)));
    }
    case 'categories': {
      const rows = await queryAllDivisions(clients, (_slug, sb) =>
        sb.from('categories').select('*').order('sort_order').order('name'),
      );
      return rows.sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0) || String(a.name).localeCompare(String(b.name)));
    }
    case 'customers': {
      const rows = await queryAllDivisions(clients, (slug, sb) =>
        sb.from('v_customer_stats').select('*').eq('org_slug', slug).order('created_at', { ascending: false }).limit(2000),
      );
      return rows.sort(byDesc('created_at'));
    }
    case 'suppliers': {
      const rows = await queryAllDivisions(clients, (_slug, sb) =>
        sb.from('suppliers').select('*').order('name'),
      );
      return rows.sort(byAsc('name'));
    }
    case 'orders': {
      const rows = await queryAllDivisions(clients, (slug, sb) =>
        sb.from('v_order_finance').select('*').eq('org_slug', slug).order('created_at', { ascending: false }).limit(2000),
      );
      return rows.sort(byDesc('created_at'));
    }
    case 'payments': {
      const rows = await queryAllDivisions(clients, (slug, sb) =>
        sb.from('v_all_payments').select('*').eq('org_slug', slug).order('created_at', { ascending: false }).limit(2000),
      );
      return rows.sort(byDesc('created_at'));
    }
    case 'movements': {
      const rows = await queryAllDivisions(clients, (_slug, sb) =>
        sb.from('inventory_movements').select('*').order('created_at', { ascending: false }).limit(1000),
      );
      return rows.sort(byDesc('created_at')).slice(0, 2000);
    }
    case 'activity': {
      const [divRows, saRes] = await Promise.all([
        queryAllDivisions(clients, (_slug, sb) =>
          sb.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(1000),
        ),
        clients.superAdmin.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(500),
      ]);
      if (saRes.error) throw new Error(`[super-admin] ${saRes.error.message}`);
      return [...divRows, ...(saRes.data ?? [])].sort(byDesc('created_at')).slice(0, 2000);
    }
    case 'profiles': {
      const [divRows, saRes] = await Promise.all([
        queryAllDivisions(clients, (_slug, sb) =>
          sb.from('profiles').select('*').order('created_at', { ascending: false }),
        ),
        clients.superAdmin.from('profiles').select('*').order('created_at', { ascending: false }),
      ]);
      if (saRes.error) throw new Error(`[super-admin] ${saRes.error.message}`);
      const seen = new Set<string>();
      const seenSuperAdminEmails = new Set<string>();
      const merged: Row[] = [];
      for (const r of [...(saRes.data ?? []), ...divRows]) {
        const id = String(r.id);
        const email = String(r.email ?? '').trim().toLowerCase();
        const role = String(r.role ?? '');
        if (seen.has(id)) continue;
        if (role === 'super_admin' && email) {
          if (seenSuperAdminEmails.has(email)) continue;
          seenSuperAdminEmails.add(email);
        }
        seen.add(id);
        merged.push(r);
      }
      return merged.sort(byDesc('created_at'));
    }
    case 'statuses': {
      const [divRows, saRes] = await Promise.all([
        queryAllDivisions(clients, (_slug, sb) =>
          sb.from('org_statuses').select('*').order('sort_order'),
        ),
        clients.superAdmin.from('org_statuses').select('*').order('sort_order'),
      ]);
      if (saRes.error) throw new Error(`[super-admin] ${saRes.error.message}`);
      const seen = new Set<string>();
      const merged: Row[] = [];
      for (const r of [...divRows, ...(saRes.data ?? [])]) {
        const keyId = `${r.org_id}:${r.kind}:${r.name}`;
        if (seen.has(keyId)) continue;
        seen.add(keyId);
        merged.push(r);
      }
      return merged.sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0));
    }
    case 'monthly': {
      const rows = await queryAllDivisions(clients, (slug, sb) =>
        sb.from('v_sales_monthly').select('*').eq('org_slug', slug).order('month'),
      );
      return rows.sort(byAsc('month'));
    }
    case 'transactions': {
      const rows = await queryAllDivisions(clients, (slug, sb) =>
        sb.from('v_all_transactions').select('*').eq('org_slug', slug).order('occurred_at', { ascending: false }).limit(2000),
      );
      return rows.sort(byDesc('occurred_at')).slice(0, 5000);
    }
    case 'restock_requests': {
      const rows = await queryAllDivisions(clients, (_slug, sb) =>
        sb.from('restock_requests').select('*').order('created_at', { ascending: false }).limit(500),
      );
      return rows.sort(byDesc('created_at'));
    }
    case 'olap_facts': {
      const rows = await queryAllDivisions(clients, async (slug, sb) => {
        const [{ data: orders, error: oErr }, { data: items, error: iErr }, { data: prods }, { data: cats }] = await Promise.all([
          sb.from('sales_orders').select('id, order_no, customer_name, status, total, created_at').order('created_at', { ascending: false }).limit(2000),
          sb.from('sales_order_items').select('order_id, product_id, product_name, qty, line_total').limit(6000),
          sb.from('products').select('id, category_id').limit(1000),
          sb.from('categories').select('id, name').limit(200),
        ]);
        if (oErr) return { data: null, error: oErr };
        if (iErr) return { data: null, error: iErr };
        const catMap = new Map((cats ?? []).map((c: Row) => [String(c.id), String(c.name)]));
        const prodCat = new Map((prods ?? []).map((p: Row) => [String(p.id), catMap.get(String(p.category_id)) ?? 'General']));
        const orderMap = new Map((orders ?? []).map((o: Row) => [String(o.id), o]));
        const orgNames: Record<OrgSlug, string> = {
          plumbing: 'EPNE Plumbing Supplies',
          electrical: 'EPNE Electrical & Lights',
          steel: 'EPNE Steel Products',
        };
        const facts: Row[] = (items ?? [])
          .map((it: Row) => {
            const ord = orderMap.get(String(it.order_id));
            if (!ord) return null;
            return {
              id: String(ord.id),
              orgSlug: slug,
              orgName: orgNames[slug],
              date: String(ord.created_at ?? ''),
              category: prodCat.get(String(it.product_id)) ?? 'General',
              product: String(it.product_name ?? 'Product'),
              buyer: String(ord.customer_name ?? 'Walk-in'),
              status: String(ord.status ?? 'Completed'),
              grossSales: Number(it.line_total ?? 0),
              units: Number(it.qty ?? 0),
            };
          })
          .filter(Boolean) as Row[];
        return { data: facts, error: null };
      });
      return rows;
    }
    default:
      throw new Error(`Unknown dataset: ${key}`);
  }
}

async function handleMutate(clients: Clients, body: { orgSlug: OrgSlug; op: string; payload: Row }) {
  const { orgSlug, op, payload } = body;
  if (!DIVISIONS.includes(orgSlug)) throw new Error(`Invalid orgSlug: ${orgSlug}`);
  const sb = clients.divisions[orgSlug];

  switch (op) {
    case 'organization_update': {
      const { id, ...fields } = payload;
      const { error } = await sb.from('organizations').update(fields).eq('id', String(id));
      if (error) throw new Error(error.message);
      // Mirror organization metadata to superAdmin DB so both stay in sync
      await clients.superAdmin.from('organizations').update(fields).eq('slug', orgSlug);
      return { ok: true };
    }
    case 'customer_insert': {
      const { error } = await sb.from('customers').insert(payload);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case 'customer_update': {
      const { id, ...fields } = payload;
      const { error } = await sb.from('customers').update(fields).eq('id', String(id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case 'customer_delete': {
      const { error } = await sb.from('customers').delete().eq('id', String(payload.id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case 'product_insert': {
      const { error } = await sb.from('products').insert(payload);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case 'product_update': {
      const { id, ...fields } = payload;
      const { error } = await sb.from('products').update(fields).eq('id', String(id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case 'product_delete': {
      const { error } = await sb.from('products').delete().eq('id', String(payload.id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case 'category_insert': {
      const { error } = await sb.from('categories').insert(payload);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case 'category_update': {
      const { id, ...fields } = payload;
      const { error } = await sb.from('categories').update(fields).eq('id', String(id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case 'category_delete': {
      const { error } = await sb.from('categories').delete().eq('id', String(payload.id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case 'supplier_insert': {
      const { error } = await sb.from('suppliers').insert(payload);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case 'supplier_update': {
      const { id, ...fields } = payload;
      const { error } = await sb.from('suppliers').update(fields).eq('id', String(id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case 'supplier_delete': {
      const { error } = await sb.from('suppliers').delete().eq('id', String(payload.id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case 'order_update': {
      const { id, ...fields } = payload;
      const { error } = await sb.from('sales_orders').update(fields).eq('id', String(id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case 'order_place': {
      const { data, error } = await sb.rpc('place_order', payload);
      if (error) throw new Error(error.message);
      return { ok: true, data };
    }
    case 'order_detail': {
      const orderId = String(payload.id);
      const [itemsRes, logRes] = await Promise.all([
        sb.from('sales_order_items').select('*').eq('order_id', orderId).order('product_name'),
        sb.from('sales_orders').select('status_log').eq('id', orderId).single(),
      ]);
      if (itemsRes.error) throw new Error(itemsRes.error.message);
      return { ok: true, items: itemsRes.data ?? [], status_log: (logRes.data as Row | null)?.status_log ?? [] };
    }
    case 'payment_insert': {
      const { error } = await sb.from('payments').insert(payload);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case 'payment_update': {
      const { id, ...fields } = payload;
      const { error } = await sb.from('payments').update(fields).eq('id', String(id));
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    case 'inventory_movement': {
      const { error } = await sb.rpc('apply_inventory_movement', payload);
      if (error) throw new Error(error.message);
      const pid = String(payload.p_product_id ?? '');
      if (pid) {
        const { data: prod } = await sb.from('products').select('id, stock_qty, reorder_level').eq('id', pid).maybeSingle();
        if (prod && Number(prod.stock_qty ?? 0) > Number(prod.reorder_level ?? 0)) {
          await sb
            .from('restock_requests')
            .update({ status: 'Restocked', response: 'Replenished above reorder level by Super Admin' })
            .eq('product_id', pid)
            .in('status', ['Pending', 'Approved', 'Sent']);
        }
      }
      return { ok: true };
    }
    case 'comply_restock': {
      const requestId = String(payload.request_id ?? '');
      const pid = String(payload.product_id ?? '');
      const qty = Math.trunc(Number(payload.qty ?? 0));
      if (pid && qty > 0) {
        const { error: mvErr } = await sb.rpc('apply_inventory_movement', {
          p_product_id: pid,
          p_type: 'in',
          p_qty: qty,
          p_reference: String(payload.reference || 'RESTOCK-COMPLIED'),
          p_reason: String(payload.reason || 'Restock request complied by Super Admin'),
          p_supplier_id: null,
          p_unit_cost: null,
        });
        if (mvErr) throw new Error(mvErr.message);
      }
      if (requestId) {
        const { error: reqErr } = await sb
          .from('restock_requests')
          .update({ status: 'Restocked', response: 'Complied and restocked by Super Admin' })
          .eq('id', requestId);
        if (reqErr) throw new Error(reqErr.message);
      }
      return { ok: true };
    }
    default:
      throw new Error(`Unknown mutation op: ${op}`);
  }
}

async function resolveUserClient(clients: Clients, userId: string, orgSlug?: string): Promise<SupabaseClient> {
  if (orgSlug && DIVISIONS.includes(orgSlug as OrgSlug)) {
    return clients.divisions[orgSlug as OrgSlug];
  }
  const { data: saUser } = await clients.superAdmin.from('profiles').select('id').eq('id', userId).maybeSingle();
  if (saUser) return clients.superAdmin;
  for (const slug of DIVISIONS) {
    const { data } = await clients.divisions[slug].from('profiles').select('id').eq('id', userId).maybeSingle();
    if (data) return clients.divisions[slug];
  }
  return clients.superAdmin;
}

async function handleAdminUsers(clients: Clients, body: Row) {
  const action = String(body.action ?? '');
  const orgSlug = body.org_slug ? String(body.org_slug) : undefined;
  const role = String(body.role ?? '');

  if (action === 'create_user') {
    const target = role === 'super_admin' || !orgSlug ? clients.superAdmin : clients.divisions[orgSlug as OrgSlug];
    if (!target) throw new Error(`Invalid org_slug: ${orgSlug}`);
    const tempPassword = body.password ? String(body.password) : `${crypto.randomBytes(9).toString('base64url')}!1A`;
    const { data, error } = await target.auth.admin.createUser({
      email: String(body.email),
      password: tempPassword,
      email_confirm: true,
      user_metadata: { full_name: String(body.full_name ?? '') },
      app_metadata: {
        epne_role: role,
        epne_org_slug: orgSlug ?? null,
        epne_job_title: String(body.job_title ?? ''),
      },
    });
    if (error) throw new Error(error.message);
    await target
      .from('profiles')
      .update({
        must_change_password: true,
        ...(body.mobile ? { mobile: String(body.mobile) } : {}),
        ...(body.staff_code ? { staff_code: String(body.staff_code) } : {}),
        ...(body.username ? { username: String(body.username) } : {}),
      })
      .eq('id', data.user.id);
    return { ok: true, user_id: data.user.id, temporary_password: tempPassword };
  }

  if (action === 'update_user') {
    const userId = String(body.user_id);
    const target = await resolveUserClient(clients, userId, orgSlug);
    const updates: Row = {};
    if (body.full_name !== undefined) updates.full_name = body.full_name;
    if (body.mobile !== undefined) updates.mobile = body.mobile;
    if (body.job_title !== undefined) updates.job_title = body.job_title;
    if (body.is_active !== undefined) updates.is_active = body.is_active;
    if (body.staff_code !== undefined) updates.staff_code = body.staff_code;
    if (body.username !== undefined) updates.username = body.username;
    if (Object.keys(updates).length > 0) {
      const { error } = await target.from('profiles').update(updates).eq('id', userId);
      if (error) throw new Error(error.message);
    }
    if (body.is_active !== undefined) {
      await target.auth.admin.updateUserById(userId, { ban_duration: body.is_active ? 'none' : '876000h' });
    }
    return { ok: true, user_id: userId };
  }

  if (action === 'reset_password') {
    const userId = String(body.user_id);
    const target = await resolveUserClient(clients, userId, orgSlug);
    const tempPassword = `${crypto.randomBytes(9).toString('base64url')}!1A`;
    const { error } = await target.auth.admin.updateUserById(userId, { password: tempPassword });
    if (error) throw new Error(error.message);
    await target.from('profiles').update({ must_change_password: true }).eq('id', userId);
    return { ok: true, user_id: userId, temporary_password: tempPassword };
  }

  throw new Error(`Unknown admin-users action: ${action}`);
}

// ---------------------------------------------------------------------------
// Server-side Realtime broadcaster -> SSE clients
// ---------------------------------------------------------------------------
const sseClients = new Set<ServerResponse>();
const rtChannels: RealtimeChannel[] = [];
const rtStates: Record<OrgSlug, string> = { electrical: 'connecting', plumbing: 'connecting', steel: 'connecting' };

function broadcastSse(event: string, payload: unknown) {
  const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(frame);
    } catch {
      sseClients.delete(res);
    }
  }
}

function overallRtState(): 'connecting' | 'live' | 'offline' | 'error' {
  const vals = Object.values(rtStates);
  if (vals.every((v) => v === 'live')) return 'live';
  if (vals.some((v) => v === 'error')) return 'error';
  if (vals.some((v) => v === 'live' || v === 'connecting')) return 'connecting';
  return 'offline';
}

function ensureRealtimeBridge(clients: Clients) {
  if (rtChannels.length > 0) return;
  for (const slug of DIVISIONS) {
    const sb = clients.divisions[slug];
    let ch = sb.channel(`federation-${slug}-live`);
    for (const table of REALTIME_TABLES) {
      ch = ch.on('postgres_changes', { event: '*', schema: 'public', table }, (payload) => {
        broadcastSse('change', { org: slug, table, eventType: payload.eventType });
        if (table === 'restock_requests' && payload.eventType === 'INSERT' && payload.new) {
          const r = payload.new as Row;
          const items = Array.isArray(r.items) ? (r.items as Row[]) : [];
          const firstItemName = items[0] ? String(items[0].name ?? 'Product') : 'Product';
          const itemsLabel = items.length > 1 ? `${firstItemName} (+${items.length - 1} more)` : firstItemName;
          const itemsQty = items.reduce((s, it) => s + Number(it.qty ?? 0), 0);
          broadcastSse('restock', {
            id: String(r.id ?? ''),
            org: slug,
            product_id: String(r.product_id ?? (items[0]?.productId ?? '')),
            sku: String(r.sku ?? r.request_code ?? ''),
            product_name: String(r.product_name || itemsLabel),
            requested_qty: Number(r.requested_qty || r.qty || itemsQty),
            requested_by_name: String(r.requested_by_name ?? 'Staff'),
            priority: String(r.priority ?? 'Normal'),
            note: String(r.note ?? ''),
            created_at: String(r.created_at ?? new Date().toISOString()),
          });
        }
      });
    }
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') rtStates[slug] = 'live';
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') rtStates[slug] = 'error';
      else if (status === 'CLOSED') rtStates[slug] = 'offline';
      else rtStates[slug] = 'connecting';
      broadcastSse('status', { state: overallRtState(), divisions: rtStates });
    });
    rtChannels.push(ch);
  }
}

function readJsonBody(req: IncomingMessage): Promise<Row> {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 10_000_000) reject(new Error('Request body too large'));
    });
    req.on('end', () => {
      try {
        resolve(raw ? (JSON.parse(raw) as Row) : {});
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

export async function handleFederationRequest(
  req: IncomingMessage,
  res: ServerResponse,
  env: FederationEnv = process.env,
): Promise<boolean> {
  const rawUrl = req.url ?? '';
  if (!rawUrl.startsWith('/api/federation')) return false;

  const url = new URL(rawUrl, 'http://localhost');
  const pathname = url.pathname;

  try {
    const clients = getClients(env);
    const authHeader = req.headers.authorization;
    const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
    const queryToken = url.searchParams.get('token');
    await verifySuperAdmin(clients, bearer ?? queryToken);

    if (pathname === '/api/federation/events' && req.method === 'GET') {
      ensureRealtimeBridge(clients);
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });
      res.write(`event: status\ndata: ${JSON.stringify({ state: overallRtState(), divisions: rtStates })}\n\n`);
      sseClients.add(res);
      const ping = setInterval(() => {
        try {
          res.write(': ping\n\n');
        } catch {
          clearInterval(ping);
          sseClients.delete(res);
        }
      }, 25000);
      req.on('close', () => {
        clearInterval(ping);
        sseClients.delete(res);
      });
      return true;
    }

    if (pathname === '/api/federation/query' && req.method === 'GET') {
      const keysParam = url.searchParams.get('keys') ?? 'summaries';
      const keys = keysParam.split(',').map((k) => k.trim()).filter(Boolean);
      const entries = await Promise.all(keys.map(async (k) => [k, await fetchDataset(clients, k)] as const));
      sendJson(res, 200, { ok: true, data: Object.fromEntries(entries) });
      return true;
    }

    if (pathname === '/api/federation/mutate' && req.method === 'POST') {
      const body = (await readJsonBody(req)) as { orgSlug: OrgSlug; op: string; payload: Row };
      const result = await handleMutate(clients, body);
      sendJson(res, 200, result);
      return true;
    }

    if (pathname === '/api/federation/admin-users' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const result = await handleAdminUsers(clients, body);
      sendJson(res, 200, result);
      return true;
    }

    if (pathname === '/api/federation/upload' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const orgSlug = String(body.orgSlug ?? '') as OrgSlug;
      const sb = clients.divisions[orgSlug];
      if (!sb) throw new Error(`Invalid orgSlug: ${orgSlug}`);
      const fileName = String(body.fileName ?? 'image.png').replace(/[^a-zA-Z0-9._-]/g, '_');
      const contentType = String(body.contentType ?? 'image/png');
      const rawB64 = String(body.base64 ?? '').replace(/^data:[^;]+;base64,/, '');
      if (!rawB64) throw new Error('Missing image data');
      const buf = Buffer.from(rawB64, 'base64');
      const objectPath = `${orgSlug}/products/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${fileName}`;
      const { error } = await sb.storage.from('product-images').upload(objectPath, buf, { contentType, upsert: false });
      if (error) throw new Error(error.message);
      const publicUrl = sb.storage.from('product-images').getPublicUrl(objectPath).data.publicUrl;
      sendJson(res, 200, { ok: true, publicUrl });
      return true;
    }

    sendJson(res, 404, { ok: false, error: 'Not found' });
    return true;
  } catch (e) {
    const status = e instanceof AuthError ? e.status : 500;
    const message = e instanceof Error ? e.message : String(e);
    sendJson(res, status, { ok: false, error: message });
    return true;
  }
}
