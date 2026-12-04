import type { AppNotification, BoostOption, DoorStaff, Rating, Ticket, VibeEvent } from '@/data/types';
import type { LatLng } from '../geo';
import type { LocationStatus } from '../useLocation';

// The app's data interface, split by job (interface segregation): each screen asks only for
// the slice it needs through its own hook (see ./index.tsx). Two implementations provide all
// of it: ./live (Supabase) and ./demo (sample data in memory).

export type ScanResult =
  | { status: 'valid'; ticket: Ticket }
  | { status: 'used'; ticket: Ticket }
  | { status: 'wrong-event' }
  | { status: 'invalid' };

export type NewEvent = Omit<VibeEvent, 'id' | 'hostName' | 'hostId' | 'hostRating' | 'boostedUntil' | 'status'>;

/** A resized JPEG ready to upload (see lib/photo.ts). */
export type CoverPhoto = { uri: string; base64: string };

export type AuthSlice = {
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
};

export type LocationSlice = {
  location: LatLng;
  locationSource: 'device' | 'default';
  locationStatus: LocationStatus;
  /** How precise your location is, in metres, once known. */
  locationAccuracyM: number | null;
  /** Ask for location again (e.g. after allowing it in the browser's settings). */
  retryLocation: () => void;
  distanceTo: (e: VibeEvent) => number;
};

export type EventsSlice = {
  /** Upcoming events near you, boosted first. */
  nearbyEvents: () => VibeEvent[];
  getEvent: (id: string) => VibeEvent | undefined;
  /** Fetches events that aren't loaded yet (e.g. opened from a shared link). */
  loadEvents: (ids: string[]) => Promise<void>;
  refresh: () => Promise<void>;
  loading: boolean;
};

export type TicketsSlice = {
  /** Your tickets. */
  tickets: Ticket[];
  myRatingsCount: number;
  notifications: AppNotification[];
  buyTickets: (eventId: string, tierId: string, quantity: number) => Promise<Ticket[]>;
  rateEvent: (rating: Omit<Rating, 'createdAt' | 'byMe'>) => Promise<void>;
};

export type HostingSlice = {
  /** Your own hosted events, newest first. */
  myEvents: VibeEvent[];
  isMyEvent: (e: VibeEvent) => boolean;
  createEvent: (event: NewEvent) => Promise<VibeEvent>;
  /** Tiers with an id that exists are updated, new ones added, missing ones removed (if none were sold). */
  updateEvent: (id: string, event: NewEvent) => Promise<VibeEvent>;
  /** Final: a cancelled event can't be reopened. */
  cancelEvent: (id: string) => Promise<void>;
  /** Uploads a cover photo and returns its public link. */
  uploadCover: (photo: CoverPhoto) => Promise<string>;
  /** Vibe Boost lengths and prices (from the database in live mode). */
  boostOptions: BoostOption[];
  boostEvent: (eventId: string, option: BoostOption) => Promise<void>;
  /** Host only: the event's ratings. */
  ratingsFor: (eventId: string) => Promise<Rating[]>;
};

export type DoorSlice = {
  /** Events you're on the door team for. */
  staffEvents: VibeEvent[];
  /** Host or door staff: the event's guest list. */
  ticketsFor: (eventId: string) => Promise<Ticket[]>;
  scanTicket: (eventId: string, code: string) => Promise<ScanResult>;
  /** Host: the code in the share link, a fresh code, the team, removing someone. */
  getDoorCode: (eventId: string) => Promise<string>;
  resetDoorCode: (eventId: string) => Promise<string>;
  doorTeam: (eventId: string) => Promise<DoorStaff[]>;
  removeDoorStaff: (eventId: string, userId: string) => Promise<void>;
  /** Staff: join with the code from the host's link. */
  joinDoorTeam: (eventId: string, code: string) => Promise<void>;
};

export type Store = AuthSlice & LocationSlice & EventsSlice & TicketsSlice & HostingSlice & DoorSlice;
