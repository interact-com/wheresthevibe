import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import type { VibeEvent } from '@/data/types';
import { isBoosted } from '@/lib/domain';
import { rand, time } from '@/lib/format';
import { useHosting } from '@/lib/store';
import { colors, radius, space } from '@/theme';
import { ConfirmBox } from '../ConfirmBox';
import { Icon } from '../Icon';
import { Button, Card, Row, Txt } from '../ui';

/** Vibe Boost: pick a length, confirm, or see when the running boost ends. Prices come from the store. */
export function BoostCard({ event }: { event: VibeEvent }) {
  const { boostOptions, boostEvent } = useHosting();
  const [picked, setPicked] = useState(Math.min(1, boostOptions.length - 1));
  const [confirming, setConfirming] = useState(false);
  const option = boostOptions.at(picked) ?? boostOptions[0];

  return (
    <Card highlight>
      <Row gap={10}>
        <Icon name="bolt" color={colors.accent} />
        <Txt variant="heading">Vibe Boost</Txt>
      </Row>
      {isBoosted(event) ? (
        <Txt variant="small" color={colors.textSoft}>
          Boosted until {time(event.boostedUntil!)}. Your pin is bigger, you’re top of the list, and people nearby were notified.
        </Txt>
      ) : !option ? null : (
        <>
          <Txt variant="small" color={colors.textSoft}>
            Bigger pin, top of the list, and a push to people nearby.
          </Txt>
          <Row gap={space.sm}>
            {boostOptions.map((o, i) => {
              const on = i === picked;
              return (
                <Pressable
                  key={o.hours}
                  role="radio"
                  aria-checked={on}
                  onPress={() => {
                    setPicked(i);
                    setConfirming(false);
                  }}
                  style={[styles.option, on && { backgroundColor: colors.accent, borderColor: colors.accent }]}
                >
                  <Txt variant="small" color={on ? colors.accentInk : colors.text}>
                    {o.hours} hours
                  </Txt>
                  <Txt variant="heading" color={on ? colors.accentInk : colors.text}>
                    {rand(o.price)}
                  </Txt>
                </Pressable>
              );
            })}
          </Row>
          {confirming ? (
            <ConfirmBox
              message={`Boost for ${option.hours} hours at ${rand(option.price)}? Prototype: no payment is taken.`}
              confirmLabel="Confirm boost"
              busyLabel="Boosting…"
              onCancel={() => setConfirming(false)}
              onConfirm={async () => {
                await boostEvent(event.id, option);
                setConfirming(false);
              }}
            />
          ) : (
            <Button title={`Boost for ${option.hours} hours · ${rand(option.price)}`} onPress={() => setConfirming(true)} style={{ minHeight: 48 }} />
          )}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  option: { flex: 1, minHeight: 64, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 2 },
});
