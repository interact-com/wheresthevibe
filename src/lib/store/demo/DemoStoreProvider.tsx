import { useCallback, useMemo, useState, type ReactNode } from 'react';

import { BOOST_OPTIONS } from '@/config';
import { ME, MY_HOST_ID, SAMPLE_EVENTS, SAMPLE_NOTIFICATIONS, SAMPLE_RATINGS } from '@/data/sample';
import type { DoorStaff, Rating, Ticket, VibeEvent } from '@/data/types';
import { doorCode, ticketCode } from '../../codes';
import { byBoostThenDistance, isCancelled, isUpcoming, purchaseProblem, ticketTiersProblem } from '../../domain';
import { distanceKm } from '../../geo';
import { useUserLocation } from '../../useLocation';
import { StoreContext } from '../index';
import type { NewEvent, ScanResult, Store } from '../types';

// Demo mode: everything in memory on sample data, reset on reload. Used when no Supabase
// keys are configured, so the public link keeps working as a demo. It applies the same
// rules as the database (via lib/domain), so it can stand in for live mode anywhere.

const STARTING_EVENTS = (): VibeEvent[] =>
  SAMPLE_EVENTS.map((e) =>
    // One boost already running so Discover shows the boosted look.
    e.id === 'rooftop-sundowner' ? { ...e, boostedUntil: new Date(Date.now() + 5.5 * 3600e3).toISOString() } : e,
  );

const withTierIds = (event: NewEvent) => event.tiers.map((t, i) => ({ ...t, id: t.id || `tier-${Date.now()}-${i}` }));

