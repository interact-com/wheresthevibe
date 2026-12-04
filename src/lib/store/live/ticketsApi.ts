import type { SupabaseClient } from '@supabase/supabase-js';

import type { Rating, Ticket } from '@/data/types';
import type { ScanResult } from '../types';
import { TICKET_COLUMNS, toTicket, type TicketRow } from './mappers';
import { check, must, rows } from './result';

/** A guest's tickets, buying, rating, and the door's view of an event's tickets. */
export function createTicketsApi(client: SupabaseClient) {
  return {
    mine: async (userId: string): Promise<Ticket[]> =>
      rows<TicketRow>(
        await client.from('tickets').select(TICKET_COLUMNS).eq('holder_id', userId).order('purchased_at', { ascending: false }),
      ).map(toTicket),
    forEvent: async (eventId: string): Promise<Ticket[]> =>
      rows<TicketRow>(await client.from('tickets').select(TICKET_COLUMNS).eq('event_id', eventId).order('purchased_at')).map(toTicket),
    buy: async (tierId: string, quantity: number): Promise<Ticket[]> =>
      rows<TicketRow>(await client.rpc('buy_tickets', { p_tier_id: tierId, p_quantity: quantity })).map(toTicket),
    rate: async (rating: Omit<Rating, 'createdAt' | 'byMe'>) =>
      check(
        await client.rpc('rate_event', { p_event_id: rating.eventId, p_stars: rating.stars, p_tags: rating.tags, p_comment: rating.comment }),
      ),
    myRatingsCount: async (userId: string) =>
      (await client.from('ratings').select('event_id', { count: 'exact', head: true }).eq('user_id', userId)).count ?? 0,
    scan: async (eventId: string, code: string): Promise<ScanResult> => {
      const res = must<{ status: ScanResult['status']; ticket?: TicketRow }>(
        await client.rpc('check_in', { p_event_id: eventId, p_code: code }),
      );
      if ((res.status === 'valid' || res.status === 'used') && res.ticket) return { status: res.status, ticket: toTicket(res.ticket) };
      return { status: res.status === 'wrong-event' ? 'wrong-event' : 'invalid' };
    },
  };
}
