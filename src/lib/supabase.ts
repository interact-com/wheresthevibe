import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

// Set these in a local .env file and in Netlify → Site configuration → Environment variables.
// Both are safe to ship in the app: what users can do is limited by the database rules
// (supabase/migrations). Never put the service_role / secret key here.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
// Supabase calls this the publishable key; the shorter name is still accepted.
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.EXPO_PUBLIC_SUPABASE_KEY;

/** null when the keys aren't set: the app then runs in demo mode on sample data. */
export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          // Lets a tapped magic link sign you in on the web.
          detectSessionInUrl: Platform.OS === 'web',
        },
      })
    : null;

/** Turns Supabase / Postgres errors into a sentence we can show people. */
export function friendlyError(error: unknown): Error {
  const status = typeof error === 'object' && error && 'status' in error ? Number((error as { status: unknown }).status) : 0;
  if (status === 504 || status === 502 || status === 503) {
    return new Error('The server didn’t respond in time. Please try again in a minute.');
  }
  const message =
    typeof error === 'object' && error && 'message' in error && typeof (error as { message: unknown }).message === 'string'
      ? (error as { message: string }).message
      : 'Something went wrong';
  if (/^HTTP 50\d|timeout|gateway/i.test(message)) return new Error('The server didn’t respond in time. Please try again in a minute.');
  if (/fetch|network/i.test(message)) return new Error('Can’t reach the server. Check your connection and try again.');
  if (/token has expired|invalid/i.test(message) && /otp|token/i.test(message)) return new Error('That code is wrong or has expired. Request a new one.');
  if (/schema cache|bucket not found|event_staff|does not exist/i.test(message)) {
    return new Error('This needs the latest database update (supabase/migrations/0002_phase1_finish.sql). Ask the admin to run it.');
  }
  if (/rate limit/i.test(message)) return new Error('Too many attempts. Wait a minute and try again.');
  return new Error(message);
}
