import type { BoostOption, Category, RatingTag } from '@/data/types';

// App settings in one place. Prices here are the defaults shown until the database's
// own prices load (live mode reads Vibe Boost prices from the boost_options table).

// Pricing from the business case.
export const BOOST_OPTIONS: BoostOption[] = [
  { hours: 3, price: 50 },
  { hours: 6, price: 80 },
  { hours: 12, price: 120 },
];
export const TICKET_COMMISSION = 0.07;

/** How far "Near you" on Discover reaches. */
export const NEARBY_RADIUS_KM = 100;

/** Pilot area. Used as the map's starting point and when location is denied. */
export const BRAAMFONTEIN = { latitude: -26.1929, longitude: 28.0305 };

export const RATING_TAGS: RatingTag[] = [
  'Music',
  'Crowd',
  'Venue',
  'Safety',
  'Value for money',
  'Queue at the door',
];

/** Event types hosts choose from. */
export const CATEGORIES: Category[] = ['Party', 'House party', 'Home cell', 'Gaming', 'Umsebenzi', 'Food & markets', 'Comedy', 'Sport'];
