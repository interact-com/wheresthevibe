import { Pressable, StyleSheet, View } from 'react-native';

import { newTier, type TierDraft } from '@/lib/eventDraft';
import { colors, radius, space } from '@/theme';
import { Button, Field, Row, Txt } from '../ui';

const MAX_TIERS = 5;
const digits = (v: string) => v.replace(/[^0-9]/g, '');

/** Ticket types: name, price and how many. Sold types keep their price and can't be removed. */
export function TierEditor({ tiers, onChange }: { tiers: TierDraft[]; onChange: (next: TierDraft[]) => void }) {
  const update = (key: string, patch: Partial<TierDraft>) => onChange(tiers.map((t) => (t.key === key ? { ...t, ...patch } : t)));

  return (
    <View style={{ gap: space.sm }}>
      <Txt variant="heading">Tickets</Txt>
      {tiers.map((t, i) => (
        <View key={t.key} style={styles.tier}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt variant="label">Ticket type {i + 1}</Txt>
            {tiers.length > 1 && t.sold === 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${t.name || `ticket type ${i + 1}`}`}
                onPress={() => onChange(tiers.filter((x) => x.key !== t.key))}
                hitSlop={8}
              >
                <Txt variant="small" color={colors.muted}>
                  Remove
                </Txt>
              </Pressable>
            ) : null}
          </Row>
          <Field label="Name" value={t.name} onChangeText={(v) => update(t.key, { name: v })} placeholder="e.g. General, VIP" maxLength={60} />
          <Row gap={space.md}>
            <Field
              label="Price (R, 0 = free)"
              value={t.price}
              editable={t.sold === 0}
              onChangeText={(v) => update(t.key, { price: digits(v) })}
              keyboardType="number-pad"
            />
            <Field label="How many" value={t.capacity} onChangeText={(v) => update(t.key, { capacity: digits(v) })} keyboardType="number-pad" />
          </Row>
          {t.sold > 0 ? (
            <Txt variant="caption" color={colors.muted}>
              {t.sold} taken, so the price is locked and this type can’t be removed.
            </Txt>
          ) : null}
        </View>
      ))}
      {tiers.length < MAX_TIERS ? (
        <Button
          title="Add another ticket type"
          kind="secondary"
          icon="plus"
          style={{ minHeight: 48 }}
          onPress={() => onChange([...tiers, newTier(tiers.length === 1 ? 'VIP' : '')])}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tier: { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: space.md, gap: space.sm },
});
