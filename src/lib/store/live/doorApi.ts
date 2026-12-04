import type { SupabaseClient } from '@supabase/supabase-js';

import type { DoorStaff } from '@/data/types';
import { toDoorStaff, type DoorStaffRow } from './mappers';
import { check, must, rows } from './result';

/** Door teams: the host's share code, the team, and staff joining. */
export function createDoorApi(client: SupabaseClient) {
  return {
    myStaffEventIds: async (userId: string): Promise<string[]> => {
      // event_staff only exists once 0002 has run; until then there's simply no door work.
      const { data } = await client.from('event_staff').select('event_id').eq('user_id', userId);
      return ((data ?? []) as { event_id: string }[]).map((r) => r.event_id);
    },
    getCode: async (eventId: string) => must<string>(await client.rpc('get_door_code', { p_event_id: eventId })),
    resetCode: async (eventId: string) => must<string>(await client.rpc('reset_door_code', { p_event_id: eventId })),
    team: async (eventId: string): Promise<DoorStaff[]> => rows<DoorStaffRow>(await client.rpc('door_team', { p_event_id: eventId })).map(toDoorStaff),
    remove: async (eventId: string, userId: string) =>
      check(await client.rpc('remove_door_staff', { p_event_id: eventId, p_user_id: userId })),
    join: async (eventId: string, code: string) => check(await client.rpc('join_door_team', { p_event_id: eventId, p_code: code })),
  };
}
