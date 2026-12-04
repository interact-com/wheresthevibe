import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { BOOST_OPTIONS, NEARBY_RADIUS_KM } from '@/config';
import type { BoostOption, Ticket, VibeEvent } from '@/data/types';
import { isUpcoming } from '../../domain';
import { distanceKm } from '../../geo';
import { useUserLocation } from '../../useLocation';
import { StoreContext } from '../index';
import type { Store } from '../types';
import { createLiveApi } from './api';
import type { Profile } from './authApi';

// Live mode: holds what the screens show and calls the Supabase APIs in ./api.
// Rules (capacity, who may scan or rate…) are enforced by the database, not here.

export function LiveStoreProvider({ client, children }: { client: SupabaseClient; children: ReactNode }) {
  const api = useMemo(() => createLiveApi(client), [client]);
  const { location, source, status: locationStatus, accuracyM: locationAccuracyM, retry: retryLocation } = useUserLocation();

  const [session, setSession] = useState<Session | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);

  const [eventsById, setEventsById] = useState<Record<string, VibeEvent>>({});
  const [nearbyIds, setNearbyIds] = useState<string[]>([]);
  const [myEventIds, setMyEventIds] = useState<string[]>([]);
  const [staffEventIds, setStaffEventIds] = useState<string[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [myRatingsCount, setMyRatingsCount] = useState(0);
  const [boostOptions, setBoostOptions] = useState<BoostOption[]>(BOOST_OPTIONS);
  const [loading, setLoading] = useState(false);

  const userId = session?.user.id ?? null;
  const here = useRef(location);
  here.current = location;

  // ---- Sign-in and profile ----------------------------------------------
  useEffect(() => {
    api.auth.currentSession().then((s) => {
      setSession(s);
      setSessionChecked(true);
    });
    return api.auth.onSessionChange(setSession);
  }, [api]);

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      setProfileLoaded(true);
      return;
    }
    setProfileLoaded(false);
    api.auth.loadProfile(userId).then((p) => {
      setProfile(p);
      setProfileLoaded(true);
    });
  }, [api, userId]);

  // Prices come from the database; the built-in ones stand in until then (or before 0003 runs).
  useEffect(() => {
    api.hosting.boostOptions().then((opts) => opts && setBoostOptions(opts));
  }, [api]);

  // ---- Events cache -------------------------------------------------------
  /** Keeps every event we've loaded, so any screen can show it by id. */
  const remember = useCallback((list: VibeEvent[]) => {
    if (!list.length) return list;
    setEventsById((prev) => {
      const next = { ...prev };
      for (const e of list) next[e.id] = e;
      return next;
    });
    return list;
  }, []);

  const fetchByIds = useCallback(async (ids: string[]) => remember(await api.events.byIds(here.current, ids)), [api, remember]);

  const loadNearby = useCallback(async () => {
    const list = remember(await api.events.nearby(here.current, NEARBY_RADIUS_KM));
    setNearbyIds(list.map((e) => e.id));
  }, [api, remember]);

  const loadMine = useCallback(async () => {
    if (!userId) {
      setTickets([]);
      setMyEventIds([]);
      setStaffEventIds([]);
      setMyRatingsCount(0);
      return;
    }
    const [mine, hosted, ratings, staffIds] = await Promise.all([
      api.tickets.mine(userId),
      api.events.mine(here.current),
      api.tickets.myRatingsCount(userId),
      api.door.myStaffEventIds(userId),
    ]);
    remember(hosted);
    setTickets(mine);
    setMyEventIds(hosted.map((e) => e.id));
    setMyRatingsCount(ratings);
    setStaffEventIds(staffIds);
    const otherIds = [...new Set([...mine.map((t) => t.eventId), ...staffIds])];
    if (otherIds.length) await fetchByIds(otherIds);
  }, [api, userId, remember, fetchByIds]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([loadNearby(), loadMine()]);
    } finally {
      setLoading(false);
    }
  }, [loadNearby, loadMine]);

  // Reload when the location settles or someone signs in or out.
  useEffect(() => {
    refresh().catch(() => {});
  }, [refresh, location.latitude, location.longitude]);

  /** After a change to one event: reload it, and Discover in the background. */
  const reloadEvent = useCallback(
    async (id: string) => {
      const [event] = await fetchByIds([id]);
      loadNearby().catch(() => {});
      return event!;
    },
    [fetchByIds, loadNearby],
  );

  // ---- What the screens see ---------------------------------------------
  const byIds = useCallback((ids: string[]) => ids.map((id) => eventsById[id]).filter((e): e is VibeEvent => !!e), [eventsById]);
  const myEvents = useMemo(() => byIds(myEventIds), [byIds, myEventIds]);
  const staffEvents = useMemo(
    () => byIds(staffEventIds).filter((e) => e.hostId !== userId).sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    [byIds, staffEventIds, userId],
  );

  const needsProfile = !!session && profileLoaded && (!profile || !profile.display_name || profile.interests.length === 0);
  const signedIn = !!session && profileLoaded && !needsProfile;

  const value = useMemo<Store>(() => {
  const requireUser = () => {
    if (!userId) throw new Error('Please sign in first');
    return userId;
  };
  return {
    // Auth
    mode: 'live',
    ready: sessionChecked && (!session || profileLoaded),
    signedIn,
    needsProfile,
    email: session?.user.email ?? null,
    userId,
    userName: profile?.display_name || session?.user.email?.split('@')[0] || '',
    interests: profile?.interests ?? [],
    sendCode: api.auth.sendCode,
    verifyCode: api.auth.verifyCode,
    saveProfile: async (name, interests) => {
      const next = { display_name: name.trim(), interests };
      await api.auth.saveProfile(requireUser(), next);
      setProfile(next);
    },
    signOut: api.auth.signOut,

    // Location
    location,
    locationSource: source,
    locationStatus,
    locationAccuracyM,
    retryLocation,
    distanceTo: (e) => distanceKm(location, e),

    // Events
    nearbyEvents: () => byIds(nearbyIds).filter((e) => isUpcoming(e)),
    getEvent: (id) => eventsById[id],
    loadEvents: async (ids) => {
      const missing = ids.filter((id) => !eventsById[id]);
      if (missing.length) await fetchByIds(missing);
    },
    refresh,
    loading,

    // Tickets
    tickets,
    myRatingsCount,
    notifications: [], // Phase 3: real notifications (boost alerts, rate-the-vibe prompts)
    buyTickets: async (eventId, tierId, quantity) => {
      const bought = await api.tickets.buy(tierId, quantity);
      setTickets((t) => [...bought, ...t]);
      if (!eventsById[eventId]) await fetchByIds([eventId]);
      return bought;
    },
    rateEvent: async (rating) => {
      await api.tickets.rate(rating);
      setMyRatingsCount(await api.tickets.myRatingsCount(requireUser()));
    },

    // Hosting
    myEvents,
    isMyEvent: (e) => !!userId && e.hostId === userId,
    createEvent: async (event) => {
      const id = await api.hosting.create(profile?.display_name || 'Host', event);
      setMyEventIds((ids) => [id, ...ids.filter((x) => x !== id)]);
      return reloadEvent(id);
    },
    updateEvent: async (id, event) => {
      await api.hosting.update(eventsById[id], id, event);
      return reloadEvent(id);
    },
    cancelEvent: async (id) => {
      await api.hosting.cancel(id);
      await reloadEvent(id);
    },
    uploadCover: (photo) => api.media.uploadCover(requireUser(), photo),
    boostOptions,
    boostEvent: async (eventId, option) => {
      await api.hosting.boost(eventId, option.hours);
      await reloadEvent(eventId);
    },
    ratingsFor: (eventId) => api.hosting.ratingsFor(eventId, userId),

    // Door
    staffEvents,
    ticketsFor: api.tickets.forEvent,
    scanTicket: api.tickets.scan,
    getDoorCode: api.door.getCode,
    resetDoorCode: api.door.resetCode,
    doorTeam: api.door.team,
    removeDoorStaff: api.door.remove,
    joinDoorTeam: async (eventId, code) => {
      await api.door.join(eventId, code);
      setStaffEventIds((ids) => (ids.includes(eventId) ? ids : [...ids, eventId]));
      await fetchByIds([eventId]);
    },
  };
  }, [api, session, sessionChecked, profile, profileLoaded, signedIn, needsProfile, userId, location, source, locationStatus, locationAccuracyM, retryLocation, byIds, nearbyIds, eventsById, fetchByIds, refresh, loading, tickets, myRatingsCount, myEvents, reloadEvent, boostOptions, staffEvents]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