export function DemoStoreProvider({ children }: { children: ReactNode }) {
  const [signedInState, setSignedIn] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [userName, setUserName] = useState(ME.name);
  const [interests, setInterests] = useState<string[]>([]);
  const { location, source, status: locationStatus, accuracyM: locationAccuracyM, retry: retryLocation } = useUserLocation();
  const [events, setEvents] = useState<VibeEvent[]>(STARTING_EVENTS);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [ratings, setRatings] = useState<Rating[]>(SAMPLE_RATINGS);
  const [doorCodes, setDoorCodes] = useState<Record<string, string>>({});
  const [teams, setTeams] = useState<Record<string, DoorStaff[]>>({
    // Someone already helping at the door, so the team list has something in it.
    'rooftop-sundowner': [{ userId: 'staff-1', name: '[Door staff name]', joinedAt: new Date(Date.now() - 3600e3).toISOString() }],
  });

  // Tickets taken per tier, so the demo shows sold-out tiers and locked prices like the real thing.
  const soldByTier = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of tickets) counts.set(`${t.eventId}/${t.tierId}`, (counts.get(`${t.eventId}/${t.tierId}`) ?? 0) + 1);
    return counts;
  }, [tickets]);
  const withSold = useCallback(
    (e: VibeEvent): VibeEvent => ({ ...e, tiers: e.tiers.map((t) => ({ ...t, sold: soldByTier.get(`${e.id}/${t.id}`) ?? 0 })) }),
    [soldByTier],
  );
  const shownEvents = useMemo(() => events.map(withSold), [events, withSold]);
  const find = useCallback((id: string) => shownEvents.find((e) => e.id === id), [shownEvents]);
  const setEvent = (id: string, change: (e: VibeEvent) => VibeEvent) => setEvents((all) => all.map((e) => (e.id === id ? change(e) : e)));

  const value = useMemo<Store>(() => {
    const distanceTo = (e: VibeEvent) => distanceKm(location, e);
    return {
      // Auth
      mode: 'demo',
      ready: true,
      signedIn: signedInState,
      needsProfile: hasSession && !signedInState,
      email,
      userId: signedInState ? MY_HOST_ID : null,
      userName,
      interests,
      sendCode: async (address) => setEmail(address.trim()),
      verifyCode: async (_address, code) => {
        if (!/^\d{6,8}$/.test(code)) throw new Error('Enter the code from the email.');
        setHasSession(true);
      },
      saveProfile: async (name, picked) => {
        setUserName(name.trim() || ME.name);
        setInterests(picked);
        setSignedIn(true);
      },
      signOut: async () => {
        setSignedIn(false);
        setHasSession(false);
      },

      // Location
      location,
      locationSource: source,
      locationStatus,
      locationAccuracyM,
      retryLocation,
      distanceTo,

      // Events
      nearbyEvents: () => shownEvents.filter((e) => isUpcoming(e)).sort(byBoostThenDistance(distanceTo)),
      getEvent: find,
      loadEvents: async () => {},
      refresh: async () => {},
      loading: false,

      // Tickets
      tickets,
      myRatingsCount: ratings.filter((r) => r.byMe).length,
      notifications: SAMPLE_NOTIFICATIONS,
      buyTickets: async (eventId, tierId, quantity) => {
        const event = find(eventId);
        const tier = event?.tiers.find((t) => t.id === tierId);
        if (!event || !tier) throw new Error('Ticket type not found');
        const problem = purchaseProblem(event, tier, quantity);
        if (problem) throw new Error(problem);
        const now = new Date().toISOString();
        const bought = Array.from({ length: quantity }, (_, i) => ({
          id: `${eventId}-${Date.now()}-${i}`,
          eventId,
          tierId,
          code: ticketCode(),
          holderName: userName,
          purchasedAt: now,
        }));
        setTickets((t) => [...bought, ...t]);
        return bought;
      },
      rateEvent: async (rating) => {
        setRatings((r) => [{ ...rating, createdAt: new Date().toISOString(), byMe: true }, ...r.filter((x) => !(x.byMe && x.eventId === rating.eventId))]);
      },

      // Hosting
      myEvents: shownEvents.filter((e) => e.hostId === MY_HOST_ID).sort((a, b) => b.startsAt.localeCompare(a.startsAt)),
      isMyEvent: (e) => e.hostId === MY_HOST_ID,
      createEvent: async (event) => {
        const created: VibeEvent = { ...event, id: `event-${Date.now()}`, hostId: MY_HOST_ID, hostName: userName, status: 'published', tiers: withTierIds(event) };
        setEvents((e) => [created, ...e]);
        return withSold(created);
      },
      updateEvent: async (id, event) => {
        const before = find(id);
        if (!before) throw new Error('Event not found');
        if (isCancelled(before)) throw new Error('This event is cancelled and can no longer be edited');
        const problem = ticketTiersProblem(event.tiers, before.tiers);
        if (problem) throw new Error(problem);
        const updated: VibeEvent = { ...before, ...event, tiers: withTierIds(event) };
        setEvent(id, () => updated);
        return withSold(updated);
      },
      cancelEvent: async (id) => setEvent(id, (e) => ({ ...e, status: 'cancelled', boostedUntil: undefined })),
      // Demo: the photo stays in memory (as a data link) until the page reloads.
      uploadCover: async (photo) => `data:image/jpeg;base64,${photo.base64}`,
      boostOptions: BOOST_OPTIONS,
      boostEvent: async (eventId, option) => {
        const until = new Date(Date.now() + option.hours * 3600e3).toISOString();
        setEvent(eventId, (e) => ({ ...e, boostedUntil: until }));
      },
      ratingsFor: async (eventId) => ratings.filter((r) => r.eventId === eventId),

      // Door
      staffEvents: [],
      ticketsFor: async (eventId) => tickets.filter((t) => t.eventId === eventId),
      scanTicket: async (eventId, code): Promise<ScanResult> => {
        const event = find(eventId);
        if (event && isCancelled(event)) throw new Error('This event is cancelled');
        const ticket = tickets.find((t) => t.code === code.trim().toUpperCase());
        if (!ticket) return { status: 'invalid' };
        if (ticket.eventId !== eventId) return { status: 'wrong-event' };
        if (ticket.scannedAt) return { status: 'used', ticket };
        const scanned = { ...ticket, scannedAt: new Date().toISOString() };
        setTickets((all) => all.map((t) => (t.id === ticket.id ? scanned : t)));
        return { status: 'valid', ticket: scanned };
      },
      getDoorCode: async (eventId) => {
        const existing = doorCodes[eventId];
        if (existing) return existing;
        const code = doorCode();
        setDoorCodes((c) => ({ ...c, [eventId]: c[eventId] ?? code }));
        return code;
      },
      resetDoorCode: async (eventId) => {
        const code = doorCode();
        setDoorCodes((c) => ({ ...c, [eventId]: code }));
        return code;
      },
      doorTeam: async (eventId) => teams[eventId] ?? [],
      removeDoorStaff: async (eventId, staffId) => setTeams((t) => ({ ...t, [eventId]: (t[eventId] ?? []).filter((s) => s.userId !== staffId) })),
      // In the demo you host every event you manage, so joining always works.
      joinDoorTeam: async () => {},
    };
  }, [signedInState, hasSession, email, userName, interests, location, source, locationStatus, locationAccuracyM, retryLocation, shownEvents, find, withSold, tickets, ratings, doorCodes, teams]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
