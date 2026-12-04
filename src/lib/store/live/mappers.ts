import type { Category, DoorStaff, Rating, RatingTag, Ticket, VibeEvent } from '@/data/types';
import type { NewEvent } from '../types';

// Database rows <-> app types. The only place that knows column names.

export type EventRow = {
  id: string;
  host_id: string | null;
  host_name: string;
  title: string;
  category: string;
  tags: string[];
  starts_at: string;
  ends_at: string;
  venue_name: string;
  area: string;
  latitude: number;
  longitude: number;
  description: string;
  cover_color: string;
  cover_url?: string | null;
  status: 'published' | 'cancelled';
  boosted_until: string | null;
  host_rating: number | string | null;
  tiers: { id: string; name: string; price: number | string; capacity: number; sold?: number }[];
};

export type TicketRow = {
  id: string;
  event_id: string;
  tier_id: string;
  holder_id?: string;
  holder_name: string;
  code: string;
  purchased_at: string;
  scanned_at: string | null;
};

export type RatingRow = { event_id: string; user_id: string; stars: number; tags: string[]; comment: string; created_at: string };

export type DoorStaffRow = { user_id: string; display_name: string; joined_at: string };

export const TICKET_COLUMNS = 'id, event_id, tier_id, holder_id, holder_name, code, purchased_at, scanned_at';
export const RATING_COLUMNS = 'event_id, user_id, stars, tags, comment, created_at';

export function toEvent(r: EventRow): VibeEvent {
  return {
    id: r.id,
    title: r.title,
    hostName: r.host_name,
    hostId: r.host_id ?? 'demo',
    category: r.category as Category,
    tags: r.tags ?? [],
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    venueName: r.venue_name,
    area: r.area,
    latitude: r.latitude,
    longitude: r.longitude,
    description: r.description,
    tiers: (r.tiers ?? []).map((t) => ({ id: t.id, name: t.name, price: Number(t.price), capacity: t.capacity, sold: t.sold })),
    coverColor: r.cover_color,
    coverUrl: r.cover_url ?? undefined,
    hostRating: r.host_rating == null ? undefined : Number(r.host_rating),
    boostedUntil: r.boosted_until ?? undefined,
    status: r.status,
  };
}

export function toTicket(r: TicketRow): Ticket {
  return {
    id: r.id,
    eventId: r.event_id,
    tierId: r.tier_id,
    code: r.code,
    holderName: r.holder_name,
    purchasedAt: r.purchased_at,
    scannedAt: r.scanned_at ?? undefined,
  };
}

export const toRating = (r: RatingRow, me: string | null): Rating => ({
  eventId: r.event_id,
  stars: r.stars,
  tags: r.tags as RatingTag[],
  comment: r.comment,
  createdAt: r.created_at,
  byMe: r.user_id === me,
});

export const toDoorStaff = (r: DoorStaffRow): DoorStaff => ({ userId: r.user_id, name: r.display_name, joinedAt: r.joined_at });

/** Columns the host edits, shared by create and update. */
export function eventColumns(event: NewEvent) {
  return {
    title: event.title,
    category: event.category,
    tags: event.tags,
    starts_at: event.startsAt,
    ends_at: event.endsAt,
    venue_name: event.venueName,
    area: event.area,
    latitude: event.latitude,
    longitude: event.longitude,
    description: event.description,
    cover_color: event.coverColor,
    cover_url: event.coverUrl ?? null,
  };
}

export const tierColumns = (t: NewEvent['tiers'][number], sort: number) => ({ name: t.name, price: t.price, capacity: t.capacity, sort });
