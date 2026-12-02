import { createContext, useContext, type ReactNode } from 'react';

import type { AppNotification, BoostOption, DoorStaff, Rating, Ticket, VibeEvent } from '@/data/types';
import type { LatLng } from './geo';
import type { LocationStatus } from './useLocation';
import { supabase } from './supabase';

// One interface, two implementations:
//   store.live.tsx  — Supabase (when EXPO_PUBLIC_SUPABASE_URL / _KEY are set)
//   store.demo.tsx  — in-memory sample data (no keys: the public demo keeps working)
// Screens only talk to this interface.

export type ScanResult =
  | { status: 'valid'; ticket: Ticket }
  | { status: 'used'; ticket: Ticket }
  | { status: 'wrong-event' }
  | { status: 'invalid' };

export type NewEvent = Omit<VibeEvent, 'id' | 'hostName' | 'hostId' | 'hostRating' | 'boostedUntil' | 'status'>;

/** A resized JPEG ready to upload (see lib/photo.ts). */
export type CoverPhoto = { uri: string; base64: string };

export type Store = {
  mode: 'demo' | 'live';
  /** False until we know whether someone is signed in. */
  ready: boolean;
  /** Signed in AND finished the profile step. */
  signedIn: boolean;
  /** Signed in but hasn't chosen a name and interests yet. */
  needsProfile: boolean;
  email: string | null;
  userId: string | null;
  userName: string;
  interests: string[];
  sendCode: (email: string) => Promise<void>;
  verifyCode: (email: string, code: string) => Promise<void>;
  saveProfile: (name: string, interests: string[]) => Promise<void>;
  signOut: () => Promise<void>;

  location: LatLng;
  locationSource: 'device' | 'default';
  locationStatus: LocationStatus;
  /** How precise your location is, in metres, once known. */
  locationAccuracyM: number | null;
  /** Ask for location again (e.g. after allowing it in the browser's settings). */
  retryLocation: () => void;

  /** Every event the app has loaded (Discover, your tickets, your hosted events). */
  events: VibeEvent[];
  /** Upcoming events near you, boosted first. */
  nearbyEvents: () => VibeEvent[];
  /** Your own hosted events, newest first. */
  myEvents: VibeEvent[];
  /** Events you're on the door team for. */
  staffEvents: VibeEvent[];
  isMyEvent: (e: VibeEvent) => boolean;
  getEvent: (id: string) => VibeEvent | undefined;
  /** Fetches events that aren't loaded yet (e.g. opened from a shared link). */
  loadEvents: (ids: string[]) => Promise<void>;
  refresh: () => Promise<void>;
  loading: boolean;
  distanceTo: (e: VibeEvent) => number;
  isBoosted: (e: VibeEvent) => boolean;

  /** Your tickets. */
  tickets: Ticket[];
  myRatingsCount: number;
  notifications: AppNotification[];

  buyTickets: (eventId: string, tierId: string, quantity: number) => Promise<Ticket[]>;
  boostEvent: (eventId: string, option: BoostOption) => Promise<void>;
  rateEvent: (rating: Omit<Rating, 'createdAt' | 'byMe'>) => Promise<void>;
  createEvent: (event: NewEvent) => Promise<VibeEvent>;
  /** Tiers with an id that exists are updated, new ones added, missing ones removed (if none were sold). */
  updateEvent: (id: string, event: NewEvent) => Promise<VibeEvent>;
  /** Final: a cancelled event can't be reopened. */
  cancelEvent: (id: string) => Promise<void>;
  /** Uploads a cover photo and returns its public link. */
  uploadCover: (photo: CoverPhoto) => Promise<string>;

  /** Door team (host): the code in the share link, a fresh code, the team, removing someone. */
  getDoorCode: (eventId: string) => Promise<string>;
  resetDoorCode: (eventId: string) => Promise<string>;
  doorTeam: (eventId: string) => Promise<DoorStaff[]>;
  removeDoorStaff: (eventId: string, userId: string) => Promise<void>;
  /** Door team (staff): join with the code from the host's link. */
  joinDoorTeam: (eventId: string, code: string) => Promise<void>;
  scanTicket: (eventId: string, code: string) => Promise<ScanResult>;
  /** Host or door staff: the event's guest list. */
  ticketsFor: (eventId: string) => Promise<Ticket[]>;
  /** Host only: the event's ratings. */
  ratingsFor: (eventId: string) => Promise<Rating[]>;
};

export const StoreContext = createContext<Store | null>(null);

export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside <StoreProvider>');
  return store;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  // Required lazily so the demo bundle path doesn't need Supabase and vice versa.
  if (supabase) {
    const { LiveStoreProvider } = require('./store.live') as typeof import('./store.live');
    return <LiveStoreProvider client={supabase}>{children}</LiveStoreProvider>;
  }
  const { DemoStoreProvider } = require('./store.demo') as typeof import('./store.demo');
  return <DemoStoreProvider>{children}</DemoStoreProvider>;
}
