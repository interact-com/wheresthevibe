import { distanceKm, type LatLng } from '../geo';
import { photonGeocoder } from './photon';

// Addresses for events: suggestions as the host types, and the address at a map pin.
// Screens depend on the Geocoder interface, not on a provider (dependency inversion):
// to move to a paid provider (Google Places, Mapbox…) write another Geocoder and change
// the one line at the bottom.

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

export interface Geocoder {
  /** Up to 5 places matching what was typed, nearest to `near` first. */
  search(query: string, near: LatLng, signal?: AbortSignal): Promise<Place[]>;
  /** The address nearest a point, or null. */
  reverse(point: LatLng, signal?: AbortSignal): Promise<Place | null>;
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

/** The address service the app uses. */
export const geocoder: Geocoder = photonGeocoder;
