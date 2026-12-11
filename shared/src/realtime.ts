import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js'

export type RealtimeState = 'connecting' | 'live' | 'offline' | 'error'

/**
 * Subscribes to INSERT/UPDATE/DELETE on the given tables.
 * Org apps pass their orgId so the channel is filtered to their own rows
 * (RLS still blocks other orgs' rows even without the filter).
 */
export function subscribeToTables(
  client: SupabaseClient,
  channelName: string,
  tables: string[],
  orgId: string | null,
  onChange: (table: string) => void,
  onState?: (state: RealtimeState) => void,
): () => void {
  onState?.('connecting')
  let channel: RealtimeChannel = client.channel(channelName)
  for (const table of tables) {
    const filter = orgId ? (table === 'organizations' ? `id=eq.${orgId}` : `org_id=eq.${orgId}`) : undefined
    channel = channel.on('postgres_changes', { event: '*', schema: 'public', table, ...(filter ? { filter } : {}) }, () =>
      onChange(table),
    )
  }
  channel.subscribe((status) => {
    if (status === 'SUBSCRIBED') onState?.('live')
    else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') onState?.('error')
    else if (status === 'CLOSED') onState?.('offline')
  })
  return () => {
    void client.removeChannel(channel)
  }
}
