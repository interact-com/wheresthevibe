import { TileLayer } from 'react-leaflet';

// Map background for the browser maps: OpenStreetMap's own tiles, darkened with a CSS filter
// (the `.wtv-dark-tiles` rule in public/index.html) so they match the app.
// CARTO's dark tiles used to be free without a key but now show "API key required".
// OpenStreetMap's tiles are free for light use with this credit line; for a big public launch,
// move to a paid tile provider (see the README).
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export function MapTiles() {
  return <TileLayer url={TILES} attribution={ATTRIBUTION} maxZoom={19} className="wtv-dark-tiles" />;
}
