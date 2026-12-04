import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

// Lets the web app notice a newer deploy while it's open (e.g. from the home screen),
// so changes show up without deleting and re-adding the app. Each build is stamped by
// scripts/build-web.mjs; this compares the running build with /version.json on the server.

/** This copy's build id (empty when running locally with `npm run web`). */
export const BUILD_ID = process.env.EXPO_PUBLIC_BUILD_ID ?? '';
export const BUILT_AT = process.env.EXPO_PUBLIC_BUILT_AT ?? '';

const CHECK_EVERY_MS = 5 * 60_000;

async function latestBuild(): Promise<string | null> {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return ((await res.json()) as { build?: string }).build ?? null;
  } catch {
    return null; // offline: try again later
  }
}

/** True once a newer version is live. Checks on opening, on coming back to the app, and every 5 minutes. */
export function useAppUpdate() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || !BUILD_ID || typeof document === 'undefined') return;
    let stopped = false;
    const check = async () => {
      if (stopped || document.visibilityState !== 'visible') return;
      const latest = await latestBuild();
      if (!stopped && latest && latest !== BUILD_ID) setReady(true);
    };
    check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  return { ready, apply: () => window.location.reload() };
}
