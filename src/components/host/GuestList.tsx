import { View } from 'react-native';

import type { Ticket, VibeEvent } from '@/data/types';
import { time } from '@/lib/format';
import { colors, space } from '@/theme';
import { ListRow, Row, Txt } from '../ui';

const SHOWN = 20;

/** Who holds tickets and who's been scanned in. */
export function GuestList({ event, tickets }: { event: VibeEvent; tickets: Ticket[] }) {
  const tierName = (t: Ticket) => event.tiers.find((x) => x.id === t.tierId)?.name;
  return (
    <View style={{ gap: space.sm }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt variant="heading">Guest list</Txt>
        <Txt variant="small" color={colors.muted}>
          {tickets.filter((t) => t.scannedAt).length} checked in
        </Txt>
      </Row>
      {tickets.slice(0, SHOWN).map((t) => (
        <ListRow key={t.id}>
          <Txt variant="small" style={{ fontSize: 14, flex: 1 }} numberOfLines={1}>
            {t.holderName} · {tierName(t)}
          </Txt>
          <Txt variant="caption" color={t.scannedAt ? colors.good : colors.muted}>
            {t.scannedAt ? `In at ${time(t.scannedAt)}` : 'Not scanned'}
          </Txt>
        </ListRow>
      ))}
      {tickets.length === 0 ? (
        <Txt variant="small" color={colors.muted}>
          No tickets yet. Buy one from the Discover tab to see the guest list fill up.
        </Txt>
      ) : null}
    </View>
  );
}
