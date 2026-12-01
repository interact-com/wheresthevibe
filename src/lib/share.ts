import { Platform, Share } from 'react-native';

/** Where shared links point. The browser uses the site it's on; the phone apps use the live site. */
export function appUrl(path: string) {
  const origin = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : 'https://wheresthevibe.netlify.app';
  return origin + path;
}

/**
 * Opens the share sheet where there is one. In browsers without it the link is copied instead.
 * Returns what happened so the screen can say so.
 */
export async function shareLink(message: string, url: string): Promise<'shared' | 'copied' | 'failed'> {
  if (Platform.OS === 'web') {
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;
    if (nav?.share) {
      try {
        await nav.share({ text: message, url });
        return 'shared';
      } catch (e) {
        if (e instanceof Error && e.name === 'AbortError') return 'failed';
      }
    }
    try {
      await nav?.clipboard.writeText(`${message} ${url}`);
      return 'copied';
    } catch {
      return 'failed';
    }
  }
  try {
    await Share.share({ message: `${message} ${url}` });
    return 'shared';
  } catch {
    return 'failed';
  }
}
