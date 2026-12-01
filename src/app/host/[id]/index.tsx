import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Banner, Button, Card, CenterMessage, ErrorText, Header, Row, Screen, Txt } from '@/components/ui';
import type { DoorStaff, Ticket, VibeEvent } from '@/data/types';
import { BOOST_OPTIONS, TICKET_COMMISSION } from '@/data/sample';
import { ago, dayLabel, rand, time } from '@/lib/format';
import { appUrl, shareLink } from '@/lib/share';
import { useStore } from '@/lib/store';
import { useEvent } from '@/lib/useEvent';
import { colors, radius, space } from '@/theme';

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

export default function HostDashboard() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isBoosted, boostEvent, ticketsFor, ratingsFor, isMyEvent, cancelEvent } = useStore();
  const { event, loading } = useEvent(id);
  const [picked, setPicked] = useState(1);
  const [confirming, setConfirming] = useState(false);
  const [boosting, setBoosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sold, setSold] = useState<Ticket[]>([]);
  const [hasRatings, setHasRatings] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  // Reload the guest list whenever this screen comes back into view (e.g. after scanning).
  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      let cancelled = false;
      Promise.all([ticketsFor(id), ratingsFor(id)])
        .then(([t, r]) => {
          if (cancelled) return;
          setSold(t);
          setHasRatings(r.length > 0);
        })
        .catch((e) => !cancelled && setError(e instanceof Error ? e.message : 'Could not load the guest list'));
      return () => {
        cancelled = true;
      };
    }, [id, ticketsFor, ratingsFor]),
  );

  if (loading) return <CenterMessage title="Loading…" />;
  if (!event || !isMyEvent(event)) {
    return <CenterMessage title="Event not found" action={<Button title="Your events" onPress={() => router.replace('/host')} />} />;
  }
  const cancelled = event.status === 'cancelled';
  const ended = new Date(event.endsAt).getTime() < Date.now();

  const capacity = event.tiers.reduce((n, t) => n + t.capacity, 0);
  const gross = sold.reduce((sum, t) => sum + (event.tiers.find((x) => x.id === t.tierId)?.price ?? 0), 0);
  const payout = gross * (1 - TICKET_COMMISSION);
  const boosted = isBoosted(event);
  const option = BOOST_OPTIONS[picked]!;


  return (
    <Screen
      footer={
        cancelled ? undefined : (
          <Button title="Scan tickets at the door" icon="scan" kind="light" onPress={() => router.push({ pathname: '/host/[id]/scanner', params: { id: event.id } })} />
        )
      }
    >
      <Header
        title={event.title}
        subtitle={`Your event · ${dayLabel(event.startsAt)} ${time(event.startsAt)}`}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/host'))}
      />
      {cancelled ? (
        <Banner title="Event cancelled" body="It’s hidden from Discover, and ticket holders see that it’s cancelled. Refunds come with payments (Phase 2)." />
      ) : !ended ? (
        <Row>
          <Button title="Edit event" kind="secondary" style={{ flex: 1, minHeight: 44 }} onPress={() => router.push({ pathname: '/host/[id]/edit', params: { id: event.id } })} />
          <Button title="Cancel event" kind="secondary" style={{ flex: 1, minHeight: 44 }} onPress={() => setConfirmCancel(true)} />
        </Row>
      ) : null}
      {confirmCancel && !cancelled ? (
        <Card style={{ borderColor: colors.warn }}>
          <Txt variant="label">Cancel {event.title}?</Txt>
          <Txt variant="small" color={colors.textSoft}>
            {sold.length
              ? `${sold.length} ${sold.length === 1 ? 'person holds a ticket' : 'people hold tickets'}. They’ll see the event is cancelled. This can’t be undone.`
              : 'It disappears from Discover. This can’t be undone.'}
          </Txt>
          <Row>
            <Button title="Keep it" kind="secondary" style={{ flex: 1, minHeight: 44 }} onPress={() => setConfirmCancel(false)} />
            <Button
              title={cancelling ? 'Cancelling…' : 'Yes, cancel it'}
              disabled={cancelling}
              style={{ flex: 1, minHeight: 44, backgroundColor: colors.warn }}
              onPress={async () => {
                setCancelling(true);
                setCancelError(null);
                try {
                  await cancelEvent(event.id);
                  setConfirmCancel(false);
                } catch (e) {
                  setCancelError(e instanceof Error ? e.message : 'Could not cancel the event');
                } finally {
                  setCancelling(false);
                }
              }}
            />
          </Row>
          <ErrorText message={cancelError} />
        </Card>
      ) : null}
      <Row gap={space.sm}>
        <Stat label="Sold" value={`${sold.length} / ${capacity}`} />
        <Stat label="Sales" value={rand(gross) === 'Free' ? 'R0' : rand(gross)} />
        <Stat label="Your payout" value={rand(payout) === 'Free' ? 'R0' : rand(payout)} />
      </Row>

      {cancelled || ended ? null : (
      <Card highlight>
        <Row gap={10}>
          <Icon name="bolt" color={colors.accent} />
          <Txt variant="heading">Vibe Boost</Txt>
        </Row>
        {boosted ? (
          <Txt variant="small" color={colors.textSoft}>
            Boosted until {time(event.boostedUntil!)}. Your pin is bigger, you’re top of the list, and people nearby were notified.
          </Txt>
        ) : (
          <>
            <Txt variant="small" color={colors.textSoft}>
              Bigger pin, top of the list, and a push to people nearby.
            </Txt>
            <Row gap={space.sm}>
              {BOOST_OPTIONS.map((o, i) => {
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
              <View style={{ gap: space.sm }}>
                <Txt variant="small" color={colors.textSoft}>
                  Boost for {option.hours} hours at {rand(option.price)}? Prototype: no payment is taken.
                </Txt>
                <Row>
                  <Button title="Cancel" kind="secondary" style={{ flex: 1, minHeight: 48 }} onPress={() => setConfirming(false)} />
                  <Button
                    title={boosting ? 'Boosting…' : 'Confirm boost'}
                    disabled={boosting}
                    style={{ flex: 1, minHeight: 48 }}
                    onPress={async () => {
                      setBoosting(true);
                      setError(null);
                      try {
                        await boostEvent(event.id, option);
                        setConfirming(false);
                      } catch (e) {
                        setError(e instanceof Error ? e.message : 'Could not boost the event');
                      } finally {
                        setBoosting(false);
                      }
                    }}
                  />
                </Row>
                <ErrorText message={error} />
              </View>
            ) : (
              <Button title={`Boost for ${option.hours} hours · ${rand(option.price)}`} onPress={() => setConfirming(true)} style={{ minHeight: 48 }} />
            )}
          </>
        )}
      </Card>
      )}

      {cancelled || ended ? null : <DoorTeam event={event} />}

      <View style={{ gap: space.sm }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt variant="heading">Guest list</Txt>
          <Txt variant="small" color={colors.muted}>
            {sold.filter((t) => t.scannedAt).length} checked in
          </Txt>
        </Row>
        {sold.slice(0, 20).map((t) => (
          <View key={t.id} style={styles.guest}>
            <Txt variant="small" style={{ fontSize: 14, flex: 1 }} numberOfLines={1}>
              {t.holderName} · {event.tiers.find((x) => x.id === t.tierId)?.name}
            </Txt>
            <Txt variant="caption" color={t.scannedAt ? colors.good : colors.muted}>
              {t.scannedAt ? `In at ${time(t.scannedAt)}` : 'Not scanned'}
            </Txt>
          </View>
        ))}
        {sold.length === 0 ? (
          <Txt variant="small" color={colors.muted}>
            No tickets yet. Buy one from the Discover tab to see the guest list fill up.
          </Txt>
        ) : null}
      </View>

      {hasRatings ? (
        <Button title="See the vibe report" kind="outline" icon="star" onPress={() => router.push({ pathname: '/host/[id]/report', params: { id: event.id } })} />
      ) : null}
    </Screen>
  );
}

function DoorTeam({ event }: { event: VibeEvent }) {
  const { getDoorCode, resetDoorCode, doorTeam, removeDoorStaff } = useStore();
  const [code, setCode] = useState<string | null>(null);
  const [team, setTeam] = useState<DoorStaff[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let stop = false;
      Promise.all([getDoorCode(event.id), doorTeam(event.id)])
        .then(([c, t]) => {
          if (stop) return;
          setCode(c);
          setTeam(t);
        })
        .catch((e) => !stop && setError(e instanceof Error ? e.message : 'Could not load the door team'));
      return () => {
        stop = true;
      };
    }, [event.id, getDoorCode, doorTeam]),
  );

  const link = code ? appUrl(`/door/${event.id}?code=${code}`) : '';
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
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
            run(async () => {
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
            run(async () => {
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
        <View key={m.userId} style={styles.guest}>
          <Txt variant="small" style={{ fontSize: 14, flex: 1 }} numberOfLines={1}>
            {m.name} · joined {ago(m.joinedAt)}
          </Txt>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${m.name} from the door team`}
            hitSlop={8}
            disabled={busy}
            onPress={() =>
              run(async () => {
                await removeDoorStaff(event.id, m.userId);
                setTeam((t) => t.filter((x) => x.userId !== m.userId));
              })
            }
          >
            <Txt variant="caption" color={colors.warn}>
              Remove
            </Txt>
          </Pressable>
        </View>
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
  stat: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: space.md, gap: 4 },
  option: { flex: 1, minHeight: 64, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 2 },
  guest: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.sm, paddingVertical: 10, paddingHorizontal: 14 },
});
