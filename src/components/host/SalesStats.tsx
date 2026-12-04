import { StyleSheet, View } from 'react-native';

import type { Ticket, VibeEvent } from '@/data/types';
import { salesSummary } from '@/lib/domain';
import { money } from '@/lib/format';
import { colors, radius, space } from '@/theme';
import { Row, Txt } from '../ui';

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Txt variant="caption" color={colors.muted}>
        {label}
      </Txt>
      <Txt variant="heading" style={{ fontSize: 19 }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Txt>
    </View>
  );
}

/** Sold / capacity, sales, and the host's payout after commission. */
export function SalesStats({ event, sold }: { event: VibeEvent; sold: Ticket[] }) {
  const s = salesSummary(event, sold);
  return (
    <Row gap={space.sm}>
      <Stat label="Sold" value={`${s.sold} / ${s.capacity}`} />
      <Stat label="Sales" value={money(s.gross)} />
      <Stat label="Your payout" value={money(s.payout)} />
    </Row>
  );
}

const styles = StyleSheet.create({
  stat: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: space.md, gap: 4 },
});
