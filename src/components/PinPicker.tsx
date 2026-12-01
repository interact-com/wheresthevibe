import { StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import type { LatLng } from '@/lib/geo';
import { colors, radius } from '@/theme';

// Native pin picker: tap the map or drag the pin. The browser uses PinPicker.web.tsx.
export type PinPickerProps = { value: LatLng; onChange: (next: LatLng) => void };

export function PinPicker({ value, onChange }: PinPickerProps) {
  return (
    <View style={styles.wrap}>
      <MapView
        style={StyleSheet.absoluteFill}
        region={{ ...value, latitudeDelta: 0.012, longitudeDelta: 0.012 }}
        userInterfaceStyle="dark"
        showsUserLocation
        onPress={(e) => onChange(e.nativeEvent.coordinate)}
      >
        <Marker coordinate={value} draggable onDragEnd={(e) => onChange(e.nativeEvent.coordinate)} pinColor={colors.accent} />
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { height: 220, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
});
