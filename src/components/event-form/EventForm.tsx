import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { CATEGORIES, TICKET_COMMISSION } from '@/config';
import type { Category, VibeEvent } from '@/data/types';
import { buildSchedule, dayOptions, tierDraftsFrom, tierInputs, tiersProblem, type TierDraft } from '@/lib/eventDraft';
import { dayKey, parseTime, time } from '@/lib/format';
import { useHosting, type CoverPhoto, type NewEvent } from '@/lib/store';
import { useAsyncAction } from '@/lib/useAsyncAction';
import { colors } from '@/theme';
import { Button, Chip, ErrorText, Field, Row, Screen, Txt } from '../ui';
import { LocationFields, PinWarningBox } from './LocationFields';
import { PhotoField } from './PhotoField';
import { ScheduleFields } from './ScheduleFields';
import { TierEditor } from './TierEditor';
import { useEventLocation } from './useEventLocation';

const COVERS = ['#2A4544', '#2A2D3F', '#3A2E44', '#44342A', '#2E3A2A'];

type Props = {
  title: string;
  /** When editing. */
  initial?: VibeEvent;
  submitLabel: string;
  busyLabel: string;
  onSubmit: (event: NewEvent) => Promise<void>;
  onCancel: () => void;
};

/** Create or edit an event. Each part of the form is its own component in this folder. */
export function EventForm({ title: heading, initial, submitLabel, busyLabel, onSubmit, onCancel }: Props) {
  const { myEvents, uploadCover } = useHosting();
  const days = useMemo(() => dayOptions(initial?.startsAt), [initial?.startsAt]);
  const loc = useEventLocation(initial);
  const { run, busy: saving, error, setError } = useAsyncAction('Could not save the event');

  const [title, setTitle] = useState(initial?.title ?? '');
  const [day, setDay] = useState(initial ? dayKey(new Date(initial.startsAt)) : days[0]!.key);
  const [start, setStart] = useState(initial ? time(initial.startsAt) : '18:00');
  const [end, setEnd] = useState(initial ? time(initial.endsAt) : '23:00');
  const [category, setCategory] = useState<Category>(initial?.category ?? 'Party');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [tiers, setTiers] = useState<TierDraft[]>(() => tierDraftsFrom(initial));
  const [coverUrl, setCoverUrl] = useState(initial?.coverUrl);
  const [photo, setPhoto] = useState<CoverPhoto | null>(null);

  const coverColor = initial?.coverColor ?? COVERS[myEvents.length % COVERS.length]!;
  const tierProblem = tiersProblem(tiers, initial?.tiers);
  const valid = title.trim().length > 2 && !!loc.venue.trim() && !!parseTime(start) && !!parseTime(end) && !tierProblem;

  const submit = () =>
    run(async () => {
      const schedule = buildSchedule(days.find((d) => d.key === day)!.date, start, end);
      if ('error' in schedule) throw new Error(schedule.error);
      const pinCheck = await loc.checkPin();
      if (pinCheck === 'warned') return;
      if (pinCheck) throw new Error(pinCheck);

      await onSubmit({
        title: title.trim(),
        category,
        tags: initial?.tags.length ? [category, ...initial.tags.filter((t) => t !== initial.category && t !== category)] : [category],
        startsAt: schedule.startsAt.toISOString(),
        endsAt: schedule.endsAt.toISOString(),
        venueName: loc.venue.trim(),
        area: loc.area.trim(),
        latitude: loc.pin.latitude,
        longitude: loc.pin.longitude,
        description: description.trim() || 'More details coming soon.',
        tiers: tierInputs(tiers),
        coverColor,
        coverUrl: photo ? await uploadCover(photo) : coverUrl,
      });
    });

  return (
    <Screen
      footer={
        <>
          <Txt variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
            We take {Math.round(TICKET_COMMISSION * 100)}% of ticket sales. Free events cost nothing.
          </Txt>
          <PinWarningBox loc={loc} />
          <ErrorText message={error ?? (title && loc.venue ? tierProblem : null)} />
          <Button title={saving ? busyLabel : submitLabel} disabled={!valid || saving} onPress={submit} />
        </>
      }
    >
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt variant="title" style={{ fontSize: 24 }}>
          {heading}
        </Txt>
        <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={8}>
          <Txt variant="small" color={colors.accent}>
            Cancel
          </Txt>
        </Pressable>
      </Row>

      <PhotoField
        coverColor={coverColor}
        savedUrl={coverUrl}
        photo={photo}
        onPick={setPhoto}
        onRemove={() => {
          setPhoto(null);
          setCoverUrl(undefined);
        }}
        onError={setError}
      />
      <Field label="Event name" value={title} onChangeText={setTitle} placeholder="e.g. Rooftop Sundowner" maxLength={120} />
      <ScheduleFields days={days} day={day} start={start} end={end} onDay={setDay} onStart={setStart} onEnd={setEnd} />
      <LocationFields loc={loc} />

      <View style={{ gap: 6 }}>
        <Txt variant="small" color={colors.muted}>
          Type of vibe
        </Txt>
        <Row style={{ flexWrap: 'wrap' }}>
          {CATEGORIES.map((c) => (
            <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(c)} />
          ))}
        </Row>
      </View>

      <TierEditor tiers={tiers} onChange={setTiers} />
      <Field label="Description" value={description} onChangeText={setDescription} placeholder="What should people expect?" multiline maxLength={2000} />
    </Screen>
  );
}
