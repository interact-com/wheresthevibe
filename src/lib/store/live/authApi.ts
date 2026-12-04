import type { Session, SupabaseClient } from '@supabase/supabase-js';

import { check } from './result';

export type Profile = { display_name: string; interests: string[] };

/** Sign-in with an emailed code, and the profile that goes with the account. */
export function createAuthApi(client: SupabaseClient) {
  return {
    currentSession: async () => (await client.auth.getSession()).data.session,
    onSessionChange: (listener: (session: Session | null) => void) => {
      const { data } = client.auth.onAuthStateChange((_event, next) => listener(next));
      return () => data.subscription.unsubscribe();
    },
    sendCode: async (email: string) =>
      check(
        await client.auth.signInWithOtp({
          email: email.trim(),
          options: { shouldCreateUser: true, emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined },
        }),
      ),
    verifyCode: async (email: string, code: string) =>
      check(await client.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' })),
    signOut: async () => {
      await client.auth.signOut();
    },
    loadProfile: async (userId: string): Promise<Profile> => {
      const { data } = await client.from('profiles').select('display_name, interests').eq('id', userId).maybeSingle();
      return (data as Profile | null) ?? { display_name: '', interests: [] };
    },
    saveProfile: async (userId: string, profile: Profile) => check(await client.from('profiles').update(profile).eq('id', userId)),
  };
}
