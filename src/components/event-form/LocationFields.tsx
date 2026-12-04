import { Pressable, StyleSheet, View } from 'react-native';

import { km } from '@/lib/format';
import { colors, radius, space } from '@/theme';
import { AddressSearch } from '../AddressSearch';
import { PinPicker } from '../PinPicker';
import { Button, Field, Row, Txt } from '../ui';
import type { EventLocation } from './useEventLocation';

/** Address search, area and the map pin. All the logic lives in useEventLocation. */
export function LocationFields({ loc }: { loc: EventLocation }) {
  return (
    <>
      <AddressSearch label="Venue or address" value={loc.venue} near={loc.pin} onChange={loc.typeVenue} onPlace={loc.choosePlace} />
      <Field label="Area or suburb" value={loc.area} onChangeText={loc.typeArea} placeholder="e.g. Braamfontein" maxLength={80} />
      <View style={{ gap: 6 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt variant="small" color={colors.muted}>
            Map pin · tap the map or drag the pin to move it
          </Txt>
          <Pressable accessibilityRole="button" onPress={() => loc.movePin(loc.myLocation)} hitSlop={8}>
            <Txt variant="small" color={colors.accent}>
              Use my location
            </Txt>
          </Pressable>
        </Row>
        <PinPicker value={loc.pin} onChange={loc.movePin} />
        {loc.lookingUp ? (
          <Txt variant="caption" color={colors.muted}>
            Finding the address at the pin…
          </Txt>
        ) : loc.pinAddress ? (
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <Txt variant="caption" color={colors.textSoft} style={{ flex: 1 }}>
              At the pin: {loc.pinAddress.address}
              {loc.pinAddress.area ? `, ${loc.pinAddress.area}` : ''}
            </Txt>
            <Pressable accessibilityRole="button" onPress={loc.acceptPinAddress} hitSlop={8}>
              <Txt variant="caption" bold color={colors.accent}>
                Use this address
              </Txt>
            </Pressable>
          </Row>
        ) : null}
      </View>
    </>
  );
}

/** Shown on save when the pin is far from the typed address. */
export function PinWarningBox({ loc }: { loc: EventLocation }) {
  const w = loc.warning;
  if (!w) return null;
  return (
    <View style={styles.warning} accessibilityRole="alert">
      <Txt variant="small" color={colors.text}>
        The map pin is {km(w.km)} from “{w.place.address}
        {w.place.area ? `, ${w.place.area}` : ''}”. Guests use the pin for distance and directions.
      </Txt>
      <Row>
        <Button title="Move pin there" style={{ flex: 1, minHeight: 44 }} onPress={loc.movePinToWarning} />
        <Button title="Pin is right" kind="secondary" style={{ flex: 1, minHeight: 44 }} onPress={loc.keepPin} />
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  warning: { gap: space.sm, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.warn, backgroundColor: colors.warnTint },
});
