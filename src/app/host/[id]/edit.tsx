import { router, useLocalSearchParams } from 'expo-router';

import { EventForm } from '@/components/event-form/EventForm';
import { Button, CenterMessage } from '@/components/ui';
import { isCancelled } from '@/lib/domain';
import { useHosting } from '@/lib/store';
import { useEvent } from '@/lib/useEvent';

export default function EditEvent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { updateEvent, isMyEvent } = useHosting();
  const { event, loading } = useEvent(id);
  const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/host/[id]', params: { id: id! } }));

  if (loading) return <CenterMessage title="Loading…" />;
  if (!event || !isMyEvent(event)) {
    return <CenterMessage title="Event not found" action={<Button title="Your events" onPress={() => router.replace('/host')} />} />;
  }
  if (isCancelled(event)) {
    return <CenterMessage title="This event is cancelled" body="Cancelled events can’t be edited." action={<Button title="Back" onPress={back} />} />;
  }
  return (
    <EventForm
      title="Edit event"
      initial={event}
      submitLabel="Save changes"
      busyLabel="Saving…"
      onCancel={back}
      onSubmit={async (changes) => {
        await updateEvent(event.id, changes);
        back();
      }}
    />
  );
}
