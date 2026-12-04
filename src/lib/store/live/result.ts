import { friendlyError } from '../../supabase';

// Every Supabase call answers { data, error }. These turn that into a value or a thrown,
// readable error, so each API function is one line of intent instead of three of plumbing.

type Result<T> = { data: T | null; error: unknown };

export function must<T>({ data, error }: Result<T>): T {
  if (error) throw friendlyError(error);
  return data as T;
}

/** For calls whose rows we don't need back. */
export function check({ error }: { error: unknown }): void {
  if (error) throw friendlyError(error);
}

export const rows = <T,>(res: Result<T[]>): T[] => must(res) ?? [];
