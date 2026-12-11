import type { AdminUsersRequest } from '@epne/shared';
import { supabase } from './supabase';
import type { OrgSlug } from './types';

async function accessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Not signed in');
  return token;
}

export async function fetchFederatedDatasets(keys: string[]): Promise<Record<string, unknown[]>> {
  const token = await accessToken();
  const res = await fetch(`/api/federation/query?keys=${encodeURIComponent(keys.join(','))}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const json = (await res.json()) as { ok: boolean; data?: Record<string, unknown[]>; error?: string };
  if (!res.ok || !json.ok || !json.data) {
    throw new Error(json.error ?? `Federation query failed (${res.status})`);
  }
  return json.data;
}

export async function mutateDivision<T extends Record<string, unknown> = Record<string, unknown>>(
  orgSlug: OrgSlug,
  op: string,
  payload: Record<string, unknown>,
): Promise<T & { ok: boolean }> {
  const token = await accessToken();
  const res = await fetch('/api/federation/mutate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ orgSlug, op, payload }),
  });
  const json = (await res.json()) as T & { ok: boolean; error?: string };
  if (!res.ok || !json.ok) {
    throw new Error(json.error ?? `Federation mutation failed (${res.status})`);
  }
  return json;
}

export async function fedExec(
  orgSlug: OrgSlug,
  op: string,
  payload: Record<string, unknown>,
): Promise<{ error: { message: string } | null }> {
  await mutateDivision(orgSlug, op, payload);
  return { error: null };
}

export async function uploadProductImage(orgSlug: OrgSlug, file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
    throw new Error('Please choose a JPG, PNG, or WEBP image.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be 5MB or smaller.');
  }
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
  const token = await accessToken();
  const res = await fetch('/api/federation/upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      orgSlug,
      fileName: file.name,
      contentType: file.type,
      base64,
    }),
  });
  const json = (await res.json()) as { ok: boolean; publicUrl?: string; error?: string };
  if (!res.ok || !json.ok || !json.publicUrl) {
    throw new Error(json.error ?? `Upload failed (${res.status})`);
  }
  return json.publicUrl;
}

export async function callFederatedAdminUsers(
  body: AdminUsersRequest,
): Promise<{ user_id: string; temporary_password?: string }> {
  const token = await accessToken();
  const res = await fetch('/api/federation/admin-users', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { ok: boolean; user_id?: string; temporary_password?: string; error?: string };
  if (!res.ok || !json.ok || !json.user_id) {
    throw new Error(json.error ?? `User management failed (${res.status})`);
  }
  return { user_id: json.user_id, temporary_password: json.temporary_password };
}

export type RestockAlert = {
  id: string
  org: OrgSlug
  product_id: string
  sku: string
  product_name: string
  requested_qty: number
  requested_by_name: string
  priority: string
  note: string
  created_at: string
}

export function subscribeFederationEvents(
  onChange: (ev: { org: OrgSlug; table: string }) => void,
  onState: (state: 'connecting' | 'live' | 'offline' | 'error') => void,
  onRestock?: (alert: RestockAlert) => void,
): () => void {
  let es: EventSource | null = null;
  let closed = false;

  onState('connecting');
  void accessToken()
    .then((token) => {
      if (closed) return;
      es = new EventSource(`/api/federation/events?token=${encodeURIComponent(token)}`);
      es.addEventListener('status', (e) => {
        try {
          const parsed = JSON.parse((e as MessageEvent).data) as { state: 'connecting' | 'live' | 'offline' | 'error' };
          onState(parsed.state);
        } catch {
          /* ignore */
        }
      });
      es.addEventListener('change', (e) => {
        try {
          const parsed = JSON.parse((e as MessageEvent).data) as { org: OrgSlug; table: string };
          onChange(parsed);
        } catch {
          /* ignore */
        }
      });
      es.addEventListener('restock', (e) => {
        try {
          const parsed = JSON.parse((e as MessageEvent).data) as RestockAlert;
          onRestock?.(parsed);
        } catch {
          /* ignore */
        }
      });
      es.onerror = () => {
        if (!closed) onState('error');
      };
    })
    .catch(() => {
      if (!closed) onState('error');
    });

  return () => {
    closed = true;
    es?.close();
  };
}
