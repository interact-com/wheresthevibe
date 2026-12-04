import { TICKET_COMMISSION } from '@/config';
import type { Ticket, TicketTier, VibeEvent } from '@/data/types';
import { rand } from './format';

// Business rules about events and tickets that the whole app shares. Pure functions:
// no React, no Supabase, so screens, stores and tests all use the same answers.

export const isBoosted = (e: Pick<VibeEvent, 'boostedUntil'>, now = Date.now()) =>
  !!e.boostedUntil && Date.parse(e.boostedUntil) > now;

export const isCancelled = (e: Pick<VibeEvent, 'status'>) => e.status === 'cancelled';

export const hasEnded = (e: Pick<VibeEvent, 'endsAt'>, now = Date.now()) => Date.parse(e.endsAt) < now;

/** Shown on Discover: published and not over yet. */
export const isUpcoming = (e: VibeEvent, now = Date.now()) => !isCancelled(e) && !hasEnded(e, now);

/** Tickets still available, or null when the sold count isn't known. */
export const ticketsLeft = (t: TicketTier) => (t.sold == null ? null : Math.max(0, t.capacity - t.sold));

export const isSoldOut = (t: TicketTier) => ticketsLeft(t) === 0;

/** Sold tickets lock a ticket type's price and stop it being removed. */
export const isTierLocked = (t: TicketTier) => (t.sold ?? 0) > 0;

export const totalCapacity = (e: VibeEvent) => e.tiers.reduce((n, t) => n + t.capacity, 0);

/** "Free" or "from R80". */
export function fromPrice(e: VibeEvent) {
  const min = Math.min(...e.tiers.map((t) => t.price));
  return min === 0 ? 'Free' : `from ${rand(min)}`;
}

/** Discover order: boosted first, then nearest. */
export const byBoostThenDistance = (distance: (e: VibeEvent) => number, now = Date.now()) => (a: VibeEvent, b: VibeEvent) =>
  Number(isBoosted(b, now)) - Number(isBoosted(a, now)) || distance(a) - distance(b);

/** A ticket type as the host edits it (no sold count; `id` empty when new). */
export type TierInput = { id: string; name: string; price: number; capacity: number };

/**
 * Why these ticket types can't be saved, or null if they can. The same rules the database
 * enforces (0002's ticket_tiers guard), checked early so the form can say so before saving.
 * `before` = the saved types with their sold counts.
 */
export function ticketTiersProblem(next: TierInput[], before: TicketTier[] = []): string | null {
  if (next.length === 0) return 'Add at least one ticket type.';
  for (const t of next) {
    if (!t.name.trim()) return 'Give every ticket type a name.';
    if (t.capacity < 1) return `“${t.name}” needs at least 1 ticket.`;
  }
  for (const old of before) {
    const sold = old.sold ?? 0;
    if (!sold) continue;
    const now = next.find((t) => t.id === old.id);
    if (!now) return `People already hold “${old.name}” tickets, so it can’t be removed.`;
    if (now.price !== old.price) return `People already bought “${old.name}” tickets, so its price can’t change.`;
    if (now.capacity < sold) return `${sold} “${old.name}” tickets are already taken, so there can’t be fewer than that.`;
  }
  return null;
}

/** buy_tickets() allows 1 to this many per order. */
export const MAX_TICKETS_PER_ORDER = 6;

/** Why `quantity` tickets of this type can't be had, or null. Mirrors buy_tickets(). */
export function purchaseProblem(e: VibeEvent, t: TicketTier, quantity: number): string | null {
  if (isCancelled(e)) return 'This event was cancelled';
  if (hasEnded(e)) return 'This event has ended';
  if (quantity < 1 || quantity > MAX_TICKETS_PER_ORDER) return `You can get 1 to ${MAX_TICKETS_PER_ORDER} tickets at a time`;
  const left = ticketsLeft(t);
  if (left != null && quantity > left) return left === 0 ? 'Sold out' : `Only ${left} left`;
  return null;
}

/** Short label on a boosted map pin: "Rooftop Amapiano · R80". */
export const mapPinLabel = (e: VibeEvent) => `${e.title.split(' ').slice(0, 2).join(' ')} · ${fromPrice(e).replace('from ', '')}`;

/** What an event has sold so far, and what the host gets after our commission. */
export function salesSummary(e: VibeEvent, sold: Ticket[]) {
  const priceOf = (t: Ticket) => e.tiers.find((x) => x.id === t.tierId)?.price ?? 0;
  const gross = sold.reduce((sum, t) => sum + priceOf(t), 0);
  return {
    sold: sold.length,
    checkedIn: sold.filter((t) => t.scannedAt).length,
    capacity: totalCapacity(e),
    gross,
    payout: gross * (1 - TICKET_COMMISSION),
  };
}
