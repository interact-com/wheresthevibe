import 'leaflet/dist/leaflet.css';

import L from 'leaflet';
import { useEffect } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { StyleSheet, View } from 'react-native';

import { colors, radius } from '@/theme';
import type { PinPickerProps } from './PinPicker';

const TILES = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>';

const pinIcon = L.divIcon({
  className: '',
  html: `<svg width="30" height="40" viewBox="0 0 30 40" xmlns="http://www.w3.org/2000/svg"><path d="M15 39s13-12.4 13-23A13 13 0 0 0 2 16c0 10.6 13 23 13 23z" fill="${colors.accent}" stroke="${colors.bg}" stroke-width="2"/><circle cx="15" cy="16" r="5" fill="${colors.bg}"/></svg>`,
  iconSize: [30, 40],
  iconAnchor: [15, 39],
});

function ClickToMove({ onChange }: Pick<PinPickerProps, 'onChange'>) {
  useMapEvents({ click: (e) => onChange({ latitude: e.latlng.lat, longitude: e.latlng.lng }) });
  return null;
}

/** Keeps the map centred when the pin is moved from outside (e.g. "Use my location"). */
function FollowPin({ value }: Pick<PinPickerProps, 'value'>) {
  const map = useMap();
  useEffect(() => {
    if (!map.getBounds().pad(-0.2).contains([value.latitude, value.longitude])) {
      map.setView([value.latitude, value.longitude], map.getZoom());
    }
  }, [map, value.latitude, value.longitude]);
  return null;
}

export function PinPicker({ value, onChange }: PinPickerProps) {
  return (
    <View style={styles.wrap} accessibilityLabel="Map. Tap where the event is, or drag the pin.">
      <MapContainer
        center={[value.latitude, value.longitude]}
        zoom={16}
        style={{ height: '100%', width: '100%', background: colors.surfaceAlt, cursor: 'crosshair' }}
        zoomControl
        attributionControl
      >
        <TileLayer url={TILES} attribution={ATTRIBUTION} subdomains="abcd" maxZoom={19} />
        <ClickToMove onChange={onChange} />
        <FollowPin value={value} />
        <Marker
          position={[value.latitude, value.longitude]}
          icon={pinIcon}
          draggable
          title="Event location"
          alt="Event location"
          eventHandlers={{
            dragend: (e) => {
              const p = (e.target as L.Marker).getLatLng();
              onChange({ latitude: p.lat, longitude: p.lng });
            },
          }}
        />
      </MapContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { height: 220, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt },
});
