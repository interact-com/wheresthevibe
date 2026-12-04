import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';

import { ConfirmBox } from '@/components/ConfirmBox';
import { BoostCard } from '@/components/host/BoostCard';
import { DoorTeamCard } from '@/components/host/DoorTeamCard';
import { GuestList } from '@/components/host/GuestList';
import { SalesStats } from '@/components/host/SalesStats';
import { Banner, Button, CenterMessage, ErrorText, Header, Row, Screen } from '@/components/ui';
import type { Ticket } from '@/data/types';
import { hasEnded, isCancelled } from '@/lib/domain';
import { dayLabel, time } from '@/lib/format';
import { useDoor, useHosting } from '@/lib/store';
import { useEvent } from '@/lib/useEvent';
import { errorMessage } from '@/lib/errors';

/** The host's page for one event. Each card is its own component in components/host. */
export default function HostDashboard() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { ratingsFor, isMyEvent, cancelEvent } = useHosting();
  const { ticketsFor } = useDoor();
  const { event, loading } = useEvent(id);
  const [sold, setSold] = useState<Ticket[]>([]);
  const [hasRatings, setHasRatings] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  // Reload the guest list whenever this screen comes back into view (e.g. after scanning).
  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      let stop = false;
      Promise.all([ticketsFor(id), ratingsFor(id)])
        .then(([t, r]) => {
          if (stop) return;
          setSold(t);
          setHasRatings(r.length > 0);
        })
        .catch((e) => !stop && setError(errorMessage(e, 'Could not load the guest list')));
      return () => {
        stop = true;
      };
    }, [id, ticketsFor, ratingsFor]),
  );

  if (loading) return <CenterMessage title="Loading…" />;
  if (!event || !isMyEvent(event)) {
    return <CenterMessage title="Event not found" action={<Button title="Your events" onPress={() => router.replace('/host')} />} />;
  }
  const cancelled = isCancelled(event);
  const live = !cancelled && !hasEnded(event);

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
      ) : live ? (
        <Row>
          <Button title="Edit event" kind="secondary" style={{ flex: 1, minHeight: 44 }} onPress={() => router.push({ pathname: '/host/[id]/edit', params: { id: event.id } })} />
          <Button title="Cancel event" kind="secondary" style={{ flex: 1, minHeight: 44 }} onPress={() => setConfirmCancel(true)} />
        </Row>
      ) : null}
      {confirmCancel && !cancelled ? (
        <ConfirmBox
          danger
          title={`Cancel ${event.title}?`}
          message={
            sold.length
              ? `${sold.length} ${sold.length === 1 ? 'person holds a ticket' : 'people hold tickets'}. They’ll see the event is cancelled. This can’t be undone.`
              : 'It disappears from Discover. This can’t be undone.'
          }
          cancelLabel="Keep it"
          confirmLabel="Yes, cancel it"
          busyLabel="Cancelling…"
          onCancel={() => setConfirmCancel(false)}
          onConfirm={async () => {
            await cancelEvent(event.id);
            setConfirmCancel(false);
          }}
        />
      ) : null}
      <ErrorText message={error} />
      <SalesStats event={event} sold={sold} />
      {live ? <BoostCard event={event} /> : null}
      {live ? <DoorTeamCard event={event} /> : null}
      <GuestList event={event} tickets={sold} />
      {hasRatings ? (
        <Button title="See the vibe report" kind="outline" icon="star" onPress={() => router.push({ pathname: '/host/[id]/report', params: { id: event.id } })} />
      ) : null}
    </Screen>
  );
}
