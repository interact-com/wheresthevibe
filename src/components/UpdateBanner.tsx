import { Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppUpdate } from '@/lib/appUpdate';
import { colors, radius, space } from '@/theme';
import { Icon } from './Icon';
import { Txt } from './ui';

/** "New version ready" pill at the top of the app after a deploy. Tapping it reloads. */
export function UpdateBanner() {
  const { ready, apply } = useAppUpdate();
  if (!ready) return null;
  return (
    <SafeAreaView edges={['top']} style={styles.wrap} pointerEvents="box-none">
      <Pressable accessibilityRole="button" accessibilityLabel="New version ready. Tap to update." onPress={apply} style={styles.pill}>
        <Icon name="bolt" size={16} color={colors.accentInk} />
        <Txt variant="small" bold color={colors.accentInk}>
          New version ready · Tap to update
        </Txt>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', paddingTop: space.sm, zIndex: 100 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.accent, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
});
