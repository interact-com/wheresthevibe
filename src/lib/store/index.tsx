import { createContext, useContext, type ReactNode } from 'react';

import { supabase } from '../supabase';
import type { AuthSlice, DoorSlice, EventsSlice, HostingSlice, LocationSlice, Store, TicketsSlice } from './types';

export type * from './types';

// One interface, two implementations, chosen once at start-up (dependency inversion):
//   ./live/LiveStoreProvider — Supabase (when the Supabase URL and publishable key are set)
//   ./demo/DemoStoreProvider — sample data in memory (no keys: the public demo keeps working)
// Screens never import an implementation; they use the narrow hooks below.

export const StoreContext = createContext<Store | null>(null);

function useStoreContext(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('Store hooks must be used inside <StoreProvider>');
  return store;
}

/** Sign-in state, profile and the demo/live mode. */
export const useAuth = (): AuthSlice => useStoreContext();
/** Where you are and how far events are. */
export const useLocationInfo = (): LocationSlice => useStoreContext();
/** Discover: events near you and loading events by id. */
export const useEvents = (): EventsSlice => useStoreContext();
/** Your tickets, buying and rating. */
export const useTickets = (): TicketsSlice => useStoreContext();
/** Your hosted events: create, edit, cancel, boost, photos, ratings. */
export const useHosting = (): HostingSlice => useStoreContext();
/** The door: scanning, guest lists and door teams. */
export const useDoor = (): DoorSlice => useStoreContext();

export function StoreProvider({ children }: { children: ReactNode }) {
  // Required lazily so the demo bundle path doesn't need Supabase and vice versa.
  if (supabase) {
    const { LiveStoreProvider } = require('./live/LiveStoreProvider') as typeof import('./live/LiveStoreProvider');
    return <LiveStoreProvider client={supabase}>{children}</LiveStoreProvider>;
  }
  const { DemoStoreProvider } = require('./demo/DemoStoreProvider') as typeof import('./demo/DemoStoreProvider');
  return <DemoStoreProvider>{children}</DemoStoreProvider>;
}
