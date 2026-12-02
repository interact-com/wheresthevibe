import { useCallback, useMemo, useState, type ReactNode } from 'react';

import { ME, MY_HOST_ID, SAMPLE_EVENTS, SAMPLE_NOTIFICATIONS, SAMPLE_RATINGS } from '@/data/sample';
import type { DoorStaff, Rating, Ticket, VibeEvent } from '@/data/types';
import { distanceKm } from './geo';
import { StoreContext, type ScanResult, type Store } from './store';
import { useUserLocation } from './useLocation';

// Demo mode: everything in memory on sample data, reset on reload. Used when no
// Supabase keys are configured, so the public link keeps working as a demo.

function ticketCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (n: number) => Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `WTV-${pick(4)}-${pick(4)}`;
}

function doorCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

const isLive = (e: VibeEvent) => !!e.boostedUntil && new Date(e.boostedUntil).getTime() > Date.now();

export function DemoStoreProvider({ children }: { children: ReactNode }) {
  const [signedInState, setSignedIn] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [userName, setUserName] = useState(ME.name);
  const [interests, setInterests] = useState<string[]>([]);
  const { location, source, status: locationStatus, accuracyM: locationAccuracyM, retry: retryLocation } = useUserLocation();
  const [events, setEvents] = useState<VibeEvent[]>(() =>
    SAMPLE_EVENTS.map((e) =>
      // One boost already running so Discover shows the boosted look.
      e.id === 'rooftop-sundowner' ? { ...e, boostedUntil: new Date(Date.now() + 5.5 * 3600e3).toISOString() } : e,
    ),
  );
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

  const getEvent = useCallback((id: string) => shownEvents.find((e) => e.id === id), [shownEvents]);
  const distanceTo = useCallback((e: VibeEvent) => distanceKm(location, e), [location]);
  const nearbyEvents = useCallback(() => {
    const now = Date.now();
    return shownEvents
      .filter((e) => new Date(e.endsAt).getTime() > now && e.status !== 'cancelled')
      .sort((a, b) => Number(isLive(b)) - Number(isLive(a)) || distanceKm(location, a) - distanceKm(location, b));
  }, [shownEvents, location]);
  const myEvents = useMemo(
    () => shownEvents.filter((e) => e.hostId === MY_HOST_ID).sort((a, b) => b.startsAt.localeCompare(a.startsAt)),
    [shownEvents],
  );

  const value = useMemo<Store>(
    () => ({
      mode: 'demo',
      ready: true,
      signedIn: signedInState,
      needsProfile: hasSession && !signedInState,
      email,
      userId: signedInState ? MY_HOST_ID : null,
      userName,
      interests,
      sendCode: async (address) => {
        setEmail(address.trim());
      },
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
      location,
      locationSource: source,
      locationStatus,
      locationAccuracyM,
      retryLocation,
      events: shownEvents,
      nearbyEvents,
      myEvents,
      staffEvents: [],
      isMyEvent: (e) => e.hostId === MY_HOST_ID,
      getEvent,
      loadEvents: async () => {},
      refresh: async () => {},
      loading: false,
      distanceTo,
      isBoosted: isLive,
      tickets,
      myRatingsCount: ratings.filter((r) => r.byMe).length,
      notifications: SAMPLE_NOTIFICATIONS,

      buyTickets: async (eventId, tierId, quantity) => {
        const event = events.find((e) => e.id === eventId);
        const tier = event?.tiers.find((t) => t.id === tierId);
        if (!event || !tier) throw new Error('Ticket type not found');
        if (event.status === 'cancelled') throw new Error('This event was cancelled');
        const left = tier.capacity - (soldByTier.get(`${eventId}/${tierId}`) ?? 0);
        if (quantity > left) throw new Error(left <= 0 ? 'Sold out' : `Only ${left} left`);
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
      boostEvent: async (eventId, option) => {
        const until = new Date(Date.now() + option.hours * 3600e3).toISOString();
        setEvents((all) => all.map((e) => (e.id === eventId ? { ...e, boostedUntil: until } : e)));
      },
      rateEvent: async (rating) => {
        setRatings((r) => [
          { ...rating, createdAt: new Date().toISOString(), byMe: true },
          ...r.filter((x) => !(x.byMe && x.eventId === rating.eventId)),
        ]);
      },
      createEvent: async (event) => {
        const created: VibeEvent = {
          ...event,
          id: `event-${Date.now()}`,
          hostId: MY_HOST_ID,
          hostName: userName,
          status: 'published',
          tiers: event.tiers.map((t, i) => ({ ...t, id: t.id || `tier-${Date.now()}-${i}` })),
        };
        setEvents((e) => [created, ...e]);
        return withSold(created);
      },
      updateEvent: async (id, event) => {
        const before = events.find((e) => e.id === id);
        if (!before) throw new Error('Event not found');
        if (before.status === 'cancelled') throw new Error('This event is cancelled and can no longer be edited');
        for (const t of before.tiers) {
          const sold = soldByTier.get(`${id}/${t.id}`) ?? 0;
          const next = event.tiers.find((x) => x.id === t.id);
          if (sold && !next) throw new Error(`People already hold "${t.name}" tickets, so it can’t be removed`);
          if (sold && next && next.price !== t.price) throw new Error(`People already bought "${t.name}" tickets, so its price can’t change`);
          if (sold && next && next.capacity < sold) throw new Error(`${sold} "${t.name}" tickets are already taken, so capacity can’t be lower than that`);
        }
        const updated: VibeEvent = {
          ...before,
          ...event,
          tiers: event.tiers.map((t, i) => ({ ...t, id: t.id || `tier-${Date.now()}-${i}` })),
        };
        setEvents((all) => all.map((e) => (e.id === id ? updated : e)));
        return withSold(updated);
      },
      cancelEvent: async (id) => {
        setEvents((all) => all.map((e) => (e.id === id ? { ...e, status: 'cancelled', boostedUntil: undefined } : e)));
      },
      // Demo: the photo stays in memory (as a data link) until the page reloads.
      uploadCover: async (photo) => `data:image/jpeg;base64,${photo.base64}`,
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
      removeDoorStaff: async (eventId, staffId) => {
        setTeams((t) => ({ ...t, [eventId]: (t[eventId] ?? []).filter((s) => s.userId !== staffId) }));
      },
      // In the demo you host every event you manage, so joining always works.
      joinDoorTeam: async () => {},
      scanTicket: async (eventId, code): Promise<ScanResult> => {
        if (events.find((e) => e.id === eventId)?.status === 'cancelled') throw new Error('This event is cancelled');
        const ticket = tickets.find((t) => t.code === code.trim().toUpperCase());
        if (!ticket) return { status: 'invalid' };
        if (ticket.eventId !== eventId) return { status: 'wrong-event' };
        if (ticket.scannedAt) return { status: 'used', ticket };
        const scanned = { ...ticket, scannedAt: new Date().toISOString() };
        setTickets((all) => all.map((t) => (t.id === ticket.id ? scanned : t)));
        return { status: 'valid', ticket: scanned };
      },
      ticketsFor: async (eventId) => tickets.filter((t) => t.eventId === eventId),
      ratingsFor: async (eventId) => ratings.filter((r) => r.eventId === eventId),
    }),
    [signedInState, hasSession, email, userName, interests, location, source, locationStatus, locationAccuracyM, retryLocation, events, shownEvents, withSold, soldByTier, doorCodes, teams, nearbyEvents, myEvents, getEvent, distanceTo, tickets, ratings],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
