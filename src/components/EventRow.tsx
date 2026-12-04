import { Pressable, StyleSheet, View } from 'react-native';

import type { VibeEvent } from '@/data/types';
import { isCancelled } from '@/lib/domain';
import { when } from '@/lib/format';
import { colors, radius, space } from '@/theme';
import { Cover, Txt } from './ui';

type Props = {
  event: VibeEvent;
  /** Word on the right, e.g. "Manage" or "Show QR". */
  action: string;
  /** Second line; defaults to the date and the event type (or "Cancelled"). */
  detail?: string;
  onPress: () => void;
};

/** One event in a list (Host tab, Tickets tab): photo, name, date line and an action word. */
export function EventRow({ event, action, detail, onPress }: Props) {
  const cancelled = isCancelled(event);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}>
      <Cover event={event} style={[styles.thumb, cancelled && { opacity: 0.5 }]} />
      <View style={{ flex: 1, gap: 3 }}>
        <Txt variant="label" style={{ fontSize: 15 }} numberOfLines={1}>
          {event.title}
        </Txt>
        <Txt variant="small" color={cancelled ? colors.warn : colors.muted} numberOfLines={1}>
          {detail ?? `${when(event.startsAt)} · ${cancelled ? 'Cancelled' : event.category}`}
        </Txt>
      </View>
      <Txt variant="small" bold color={colors.accent}>
        {action}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: space.md,
  },
  thumb: { width: 56, height: 56, borderRadius: radius.sm },
});
