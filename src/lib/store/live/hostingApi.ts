import type { SupabaseClient } from '@supabase/supabase-js';

import type { BoostOption, Rating, VibeEvent } from '@/data/types';
import type { NewEvent } from '../types';
import { eventColumns, RATING_COLUMNS, tierColumns, toRating, type RatingRow } from './mappers';
import { check, must, rows } from './result';

/** Writing events and their ticket types, boosts, and the host's view of ratings. */
export function createHostingApi(client: SupabaseClient) {
  return {
    /** Creates the event and its ticket types; returns the new event's id. Undoes the event if the tiers fail. */
    create: async (hostName: string, event: NewEvent): Promise<string> => {
      const { id } = must<{ id: string }>(
        await client.from('events').insert({ host_name: hostName, ...eventColumns(event) }).select('id').single(),
      );
      const tierRes = await client.from('ticket_tiers').insert(event.tiers.map((t, i) => ({ event_id: id, ...tierColumns(t, i) })));
      if (tierRes.error) {
        await client.from('events').delete().eq('id', id);
        check(tierRes);
      }
      return id;
    },
    /** Saves the event and syncs its ticket types: removed ones deleted, known ones updated, new ones added. */
    update: async (before: VibeEvent | undefined, id: string, event: NewEvent) => {
      check(await client.from('events').update(eventColumns(event)).eq('id', id));
      const keep = new Set(event.tiers.map((t) => t.id).filter(Boolean));
      for (const t of before?.tiers ?? []) {
        if (!keep.has(t.id)) check(await client.from('ticket_tiers').delete().eq('id', t.id));
      }
      const existing = new Set((before?.tiers ?? []).map((t) => t.id));
      for (const [i, t] of event.tiers.entries()) {
        check(
          t.id && existing.has(t.id)
            ? await client.from('ticket_tiers').update(tierColumns(t, i)).eq('id', t.id)
            : await client.from('ticket_tiers').insert({ ...tierColumns(t, i), event_id: id }),
        );
      }
    },
    cancel: async (id: string) => check(await client.from('events').update({ status: 'cancelled' }).eq('id', id)),
    boost: async (eventId: string, hours: number) => check(await client.rpc('boost_event', { p_event_id: eventId, p_hours: hours })),
    /** Lengths and prices from the database (0003). Null if that table isn't there yet. */
    boostOptions: async (): Promise<BoostOption[] | null> => {
      const { data, error } = await client.from('boost_options').select('hours, price').order('hours');
      if (error || !data?.length) return null;
      return (data as { hours: number; price: number | string }[]).map((r) => ({ hours: r.hours as BoostOption['hours'], price: Number(r.price) }));
    },
    ratingsFor: async (eventId: string, me: string | null): Promise<Rating[]> =>
      rows<RatingRow>(await client.from('ratings').select(RATING_COLUMNS).eq('event_id', eventId).order('created_at', { ascending: false })).map(
        (r) => toRating(r, me),
      ),
  };
}
