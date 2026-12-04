import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { DoorStaff, VibeEvent } from '@/data/types';
import { ago } from '@/lib/format';
import { appUrl, shareLink } from '@/lib/share';
import { useDoor } from '@/lib/store';
import { useAsyncAction } from '@/lib/useAsyncAction';
import { colors, radius, space } from '@/theme';
import { Icon } from '../Icon';
import { Button, Card, ErrorText, ListRow, Row, Txt } from '../ui';
import { errorMessage } from '@/lib/errors';

/** The host's door team: the share link, a new link, and who's on the team. */
export function DoorTeamCard({ event }: { event: VibeEvent }) {
  const { getDoorCode, resetDoorCode, doorTeam, removeDoorStaff } = useDoor();
  const [code, setCode] = useState<string | null>(null);
  const [team, setTeam] = useState<DoorStaff[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const { run, busy, error, setError } = useAsyncAction();

  useFocusEffect(
    useCallback(() => {
      let stop = false;
      Promise.all([getDoorCode(event.id), doorTeam(event.id)])
        .then(([c, t]) => {
          if (stop) return;
          setCode(c);
          setTeam(t);
        })
        .catch((e) => !stop && setError(errorMessage(e, 'Could not load the door team')));
      return () => {
        stop = true;
      };
    }, [event.id, getDoorCode, doorTeam, setError]),
  );

  const link = code ? appUrl(`/door/${event.id}?code=${code}`) : '';
  const act = (fn: () => Promise<void>) => {
    setNote(null);
    return run(fn);
  };

  return (
    <Card>
      <Row gap={10}>
        <Icon name="scan" color={colors.accent} />
        <Txt variant="heading">Door team</Txt>
      </Row>
      <Txt variant="small" color={colors.textSoft}>
        Send this link to whoever works the door. They sign in with their own email and can only scan tickets for this event.
      </Txt>
      {code ? (
        <View style={styles.link}>
          <Txt variant="small" selectable numberOfLines={2} style={{ fontSize: 13 }}>
            {link}
          </Txt>
        </View>
      ) : null}
      <Row>
        <Button
          title="Share link"
          icon="share"
          disabled={!code || busy}
          style={{ flex: 1, minHeight: 44 }}
          onPress={() =>
            act(async () => {
              const how = await shareLink(`You’re on the door for ${event.title}. Open this to scan tickets:`, link);
              setNote(how === 'copied' ? 'Link copied. Paste it into WhatsApp.' : how === 'failed' ? 'Copy the link above and send it.' : null);
            })
          }
        />
        <Button
          title="New link"
          kind="secondary"
          disabled={!code || busy}
          style={{ flex: 1, minHeight: 44 }}
          onPress={() =>
            act(async () => {
              setCode(await resetDoorCode(event.id));
              setNote('Old links no longer work. People already on the team stay on it.');
            })
          }
        />
      </Row>
      {note ? (
        <Txt variant="caption" color={colors.good}>
          {note}
        </Txt>
      ) : null}
      <ErrorText message={error} />
      {team.map((m) => (
        <ListRow key={m.userId}>
          <Txt variant="small" style={{ fontSize: 14, flex: 1 }} numberOfLines={1}>
            {m.name} · joined {ago(m.joinedAt)}
          </Txt>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${m.name} from the door team`}
            hitSlop={8}
            disabled={busy}
            onPress={() =>
              act(async () => {
                await removeDoorStaff(event.id, m.userId);
                setTeam((t) => t.filter((x) => x.userId !== m.userId));
              })
            }
          >
            <Txt variant="caption" color={colors.warn}>
              Remove
            </Txt>
          </Pressable>
        </ListRow>
      ))}
      {team.length === 0 ? (
        <Txt variant="caption" color={colors.muted}>
          Nobody else yet. You can always scan yourself.
        </Txt>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  link: { backgroundColor: colors.bg, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, padding: space.md },
});
