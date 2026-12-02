import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { EventCard } from '@/components/EventCard';
import { EventMap } from '@/components/EventMap';
import { Icon } from '@/components/Icon';
import { Chip, IconButton, LogoMark, Row, Screen, Txt } from '@/components/ui';
import type { VibeEvent } from '@/data/types';
import { useStore } from '@/lib/store';
import { colors, fonts, radius, space } from '@/theme';

const FILTERS = ['All', 'Tonight', 'This weekend', 'Free', 'Party', 'Gaming', 'Home cell'] as const;
type Filter = (typeof FILTERS)[number];

function matches(e: VibeEvent, filter: Filter, query: string) {
  const q = query.trim().toLowerCase();
  if (q && !`${e.title} ${e.category} ${e.area} ${e.tags.join(' ')}`.toLowerCase().includes(q)) return false;
  const start = new Date(e.startsAt);
  const now = new Date();
  switch (filter) {
    case 'All':
      return true;
    case 'Tonight':
      return start.toDateString() === now.toDateString();
    case 'This weekend': {
      const day = start.getDay();
      const inWeek = start.getTime() - now.getTime() < 7 * 24 * 3600e3;
      return inWeek && (day === 5 || day === 6 || day === 0);
    }
    case 'Free':
      return e.tiers.some((t) => t.price === 0);
    default:
      return e.category === filter;
  }
}

export default function Discover() {
  const { nearbyEvents, isBoosted, getEvent, location, locationSource, locationStatus, locationAccuracyM, retryLocation, loading, refresh } = useStore();
  const [filter, setFilter] = useState<Filter>('All');
  const [query, setQuery] = useState('');
  const events = useMemo(() => nearbyEvents().filter((e) => matches(e, filter, query)), [nearbyEvents, filter, query]);

  return (
    <Screen scroll={false} contentStyle={{ padding: 0, paddingBottom: 0, gap: 0 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => refresh().catch(() => {})} tintColor={colors.accent} />}
      >
        <Row style={{ justifyContent: 'space-between' }}>
          <Row gap={10}>
            <LogoMark />
            <Txt variant="heading" style={{ fontSize: 20 }}>
              Where’z The Vibe
            </Txt>
          </Row>
          <IconButton name="bell" label="Notifications" onPress={() => router.push('/notifications')} />
        </Row>

        <View style={styles.search}>
          <Icon name="search" size={18} color={colors.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search parties, expos, home cells…"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Search events"
            style={styles.searchInput}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
          {FILTERS.map((f) => (
            <Chip key={f} label={f} selected={filter === f} onPress={() => setFilter(f)} />
          ))}
        </ScrollView>

        {locationSource === 'default' ? (
          <View style={styles.locationNote}>
            <Icon name="pin" size={18} color={colors.warn} />
            <Txt variant="small" color={colors.textSoft} style={{ flex: 1 }}>
              {locationStatus === 'locating'
                ? 'Finding your location…'
                : locationStatus === 'denied'
                  ? 'Location is off, so you’re seeing Braamfontein. Allow location for this site in your browser or phone settings, then tap Try again.'
                  : 'Couldn’t get your location, so you’re seeing Braamfontein.'}
            </Txt>
            {locationStatus === 'locating' ? null : (
              <Pressable accessibilityRole="button" onPress={retryLocation} hitSlop={8}>
                <Txt variant="small" bold color={colors.accent}>
                  Try again
                </Txt>
              </Pressable>
            )}
          </View>
        ) : locationAccuracyM != null && locationAccuracyM > 1500 ? (
          <View style={styles.locationNote}>
            <Icon name="pin" size={18} color={colors.warn} />
            <Txt variant="small" color={colors.textSoft} style={{ flex: 1 }}>
              Your location is approximate (within about {Math.round(locationAccuracyM / 1000)} km), so distances may be off. A phone with GPS on is more precise.
            </Txt>
          </View>
        ) : null}

        <EventMap
          events={events}
          center={location}
          isBoosted={(id) => {
            const e = getEvent(id);
            return !!e && isBoosted(e);
          }}
          onPressEvent={(id) => router.push({ pathname: '/event/[id]', params: { id } })}
        />

        <Row style={{ justifyContent: 'space-between' }}>
          <Txt variant="heading">Near you</Txt>
          <Txt variant="small" color={colors.muted}>
            {events.length} {events.length === 1 ? 'event' : 'events'}
          </Txt>
        </Row>
        {events.map((e) => (
          <EventCard key={e.id} event={e} />
        ))}
        {events.length === 0 ? (
          <Txt color={colors.muted} style={{ textAlign: 'center', paddingVertical: space.xl }}>
            {loading
              ? 'Loading events…'
              : filter === 'All' && !query
                ? 'No events near you yet. Host the first one from the Host tab.'
                : 'No vibes match that yet. Try another filter.'}
          </Txt>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.xl, gap: space.md, paddingBottom: space.xxl * 2 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
  },
  locationNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: space.md,
    backgroundColor: colors.warnTint,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: '#4A3418',
  },
  searchInput: { flex: 1, color: colors.text, fontFamily: fonts.body, fontSize: 15 },
});
