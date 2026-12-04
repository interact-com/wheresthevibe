import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { EventRow } from '@/components/EventRow';
import { Button, Chip, Row, Screen, Txt } from '@/components/ui';
import type { Ticket } from '@/data/types';
import { hasEnded, isCancelled } from '@/lib/domain';
import { when } from '@/lib/format';
import { useEvents, useTickets } from '@/lib/store';
import { colors, space } from '@/theme';

export default function Tickets() {
  const { tickets } = useTickets();
  const { getEvent } = useEvents();
  const [tab, setTab] = useState<'Upcoming' | 'Past'>('Upcoming');

  // One row per event, opening the first ticket of that event.
  const byEvent = new Map<string, Ticket[]>();
  for (const t of tickets) byEvent.set(t.eventId, [...(byEvent.get(t.eventId) ?? []), t]);
  const rows = [...byEvent.entries()]
    .map(([eventId, ts]) => ({ event: getEvent(eventId)!, tickets: ts }))
    .filter((r) => r.event && (tab === 'Past') === hasEnded(r.event))
    .sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt));

  return (
    <Screen>
      <Txt variant="title" style={{ fontSize: 24 }}>
        Tickets
      </Txt>
      <Row>
        <Chip label="Upcoming" selected={tab === 'Upcoming'} onPress={() => setTab('Upcoming')} />
        <Chip label="Past" selected={tab === 'Past'} onPress={() => setTab('Past')} />
      </Row>
      {rows.map(({ event, tickets: ts }) => (
        <EventRow
          key={event.id}
          event={event}
          action={isCancelled(event) ? 'View' : tab === 'Past' ? 'Rate' : 'Show QR'}
          detail={`${isCancelled(event) ? 'Cancelled · ' : ''}${when(event.startsAt)} · ${ts.length} ${ts.length === 1 ? 'ticket' : 'tickets'}`}
          onPress={() => router.push({ pathname: '/ticket/[id]', params: { id: ts[0]!.id } })}
        />
      ))}
      {rows.length === 0 ? (
        <View style={{ gap: space.md, paddingVertical: space.xl }}>
          <Txt color={colors.muted} style={{ textAlign: 'center' }}>
            {tab === 'Upcoming' ? 'No tickets yet. Find a vibe near you.' : 'Events you’ve been to show up here.'}
          </Txt>
          {tab === 'Upcoming' ? <Button title="Discover events" kind="outline" onPress={() => router.navigate('/')} /> : null}
        </View>
      ) : null}
    </Screen>
  );
}
