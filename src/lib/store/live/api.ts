import type { SupabaseClient } from '@supabase/supabase-js';

import { createAuthApi } from './authApi';
import { createDoorApi } from './doorApi';
import { createEventsApi } from './eventsApi';
import { createHostingApi } from './hostingApi';
import { createMediaApi } from './mediaApi';
import { createTicketsApi } from './ticketsApi';

/** Everything live mode needs from Supabase, one small API per job. */
export function createLiveApi(client: SupabaseClient) {
  return {
    auth: createAuthApi(client),
    events: createEventsApi(client),
    tickets: createTicketsApi(client),
    hosting: createHostingApi(client),
    door: createDoorApi(client),
    media: createMediaApi(client),
  };
}

export type LiveApi = ReturnType<typeof createLiveApi>;
