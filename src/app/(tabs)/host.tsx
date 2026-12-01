import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { EventForm } from '@/components/EventForm';
import { Button, Cover, Screen, Txt } from '@/components/ui';
import type { VibeEvent } from '@/data/types';
import { when } from '@/lib/format';
import { useStore } from '@/lib/store';
import { colors, radius, space } from '@/theme';

function EventRow({ event, action, onPress }: { event: VibeEvent; action: string; onPress: () => void }) {
  const cancelled = event.status === 'cancelled';
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}>
      <Cover event={event} style={[styles.thumb, cancelled && { opacity: 0.5 }]} />
      <View style={{ flex: 1, gap: 3 }}>
        <Txt variant="label" style={{ fontSize: 15 }} numberOfLines={1}>
          {event.title}
        </Txt>
        <Txt variant="small" color={cancelled ? colors.warn : colors.muted}>
          {when(event.startsAt)} · {cancelled ? 'Cancelled' : event.category}
        </Txt>
      </View>
      <Txt variant="small" bold color={colors.accent}>
        {action}
      </Txt>
    </Pressable>
  );
}

export default function Host() {
  const { myEvents: mine, staffEvents, createEvent } = useStore();
  const [creating, setCreating] = useState(false);
  const now = Date.now();
  const doorWork = staffEvents.filter((e) => new Date(e.endsAt).getTime() > now && e.status !== 'cancelled');

  if (creating) {
    return (
      <EventForm
        title="Host an event"
        submitLabel="Publish event"
        busyLabel="Publishing…"
        onCancel={() => setCreating(false)}
        onSubmit={async (event) => {
          const created = await createEvent(event);
          setCreating(false);
          router.push({ pathname: '/host/[id]', params: { id: created.id } });
        }}
      />
    );
  }

  return (
    <Screen footer={<Button title="Host a new event" icon="plus" onPress={() => setCreating(true)} />}>
      <Txt variant="title" style={{ fontSize: 24 }}>
        Your events
      </Txt>
      {mine.map((ev) => (
        <EventRow key={ev.id} event={ev} action="Manage" onPress={() => router.push({ pathname: '/host/[id]', params: { id: ev.id } })} />
      ))}
      {mine.length === 0 ? <Txt color={colors.muted}>You haven’t hosted anything yet.</Txt> : null}

      {doorWork.length ? (
        <View style={{ gap: space.md, marginTop: space.md }}>
          <Txt variant="heading">You’re on the door for</Txt>
          {doorWork.map((ev) => (
            <EventRow key={ev.id} event={ev} action="Scan" onPress={() => router.push({ pathname: '/host/[id]/scanner', params: { id: ev.id } })} />
          ))}
        </View>
      ) : null}
    </Screen>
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
