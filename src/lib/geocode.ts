import { distanceKm, type LatLng } from './geo';

// Address search and "what's the address at this pin", using Photon (photon.komoot.io):
// free, OpenStreetMap data, built for search-as-you-type. Fair use only, so we wait until
// the host stops typing before searching. For a big public launch, move to a paid
// geocoder (e.g. Google Places, Mapbox or a self-hosted Photon) by changing this file.
const BASE = 'https://photon.komoot.io';
// Keep results in South Africa (minLon, minLat, maxLon, maxLat).
const SOUTH_AFRICA = '16.3,-35.0,33.0,-22.0';

export type Place = LatLng & {
  /** First line in the suggestion list, e.g. "60 Long Street" or "Kitcheners". */
  title: string;
  /** Second line, e.g. "Cape Town City Centre, Cape Town". */
  detail: string;
  /** What goes in the venue / address field. */
  address: string;
  /** Suburb or area, for the "Area or suburb" field. */
  area: string;
};

type Feature = {
  geometry: { coordinates: [number, number] };
  properties: {
    name?: string;
    housenumber?: string;
    street?: string;
    district?: string;
    locality?: string;
    suburb?: string;
    city?: string;
    county?: string;
    state?: string;
    countrycode?: string;
  };
};

function toPlace(f: Feature): Place {
  const p = f.properties;
  const streetLine = [p.housenumber, p.street].filter(Boolean).join(' ');
  const name = p.name && p.name !== p.street ? p.name : '';
  const title = name || streetLine || p.city || 'Pinned location';
  // Prefer a real suburb name. Municipal wards ("Cape Town Ward 16") mean nothing to guests.
  const district = p.district && !/\bward\b/i.test(p.district) ? p.district : '';
  const area = p.suburb || p.locality || district || p.city || '';
  const detailParts = [name ? streetLine : '', area, p.city !== area ? p.city : '', p.city ? '' : p.state];
  const detail = [...new Set(detailParts.filter(Boolean) as string[])].join(', ');
  const address = [name, streetLine].filter(Boolean).join(', ') || title;
  return { latitude: f.geometry.coordinates[1], longitude: f.geometry.coordinates[0], title, detail, address, area };
}

async function get(path: string, signal?: AbortSignal) {
  const res = await fetch(BASE + path, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Address search failed (${res.status})`);
  const json = (await res.json()) as { features?: Feature[] };
  return (json.features ?? []).filter((f) => !f.properties.countrycode || f.properties.countrycode.toUpperCase() === 'ZA');
}

/** Up to 5 matching places, closest to `near` first. */
export async function searchAddresses(query: string, near: LatLng, signal?: AbortSignal): Promise<Place[]> {
  const q = query.trim();
  if (q.length < 3) return [];
  const params = new URLSearchParams({
    q,
    limit: '6',
    lang: 'en',
    lat: String(near.latitude),
    lon: String(near.longitude),
    bbox: SOUTH_AFRICA,
  });
  const features = await get(`/api/?${params}`, signal);
  const seen = new Set<string>();
  return features
    .map(toPlace)
    .filter((p) => {
      const key = `${p.title}|${p.detail}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 5);
}

/** The address nearest a point, or null if there isn't one. */
export async function addressAt(point: LatLng, signal?: AbortSignal): Promise<Place | null> {
  const params = new URLSearchParams({ lat: String(point.latitude), lon: String(point.longitude), limit: '1', lang: 'en' });
  const [first] = await get(`/reverse?${params}`, signal);
  return first ? { ...toPlace(first), latitude: point.latitude, longitude: point.longitude } : null;
}

const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * Only jump to a match the host didn't choose when it's clearly what they typed (every word of
 * the match is in their text, e.g. "60 Long Street" for "60 long street cape town") or it's
 * close by. Otherwise a venue name like "My place" could throw the pin across the country.
 */
export function isConfidentMatch(query: string, place: Place, near: LatLng) {
  return matchesTyped(query, place) || distanceKm(near, place) < 30;
}

/** Every word of the place's name or street line appears in what was typed. */
export function matchesTyped(query: string, place: Place) {
  const typed = new Set(words(query));
  const title = words(place.title);
  return title.length > 0 && title.every((w) => typed.has(w));
}
