import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

// The emailed sign-in code: its length, finding it in copied text, and reading it from the clipboard.

/** Must match Supabase → Authentication → Providers → Email → "Email OTP Length". */
export const CODE_LENGTH = 8;

const CODE_IN_TEXT = new RegExp(`(?:^|\\D)(\\d{${CODE_LENGTH}})(?:\\D|$)`);

/** The code inside copied text (the code alone, or the whole email), or null. */
export const findCode = (text: string) => CODE_IN_TEXT.exec(text.trim())?.[1] ?? null;

/** The browser can read the clipboard (Chrome and others; Safari asks with a Paste bubble). */
export const canReadClipboard = () => Platform.OS === 'web' && typeof navigator !== 'undefined' && !!navigator.clipboard?.readText;

export async function codeFromClipboard() {
  try {
    return findCode(await navigator.clipboard.readText());
  } catch {
    return null; // refused or nothing there
  }
}

/**
 * Coming back from the email app with the code copied: hand it over, where the browser allows
 * reading the clipboard without asking (otherwise a Paste button does it).
 */
export function useCodeFromClipboardOnReturn(enabled: boolean, onCode: (code: string) => void) {
  const latest = useRef(onCode);
  latest.current = onCode;
  useEffect(() => {
    if (!enabled || !canReadClipboard() || typeof document === 'undefined') return;
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const perm = await navigator.permissions?.query({ name: 'clipboard-read' as PermissionName });
        if (perm?.state !== 'granted') return;
      } catch {
        return;
      }
      const found = await codeFromClipboard();
      if (found) latest.current(found);
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [enabled]);
}
