import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { EventForm } from '@/components/event-form/EventForm';
import { EventRow } from '@/components/EventRow';
import { Button, Screen, Txt } from '@/components/ui';
import { isUpcoming } from '@/lib/domain';
import { useDoor, useHosting } from '@/lib/store';
import { colors, space } from '@/theme';

export default function Host() {
  const { myEvents: mine, createEvent } = useHosting();
  const { staffEvents } = useDoor();
  const [creating, setCreating] = useState(false);
  const doorWork = staffEvents.filter((e) => isUpcoming(e));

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
