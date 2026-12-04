import type { TicketTier, VibeEvent } from '@/data/types';
import { ticketTiersProblem, type TierInput } from './domain';
import { dayKey, parseTime, shortDate } from './format';

// The event form's data, as plain functions: which days to offer, turning the chosen day and
// times into start and end, and ticket types as the host types them. No React here.

export type DayOption = { key: string; label: string; date: Date };

/** The next two weeks, plus the event's current day when editing something further out. */
export function dayOptions(current?: string, now = new Date()): DayOption[] {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    return d;
  });
  if (current) {
    const d = new Date(current);
    d.setHours(0, 0, 0, 0);
    if (!days.some((x) => dayKey(x) === dayKey(d))) days.unshift(d);
  }
  return days.map((d) => {
    const diff = Math.round((d.getTime() - today.getTime()) / 86400e3);
    return { key: dayKey(d), label: diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : shortDate(d), date: d };
  });
}

/** Start and end from a day and two "HH:MM" times. An end before the start runs past midnight. */
export function buildSchedule(day: Date, start: string, end: string, now = Date.now()): { startsAt: Date; endsAt: Date } | { error: string } {
  const s = parseTime(start);
  const e = parseTime(end);
  if (!s || !e) return { error: 'Use times like 18:00.' };
  const startsAt = new Date(day);
  startsAt.setHours(s.h, s.min, 0, 0);
  const endsAt = new Date(startsAt);
  endsAt.setHours(e.h, e.min, 0, 0);
  if (endsAt <= startsAt) endsAt.setDate(endsAt.getDate() + 1);
  if (endsAt.getTime() < now) return { error: 'That time has already passed. Pick a later time or another day.' };
  return { startsAt, endsAt };
}

/** A ticket type while the host is typing it: numbers are still text. */
export type TierDraft = { key: string; id: string; name: string; price: string; capacity: string; sold: number };

let nextKey = 0;
export const newTier = (name = 'General'): TierDraft => ({ key: `new-${nextKey++}`, id: '', name, price: '0', capacity: '100', sold: 0 });

export const tierDraftsFrom = (event?: VibeEvent): TierDraft[] =>
  event?.tiers.length
    ? event.tiers.map((t) => ({ key: t.id, id: t.id, name: t.name, price: String(t.price), capacity: String(t.capacity), sold: t.sold ?? 0 }))
    : [newTier()];

export const tierInputs = (drafts: TierDraft[]): TierInput[] =>
  drafts.map((t) => ({ id: t.id, name: t.name.trim(), price: Number(t.price || 0), capacity: Number(t.capacity || 0) }));

/** Why the ticket types can't be saved yet, or null. Same rules as the database. */
export const tiersProblem = (drafts: TierDraft[], saved: TicketTier[] = []) => ticketTiersProblem(tierInputs(drafts), saved);
