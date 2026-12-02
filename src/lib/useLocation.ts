import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';

import { BRAAMFONTEIN } from '@/data/sample';
import { distanceKm, type LatLng } from './geo';

export type LocationStatus = 'locating' | 'granted' | 'denied' | 'unavailable';

/** Ignore smaller moves, so the event list isn't reloaded for GPS jitter. */
const MIN_MOVE_KM = 0.15;

/**
 * Your real position once you allow location. Until then (or if you say no) the app
 * uses Braamfontein, the pilot area, and says so on Discover.
 */
export function useUserLocation() {
  const [location, setLocation] = useState<LatLng>(BRAAMFONTEIN);
  const [source, setSource] = useState<'device' | 'default'>('default');
  const [status, setStatus] = useState<LocationStatus>('locating');
  /** How sure the device is, in metres (lower is better). Laptops without GPS can be off by kilometres. */
  const [accuracyM, setAccuracyM] = useState<number | null>(null);
  const lastRef = useRef<LatLng | null>(null);
  const lastAccRef = useRef<number>(Infinity);
  const watchRef = useRef<Location.LocationSubscription | null>(null);
  const [attempt, setAttempt] = useState(0);

  const accept = useCallback((pos: Location.LocationObject | null) => {
    if (!pos) return;
    const acc = pos.coords.accuracy ?? null;
    if (acc != null) setAccuracyM(acc);
    const here = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
    const last = lastRef.current;
    // Small moves are ignored, unless the new fix is much more precise than the last one.
    const sharper = acc != null && acc < lastAccRef.current / 2;
    if (last && distanceKm(last, here) < MIN_MOVE_KM && !sharper) return;
    lastRef.current = here;
    if (acc != null) lastAccRef.current = acc;
    setLocation(here);
    setSource('device');
    setStatus('granted');
  }, []);

  useEffect(() => {
    let cancelled = false;
    setStatus((s) => (s === 'granted' ? s : 'locating'));
    (async () => {
      try {
        const { status: permission } = await Location.requestForegroundPermissionsAsync();
        if (cancelled) return;
        if (permission !== 'granted') {
          setStatus('denied');
          return;
        }
        // A recent rough fix first (fast), then a precise one (GPS where there is one), then follow you.
        accept(await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000, requiredAccuracy: 2000 }).catch(() => null));
        accept(await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }));
        if (cancelled) return;
        watchRef.current?.remove();
        watchRef.current = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, distanceInterval: 100, timeInterval: 30_000 },
          (pos) => !cancelled && accept(pos),
        );
      } catch {
        if (!cancelled) setStatus((s) => (s === 'granted' ? s : 'unavailable'));
      }
    })();
    return () => {
      cancelled = true;
      watchRef.current?.remove();
      watchRef.current = null;
    };
  }, [accept, attempt]);

  /** Ask again, e.g. after the person allowed location in their browser settings. */
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { location, source, status, accuracyM, retry };
}
