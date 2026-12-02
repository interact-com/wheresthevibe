import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { TICKET_COMMISSION } from '@/data/sample';
import type { Category, VibeEvent } from '@/data/types';
import type { LatLng } from '@/lib/geo';
import { addressAt, matchesTyped, searchAddresses, type Place } from '@/lib/geocode';
import { km } from '@/lib/format';
import { distanceKm } from '@/lib/geo';
import { pickCoverPhoto } from '@/lib/photo';
import { useStore, type CoverPhoto, type NewEvent } from '@/lib/store';
import { colors, fonts, radius, space } from '@/theme';
import { Icon } from './Icon';
import { AddressSearch } from './AddressSearch';
import { PinPicker } from './PinPicker';
import { Button, Chip, Cover, ErrorText, Row, Screen, Txt } from './ui';

const CATEGORIES: Category[] = ['Party', 'House party', 'Home cell', 'Gaming', 'Umsebenzi', 'Food & markets', 'Comedy', 'Sport'];
const COVERS = ['#2A4544', '#2A2D3F', '#3A2E44', '#44342A', '#2E3A2A'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MAX_TIERS = 5;

const pad = (n: number) => String(n).padStart(2, '0');
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hhmm = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function parseTime(value: string) {
  const m = /^(\d{1,2}):?(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? { h, min } : null;
}

/** The next two weeks, plus the event's current day when editing something further out. */
function dayOptions(current?: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    return d;
  });
  if (current) {
    const d = new Date(current);
    d.setHours(0, 0, 0, 0);
    if (!days.some((x) => dayKey(x) === dayKey(d))) days.unshift(d);
  }
  return days.map((d) => {
    const diff = Math.round((d.getTime() - today.getTime()) / 86400e3);
    const label = diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
    return { key: dayKey(d), label, date: d };
  });
}

type TierDraft = { key: string; id: string; name: string; price: string; capacity: string; sold: number };

let nextKey = 0;
const newTier = (name = 'General'): TierDraft => ({ key: `new-${nextKey++}`, id: '', name, price: '0', capacity: '100', sold: 0 });

export function Field({ label, style, ...input }: TextInputProps & { label: string }) {
  return (
    <View style={[{ gap: 6, flex: 1 }, style]}>
      <Txt variant="small" color={colors.muted}>
        {label}
      </Txt>
      <TextInput
        placeholderTextColor={colors.muted}
        accessibilityLabel={label}
        {...input}
        style={[styles.input, input.editable === false && { opacity: 0.5 }, input.multiline && { minHeight: 96, textAlignVertical: 'top' }]}
      />
    </View>
  );
}

type Props = {
  title: string;
  /** When editing. */
  initial?: VibeEvent;
  submitLabel: string;
  busyLabel: string;
  onSubmit: (event: NewEvent) => Promise<void>;
  onCancel: () => void;
};

