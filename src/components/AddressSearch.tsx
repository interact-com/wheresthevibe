import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { distanceKm, type LatLng } from '@/lib/geo';
import { searchAddresses, type Place } from '@/lib/geocode';
import { colors, fonts, radius, space } from '@/theme';
import { Icon } from './Icon';
import { Txt } from './ui';

type Props = {
  label: string;
  value: string;
  /** The host typed. */
  onChange: (text: string) => void;
  /**
   * A place to put the pin on. `picked`: chosen from the list. `best-match`: the host typed an
   * address and moved on without choosing, so we used the top match.
   */
  onPlace: (place: Place, how: 'picked' | 'best-match') => void;
  /** Results near here come first. */
  near: LatLng;
};

const DEBOUNCE_MS = 350;

const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * Only jump to a match the host didn't choose when it's clearly what they typed (every word of
 * the match is in their text, e.g. "60 Long Street" for "60 long street cape town") or it's
 * close by. Otherwise a venue name like "My place" could throw the pin across the country.
 */
function isConfidentMatch(query: string, place: Place, near: LatLng) {
  const typed = new Set(words(query));
  const title = words(place.title);
  return (title.length > 0 && title.every((w) => typed.has(w))) || distanceKm(near, place) < 30;
}

/** Venue / address field with suggestions as you type. */
export function AddressSearch({ label, value, onChange, onPlace, near }: Props) {
  const [results, setResults] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [state, setState] = useState<'idle' | 'searching' | 'none' | 'error'>('idle');
  // True while the text came from typing and hasn't been matched to a place yet.
  const unresolved = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const request = useRef<AbortController | null>(null);
  const latest = useRef({ value, near, results, onPlace });
  latest.current = { value, near, results, onPlace };

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      request.current?.abort();
    },
    [],
  );

  const search = useCallback(async (query: string) => {
    request.current?.abort();
    const ctrl = new AbortController();
    request.current = ctrl;
    setState('searching');
    try {
      const found = await searchAddresses(query, latest.current.near, ctrl.signal);
      if (ctrl.signal.aborted) return [];
      setResults(found);
      setState(found.length ? 'idle' : 'none');
      return found;
    } catch {
      if (!ctrl.signal.aborted) {
        setResults([]);
        setState('error');
      }
      return [];
    }
  }, []);

  const type = (text: string) => {
    onChange(text);
    unresolved.current = true;
    setOpen(true);
    clearTimeout(timer.current);
    if (text.trim().length < 3) {
      request.current?.abort();
      setResults([]);
      setState('idle');
      return;
    }
    timer.current = setTimeout(() => search(text), DEBOUNCE_MS);
  };

  const pick = (place: Place) => {
    unresolved.current = false;
    clearTimeout(timer.current);
    request.current?.abort();
    setOpen(false);
    setResults([]);
    setState('idle');
    onPlace(place, 'picked');
  };

  // Typed an address and moved on without choosing: put the pin on the best match.
  const settle = () => {
    // Wait a moment so a tap on a suggestion (which also ends typing) wins.
    setTimeout(async () => {
      if (!unresolved.current) return;
      const { value: text, results: shown } = latest.current;
      if (text.trim().length < 3) return;
      clearTimeout(timer.current);
      const best = shown[0] ?? (await search(text))[0];
      if (!best || !unresolved.current || !isConfidentMatch(text, best, latest.current.near)) return;
      unresolved.current = false;
      setOpen(false);
      latest.current.onPlace(best, 'best-match');
    }, 250);
  };

  const showList = open && (results.length > 0 || state !== 'idle');

  return (
    <View style={{ gap: 6 }}>
      <Txt variant="small" color={colors.muted}>
        {label}
      </Txt>
      <View style={[styles.inputRow, focused && { borderColor: colors.accent }]}>
        <Icon name="search" size={18} color={colors.muted} />
        <TextInput
          value={value}
          onChangeText={type}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            settle();
          }}
          onSubmitEditing={settle}
          returnKeyType="search"
          placeholder="Search a venue or street address"
          placeholderTextColor={colors.muted}
          accessibilityLabel={label}
          autoComplete="off"
          autoCorrect={false}
          maxLength={120}
          style={styles.input}
        />
      </View>
      {showList ? (
        <View style={styles.list} accessibilityLabel="Address suggestions">
          {results.map((p, i) => (
            <Pressable
              key={`${p.latitude},${p.longitude},${i}`}
              accessibilityRole="button"
              accessibilityLabel={`${p.title}, ${p.detail}`}
              onPress={() => pick(p)}
              style={({ pressed }) => [styles.option, i > 0 && styles.optionBorder, pressed && { backgroundColor: colors.surfaceAlt }]}
            >
              <Icon name="pin" size={18} color={colors.accent} />
              <View style={{ flex: 1 }}>
                <Txt variant="small" style={{ fontSize: 14 }} numberOfLines={1}>
                  {p.title}
                </Txt>
                {p.detail ? (
                  <Txt variant="caption" color={colors.muted} numberOfLines={1}>
                    {p.detail}
                  </Txt>
                ) : null}
              </View>
            </Pressable>
          ))}
          {state === 'searching' && results.length === 0 ? <Note text="Searching…" /> : null}
          {state === 'none' ? <Note text="No matches. Add the suburb or city, or place the pin on the map." /> : null}
          {state === 'error' ? <Note text="Address search isn’t available right now. Place the pin on the map instead." /> : null}
        </View>
      ) : null}
    </View>
  );
}

function Note({ text }: { text: string }) {
  return (
    <Txt variant="small" color={colors.muted} style={{ padding: space.md }}>
      {text}
    </Txt>
  );
}

const styles = StyleSheet.create({
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: 14,
  },
  // The row shows focus, so no second outline around the text box on the web.
  input: { flex: 1, minHeight: 46, color: colors.text, fontFamily: fonts.body, fontSize: 15, outlineStyle: 'none' } as object,
  list: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: space.md, paddingVertical: 10, minHeight: 52 },
  optionBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
});
