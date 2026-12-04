import { ScrollView, View } from 'react-native';

import type { DayOption } from '@/lib/eventDraft';
import { colors, space } from '@/theme';
import { Chip, Field, Row, Txt } from '../ui';

type Props = {
  days: DayOption[];
  day: string;
  start: string;
  end: string;
  onDay: (key: string) => void;
  onStart: (value: string) => void;
  onEnd: (value: string) => void;
};

/** Date chips for the next two weeks, and start and end times. */
export function ScheduleFields({ days, day, start, end, onDay, onStart, onEnd }: Props) {
  return (
    <>
      <View style={{ gap: 6 }}>
        <Txt variant="small" color={colors.muted}>
          Date
        </Txt>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
          {days.map((d) => (
            <Chip key={d.key} label={d.label} selected={day === d.key} onPress={() => onDay(d.key)} />
          ))}
        </ScrollView>
      </View>
      <Row gap={space.md}>
        <Field label="Starts (HH:MM)" value={start} onChangeText={onStart} keyboardType="numbers-and-punctuation" />
        <Field label="Ends (HH:MM)" value={end} onChangeText={onEnd} keyboardType="numbers-and-punctuation" />
      </Row>
    </>
  );
}
