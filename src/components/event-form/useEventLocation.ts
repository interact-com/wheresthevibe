import { useEffect, useRef, useState } from 'react';

import type { VibeEvent } from '@/data/types';
import { distanceKm, type LatLng } from '@/lib/geo';
import { geocoder, matchesTyped, type Place } from '@/lib/geocode';
import { useLocationInfo } from '@/lib/store';

/** How far the pin may be from a typed address before we ask the host to check it. */
const PIN_CHECK_KM = 2;

export type PinWarning = { place: Place; km: number };

/**
 * Where the event is: the address text, the area and the map pin, kept in step.
 *  - Picking a suggestion moves the pin and fills the address and area.
 *  - Moving the pin fills in the address there, unless the host typed their own text;
 *    then it only offers it ("At the pin: … · Use this address").
 *  - Before saving, a typed address is checked against the pin (`checkPin`).
 */
export function useEventLocation(initial?: VibeEvent) {
  const { location, locationSource } = useLocationInfo();
  const [venue, setVenueState] = useState(initial?.venueName ?? '');
  const [area, setAreaState] = useState(initial?.area ?? '');
  const [pin, setPinState] = useState<LatLng>(initial ? { latitude: initial.latitude, longitude: initial.longitude } : location);
  const [pinAddress, setPinAddress] = useState<Place | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [warning, setWarning] = useState<PinWarning | null>(null);

  const pinMoved = useRef(!!initial);
  const pinConfirmed = useRef(false);
  // The text follows the pin while it came from search or the map.
  const venueFromMap = useRef(!initial);
  const areaFromMap = useRef(!initial?.area);
  const lookup = useRef<AbortController | null>(null);
  useEffect(() => () => lookup.current?.abort(), []);

  // A new event starts where you are: follow your location until the pin is placed.
  useEffect(() => {
    if (!pinMoved.current) setPinState(location);
  }, [location]);

  const placePin = (next: LatLng) => {
    pinMoved.current = true;
    pinConfirmed.current = false;
    setWarning(null);
    setPinState(next);
  };

  const applyPlace = (place: Place, withText = true) => {
    if (withText) {
      setVenueState(place.address);
      venueFromMap.current = true;
    }
    if (place.area && (areaFromMap.current || !area.trim())) {
      setAreaState(place.area);
      areaFromMap.current = true;
    }
    setPinAddress(null);
  };

  return {
    venue,
    area,
    pin,
    pinAddress,
    lookingUp,
    warning,
    myLocation: location,

    /** The host typed in the address box. */
    typeVenue: (text: string) => {
      setVenueState(text);
      venueFromMap.current = false;
      setPinAddress(null);
    },
    typeArea: (text: string) => {
      setAreaState(text);
      areaFromMap.current = false;
    },
    /** A place from the suggestions (picked) or the best match for what was typed. */
    choosePlace: (place: Place, how: 'picked' | 'best-match') => {
      lookup.current?.abort();
      setLookingUp(false);
      placePin(place);
      // A picked suggestion fills in the address; a typed address the host moved on from stays as written.
      applyPlace(place, how === 'picked');
    },
    acceptPinAddress: () => pinAddress && applyPlace(pinAddress),

    /** The host put the pin somewhere (tap, drag or "Use my location"): find the address there. */
    movePin: async (next: LatLng) => {
      placePin(next);
      lookup.current?.abort();
      const ctrl = new AbortController();
      lookup.current = ctrl;
      setLookingUp(true);
      try {
        const place = await geocoder.reverse(next, ctrl.signal);
        if (ctrl.signal.aborted || !place) return;
        if (venueFromMap.current || !venue.trim()) applyPlace(place);
        else setPinAddress(place);
      } catch {
        // No address lookup: the pin still counts, the host keeps their text.
      } finally {
        if (!ctrl.signal.aborted) setLookingUp(false);
      }
    },

    /** From the warning: put the pin on the address after all. */
    movePinToWarning: () => {
      if (!warning) return;
      placePin(warning.place);
      if (warning.place.area && !area.trim()) setAreaState(warning.place.area);
    },
    /** From the warning: the host says the pin is right. */
    keepPin: () => {
      pinConfirmed.current = true;
      setWarning(null);
    },

    /**
     * Before saving. Returns an error to show, 'warned' when the pin looks far from the typed
     * address (the warning is now showing), or null when it's fine to save.
     */
    checkPin: async (): Promise<string | 'warned' | null> => {
      if (!pinMoved.current && locationSource !== 'device') {
        return 'Place the map pin: search the address above, or tap the map where the event is.';
      }
      if (venueFromMap.current || pinConfirmed.current) return null;
      try {
        const query = [venue.trim(), area.trim()].filter(Boolean).join(', ');
        const [match] = await geocoder.search(query, pin);
        const km = match ? distanceKm(pin, match) : 0;
        if (match && km > PIN_CHECK_KM && matchesTyped(query, match)) {
          setWarning({ place: match, km });
          return 'warned';
        }
      } catch {
        // Address search unavailable: don't block saving.
      }
      return null;
    },
  };
}

export type EventLocation = ReturnType<typeof useEventLocation>;
