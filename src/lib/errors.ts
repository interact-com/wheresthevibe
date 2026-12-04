/** The message to show for something that went wrong, or `fallback` when it isn't an Error. */
export const errorMessage = (e: unknown, fallback = 'Something went wrong') => (e instanceof Error ? e.message : fallback);
