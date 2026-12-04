import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { pickCoverPhoto } from '@/lib/photo';
import type { CoverPhoto } from '@/lib/store';
import { colors, radius, space } from '@/theme';
import { Icon } from '../Icon';
import { Cover, Txt } from '../ui';
import { errorMessage } from '@/lib/errors';

type Props = {
  coverColor: string;
  /** The photo already saved, if any. */
  savedUrl?: string;
  /** A newly picked photo (not uploaded yet). */
  photo: CoverPhoto | null;
  onPick: (photo: CoverPhoto) => void;
  onRemove: () => void;
  onError: (message: string) => void;
};

/** The cover photo: tap to pick, "Change photo" and "Remove photo". */
export function PhotoField({ coverColor, savedUrl, photo, onPick, onRemove, onError }: Props) {
  const [picking, setPicking] = useState(false);
  const shown = photo?.uri ?? savedUrl;

  const choose = async () => {
    setPicking(true);
    try {
      const picked = await pickCoverPhoto();
      if (picked) onPick(picked);
    } catch (err) {
      onError(errorMessage(err, 'Could not open that photo'));
    } finally {
      setPicking(false);
    }
  };

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={shown ? 'Change the cover photo' : 'Add a cover photo'} onPress={choose} disabled={picking}>
        <Cover event={{ coverColor, coverUrl: shown }} style={[styles.cover, !shown && styles.coverEmpty]}>
          {shown ? (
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
      {shown ? (
        <Pressable accessibilityRole="button" onPress={onRemove} style={{ alignSelf: 'flex-start', marginTop: -space.sm }} hitSlop={8}>
          <Txt variant="small" color={colors.muted}>
            Remove photo
          </Txt>
        </Pressable>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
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
});