export function EventForm({ title: heading, initial, submitLabel, busyLabel, onSubmit, onCancel }: Props) {
  const { location, locationSource, myEvents, uploadCover } = useStore();
  const days = useMemo(() => dayOptions(initial?.startsAt), [initial?.startsAt]);

  const [title, setTitle] = useState(initial?.title ?? '');
  const [day, setDay] = useState(initial ? dayKey(new Date(initial.startsAt)) : days[0]!.key);
  const [start, setStart] = useState(initial ? hhmm(initial.startsAt) : '18:00');
  const [end, setEnd] = useState(initial ? hhmm(initial.endsAt) : '23:00');
  const [venue, setVenue] = useState(initial?.venueName ?? '');
  const [area, setArea] = useState(initial?.area ?? '');
  const [pin, setPinState] = useState<LatLng>(initial ? { latitude: initial.latitude, longitude: initial.longitude } : location);
  const pinMoved = useRef(!!initial);
  // Set when the host checked the pin against the address and chose to keep it.
  const pinConfirmed = useRef(false);
  const [pinWarning, setPinWarning] = useState<{ place: Place; km: number } | null>(null);
  const setPin = (next: LatLng) => {
    pinMoved.current = true;
    pinConfirmed.current = false;
    setPinWarning(null);
    setPinState(next);
  };
  // A new event starts where you are: follow your location until you place the pin yourself.
  useEffect(() => {
    if (!pinMoved.current) setPinState(location);
  }, [location]);

  // The address text follows the pin while it came from search or the map. Once the host
  // types their own (e.g. a venue name), moving the pin only offers the address instead.
  const venueFromMap = useRef(!initial);
  const areaFromMap = useRef(!initial?.area);
  const [pinAddress, setPinAddress] = useState<Place | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const lookup = useRef<AbortController | null>(null);
  useEffect(() => () => lookup.current?.abort(), []);

  const applyPlace = (place: Place, withText = true) => {
    if (withText) {
      setVenue(place.address);
      venueFromMap.current = true;
    }
    if (place.area && (areaFromMap.current || !area.trim())) {
      setArea(place.area);
      areaFromMap.current = true;
    }
    setPinAddress(null);
  };

  /** The host put the pin somewhere (tap, drag or "Use my location"): find the address there. */
  const movePin = async (next: LatLng) => {
    setPin(next);
    lookup.current?.abort();
    const ctrl = new AbortController();
    lookup.current = ctrl;
    setLookingUp(true);
    try {
      const place = await addressAt(next, ctrl.signal);
      if (ctrl.signal.aborted || !place) return;
      if (venueFromMap.current || !venue.trim()) applyPlace(place);
      else setPinAddress(place);
    } catch {
      // No address lookup: the pin still counts, the host keeps their text.
    } finally {
      if (!ctrl.signal.aborted) setLookingUp(false);
    }
  };
  const [category, setCategory] = useState<Category>(initial?.category ?? 'Party');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [tiers, setTiers] = useState<TierDraft[]>(
    initial?.tiers.length
      ? initial.tiers.map((t) => ({
          key: t.id,
          id: t.id,
          name: t.name,
          price: String(t.price),
          capacity: String(t.capacity),
          sold: t.sold ?? 0,
        }))
      : [newTier()],
  );
  const [coverUrl, setCoverUrl] = useState(initial?.coverUrl);
  const [photo, setPhoto] = useState<CoverPhoto | null>(null);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const coverColor = initial?.coverColor ?? COVERS[myEvents.length % COVERS.length]!;
  const s = parseTime(start);
  const e = parseTime(end);
  const tierProblem = tiers
    .map((t) => {
      const cap = Number(t.capacity || 0);
      if (!t.name.trim()) return 'Give every ticket type a name.';
      if (cap < 1) return `“${t.name}” needs at least 1 ticket.`;
      if (cap < t.sold) return `${t.sold} “${t.name}” tickets are already taken, so it can’t go below that.`;
      return null;
    })
    .find(Boolean);
  const valid = title.trim().length > 2 && !!venue.trim() && !!s && !!e && tiers.length > 0 && !tierProblem;

  const updateTier = (key: string, patch: Partial<TierDraft>) => setTiers((all) => all.map((t) => (t.key === key ? { ...t, ...patch } : t)));

  const choosePhoto = async () => {
    setPicking(true);
    setError(null);
    try {
      const picked = await pickCoverPhoto();
      if (picked) setPhoto(picked);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open that photo');
    } finally {
      setPicking(false);
    }
  };

  const submit = async () => {
    if (!valid || !s || !e) return;
    const chosen = days.find((d) => d.key === day)!.date;
    const startsAt = new Date(chosen);
    startsAt.setHours(s.h, s.min, 0, 0);
    const endsAt = new Date(startsAt);
    endsAt.setHours(e.h, e.min, 0, 0);
    if (endsAt <= startsAt) endsAt.setDate(endsAt.getDate() + 1); // runs past midnight
    if (endsAt.getTime() < Date.now()) {
      setError('That time has already passed. Pick a later time or another day.');
      return;
    }
    // Precision: the pin must be where the address says.
    if (!pinMoved.current && locationSource !== 'device') {
      setError('Place the map pin: search the address above, or tap the map where the event is.');
      return;
    }
    setSaving(true);
    setError(null);
    if (!venueFromMap.current && !pinConfirmed.current) {
      // The host typed the address themselves: check the pin is actually there.
      try {
        const query = [venue.trim(), area.trim()].filter(Boolean).join(', ');
        const [match] = await searchAddresses(query, pin);
        const km = match ? distanceKm(pin, match) : 0;
        if (match && km > 2 && matchesTyped(query, match)) {
          setPinWarning({ place: match, km });
          setSaving(false);
          return;
        }
      } catch {
        // Address search unavailable: don't block saving.
      }
    }
    try {
      const url = photo ? await uploadCover(photo) : coverUrl;
      await onSubmit({
        title: title.trim(),
        category,
        tags: initial?.tags.length ? [category, ...initial.tags.filter((t) => t !== initial.category && t !== category)] : [category],
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        venueName: venue.trim(),
        area: area.trim(),
        latitude: pin.latitude,
        longitude: pin.longitude,
        description: description.trim() || 'More details coming soon.',
        tiers: tiers.map((t) => ({ id: t.id, name: t.name.trim(), price: Number(t.price || 0), capacity: Number(t.capacity || 0) })),
        coverColor,
        coverUrl: url,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the event');
    } finally {
      setSaving(false);
    }
  };

  const shownCover = photo?.uri ?? coverUrl;

  return (
    <Screen
      footer={
        <>
          <Txt variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
            We take {Math.round(TICKET_COMMISSION * 100)}% of ticket sales. Free events cost nothing.
          </Txt>
          {pinWarning ? (
            <View style={styles.warning} accessibilityRole="alert">
              <Txt variant="small" color={colors.text}>
                The map pin is {km(pinWarning.km)} from “{pinWarning.place.address}
                {pinWarning.place.area ? `, ${pinWarning.place.area}` : ''}”. Guests use the pin for distance and directions.
              </Txt>
              <Row>
                <Button
                  title="Move pin there"
                  style={{ flex: 1, minHeight: 44 }}
                  onPress={() => {
                    setPin(pinWarning.place);
                    if (pinWarning.place.area && !area.trim()) setArea(pinWarning.place.area);
                  }}
                />
                <Button
                  title="Pin is right"
                  kind="secondary"
                  style={{ flex: 1, minHeight: 44 }}
                  onPress={() => {
                    pinConfirmed.current = true;
                    setPinWarning(null);
                  }}
                />
              </Row>
            </View>
          ) : null}
          <ErrorText message={error ?? (title && venue ? (tierProblem ?? null) : null)} />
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

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={shownCover ? 'Change the cover photo' : 'Add a cover photo'}
        onPress={choosePhoto}
        disabled={picking}
      >
        <Cover event={{ coverColor, coverUrl: shownCover }} style={[styles.cover, !shownCover && styles.coverEmpty]}>
          {shownCover ? (
            <View style={styles.coverAction}>
              <Icon name="image" size={16} color={colors.text} />
              <Txt variant="caption" bold>
                {picking ? 'Opening…' : 'Change photo'}
              </Txt>
            </View>
          ) : (
            <>
              <Icon name="image" size={26} color={colors.muted} />
              <Txt variant="small" color={colors.muted}>
                {picking ? 'Opening your photos…' : 'Add a cover photo'}
              </Txt>
            </>
          )}
        </Cover>
      </Pressable>
      {shownCover ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setPhoto(null);
            setCoverUrl(undefined);
          }}
          style={{ alignSelf: 'flex-start', marginTop: -space.sm }}
          hitSlop={8}
        >
          <Txt variant="small" color={colors.muted}>
            Remove photo
          </Txt>
        </Pressable>
      ) : null}

      <Field label="Event name" value={title} onChangeText={setTitle} placeholder="e.g. Rooftop Sundowner" maxLength={120} />

      <View style={{ gap: 6 }}>
        <Txt variant="small" color={colors.muted}>
          Date
        </Txt>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
          {days.map((d) => (
            <Chip key={d.key} label={d.label} selected={day === d.key} onPress={() => setDay(d.key)} />
          ))}
        </ScrollView>
      </View>
      <Row gap={space.md}>
        <Field label="Starts (HH:MM)" value={start} onChangeText={setStart} keyboardType="numbers-and-punctuation" />
        <Field label="Ends (HH:MM)" value={end} onChangeText={setEnd} keyboardType="numbers-and-punctuation" />
      </Row>

      <AddressSearch
        label="Venue or address"
        value={venue}
        near={pin}
        onChange={(text) => {
          setVenue(text);
          venueFromMap.current = false;
          setPinAddress(null);
        }}
        onPlace={(place, how) => {
          lookup.current?.abort();
          setLookingUp(false);
          setPin(place);
          // A picked suggestion fills in the address; a typed address the host moved on from stays as they wrote it.
          applyPlace(place, how === 'picked');
        }}
      />
      <Field
        label="Area or suburb"
        value={area}
        onChangeText={(text) => {
          setArea(text);
          areaFromMap.current = false;
        }}
        placeholder="e.g. Braamfontein"
        maxLength={80}
      />
      <View style={{ gap: 6 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt variant="small" color={colors.muted}>
            Map pin · tap the map or drag the pin to move it
          </Txt>
          <Pressable accessibilityRole="button" onPress={() => movePin(location)} hitSlop={8}>
            <Txt variant="small" color={colors.accent}>
              Use my location
            </Txt>
          </Pressable>
        </Row>
        <PinPicker value={pin} onChange={movePin} />
        {lookingUp ? (
          <Txt variant="caption" color={colors.muted}>
            Finding the address at the pin…
          </Txt>
        ) : pinAddress ? (
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <Txt variant="caption" color={colors.textSoft} style={{ flex: 1 }}>
              At the pin: {pinAddress.address}
              {pinAddress.area ? `, ${pinAddress.area}` : ''}
            </Txt>
            <Pressable accessibilityRole="button" onPress={() => applyPlace(pinAddress)} hitSlop={8}>
              <Txt variant="caption" bold color={colors.accent}>
                Use this address
              </Txt>
            </Pressable>
          </Row>
        ) : null}
      </View>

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
                  onPress={() => setTiers((all) => all.filter((x) => x.key !== t.key))}
                  hitSlop={8}
                >
                  <Txt variant="small" color={colors.muted}>
                    Remove
                  </Txt>
                </Pressable>
              ) : null}
            </Row>
            <Field label="Name" value={t.name} onChangeText={(v) => updateTier(t.key, { name: v })} placeholder="e.g. General, VIP" maxLength={60} />
            <Row gap={space.md}>
              <Field
                label="Price (R, 0 = free)"
                value={t.price}
                editable={t.sold === 0}
                onChangeText={(v) => updateTier(t.key, { price: v.replace(/[^0-9]/g, '') })}
                keyboardType="number-pad"
              />
              <Field
                label="How many"
                value={t.capacity}
                onChangeText={(v) => updateTier(t.key, { capacity: v.replace(/[^0-9]/g, '') })}
                keyboardType="number-pad"
              />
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
            onPress={() => setTiers((all) => [...all, newTier(all.length === 1 ? 'VIP' : '')])}
          />
        ) : null}
      </View>

      <Field
        label="Description"
        value={description}
        onChangeText={setDescription}
        placeholder="What should people expect?"
        multiline
        maxLength={2000}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 48,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 15,
  },
  cover: { height: 160, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', gap: space.sm },
  coverEmpty: { backgroundColor: colors.surfaceAlt, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#3A3F3F' },
  coverAction: {
    position: 'absolute',
    right: space.md,
    bottom: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(14,15,15,0.75)',
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  warning: { gap: space.sm, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.warn, backgroundColor: colors.warnTint },
  tier: { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: space.md, gap: space.sm },
});
