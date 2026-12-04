import type { LatLng } from '../geo';
import type { Geocoder, Place } from './index';

// Photon (photon.komoot.io): free, OpenStreetMap data, built for search-as-you-type.
// Fair use only, so callers wait until the host stops typing before searching.
const BASE = 'https://photon.komoot.io';
// Keep results in South Africa (minLon, minLat, maxLon, maxLat).
const SOUTH_AFRICA = '16.3,-35.0,33.0,-22.0';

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
async function search(query: string, near: LatLng, signal?: AbortSignal): Promise<Place[]> {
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
async function reverse(point: LatLng, signal?: AbortSignal): Promise<Place | null> {
  const params = new URLSearchParams({ lat: String(point.latitude), lon: String(point.longitude), limit: '1', lang: 'en' });
  const [first] = await get(`/reverse?${params}`, signal);
  return first ? { ...toPlace(first), latitude: point.latitude, longitude: point.longitude } : null;
}

export const photonGeocoder: Geocoder = { search, reverse };
