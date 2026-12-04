import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Chip, ErrorText, Field, LogoMark, Row, Screen, TextBox, Txt } from '@/components/ui';
import { canReadClipboard, CODE_LENGTH, codeFromClipboard, useCodeFromClipboardOnReturn } from '@/lib/otp';
import { useAuth } from '@/lib/store';
import { useAsyncAction } from '@/lib/useAsyncAction';
import { colors, space } from '@/theme';

const INTERESTS = ['Amapiano', 'Hip hop', 'Gaming', 'Home cell', 'Food & markets', 'House parties', 'Comedy', 'Sport'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
type Step = 'email' | 'code' | 'profile';

export default function Onboarding() {
  const store = useAuth();
  const [step, setStep] = useState<Step>(store.needsProfile ? 'profile' : 'email');
  const [email, setEmail] = useState(store.email ?? '');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>(store.interests);
  const { run, busy, error, setError } = useAsyncAction();

  // Signed in (code or magic link) but no profile yet → go to the profile step.
  useEffect(() => {
    if (store.needsProfile) {
      setStep('profile');
      setName((n) => n || store.userName);
    }
  }, [store.needsProfile, store.userName]);

  // ---- Code: fill in and check it without the person pressing anything ----
  const tried = useRef<string | null>(null);
  const verify = useCallback(
    (value: string) => {
      if (busy || value.length !== CODE_LENGTH || tried.current === value) return;
      tried.current = value;
      run(() => store.verifyCode(email, value));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [busy, email, store.verifyCode],
  );
  const enterCode = (raw: string) => {
    // Typed, pasted, or filled in by the phone's keyboard ("From Mail" on iPhone).
    const digits = raw.replace(/\D/g, '').slice(0, CODE_LENGTH);
    setCode(digits);
    if (digits.length === CODE_LENGTH) verify(digits);
    else tried.current = null; // editing the code allows another try
  };
  const pasteCode = async () => {
    const found = await codeFromClipboard();
    if (found) enterCode(found);
    else setError(`Copy the ${CODE_LENGTH}-digit code from the email first, then tap Paste code.`);
  };

  useCodeFromClipboardOnReturn(step === 'code', enterCode);

  const toggle = (i: string) => setPicked((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]));

  const footer =
    step === 'email' ? (
      <>
        <ErrorText message={error} />
        <Button
          title={busy ? 'Sending…' : 'Email me a code'}
          disabled={!EMAIL.test(email.trim()) || busy}
          onPress={() =>
            run(async () => {
              await store.sendCode(email);
              setCode('');
              tried.current = null;
              setStep('code');
            })
          }
        />
      </>
    ) : step === 'code' ? (
      <>
        <ErrorText message={error} />
        <Button
          title={busy ? 'Checking…' : 'Continue'}
          disabled={code.length < CODE_LENGTH || busy}
          onPress={() => {
            tried.current = code;
            run(() => store.verifyCode(email, code));
          }}
        />
      </>
    ) : (
      <>
        <Txt variant="caption" color={colors.muted}>
          By continuing you agree to the Terms and Privacy Policy (POPIA). We use your location only to show events near you.
        </Txt>
        <ErrorText message={error} />
        <Button
          title={busy ? 'Saving…' : 'Let’s go'}
          disabled={!name.trim() || picked.length === 0 || busy}
          onPress={() => run(() => store.saveProfile(name, picked))}
        />
      </>
    );

  return (
    <Screen footer={footer}>
      <View style={{ height: space.xl }} />
      <LogoMark size={64} />

      {step === 'profile' ? (
        <>
          <View style={{ gap: space.sm }}>
            <Txt variant="display">Nearly there</Txt>
            <Txt color={colors.muted}>Hosts see this name on their guest list.</Txt>
          </View>
          <Field
            label="Your name"
            value={name}
            onChangeText={setName}
            autoComplete="name"
            maxLength={60}
            placeholder="First name and surname"
            containerStyle={{ flex: 0 }}
          />
          <View style={{ gap: 10 }}>
            <Txt variant="label">
              What’s your vibe?{' '}
              <Txt variant="small" color={colors.muted}>
                Pick a few
              </Txt>
            </Txt>
            <Row style={{ flexWrap: 'wrap' }}>
              {INTERESTS.map((i) => (
                <Chip key={i} label={i} selected={picked.includes(i)} onPress={() => toggle(i)} />
              ))}
            </Row>
          </View>
        </>
      ) : (
        <>
          <View style={{ gap: space.sm }}>
            <Txt variant="display">Find the vibe near you</Txt>
            <Txt color={colors.muted}>Sign in with your email. Hosts never see your email address.</Txt>
          </View>
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            editable={step === 'email'}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            placeholder="you@example.com"
            containerStyle={{ flex: 0 }}
          />
          {step === 'code' ? (
            <View style={{ gap: 6 }}>
              <Txt variant="small" color={colors.muted}>
                {store.mode === 'demo' ? `Code from the email (demo: any ${CODE_LENGTH} digits)` : `Code we emailed to ${email.trim()}`}
              </Txt>
              <TextBox
                value={code}
                onChangeText={enterCode}
                keyboardType="number-pad"
                inputMode="numeric"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                maxLength={CODE_LENGTH + 4}
                autoFocus
                editable={!busy}
                accessibilityLabel="Verification code"
                style={styles.codeBox}
              />
              {canReadClipboard() ? (
                <Button title="Paste code" kind="secondary" icon="check" style={{ minHeight: 44 }} disabled={busy} onPress={pasteCode} />
              ) : null}
              <Row style={{ justifyContent: 'space-between' }}>
                <Pressable accessibilityRole="button" onPress={() => setStep('email')} hitSlop={8}>
                  <Txt variant="small" color={colors.accent}>
                    Change email
                  </Txt>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  hitSlop={8}
                  disabled={busy}
                  onPress={() =>
                    run(async () => {
                      await store.sendCode(email);
                      setCode('');
                      tried.current = null;
                    })
                  }
                >
                  <Txt variant="small" color={colors.accent}>
                    Send a new code
                  </Txt>
                </Pressable>
              </Row>
              <Txt variant="caption" color={colors.muted}>
                The code is checked as soon as it’s in, no button needed. Or tap the link in the email on this phone: this page signs in by itself. Can’t find the email? Check spam.
              </Txt>
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  codeBox: { borderWidth: 2, borderColor: colors.accent, fontSize: 20, letterSpacing: 6 },
});
