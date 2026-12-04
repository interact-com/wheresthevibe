import { View } from 'react-native';

import { useAsyncAction } from '@/lib/useAsyncAction';
import { colors, space } from '@/theme';
import { Button, Card, ErrorText, Row, Txt } from './ui';

type Props = {
  title?: string;
  message: string;
  confirmLabel: string;
  busyLabel: string;
  cancelLabel?: string;
  /** Red confirm button, for things that can't be undone. */
  danger?: boolean;
  onConfirm: () => Promise<void>;
  onCancel: () => void;
};

/**
 * "Are you sure?" inside the page. Browsers in some apps block pop-up confirms, so every
 * confirmation in the app uses this instead.
 */
export function ConfirmBox({ title, message, confirmLabel, busyLabel, cancelLabel = 'Cancel', danger, onConfirm, onCancel }: Props) {
  const { run, busy, error } = useAsyncAction();
  const body = (
    <>
      {title ? <Txt variant="label">{title}</Txt> : null}
      <Txt variant="small" color={colors.textSoft}>
        {message}
      </Txt>
      <Row>
        <Button title={cancelLabel} kind="secondary" style={{ flex: 1, minHeight: 44 }} onPress={onCancel} />
        <Button
          title={busy ? busyLabel : confirmLabel}
          disabled={busy}
          style={[{ flex: 1, minHeight: 44 }, danger && { backgroundColor: colors.warn }]}
          onPress={() => run(onConfirm)}
        />
      </Row>
      <ErrorText message={error} />
    </>
  );
  return danger ? <Card style={{ borderColor: colors.warn }}>{body}</Card> : <View style={{ gap: space.sm }}>{body}</View>;
}
