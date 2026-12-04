import type { SupabaseClient } from '@supabase/supabase-js';

import type { VibeEvent } from '@/data/types';
import type { LatLng } from '../../geo';
import { toEvent, type EventRow } from './mappers';
import { rows } from './result';

export type ListArgs = { p_ids?: string[]; p_mine?: boolean; p_radius_km?: number };

/** Reading events through list_events() (distance, boost, host rating, ticket types, sold counts). */
export function createEventsApi(client: SupabaseClient) {
  const list = async (here: LatLng, args: ListArgs = {}): Promise<VibeEvent[]> =>
    rows<EventRow>(await client.rpc('list_events', { p_lat: here.latitude, p_lng: here.longitude, ...args })).map(toEvent);

  return {
    nearby: (here: LatLng, radiusKm: number) => list(here, { p_radius_km: radiusKm }),
    byIds: (here: LatLng, ids: string[]) => list(here, { p_ids: ids }),
    mine: (here: LatLng) => list(here, { p_mine: true }),
  };
}
